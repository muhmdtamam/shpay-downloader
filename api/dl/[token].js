import axios from 'axios';
import { readToken } from '../_lib/token.js';

export default async function handler(req, res) {
  const { token } = req.query;
  const decoded = readToken(Array.isArray(token) ? token[0] : token);
  if (!decoded) {
    res.status(400).send('Invalid or expired link.');
    return;
  }

  try {
    const upstream = await axios.get(decoded.url, {
      responseType: 'stream',
      timeout: 25000,
      maxRedirects: 5,
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });

    const filename = decoded.filename || guessFilename(decoded.url);
    res.setHeader('Content-Type', upstream.headers['content-type'] || 'application/octet-stream');
    if (upstream.headers['content-length']) {
      res.setHeader('Content-Length', upstream.headers['content-length']);
    }
    res.setHeader('Content-Disposition', `attachment; filename="${filename.replace(/"/g, '')}"`);
    res.setHeader('Cache-Control', 'no-store');

    upstream.data.pipe(res);
    upstream.data.on('error', () => res.destroy());
  } catch {
    res.status(502).send('Failed to fetch the file from the source.');
  }
}

function guessFilename(url) {
  try {
    const path = new URL(url).pathname;
    const last = path.split('/').filter(Boolean).pop();
    return last || 'download';
  } catch {
    return 'download';
  }
}
