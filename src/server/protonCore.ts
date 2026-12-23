import crypto from 'crypto';
import type {
  ProtonDriveAccount,
  ProtonDriveHTTPClient,
  ProtonDriveHTTPClientBlobRequest,
  ProtonDriveHTTPClientJsonRequest,
  SeekableReadableStream,
} from '@protontech/drive-sdk';
import type { ProtonDrivePublicLinkClient } from '@protontech/drive-sdk/dist/protonDrivePublicLinkClient';
import {
  CryptoProxy,
  MemoryCache,
  NodeType,
  OpenPGPCryptoWithCryptoProxy,
  ProtonDriveClient,
  computeKeyPassword,
  generateKeySalt,
  getSrp,
  initProtonCrypto,
} from './protonSdkBundle.mjs';

// Continuous HTTP 206 streaming up to 16 MB per request (exempt from Vercel's 4.5 MB buffered
// payload cap on streamed Fluid Compute responses) with 3-way parallel Proton block prefetching.
export const PROTON_INITIAL_CHUNK_BYTES = 16 * 1024 * 1024;
export const PROTON_MAX_CHUNK_BYTES = 16 * 1024 * 1024;
const PROTON_PARALLEL_PREFETCH = 3;
const PROTON_SUB_SLICE_BYTES = 256 * 1024;

const SESSION_CACHE_TTL_MS = 20 * 60 * 1000;
const SESSION_CACHE_MAX_ITEMS = 24;
const SEGMENT_CACHE_MAX_BYTES = 32 * 1024 * 1024;
const SEGMENT_CACHE_TTL_MS = 10 * 60 * 1000;
const PROTON_APP_VERSION = 'web-drive@5.2.0';

function resolveTokenSecret(): string {
  const explicit = process.env.VIDEO_STREAM_SECRET?.trim();
  if (explicit && explicit.length >= 16) return explicit;
  const vercelIdentity =
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VERCEL_PROJECT_ID ||
    process.env.VITE_FIREBASE_APP_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    '';
  if (process.env.VERCEL && vercelIdentity) {
    return `proton-stream:${vercelIdentity}`;
  }
  return crypto.randomBytes(32).toString('hex');
}

const PROTON_TOKEN_KEY = crypto.createHash('sha256').update(resolveTokenSecret()).digest();

interface LoadedProtonSdk {
  MemoryCache: typeof MemoryCache;
  NodeType: typeof NodeType;
  OpenPGPCryptoWithCryptoProxy: typeof OpenPGPCryptoWithCryptoProxy;
  ProtonDriveClient: typeof ProtonDriveClient;
  CryptoProxy: typeof CryptoProxy;
  computeKeyPassword: typeof computeKeyPassword;
  generateKeySalt: typeof generateKeySalt;
  getSrp: typeof getSrp;
}

async function ensureProtonSdk(): Promise<LoadedProtonSdk> {
  initProtonCrypto();
  return {
    MemoryCache,
    NodeType,
    OpenPGPCryptoWithCryptoProxy,
    ProtonDriveClient,
    CryptoProxy,
    computeKeyPassword,
    generateKeySalt,
    getSrp,
  };
}

function isPrivateOrBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '::1' ||
    host === '[::1]'
  ) {
    return true;
  }
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

function assertSafeProtonFetchUrl(rawUrl: string, apiOnly: boolean): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('Blocked non-HTTPS upstream URL.');
  }
  const host = parsed.hostname.toLowerCase();
  if (isPrivateOrBlockedHostname(host)) {
    throw new Error('Blocked private upstream host.');
  }
  if (apiOnly && host !== 'drive-api.proton.me' && !host.endsWith('.proton.me')) {
    throw new Error('Blocked non-Proton API host.');
  }
  return parsed;
}

export function normalizeAndValidateProtonShareUrl(rawUrl: string): string | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || trimmed.length > 900) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    const isProtonHost =
      host === 'drive.proton.me' ||
      host.endsWith('.drive.proton.me') ||
      ((host === 'proton.me' || host === 'www.proton.me') && /^\/drive\//i.test(parsed.pathname));
    if (!isProtonHost) return null;
    if (!/\/urls\/[A-Za-z0-9_-]{4,}/i.test(parsed.pathname)) return null;
    if (!parsed.hash || parsed.hash.length < 2) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function encryptProtonStreamToken(protonUrl: string, ttlMs = 2 * 60 * 60 * 1000): string {
  const exp = Date.now() + ttlMs;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', PROTON_TOKEN_KEY, iv);
  const payload = JSON.stringify({ u: protonUrl, e: exp });
  const encrypted = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptProtonStreamToken(token: string): { protonUrl: string } | null {
  if (!token || token.length > 2048) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const iv = Buffer.from(parts[0], 'base64url');
    const tag = Buffer.from(parts[1], 'base64url');
    const encrypted = Buffer.from(parts[2], 'base64url');
    if (iv.length !== 12 || tag.length !== 16 || encrypted.length === 0) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', PROTON_TOKEN_KEY, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(decrypted) as { u?: unknown; e?: unknown };
    if (typeof parsed.u !== 'string' || typeof parsed.e !== 'number') return null;
    if (!Number.isFinite(parsed.e) || Date.now() > parsed.e) return null;
    const safeUrl = normalizeAndValidateProtonShareUrl(parsed.u);
    if (!safeUrl) return null;
    return { protonUrl: safeUrl };
  } catch {
    return null;
  }
}

function createProtonHttpClient(): ProtonDriveHTTPClient {
  const withTimeoutSignal = (timeoutMs: number, externalSignal?: AbortSignal) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('Proton request timeout')), timeoutMs);
    const onExternalAbort = () => controller.abort(externalSignal?.reason);
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort(externalSignal.reason);
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }
    return {
      signal: controller.signal,
      cleanup: () => {
        clearTimeout(timer);
        if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
      },
    };
  };

  return {
    async fetchJson(request: ProtonDriveHTTPClientJsonRequest): Promise<Response> {
      const safeUrl = assertSafeProtonFetchUrl(request.url, true);
      const headers = new Headers(request.headers);
      if (!headers.has('x-pm-appversion')) headers.set('x-pm-appversion', PROTON_APP_VERSION);
      if (!headers.has('Accept')) headers.set('Accept', 'application/vnd.protonmail.api+json');

      let body: BodyInit | undefined = request.body as BodyInit | undefined;
      if (request.json !== undefined) {
        body = JSON.stringify(request.json);
        if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
      }

      const { signal, cleanup } = withTimeoutSignal(request.timeoutMs || 20000, request.signal);
      try {
        return await fetch(safeUrl.toString(), {
          method: request.method,
          headers,
          body,
          signal,
        });
      } finally {
        cleanup();
      }
    },

    async fetchBlob(request: ProtonDriveHTTPClientBlobRequest): Promise<Response> {
      const safeUrl = assertSafeProtonFetchUrl(request.url, false);
      const headers = new Headers(request.headers);
      if (!headers.has('x-pm-appversion')) headers.set('x-pm-appversion', PROTON_APP_VERSION);

      const { signal, cleanup } = withTimeoutSignal(request.timeoutMs || 35000, request.signal);
      try {
        return await fetch(safeUrl.toString(), {
          method: request.method,
          headers,
          body: request.body as BodyInit | undefined,
          signal,
        });
      } finally {
        cleanup();
      }
    },
  };
}

function createAnonymousAccount(): ProtonDriveAccount {
  const unsupported = async () => {
    throw new Error('Anonymous Proton Drive public-link context has no account keys.');
  };
  return {
    getOwnPrimaryAddress: unsupported,
    getOwnAddresses: async () => [],
    getOwnAddress: unsupported,
    hasProtonAccount: async () => false,
    getPublicKeys: async () => [],
  };
}

function inferMimeType(name: string, mediaType?: string): string {
  const mt = (mediaType || '').toLowerCase().split(';')[0].trim();
  if (mt.startsWith('video/') && mt !== 'video/x-matroska') return mt;
  const lower = name.toLowerCase();
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.ogv') || lower.endsWith('.ogg')) return 'video/ogg';
  if (lower.endsWith('.mov')) return 'video/mp4';
  if (lower.endsWith('.m4v')) return 'video/mp4';
  return 'video/mp4';
}

interface CachedByteSegment {
  start: number;
  end: number; // inclusive
  data: Uint8Array;
  expiresAt: number;
}

interface ProtonBlockDownloaderInternals {
  apiService: {
    getRevisionBlockToken: (
      revisionUid: string,
      blockIndex: number,
      signal?: AbortSignal
    ) => Promise<unknown>;
  };
  cryptoService: {
    getRevisionKeys: (nodeKey: unknown, revision: unknown) => Promise<unknown>;
  };
  nodeKey: unknown;
  revision: {
    uid: string;
    claimedSize?: number;
    claimedBlockSizes?: number[];
  };
  getClaimedSizeInBytes: () => number | undefined;
  downloadBlockData: (
    blockMetadata: unknown,
    ignoreIntegrityErrors: boolean,
    cryptoKeys: unknown
  ) => Promise<Uint8Array>;
}

interface CachedBlockEntry {
  data: Uint8Array;
  expiresAt: number;
}

export interface ProtonResolvedSession {
  key: string;
  publicClient: ProtonDrivePublicLinkClient;
  nodeUid: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  expiresAt: number;
  // Warm sequential reader keeps the current 4 MiB decrypted Proton block in RAM
  // across consecutive HTTP Range requests (eliminates redundant downloads & OpenPGP decrypts).
  warmSeekable: SeekableReadableStream | null;
  warmCursor: number;
  warmBusy: boolean;
  warmSupportsSeek: boolean;
  // Fast parallel block-downloader state (reuses revision crypto keys + 4 MiB blocks)
  blockStatePromise: Promise<{
    downloader: ProtonBlockDownloaderInternals;
    cryptoKeys: unknown;
    blockSizes: number[];
    blockOffsets: number[];
    totalFromBlocks: number;
  } | null> | null;
  blockCacheDisabled: boolean;
}

const sessionCache = new Map<string, ProtonResolvedSession>();
const inflightResolves = new Map<string, Promise<ProtonResolvedSession>>();
const segmentCache = new Map<string, CachedByteSegment>();
let segmentCacheTotalBytes = 0;
const blockCache = new Map<string, CachedBlockEntry>();
const inflightBlocks = new Map<string, Promise<Uint8Array>>();
let blockCacheTotalBytes = 0;

function closeWarmStream(session: ProtonResolvedSession) {
  const s = session.warmSeekable;
  session.warmSeekable = null;
  session.warmCursor = 0;
  if (s) {
    void s.cancel().catch(() => {});
  }
}

function evictSegmentsIfNeeded(incomingBytes = 0) {
  const now = Date.now();
  for (const [k, seg] of segmentCache.entries()) {
    if (now > seg.expiresAt) {
      segmentCacheTotalBytes -= seg.data.byteLength;
      segmentCache.delete(k);
    }
  }
  while (segmentCacheTotalBytes + incomingBytes > SEGMENT_CACHE_MAX_BYTES && segmentCache.size > 0) {
    const oldestKey = segmentCache.keys().next().value;
    if (!oldestKey) break;
    const oldest = segmentCache.get(oldestKey);
    if (oldest) segmentCacheTotalBytes -= oldest.data.byteLength;
    segmentCache.delete(oldestKey);
  }
}

function cacheSegment(sessionKey: string, start: number, data: Uint8Array) {
  if (data.byteLength === 0 || data.byteLength > 4 * 1024 * 1024) return;
  const segKey = `${sessionKey}:${start}:${data.byteLength}`;
  const prev = segmentCache.get(segKey);
  if (prev) {
    segmentCacheTotalBytes -= prev.data.byteLength;
    segmentCache.delete(segKey);
  }
  evictSegmentsIfNeeded(data.byteLength);
  segmentCache.set(segKey, {
    start,
    end: start + data.byteLength - 1,
    data,
    expiresAt: Date.now() + SEGMENT_CACHE_TTL_MS,
  });
  segmentCacheTotalBytes += data.byteLength;
}

function tryReadFromSegmentCache(
  sessionKey: string,
  start: number,
  end: number
): Uint8Array | null {
  const now = Date.now();
  const prefix = `${sessionKey}:`;
  for (const [k, seg] of segmentCache.entries()) {
    if (!k.startsWith(prefix)) continue;
    if (now > seg.expiresAt) {
      segmentCacheTotalBytes -= seg.data.byteLength;
      segmentCache.delete(k);
      continue;
    }
    if (start >= seg.start && end <= seg.end) {
      // Touch LRU position
      segmentCache.delete(k);
      segmentCache.set(k, seg);
      return seg.data.subarray(start - seg.start, end - seg.start + 1);
    }
  }
  return null;
}

function evictBlocksIfNeeded(incomingBytes = 0) {
  const now = Date.now();
  for (const [k, blk] of blockCache.entries()) {
    if (now > blk.expiresAt) {
      blockCacheTotalBytes -= blk.data.byteLength;
      blockCache.delete(k);
    }
  }
  while (blockCacheTotalBytes + incomingBytes > SEGMENT_CACHE_MAX_BYTES && blockCache.size > 0) {
    const oldestKey = blockCache.keys().next().value;
    if (!oldestKey) break;
    const oldest = blockCache.get(oldestKey);
    if (oldest) blockCacheTotalBytes -= oldest.data.byteLength;
    blockCache.delete(oldestKey);
  }
}

function getCachedBlock(cacheKey: string): Uint8Array | null {
  const entry = blockCache.get(cacheKey);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    blockCacheTotalBytes -= entry.data.byteLength;
    blockCache.delete(cacheKey);
    return null;
  }
  // Touch LRU position
  blockCache.delete(cacheKey);
  blockCache.set(cacheKey, entry);
  return entry.data;
}

function storeCachedBlock(cacheKey: string, data: Uint8Array) {
  if (data.byteLength === 0 || data.byteLength > 8 * 1024 * 1024) return;
  const prev = blockCache.get(cacheKey);
  if (prev) {
    blockCacheTotalBytes -= prev.data.byteLength;
    blockCache.delete(cacheKey);
  }
  evictBlocksIfNeeded(data.byteLength);
  blockCache.set(cacheKey, {
    data,
    expiresAt: Date.now() + SEGMENT_CACHE_TTL_MS,
  });
  blockCacheTotalBytes += data.byteLength;
}

function clearSessionSegments(sessionKey: string) {
  const prefix = `${sessionKey}:`;
  for (const [k, seg] of segmentCache.entries()) {
    if (k.startsWith(prefix)) {
      segmentCacheTotalBytes -= seg.data.byteLength;
      segmentCache.delete(k);
    }
  }
  for (const [k, blk] of blockCache.entries()) {
    if (k.startsWith(prefix)) {
      blockCacheTotalBytes -= blk.data.byteLength;
      blockCache.delete(k);
    }
  }
}

function evictOldSessions() {
  const now = Date.now();
  for (const [k, v] of sessionCache.entries()) {
    if (now > v.expiresAt) {
      closeWarmStream(v);
      clearSessionSegments(v.key);
      sessionCache.delete(k);
    }
  }
  while (sessionCache.size >= SESSION_CACHE_MAX_ITEMS) {
    const oldestKey = sessionCache.keys().next().value;
    if (!oldestKey) break;
    const oldSession = sessionCache.get(oldestKey);
    if (oldSession) {
      closeWarmStream(oldSession);
      clearSessionSegments(oldSession.key);
    }
    sessionCache.delete(oldestKey);
  }
}

export function invalidateProtonSession(protonUrl: string, customPassword?: string) {
  const key = crypto
    .createHash('sha256')
    .update(`${protonUrl}|${customPassword || ''}`)
    .digest('hex')
    .slice(0, 32);
  const existing = sessionCache.get(key);
  if (existing) {
    closeWarmStream(existing);
    clearSessionSegments(existing.key);
  }
  sessionCache.delete(key);
}

export async function resolveProtonShareSession(
  rawProtonUrl: string,
  customPassword?: string
): Promise<ProtonResolvedSession> {
  const normalizedUrl = normalizeAndValidateProtonShareUrl(rawProtonUrl);
  if (!normalizedUrl) {
    throw new Error('Invalid Proton Drive share URL.');
  }

  const key = crypto
    .createHash('sha256')
    .update(`${normalizedUrl}|${customPassword || ''}`)
    .digest('hex')
    .slice(0, 32);

  const cached = sessionCache.get(key);
  if (cached && Date.now() < cached.expiresAt) {
    return cached;
  }

  const existingPromise = inflightResolves.get(key);
  if (existingPromise) {
    return existingPromise;
  }

  const resolvePromise = (async () => {
    const sdk = await ensureProtonSdk();
    const sdkClient = new sdk.ProtonDriveClient({
      httpClient: createProtonHttpClient(),
      entitiesCache: new sdk.MemoryCache(),
      cryptoCache: new sdk.MemoryCache(),
      account: createAnonymousAccount(),
      openPGPCryptoModule: new sdk.OpenPGPCryptoWithCryptoProxy(sdk.CryptoProxy),
      srpModule: {
        getSrp: async (version, modulus, serverEphemeral, salt, password) => {
          const res = await sdk.getSrp(
            {
              Version: version,
              Modulus: modulus,
              ServerEphemeral: serverEphemeral,
              Salt: salt,
              Username: '',
            },
            {
              username: '',
              password,
            },
            version
          );
          return {
            expectedServerProof: res.expectedServerProof,
            clientProof: res.clientProof,
            clientEphemeral: res.clientEphemeral,
          };
        },
        getSrpVerifier: async (password) => {
          throw new Error(`SRP verifier generation unused in read-only stream mode (${password.length}).`);
        },
        computeKeyPassword: async (password, salt) => sdk.computeKeyPassword(password, salt),
        generateKeySalt: () => sdk.generateKeySalt(),
      },
      config: {
        baseUrl: 'drive-api.proton.me',
        language: 'en',
        clientUid: `mpdhd-${crypto.randomBytes(6).toString('hex')}`,
      },
    });

    const info = await sdkClient.experimental.getURLAccessInfo(normalizedUrl);
    if (info.isCustomPasswordProtected && !customPassword) {
      const err = new Error('Proton Drive share link requires a custom password.') as Error & {
        code?: string;
      };
      err.code = 'password_required';
      throw err;
    }

    const publicClient = await sdkClient.experimental.authURLAccess(
      normalizedUrl,
      customPassword,
      true
    );

    const rootNode = await publicClient.getRootNode();
    let targetNode = rootNode;

    if (rootNode.type === sdk.NodeType.Folder) {
      let picked: typeof rootNode | null = null;
      for await (const child of publicClient.iterateFolderChildren(rootNode.uid, {
        type: sdk.NodeType.File,
      })) {
        const childName = child.name.ok ? child.name.value : '';
        const isVideo =
          (child.mediaType || '').toLowerCase().startsWith('video/') ||
          /\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(childName);
        if (isVideo) {
          picked = child;
          break;
        }
        if (!picked) picked = child;
      }
      if (!picked) {
        throw new Error('No playable video file found in this Proton Drive folder.');
      }
      targetNode = picked;
    }

    const fileName = targetNode.name.ok ? targetNode.name.value : 'video.mp4';
    const mimeType = inferMimeType(fileName, targetNode.mediaType);
    const sizeBytes =
      targetNode.activeRevision?.claimedSize ??
      targetNode.activeRevision?.storageSize ??
      targetNode.totalStorageSize ??
      0;

    const entry: ProtonResolvedSession = {
      key,
      publicClient,
      nodeUid: targetNode.uid,
      fileName,
      mimeType,
      sizeBytes,
      expiresAt: Date.now() + SESSION_CACHE_TTL_MS,
      warmSeekable: null,
      warmCursor: 0,
      warmBusy: false,
      warmSupportsSeek: true,
      blockStatePromise: null,
      blockCacheDisabled: false,
    };

    evictOldSessions();
    sessionCache.set(key, entry);
    return entry;
  })();

  inflightResolves.set(key, resolvePromise);
  try {
    return await resolvePromise;
  } finally {
    inflightResolves.delete(key);
  }
}

async function readExactFromSeekable(
  seekable: SeekableReadableStream,
  targetBytes: number,
  signal?: AbortSignal
): Promise<{ data: Uint8Array; done: boolean }> {
  const chunks: Uint8Array[] = [];
  let collected = 0;
  let reachedEnd = false;
  while (collected < targetBytes) {
    if (signal?.aborted) break;
    const remaining = targetBytes - collected;
    const { value, done } = await seekable.read(remaining);
    if (value && value.byteLength > 0) {
      chunks.push(value);
      collected += value.byteLength;
    }
    if (done) {
      reachedEnd = true;
      break;
    }
  }
  return { data: concatUint8Arrays(chunks, collected), done: reachedEnd };
}

export async function readProtonByteRange(
  session: ProtonResolvedSession,
  start: number,
  end: number,
  signal?: AbortSignal
): Promise<Uint8Array> {
  // 1) Instant RAM hit for scrubbed / replayed / overlapping segments
  const cached = tryReadFromSegmentCache(session.key, start, end);
  if (cached) {
    return cached;
  }

  const targetBytes = Math.max(1, end - start + 1);

  // 2) Fast path: reuse warm SeekableReadableStream so Proton's 4 MiB encrypted block
  //    stays decrypted in memory across consecutive Range requests.
  if (session.warmSupportsSeek && !session.warmBusy) {
    session.warmBusy = true;
    try {
      if (!session.warmSeekable) {
        const downloader = await session.publicClient.getFileDownloader(session.nodeUid);
        const claimedSize = downloader.getClaimedSizeInBytes() ?? session.sizeBytes;
        if (claimedSize > 0 && claimedSize !== session.sizeBytes) {
          session.sizeBytes = claimedSize;
        }
        try {
          session.warmSeekable = downloader.getSeekableStream();
          session.warmCursor = 0;
        } catch {
          session.warmSupportsSeek = false;
          throw new Error('NO_SEEKABLE_SUPPORT');
        }
      }

      if (start !== session.warmCursor) {
        await session.warmSeekable.seek(start);
        session.warmCursor = start;
      }

      const { data, done } = await readExactFromSeekable(session.warmSeekable, targetBytes, signal);
      session.warmCursor += data.byteLength;
      if (done) {
        closeWarmStream(session);
      }
      if (!signal?.aborted && data.byteLength > 0) {
        cacheSegment(session.key, start, data);
      }
      return data;
    } catch (err) {
      const isNoSeek = err instanceof Error && err.message === 'NO_SEEKABLE_SUPPORT';
      if (!isNoSeek) {
        closeWarmStream(session);
        // Fall through to one clean standalone read attempt only if not aborted
        if (signal?.aborted) throw err;
      }
    } finally {
      session.warmBusy = false;
    }
  }

  // 3) Parallel / fallback path (used when warm stream is busy with another concurrent Range
  //    request such as MP4 moov tail fetch, or for legacy files without claimedBlockSizes).
  const downloader = await session.publicClient.getFileDownloader(session.nodeUid, signal);
  const claimedSize = downloader.getClaimedSizeInBytes() ?? session.sizeBytes;
  if (claimedSize > 0 && claimedSize !== session.sizeBytes) {
    session.sizeBytes = claimedSize;
  }

  let seekable: SeekableReadableStream | null = null;
  if (session.warmSupportsSeek) {
    try {
      seekable = downloader.getSeekableStream();
    } catch {
      session.warmSupportsSeek = false;
      seekable = null;
    }
  }

  if (!seekable) {
    const chunks: Uint8Array[] = [];
    let collected = 0;
    let totalRead = 0;
    const writable = new WritableStream<Uint8Array>({
      write(chunk) {
        const chunkStart = totalRead;
        const chunkEnd = totalRead + chunk.byteLength - 1;
        totalRead += chunk.byteLength;
        if (chunkEnd < start || chunkStart > end) return;
        const sliceStart = Math.max(0, start - chunkStart);
        const sliceEnd = Math.min(chunk.byteLength, end - chunkStart + 1);
        const slice = chunk.subarray(sliceStart, sliceEnd);
        chunks.push(slice.slice());
        collected += slice.byteLength;
      },
    });
    const controller = downloader.unsafeDownloadToStream(writable);
    signal?.addEventListener('abort', () => controller.pause(), { once: true });
    await controller.completion();
    const result = concatUint8Arrays(chunks, collected);
    cacheSegment(session.key, start, result);
    return result;
  }

  try {
    if (start > 0) {
      await seekable.seek(start);
    }
    const { data } = await readExactFromSeekable(seekable, targetBytes, signal);
    cacheSegment(session.key, start, data);
    return data;
  } finally {
    try {
      await seekable.cancel();
    } catch {
      // Ignore stream cancel errors
    }
  }
}

async function ensureParallelBlockState(session: ProtonResolvedSession) {
  if (session.blockCacheDisabled) return null;
  if (session.blockStatePromise) return session.blockStatePromise;

  session.blockStatePromise = (async () => {
    const rawDownloader = await session.publicClient.getFileDownloader(session.nodeUid);
    const d = rawDownloader as unknown as Partial<ProtonBlockDownloaderInternals>;
    const blockSizes = d.revision?.claimedBlockSizes;
    if (
      !d.apiService?.getRevisionBlockToken ||
      !d.cryptoService?.getRevisionKeys ||
      !d.downloadBlockData ||
      !d.revision?.uid ||
      !Array.isArray(blockSizes) ||
      blockSizes.length === 0
    ) {
      session.blockCacheDisabled = true;
      return null;
    }

    const cryptoKeys = await d.cryptoService.getRevisionKeys(d.nodeKey, d.revision);
    const blockOffsets: number[] = [];
    let running = 0;
    for (const sz of blockSizes) {
      blockOffsets.push(running);
      running += sz;
    }

    if (running > 0 && running !== session.sizeBytes) {
      session.sizeBytes = running;
    }

    return {
      downloader: d as ProtonBlockDownloaderInternals,
      cryptoKeys,
      blockSizes,
      blockOffsets,
      totalFromBlocks: running,
    };
  })().catch(() => {
    session.blockStatePromise = null;
    return null;
  });

  return session.blockStatePromise;
}

function fetchProtonBlockWithCache(
  session: ProtonResolvedSession,
  state: NonNullable<Awaited<ReturnType<typeof ensureParallelBlockState>>>,
  blockIndex: number
): Promise<Uint8Array> {
  const cacheKey = `${session.key}:blk:${blockIndex}`;
  const cached = getCachedBlock(cacheKey);
  if (cached) return Promise.resolve(cached);

  const existing = inflightBlocks.get(cacheKey);
  if (existing) return existing;

  const p = (async () => {
    const blockMetadata = await state.downloader.apiService.getRevisionBlockToken(
      state.downloader.revision.uid,
      blockIndex
    );
    const decrypted = await state.downloader.downloadBlockData(
      blockMetadata,
      true,
      state.cryptoKeys
    );
    storeCachedBlock(cacheKey, decrypted);
    return decrypted;
  })().finally(() => {
    inflightBlocks.delete(cacheKey);
  });

  inflightBlocks.set(cacheKey, p);
  return p;
}

function findBlockPosition(blockOffsets: number[], blockSizes: number[], byteOffset: number) {
  for (let i = 0; i < blockSizes.length; i++) {
    if (byteOffset < blockOffsets[i] + blockSizes[i]) {
      return { index: i + 1, arrayIdx: i, offsetInBlock: byteOffset - blockOffsets[i] };
    }
  }
  return null;
}

/**
 * Streams a decrypted byte range with 3-way parallel Proton block prefetching.
 * Emits 256 KB sub-slices as soon as each block decrypts so HTML5 <video> starts playing
 * immediately and keeps buffering non-stop without stalling between chunks.
 */
export async function streamProtonByteRange(
  session: ProtonResolvedSession,
  start: number,
  end: number,
  onChunk: (chunk: Uint8Array) => Promise<void> | void,
  signal?: AbortSignal
): Promise<number> {
  const state = await ensureParallelBlockState(session);
  if (!state) {
    // Graceful fallback for legacy files without claimedBlockSizes
    const data = await readProtonByteRange(session, start, end, signal);
    if (!signal?.aborted && data.byteLength > 0) {
      await onChunk(data);
    }
    return data.byteLength;
  }

  const maxAvailableEnd = state.totalFromBlocks > 0 ? state.totalFromBlocks - 1 : end;
  const effectiveEnd = Math.min(end, maxAvailableEnd);
  if (start > effectiveEnd) return 0;

  const firstPos = findBlockPosition(state.blockOffsets, state.blockSizes, start);
  const lastPos = findBlockPosition(state.blockOffsets, state.blockSizes, effectiveEnd);
  if (!firstPos || !lastPos) return 0;

  // Kick off up to PROTON_PARALLEL_PREFETCH blocks immediately in parallel!
  const scheduled = new Map<number, Promise<Uint8Array>>();
  const ensurePrefetched = (blkIdx: number) => {
    if (blkIdx <= lastPos.index && !scheduled.has(blkIdx)) {
      scheduled.set(blkIdx, fetchProtonBlockWithCache(session, state, blkIdx));
    }
  };

  for (let b = firstPos.index; b <= Math.min(lastPos.index, firstPos.index + PROTON_PARALLEL_PREFETCH - 1); b++) {
    ensurePrefetched(b);
  }

  let bytesSent = 0;
  for (let b = firstPos.index; b <= lastPos.index; b++) {
    if (signal?.aborted) break;
    // Keep pipeline full by launching the next look-ahead block while awaiting the current one
    ensurePrefetched(b + PROTON_PARALLEL_PREFETCH);

    const blockData = await (scheduled.get(b) ?? fetchProtonBlockWithCache(session, state, b));
    scheduled.delete(b);
    if (signal?.aborted) break;

    const arrIdx = b - 1;
    const blockStartByte = state.blockOffsets[arrIdx];
    const sliceStart = Math.max(0, start - blockStartByte);
    const sliceEnd = Math.min(blockData.byteLength, effectiveEnd - blockStartByte + 1);
    if (sliceEnd <= sliceStart) continue;

    // Emit in smooth 256 KB slices so the browser video decoder starts rendering fast
    for (let pos = sliceStart; pos < sliceEnd; pos += PROTON_SUB_SLICE_BYTES) {
      if (signal?.aborted) break;
      const chunk = blockData.subarray(pos, Math.min(sliceEnd, pos + PROTON_SUB_SLICE_BYTES));
      if (chunk.byteLength > 0) {
        await onChunk(chunk);
        bytesSent += chunk.byteLength;
      }
    }
  }

  return bytesSent;
}

function concatUint8Arrays(chunks: Uint8Array[], totalLength: number): Uint8Array {
  if (chunks.length === 1 && chunks[0].byteLength === totalLength) {
    return chunks[0];
  }
  const merged = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    const copyLen = Math.min(chunk.byteLength, totalLength - offset);
    if (copyLen <= 0) break;
    merged.set(chunk.subarray(0, copyLen), offset);
    offset += copyLen;
  }
  return offset === totalLength ? merged : merged.subarray(0, offset);
}

export function parseSafeHttpRange(
  rawRange: string | undefined,
  totalSize: number,
  maxChunkBytes = PROTON_MAX_CHUNK_BYTES
): { start: number; end: number; status: 200 | 206 } | { invalid: true } {
  if (totalSize <= 0) {
    return { start: 0, end: PROTON_INITIAL_CHUNK_BYTES - 1, status: 200 };
  }

  if (!rawRange) {
    const end = Math.min(totalSize - 1, PROTON_INITIAL_CHUNK_BYTES - 1);
    return {
      start: 0,
      end,
      status: end < totalSize - 1 ? 206 : 200,
    };
  }

  const m = rawRange.trim().match(/^bytes=(\d+)-(\d*)$/);
  if (!m) return { invalid: true };

  const start = Number(m[1]);
  if (!Number.isFinite(start) || start < 0 || start >= totalSize) {
    return { invalid: true };
  }

  const requestedEnd = m[2] ? Number(m[2]) : totalSize - 1;
  if (!Number.isFinite(requestedEnd) || requestedEnd < start) {
    return { invalid: true };
  }

  // Send a snappier 1 MB chunk for the initial open-ended bytes=0- request so the first frame
  // appears immediately while the rest of Proton's 4 MiB block stays warm in memory.
  const isInitialOpenRequest = start === 0 && !m[2];
  const effectiveCap = isInitialOpenRequest
    ? Math.min(maxChunkBytes, PROTON_INITIAL_CHUNK_BYTES)
    : maxChunkBytes;

  const cappedEnd = Math.min(totalSize - 1, requestedEnd, start + effectiveCap - 1);
  return { start, end: cappedEnd, status: 206 };
}
