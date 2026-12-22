import { fetchFreeTtsAudio } from '../../src/server/translateCore.ts';

interface VercelReq {
  method?: string;
  query?: { text?: string | string[]; lang?: string | string[] };
}

interface VercelRes {
  status: (code: number) => VercelRes;
  setHeader: (name: string, value: string) => void;
  send: (body: unknown) => void;
  json: (data: unknown) => void;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'Method not allowed.' });
    return;
  }

  const rawText = Array.isArray(req.query?.text) ? req.query?.text[0] : req.query?.text;
  const rawLang = Array.isArray(req.query?.lang) ? req.query?.lang[0] : req.query?.lang;
  const text = typeof rawText === 'string' ? rawText.trim() : '';
  if (!text) {
    res.status(400).json({ ok: false, error: 'Missing text parameter.' });
    return;
  }

  try {
    const audio = await fetchFreeTtsAudio(text, typeof rawLang === 'string' ? rawLang : 'km');
    res.status(200);
    res.setHeader('Content-Type', audio.contentType.startsWith('audio/') ? audio.contentType : 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(audio.buffer);
  } catch (err) {
    res.status(502).json({
      ok: false,
      error: err instanceof Error ? err.message : 'TTS audio failed.',
    });
  }
}
