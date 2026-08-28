import { makeToken } from './token.js';

const IMG_EXT = /\.(jpe?g|png|webp|gif|avif)(\?|$)/i;
const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|flac)(\?|$)/i;
const VIDEO_EXT = /\.(mp4|mov|webm|mkv|m3u8|3gp)(\?|$)/i;
const ARCHIVE_EXT = /\.(zip|rar|7z)(\?|$)/i;

// `path` is the dotted key chain leading to this value (e.g. "music_info.play"),
// so scrapers that nest audio under a "music"/"audio" object still classify
// correctly even though the leaf key itself is generic ("play", "url"...).
function guessType(path, url) {
  const p = path.toLowerCase();
  if (ARCHIVE_EXT.test(url)) return 'archive';
  if (AUDIO_EXT.test(url)) return 'audio';
  if (IMG_EXT.test(url)) return 'image';
  if (VIDEO_EXT.test(url)) return 'video';

  // extension was ambiguous/missing (common for CDN links with no file
  // extension in the path) — fall back to keyword matching on the key chain
  if (/music|audio|mp3|song|sound/.test(p)) return 'audio';
  if (/image|photo|picture|slide|gif/.test(p)) return 'image';
  if (/zip|rar|archive/.test(p)) return 'archive';
  if (/video|play|hdplay|wmplay|hd_?no_?watermark|no_?watermark|nowm|no_?wm|mp4|hd|sd|watermark|stream|origin|download|dl$|dl\./.test(p)) return 'video';

  // last resort: a bare "url"/"link" leaf with no other signal — assume it's
  // the primary downloadable file, since that's what this tool is for
  if (/^(url|link|src)$/.test(p.split('.').pop())) return 'video';
  return null;
}

function extFromUrl(url, fallback) {
  const m = url.split('?')[0].match(/\.([a-z0-9]{2,5})$/i);
  return (m ? m[1] : fallback).toLowerCase();
}

const EXT_BY_TYPE = { audio: 'mp3', image: 'jpg', video: 'mp4', archive: 'zip' };

// Keys that only ever hold preview/cover imagery, never the actual
// downloadable file — matched as a substring anywhere in the key chain so
// nested variants like "origin_cover" / "ai_dynamic_cover" are also caught.
const SKIP_PATTERN = /thumb|cover|avatar|icon|poster|preview_?image/i;

// Walks an arbitrary upstream JSON object and pulls out every string that
// looks like a downloadable file URL, tagging a best-guess type from the
// surrounding key chain / file extension. Upstream "rahmad.cloud"-style APIs
// don't share one fixed schema across endpoints (TikTok-style scrapers use
// `play`/`wmplay`/`hdplay`/`music`, others use `video_url`/`audio_url`), so
// this stays permissive on purpose rather than hard-coding field names.
function walk(node, path, out, seen) {
  if (node == null) return;
  if (typeof node === 'string') {
    if (!/^https?:\/\//i.test(node)) return;
    if (SKIP_PATTERN.test(path)) return;
    if (seen.has(node)) return;
    const type = guessType(path, node);
    if (!type) return;
    seen.add(node);
    const leafKey = path.split('.').pop();
    out.push({ url: node, quality: leafKey, type, extension: extFromUrl(node, EXT_BY_TYPE[type]) });
    return;
  }
  if (Array.isArray(node)) {
    node.forEach((item, i) => walk(item, path, out, seen));
    return;
  }

  if (typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) walk(v, path ? `${path}.${k}` : k, out, seen);
  }
}

function findThumbnail(node) {
  if (node == null || typeof node !== 'object') return undefined;
  for (const [k, v] of Object.entries(node)) {
    if (typeof v === 'string' && /^https?:\/\//i.test(v) && SKIP_PATTERN.test(k)) return v;
    if (v && typeof v === 'object') {
      const found = findThumbnail(v);
      if (found) return found;
    }
  }
  return undefined;
}

function firstString(node, keys) {
  if (node == null || typeof node !== 'object') return undefined;
  for (const k of keys) {
    if (typeof node[k] === 'string' && node[k]) return node[k];
  }
  for (const v of Object.values(node)) {
    if (v && typeof v === 'object') {
      const found = firstString(v, keys);
      if (found) return found;
    }
  }
  return undefined;
}

// Turns a raw upstream response into the frontend's `SocialResult` shape,
// proxying every media URL through /dl/:token so the address the user sees
// (and clicks "download" on) stays on our own domain.
export function toSocialResult(raw) {
  const data = raw && typeof raw === 'object' ? raw.result || raw.data || raw : {};
  const rawMedias = [];
  walk(data, '', rawMedias, new Set());

  const medias = rawMedias.map((m) => ({
    url: `/dl/${makeToken(m.url)}`,
    extension: m.extension,
    quality: m.quality,
    type: m.type,
    size: null,
  }));

  return {
    title: firstString(data, ['title', 'desc', 'caption', 'text']),
    thumbnail: findThumbnail(data),
    statistics: data.statistics || {
      play_count: firstNumber(data, ['play_count', 'views', 'view_count']),
      digg_count: firstNumber(data, ['digg_count', 'like_count', 'likes']),
      comment_count: firstNumber(data, ['comment_count', 'comments']),
      share_count: firstNumber(data, ['share_count', 'shares']),
    },
    medias,
  };
}

function firstNumber(node, keys) {
  if (node == null || typeof node !== 'object') return undefined;
  for (const k of keys) {
    if (typeof node[k] === 'number') return node[k];
  }
  return undefined;
}

// Turns a raw Terabox-style listing into the frontend's `ManifestResult`
// shape (folders + files, each file proxied through /dl/:token).
export function toManifestResult(raw) {
  const data = raw && typeof raw === 'object' ? raw.result || raw.data || raw : {};
  const list = data.list || data.files || data.items || (Array.isArray(data) ? data : []);

  const files = (Array.isArray(list) ? list : []).map((item) => {
    const isFolder = Boolean(item.isdir === '1' || item.is_dir || item.isFolder || item.type === 'folder');
    const name = item.filename || item.name || item.server_filename || 'file';
    const rawUrl = item.dlink || item.download_url || item.url || item.link || null;
    const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
    return {
      name,
      size: item.size ? String(item.size) : null,
      is_folder: isFolder,
      extension: ext,
      icon: isFolder ? '📁' : '📄',
      type: isFolder ? 'folder' : ext || 'file',
      url: !isFolder && rawUrl ? `/dl/${makeToken(rawUrl, name)}` : null,
    };
  });

  return {
    total_file: files.filter((f) => !f.is_folder).length,
    total_folder: files.filter((f) => f.is_folder).length,
    files,
  };
}
