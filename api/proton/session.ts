import {
  encryptProtonStreamToken,
  normalizeAndValidateProtonShareUrl,
  resolveProtonShareSession,
} from '../../src/server/protonCore.ts';

interface VercelReq {
  method?: string;
  body?: { protonUrl?: unknown } | string;
}

interface VercelRes {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed.' });
    return;
  }

  let body: { protonUrl?: unknown } = {};
  if (typeof req.body === 'string') {
    try {
      body = JSON.parse(req.body) as { protonUrl?: unknown };
    } catch {
      res.status(400).json({ ok: false, error: 'Invalid JSON body.' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    body = req.body;
  }

  const rawUrl = typeof body.protonUrl === 'string' ? body.protonUrl.trim() : '';
  const validUrl = normalizeAndValidateProtonShareUrl(rawUrl);
  if (!validUrl) {
    res.status(400).json({ ok: false, reason: 'invalid_url', error: 'Invalid Proton Drive share link.' });
    return;
  }

  try {
    const session = await resolveProtonShareSession(validUrl);
    const token = encryptProtonStreamToken(validUrl);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      ok: true,
      mimeType: session.mimeType,
      sizeBytes: session.sizeBytes,
      streamUrl: `/api/proton/stream?t=${encodeURIComponent(token)}`,
    });
  } catch (err) {
    const code = (err as { code?: string })?.code;
    const message = err instanceof Error ? err.message : 'Unable to prepare Proton Drive stream.';
    res.setHeader('Cache-Control', 'no-store');
    res.status(code === 'password_required' ? 401 : 422).json({
      ok: false,
      reason: code === 'password_required' ? 'password_required' : 'upstream_error',
      error: message,
    });
  }
}
