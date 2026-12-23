import {
  decryptProtonStreamToken,
  invalidateProtonSession,
  parseSafeHttpRange,
  resolveProtonShareSession,
  streamProtonByteRange,
} from '../../src/server/protonCore.ts';

interface VercelReq {
  method?: string;
  query?: { t?: string | string[] };
  headers: Record<string, string | string[] | undefined>;
  on?: (event: string, listener: () => void) => void;
}

interface VercelRes {
  setHeader: (name: string, value: string | number) => void;
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
  write?: (chunk: Buffer | Uint8Array) => boolean;
  flushHeaders?: () => void;
  end: (data?: Buffer | Uint8Array | string) => void;
  on?: (event: string, listener: () => void) => void;
  once?: (event: string, listener: () => void) => void;
  writableEnded?: boolean;
  headersSent?: boolean;
}

async function writeChunkWithBackpressure(res: VercelRes, chunk: Uint8Array): Promise<void> {
  if (!res.write || res.writableEnded) return;
  const ok = res.write(Buffer.from(chunk));
  if (!ok && res.once && !res.writableEnded) {
    await new Promise<void>((resolve) => {
      const done = () => resolve();
      res.once?.('drain', done);
      res.once?.('close', done);
    });
  }
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).json({ ok: false, error: 'Method not allowed.' });
    return;
  }

  const rawToken = req.query?.t;
  const token = typeof rawToken === 'string' ? rawToken : Array.isArray(rawToken) ? rawToken[0] || '' : '';
  const verified = decryptProtonStreamToken(token);
  if (!verified) {
    res.status(403).json({ ok: false, error: 'Expired or invalid stream token.' });
    return;
  }

  const controller = new AbortController();
  let clientDisconnected = false;
  res.on?.('close', () => {
    if (!res.writableEnded) {
      clientDisconnected = true;
      controller.abort();
    }
  });

  try {
    let session = await resolveProtonShareSession(verified.protonUrl);
    const totalSize = session.sizeBytes;
    const rawRangeHeader = req.headers.range;
    const rawRange =
      typeof rawRangeHeader === 'string'
        ? rawRangeHeader
        : Array.isArray(rawRangeHeader)
          ? rawRangeHeader[0]
          : undefined;

    const range = parseSafeHttpRange(rawRange, totalSize);
    if ('invalid' in range) {
      res.setHeader('Content-Range', `bytes */${totalSize}`);
      res.status(416).end();
      return;
    }

    if (req.method === 'HEAD') {
      res.setHeader('Content-Type', session.mimeType);
      res.setHeader('Accept-Ranges', 'bytes');
      if (totalSize > 0) res.setHeader('Content-Length', totalSize);
      res.setHeader('Cache-Control', 'private, max-age=600');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.status(200).end();
      return;
    }

    const sendHeadersIfNeeded = (activeSession: typeof session) => {
      if (res.headersSent || clientDisconnected || res.writableEnded) return;
      const actualSize = activeSession.sizeBytes || totalSize;
      const clampedEnd = actualSize > 0 ? Math.min(range.end, actualSize - 1) : range.end;
      const responseStatus = actualSize > 0 ? range.status : 200;
      const expectedLength = actualSize > 0 ? Math.max(0, clampedEnd - range.start + 1) : 0;

      res.setHeader('Content-Type', activeSession.mimeType);
      res.setHeader('Content-Disposition', 'inline');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'private, max-age=600');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (expectedLength > 0) {
        res.setHeader('Content-Length', expectedLength);
      }
      if (responseStatus === 206 && actualSize > 0) {
        res.setHeader('Content-Range', `bytes ${range.start}-${clampedEnd}/${actualSize}`);
      }
      res.status(responseStatus);
      res.flushHeaders?.();
    };

    let wroteAny = false;
    const streamOnce = async (activeSession: typeof session) => {
      await streamProtonByteRange(
        activeSession,
        range.start,
        range.end,
        async (chunk) => {
          if (clientDisconnected || res.writableEnded) return;
          if (!wroteAny) {
            sendHeadersIfNeeded(activeSession);
            wroteAny = true;
          }
          await writeChunkWithBackpressure(res, chunk);
        },
        controller.signal
      );
    };

    try {
      await streamOnce(session);
    } catch (err) {
      if (wroteAny || clientDisconnected || controller.signal.aborted) throw err;
      invalidateProtonSession(verified.protonUrl);
      session = await resolveProtonShareSession(verified.protonUrl);
      await streamOnce(session);
    }

    if (!clientDisconnected && !res.writableEnded) {
      if (!res.headersSent) {
        sendHeadersIfNeeded(session);
      }
      res.end();
    }
  } catch (err) {
    if (clientDisconnected || res.headersSent || res.writableEnded || controller.signal.aborted) {
      if (!res.writableEnded) res.end();
      return;
    }
    res.status(502).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to stream video.',
    });
  }
}
