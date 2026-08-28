export const config = { runtime: 'edge' };

const MIME_TO_EXT = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/x-matroska': 'mkv',
  'video/3gpp': '3gp',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/opus': 'opus',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
  'application/zip': 'zip',
  'application/x-rar-compressed': 'rar',
  'application/vnd.rar': 'rar',
};

const NON_FILE_TYPES = ['text/html', 'application/json', 'text/plain', 'text/xml', 'application/xml'];

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const pad = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4));
  return atob(padded + pad);
}

export default async function handler(req) {
  const url = new URL(req.url);
  const parts = url.pathname.split('/').filter(Boolean);
  const raw = parts[parts.length - 1] || '';
  const cleaned = raw.replace(/\.[a-zA-Z0-9]+$/, '');

  if (!cleaned) {
    return new Response('Link tidak valid', { status: 400 });
  }

  let payload;
  try {
    payload = JSON.parse(base64UrlDecode(cleaned));
  } catch {
    return new Response('Token tidak valid', { status: 400 });
  }

  const { u: src, e: expectedExt, t: type } = payload;
  if (!src) {
    return new Response('Link tidak valid', { status: 400 });
  }

  try {

    const isYoutubeCdn = /(^|\.)googlevideo\.com$/i.test(new URL(src).hostname);
    const upstreamHeaders = { 'User-Agent': 'Mozilla/5.0' };
    if (isYoutubeCdn) {
      upstreamHeaders.Referer = 'https://www.youtube.com/';
      upstreamHeaders.Origin = 'https://www.youtube.com';
    }

    const upstream = await fetch(src, { headers: upstreamHeaders });

    if (!upstream.ok || !upstream.body) {
      return new Response('Gagal ambil file dari sumber (link mungkin sudah kedaluwarsa).', { status: 502 });
    }

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    const bareType = contentType.split(';')[0].trim().toLowerCase();

    if (NON_FILE_TYPES.includes(bareType)) {
      return new Response('Sumber tidak mengembalikan file yang valid. Coba proses ulang link-nya.', {
        status: 502,
      });
    }

    const ext = MIME_TO_EXT[bareType] || expectedExt || 'bin';
    const filename = `shpayxz-${type || 'file'}-${Date.now()}.${ext}`;

    const headers = new Headers();
    headers.set('Content-Disposition', `attachment; filename="${filename}"`);
    headers.set('Content-Type', contentType);
    const len = upstream.headers.get('content-length');
    if (len) headers.set('Content-Length', len);

    return new Response(upstream.body, { status: 200, headers });
  } catch (err) {
    return new Response('Gagal ambil file: ' + err.message, { status: 500 });
  }
}
