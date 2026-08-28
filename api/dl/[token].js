// Edge Function: streams the file straight through without buffering, so
// large files (long videos, big archives, etc.) aren't cut off the way they
// would be on a regular Node/Serverless Function (~4.5MB body limit).
//
// Pinned to the same region as api/downloader.js (see vercel.json) so the
// IP that verifies a media link at "Proses" time and the IP that actually
// streams it at click time are in the same network range. TikTok's CDN in
// particular is known to block/rate-limit cloud IP ranges more aggressively
// than most, so without this a link can check out fine from one Vercel PoP
// and get rejected moments later from a different one.
export const config = { runtime: 'edge', regions: ['sin1'] };

// Duplicated here (not imported) because this file runs on the Edge runtime,
// which can't share the Node-only api/_lib.js module.
const MIME_TO_EXT = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/x-matroska': 'mkv',
  'video/3gpp': '3gp',
  'video/x-flv': 'flv',
  'video/x-m4v': 'm4v',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/opus': 'opus',
  'audio/flac': 'flac',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/bmp': 'bmp',
  'image/heic': 'heic',
  'image/svg+xml': 'svg',
  'application/pdf': 'pdf',
  'application/zip': 'zip',
  'application/x-rar-compressed': 'rar',
  'application/vnd.rar': 'rar',
  'application/x-7z-compressed': '7z',
  'application/gzip': 'gz',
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

  // Error responses below also get a real filename via Content-Disposition
  // instead of falling back to whatever the browser derives from the URL
  // (which is how a failed request ends up saved on-device as the raw
  // base64 token with a stray ".txt" extension guessed from the
  // text/plain error body).
  function errorResponse(message, status) {
    const headers = new Headers({
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'inline; filename="gagal-download.txt"',
    });
    return new Response(message, { status, headers });
  }

  if (!cleaned) {
    return errorResponse('Link tidak valid', 400);
  }

  let payload;
  try {
    payload = JSON.parse(base64UrlDecode(cleaned));
  } catch {
    return errorResponse('Token tidak valid', 400);
  }

  const { u: src, e: expectedExt, t: type } = payload;
  if (!src) {
    return errorResponse('Link tidak valid', 400);
  }

  try {
    // Some CDNs reject a fetch that doesn't look like it came from the
    // platform's own site; others reject one that carries an unexpected
    // Referer just as readily. Rather than guess and commit, try the plain
    // request first and only retry with the platform-specific header if
    // that fails — so a wrong guess about what a given CDN wants can never
    // make a working link fail.
    const hostname = new URL(src).hostname;
    const isYoutubeCdn = /(^|\.)googlevideo\.com$/i.test(hostname);
    const isTiktokCdn = /tiktok|ibyteimg|musical|muscdn|byteoversea/i.test(hostname);

    const headerVariants = [{ 'User-Agent': 'Mozilla/5.0' }];
    if (isYoutubeCdn) {
      headerVariants.push({
        'User-Agent': 'Mozilla/5.0',
        Referer: 'https://www.youtube.com/',
        Origin: 'https://www.youtube.com',
      });
    } else if (isTiktokCdn) {
      headerVariants.push({ 'User-Agent': 'Mozilla/5.0', Referer: 'https://www.tiktok.com/' });
    }

    let upstream = null;
    for (const upstreamHeaders of headerVariants) {
      try {
        const attempt = await fetch(src, { headers: upstreamHeaders });
        if (attempt.ok && attempt.body) {
          upstream = attempt;
          break;
        }
      } catch {
        // try the next header variant, if any
      }
    }

    if (!upstream) {
      return errorResponse('Gagal ambil file dari sumber (link mungkin sudah kedaluwarsa).', 502);
    }

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    const bareType = contentType.split(';')[0].trim().toLowerCase();

    // The upstream "download" URL sometimes actually points at an error
    // page or a JSON error body rather than the file. Streaming that
    // through would hand the user a "video.mp4" that's actually a page of
    // HTML text — refuse instead, so failures are visible as failures.
    if (NON_FILE_TYPES.includes(bareType)) {
      return errorResponse('Sumber tidak mengembalikan file yang valid. Coba proses ulang link-nya.', 502);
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
    return errorResponse('Gagal ambil file: ' + err.message, 500);
  }
}
