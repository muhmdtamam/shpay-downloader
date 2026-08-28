import axios from 'axios';

// ---------------------------------------------------------------
// Shared helpers used by both api/downloader.js and api/dl/[token].js
// ---------------------------------------------------------------

// Per-request timeout for each upstream provider call. Kept short so a dead
// provider is abandoned quickly instead of stalling the whole response.
export const PROVIDER_TIMEOUT = 9000;

export function extFromName(name = '') {
  const clean = name.split('?')[0].split('#')[0];
  const parts = clean.split('.');
  return parts.length > 1 ? parts.pop().toLowerCase() : 'bin';
}

export function extFromUrl(url = '') {
  try {
    return extFromName(new URL(url).pathname);
  } catch {
    return 'bin';
  }
}

export function iconFor(ext) {
  const video = ['mp4', 'mkv', 'mov', 'avi', 'webm', '3gp', 'flv', 'm4v'];
  const audio = ['mp3', 'wav', 'm4a', 'flac', 'ogg', 'aac', 'opus'];
  const image = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'heic'];
  const archive = ['zip', 'rar', '7z', 'tar', 'gz', 'iso'];
  const doc = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv'];
  const code = ['js', 'json', 'html', 'css', 'py', 'java', 'apk', 'exe'];

  if (video.includes(ext)) return { icon: '🎬', type: 'video' };
  if (audio.includes(ext)) return { icon: '🎵', type: 'audio' };
  if (image.includes(ext)) return { icon: '🖼️', type: 'image' };
  if (archive.includes(ext)) return { icon: '🗜️', type: 'archive' };
  if (doc.includes(ext)) return { icon: '📄', type: 'document' };
  if (code.includes(ext)) return { icon: '📦', type: 'app_code' };
  return { icon: '📁', type: 'file' };
}

export function formatBytes(bytes) {
  if (!bytes || isNaN(bytes)) return null;
  const units = ['B', 'KB', 'MB', 'GB'];
  let n = bytes;
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(n < 10 && i > 0 ? 1 : 0)} ${units[i]}`;
}

// Maps an upstream Content-Type to the extension that actually matches the
// bytes being served. The provider APIs sometimes report a wrong/generic
// extension (e.g. "bin" or a stale "mp4" for what's actually an .m4a) which
// is what causes downloads to land as garbled or mislabeled files on the
// client. Trusting the real Content-Type instead fixes that at the source.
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

// Content-Types that mean "this is not the file, it's an error/API payload
// pretending to be one" — the classic cause of a "video" download that opens
// as a page of HTML or a JSON error blob. Anything in this set is treated as
// an upstream failure rather than streamed to the client.
const NON_FILE_TYPES = ['text/html', 'application/json', 'text/plain', 'text/xml', 'application/xml'];

export function isNonFileResponse(contentType = '') {
  const bare = contentType.split(';')[0].trim().toLowerCase();
  return NON_FILE_TYPES.includes(bare);
}

export function extFromMime(contentType = '', fallbackExt = 'bin') {
  const bare = contentType.split(';')[0].trim().toLowerCase();
  return MIME_TO_EXT[bare] || fallbackExt;
}

export function makeToken(host, src, ext, type) {
  const payload = Buffer.from(JSON.stringify({ u: src, e: ext, t: type })).toString('base64url');
  return `${host}/dl/${payload}.${ext}`;
}

/**
 * Runs every provider call in `entries` concurrently and resolves as soon as
 * the first one returns a truthy value — instead of trying providers one by
 * one and waiting out each timeout in sequence. If a provider throws or
 * returns null/undefined it's silently discarded, and only if *every*
 * candidate fails does this resolve to null. This is what lets the API
 * "switch to a backup source" in roughly one provider's worth of latency
 * instead of N of them added together.
 *
 * `entries` is an array of zero-arg functions returning a Promise.
 */
export function firstSuccess(entries) {
  return new Promise((resolve) => {
    if (entries.length === 0) return resolve(null);
    let remaining = entries.length;
    let settled = false;

    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    entries.forEach((fn) => {
      Promise.resolve()
        .then(fn)
        .then((value) => {
          if (value) return done(value);
          remaining -= 1;
          if (remaining === 0) done(null);
        })
        .catch(() => {
          remaining -= 1;
          if (remaining === 0) done(null);
        });
    });
  });
}

export function httpGet(url, params) {
  return axios.get(url, { params, timeout: PROVIDER_TIMEOUT, headers: { 'User-Agent': 'Mozilla/5.0' } });
}

// ---------------------------------------------------------------
// Checks a media URL actually streams before it's ever handed to the user.
// This is specifically what was silently turning YouTube MP3 downloads into
// a failed .txt file: the provider APIs happily return a link, but YouTube's
// own CDN (googlevideo.com) often 403s that same link when a *different*
// server (our edge function) fetches it a moment later. Catching that here
// means downloader.js can just try the next source instead of shipping a
// dead link to the browser.
// ---------------------------------------------------------------
const VERIFY_TIMEOUT = 6000;

export async function verifyMediaUrl(url, extraHeaders = {}) {
  const hasExtra = Object.keys(extraHeaders).length > 0;
  // Try the plain request first, then — only if that fails — retry with the
  // platform-specific headers (e.g. a Referer). Order matters: some CDNs
  // reject a request that carries an unexpected Referer just as readily as
  // one that's missing a required one, so guessing wrong in either
  // direction can turn a working link into a false "dead" result. Trying
  // both means neither guess can make things worse than checking with no
  // extra headers at all.
  const variants = hasExtra ? [{}, extraHeaders] : [{}];

  for (const extra of variants) {
    const headers = { 'User-Agent': 'Mozilla/5.0', ...extra };

    try {
      const res = await axios.head(url, {
        timeout: VERIFY_TIMEOUT,
        maxRedirects: 5,
        validateStatus: () => true,
        headers,
      });
      if (res.status < 400 && !isNonFileResponse(res.headers['content-type'] || '')) return true;
    } catch {
      // fall through to the ranged-GET retry below
    }

    // Some CDNs (notably googlevideo) reject HEAD outright but accept a
    // ranged GET — retry once with a tiny range before giving up entirely.
    try {
      const res = await axios.get(url, {
        timeout: VERIFY_TIMEOUT,
        maxRedirects: 5,
        validateStatus: () => true,
        responseType: 'arraybuffer',
        headers: { ...headers, Range: 'bytes=0-2048' },
      });
      if (res.status < 400 && !isNonFileResponse(res.headers['content-type'] || '')) return true;
    } catch {
      // try the next header variant, if any
    }
  }

  return false;
}

// ---------------------------------------------------------------
// Checks a whole batch of media entries (video/audio/image/whatever) in
// parallel and returns only the ones that actually stream. This is what
// stops a provider's dead/expired link — TikTok slideshow images and MP3
// tracks included, not just YouTube — from ever being wrapped into a token
// and handed to the client, where it would only surface as a failed
// download once the browser actually tries to fetch it.
// ---------------------------------------------------------------
export async function verifyMedias(medias, extraHeaders = {}) {
  if (!Array.isArray(medias) || medias.length === 0) return [];
  const checks = await Promise.all(
    medias.map(async (m) => ({ m, ok: m && m.url && (await verifyMediaUrl(m.url, extraHeaders)) }))
  );
  return checks.filter((c) => c.ok).map((c) => c.m);
}
