import crypto from 'crypto';
import module from 'node:module';
import type {
  ProtonDriveAccount,
  ProtonDriveHTTPClient,
  ProtonDriveHTTPClientBlobRequest,
  ProtonDriveHTTPClientJsonRequest,
  SeekableReadableStream,
} from '@protontech/drive-sdk';
import type { ProtonDrivePublicLinkClient } from '@protontech/drive-sdk/dist/protonDrivePublicLinkClient';

// Keep response chunks capped at 3 MB so HTTP 206 Range streaming works smoothly on both
// Node.js (server.ts) and Vercel Serverless (4.5 MB response payload cap).
export const PROTON_MAX_CHUNK_BYTES = 3 * 1024 * 1024;

const SESSION_CACHE_TTL_MS = 20 * 60 * 1000;
const SESSION_CACHE_MAX_ITEMS = 24;
const PROTON_APP_VERSION = 'web-drive@5.2.0';
const PROTON_TOKEN_SECRET =
  process.env.VIDEO_STREAM_SECRET && process.env.VIDEO_STREAM_SECRET.trim().length >= 16
    ? process.env.VIDEO_STREAM_SECRET.trim()
    : process.env.VERCEL_PROJECT_ID
      ? `proton-stream:${process.env.VERCEL_PROJECT_ID}:${process.env.VITE_FIREBASE_PROJECT_ID || ''}`
      : crypto.randomBytes(32).toString('hex');

const PROTON_TOKEN_KEY = crypto.createHash('sha256').update(PROTON_TOKEN_SECRET).digest();

interface LoadedProtonSdk {
  MemoryCache: typeof import('@protontech/drive-sdk').MemoryCache;
  NodeType: typeof import('@protontech/drive-sdk').NodeType;
  OpenPGPCryptoWithCryptoProxy: typeof import('@protontech/drive-sdk').OpenPGPCryptoWithCryptoProxy;
  ProtonDriveClient: typeof import('@protontech/drive-sdk').ProtonDriveClient;
  CryptoProxy: typeof import('@protontech/crypto').CryptoProxy;
  computeKeyPassword: typeof import('@protontech/crypto/srp').computeKeyPassword;
  generateKeySalt: typeof import('@protontech/crypto/srp').generateKeySalt;
  getSrp: typeof import('@protontech/crypto/srp').getSrp;
}

let sdkLoadPromise: Promise<LoadedProtonSdk> | null = null;
let openpgpHookRegistered = false;

function registerOpenPgpNodeHook() {
  if (openpgpHookRegistered) return;
  openpgpHookRegistered = true;

  try {
    const mod = module as typeof module & {
      registerHooks?: (hooks: {
        resolve: (
          specifier: string,
          context: unknown,
          nextResolve: (spec: string, ctx: unknown) => { url: string; shortCircuit?: boolean }
        ) => { url: string; shortCircuit?: boolean };
      }) => void;
    };

    if (typeof mod.registerHooks === 'function') {
      mod.registerHooks({
        resolve(specifier, context, nextResolve) {
          if (specifier === 'openpgp/lightweight') {
            return nextResolve('openpgp', context);
          }
          return nextResolve(specifier, context);
        },
      });
    }
  } catch (err) {
    console.warn('[protonCore] Could not register openpgp Node resolver hook:', err);
  }
}

async function ensureProtonSdk(): Promise<LoadedProtonSdk> {
  if (sdkLoadPromise) return sdkLoadPromise;

  sdkLoadPromise = (async () => {
    registerOpenPgpNodeHook();
    await import('@protontech/crypto/polyfill');

    const [driveSdk, cryptoMod, apiMod, srpMod] = await Promise.all([
      import('@protontech/drive-sdk'),
      import('@protontech/crypto'),
      import('@protontech/crypto/proxy/endpoint/api.ts'),
      import('@protontech/crypto/srp'),
    ]);

    cryptoMod.CryptoProxy.setEndpoint(new apiMod.Api());

    return {
      MemoryCache: driveSdk.MemoryCache,
      NodeType: driveSdk.NodeType,
      OpenPGPCryptoWithCryptoProxy: driveSdk.OpenPGPCryptoWithCryptoProxy,
      ProtonDriveClient: driveSdk.ProtonDriveClient,
      CryptoProxy: cryptoMod.CryptoProxy,
      computeKeyPassword: srpMod.computeKeyPassword,
      generateKeySalt: srpMod.generateKeySalt,
      getSrp: srpMod.getSrp,
    };
  })().catch((err) => {
    sdkLoadPromise = null;
    throw err;
  });

  return sdkLoadPromise;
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

export interface ProtonResolvedSession {
  key: string;
  publicClient: ProtonDrivePublicLinkClient;
  nodeUid: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  expiresAt: number;
}

const sessionCache = new Map<string, ProtonResolvedSession>();
const inflightResolves = new Map<string, Promise<ProtonResolvedSession>>();

function evictOldSessions() {
  const now = Date.now();
  for (const [k, v] of sessionCache.entries()) {
    if (now > v.expiresAt) sessionCache.delete(k);
  }
  while (sessionCache.size >= SESSION_CACHE_MAX_ITEMS) {
    const oldestKey = sessionCache.keys().next().value;
    if (!oldestKey) break;
    sessionCache.delete(oldestKey);
  }
}

export function invalidateProtonSession(protonUrl: string, customPassword?: string) {
  const key = crypto
    .createHash('sha256')
    .update(`${protonUrl}|${customPassword || ''}`)
    .digest('hex')
    .slice(0, 32);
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

export async function readProtonByteRange(
  session: ProtonResolvedSession,
  start: number,
  end: number,
  signal?: AbortSignal
): Promise<Uint8Array> {
  const downloader = await session.publicClient.getFileDownloader(session.nodeUid, signal);
  const claimedSize = downloader.getClaimedSizeInBytes() ?? session.sizeBytes;
  if (claimedSize > 0 && claimedSize !== session.sizeBytes) {
    session.sizeBytes = claimedSize;
  }

  let seekable: SeekableReadableStream;
  try {
    seekable = downloader.getSeekableStream();
  } catch {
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
    return concatUint8Arrays(chunks, collected);
  }

  try {
    if (start > 0) {
      await seekable.seek(start);
    }
    const targetBytes = Math.max(1, end - start + 1);
    const chunks: Uint8Array[] = [];
    let collected = 0;
    while (collected < targetBytes) {
      if (signal?.aborted) break;
      const remaining = targetBytes - collected;
      const { value, done } = await seekable.read(remaining);
      if (value && value.byteLength > 0) {
        chunks.push(value);
        collected += value.byteLength;
      }
      if (done) break;
    }
    return concatUint8Arrays(chunks, collected);
  } finally {
    try {
      await seekable.cancel();
    } catch {
      // Ignore stream cancel errors
    }
  }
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
    return { start: 0, end: maxChunkBytes - 1, status: 200 };
  }

  if (!rawRange) {
    const end = Math.min(totalSize - 1, maxChunkBytes - 1);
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

  const cappedEnd = Math.min(totalSize - 1, requestedEnd, start + maxChunkBytes - 1);
  return { start, end: cappedEnd, status: 206 };
}
