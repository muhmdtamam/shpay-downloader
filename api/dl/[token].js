// Edge Function: streams the file straight through without buffering, so
// large files (long videos, big archives, etc.) aren't cut off the way they
// would be on a regular Node/Serverless Function (~4.5MB body limit).
export const config = { runtime: 'edge' };

// Duplicated here (not imported) because this file runs on the Edge runtime,
// which can't share the Node-only api/_lib.js module.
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

// Content-Types that mean "this isn't the file, it's an error page/API
// payload" — the actual cause of a video download that opens as HTML/JSON
// text instead of playing. Anything in this set fails the request instead
// of being streamed and mislabeled as a real file.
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
    // googlevideo.com (YouTube's CDN) sometimes rejects a fetch that's
    // missing a matching Referer/Origin — add those only for that host so
    // other platforms' CDNs (which can be picky about an unexpected
    // Referer) aren't affected.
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

    // The upstream "download" URL sometimes actually points at an error
    // page or a JSON error body rather than the file. Streaming that
    // through would hand the user a "video.mp4" that's actually a page of
    // HTML text — refuse instead, so failures are visible as failures.
    if (NON_FILE_TYPES.includes(bareType)) {
      return new Response('Sumber tidak mengembalikan file yang valid. Coba proses ulang link-nya.', {
        status: 502,
      });
    }

    // Trust the real Content-Type for the extension when we recognize it;
    // it reflects the actual bytes, unlike the extension reported by the
    // upstream API (which can be stale or generic). Only fall back to the
    // token's extension when the type is unrecognized/binary.
    const ext = MIME_TO_EXT[bareType] || expectedExt || 'bin';
    const filename = `shpayxz-${type || 'file'}-${Date.now()}.${ext}`;

    const headers = new Headers();
    headers.set('Content-Disposition', `attachment; filename="${filename}"`);
    headers.set('Content-Type', contentType);
    const len = upstream.headers.get('content-length');
    if (len) headers.set('Content-Length', len);

    // Streamed straight through — never buffered in memory.
    return new Response(upstream.body, { status: 200, headers });
  } catch (err) {
    return new Response('Gagal ambil file: ' + err.message, { status: 500 });
  }
}
