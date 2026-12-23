import {
  decryptProtonStreamToken,
  invalidateProtonSession,
  parseSafeHttpRange,
  readProtonByteRange,
  resolveProtonShareSession,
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
  end: (data?: Buffer | Uint8Array | string) => void;
  on?: (event: string, listener: () => void) => void;
  writableEnded?: boolean;
  headersSent?: boolean;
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

    let bytes: Uint8Array;
    try {
      bytes = await readProtonByteRange(session, range.start, range.end, controller.signal);
    } catch {
      invalidateProtonSession(verified.protonUrl);
      session = await resolveProtonShareSession(verified.protonUrl);
      bytes = await readProtonByteRange(session, range.start, range.end, controller.signal);
    }

    if (clientDisconnected || res.headersSent || res.writableEnded) return;

    const actualEnd = range.start + Math.max(0, bytes.byteLength - 1);
    const actualSize = session.sizeBytes || totalSize;
    const responseStatus = actualSize > 0 && bytes.byteLength > 0 ? range.status : 200;

    res.setHeader('Content-Type', session.mimeType);
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'private, max-age=600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Length', bytes.byteLength);
    if (responseStatus === 206 && actualSize > 0 && bytes.byteLength > 0) {
      res.setHeader('Content-Range', `bytes ${range.start}-${actualEnd}/${actualSize}`);
    }

    res.status(responseStatus).end(Buffer.from(bytes));
  } catch (err) {
    if (clientDisconnected || res.headersSent || res.writableEnded || controller.signal.aborted) return;
    res.status(502).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to stream video.',
    });
  }
}
