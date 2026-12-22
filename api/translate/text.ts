import { translateTextLines } from '../../src/server/translateCore.ts';

interface VercelReq {
  method?: string;
  body?: { lines?: unknown; sourceLang?: unknown; targetLang?: unknown } | string;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed.' });
    return;
  }

  let body: { lines?: unknown; sourceLang?: unknown; targetLang?: unknown } = {};
  if (typeof req.body === 'string') {
    try {
      body = JSON.parse(req.body) as typeof body;
    } catch {
      res.status(400).json({ ok: false, error: 'Invalid JSON body.' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    body = req.body;
  }

  const lines = Array.isArray(body.lines)
    ? body.lines.map((x) => (typeof x === 'string' ? x : '')).slice(0, 25)
    : [];
  if (!lines.length) {
    res.status(400).json({ ok: false, error: 'No lines provided.' });
    return;
  }

  try {
    const result = await translateTextLines(
      lines,
      typeof body.sourceLang === 'string' ? body.sourceLang : 'auto',
      typeof body.targetLang === 'string' ? body.targetLang : 'km'
    );
    res.status(200).json({ ok: true, ...result });
  } catch (err) {
    res.status(502).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Translation failed.',
    });
  }
}
