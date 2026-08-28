import axios from 'axios';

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

export function sanitizeUrl(raw = '') {
  let url = String(raw)
    .trim()
    .replace(/[\u200B-\u200D\uFEFF\u2060]/g, '');
  if (!url) return url;
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  return url;
}

const SHORT_LINK_HOSTS = /^(vt|vm)\.tiktok\.com|fb\.watch|pin\.it|t\.co|bit\.ly|tinyurl\.com|s\.capcut\.com|v\.douyin\.com|on\.soundcloud\.com|instagr\.am$/i;

export async function resolveRedirect(url) {
  try {
    const { hostname } = new URL(url);
    if (!SHORT_LINK_HOSTS.test(hostname)) return url;
    const res = await axios.get(url, {
      timeout: 5000,
      maxRedirects: 5,
      validateStatus: () => true,
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    const finalUrl = res.request?.res?.responseUrl || res.request?.responseURL;
    return finalUrl || url;
  } catch {
    return url;
  }
}

const VERIFY_TIMEOUT = 6000;

export async function verifyMediaUrl(url, extraHeaders = {}) {
  const headers = { 'User-Agent': 'Mozilla/5.0', ...extraHeaders };

  try {
    const res = await axios.head(url, {
      timeout: VERIFY_TIMEOUT,
      maxRedirects: 5,
      validateStatus: () => true,
      headers,
    });
    if (res.status < 400 && !isNonFileResponse(res.headers['content-type'] || '')) return true;
  } catch {

  }

  try {
    const res = await axios.get(url, {
      timeout: VERIFY_TIMEOUT,
      maxRedirects: 5,
      validateStatus: () => true,
      responseType: 'arraybuffer',
      headers: { ...headers, Range: 'bytes=0-2048' },
    });
    return res.status < 400 && !isNonFileResponse(res.headers['content-type'] || '');
  } catch {
    return false;
  }
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const RETRY_DELAY = 2500;

export async function verifyMediaUrlPatient(url, extraHeaders = {}) {
  if (await verifyMediaUrl(url, extraHeaders)) return true;
  await sleep(RETRY_DELAY);
  return verifyMediaUrl(url, extraHeaders);
}
