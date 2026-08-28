import { makeToken } from './token.js';

const IMG_EXT = /\.(jpe?g|png|webp|gif|avif)(\?|$)/i;
const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|flac)(\?|$)/i;
const VIDEO_EXT = /\.(mp4|mov|webm|mkv|m3u8|3gp)(\?|$)/i;
const ARCHIVE_EXT = /\.(zip|rar|7z)(\?|$)/i;

function guessType(path, url) {
  const p = path.toLowerCase();
  if (ARCHIVE_EXT.test(url)) return 'archive';
  if (AUDIO_EXT.test(url)) return 'audio';
  if (IMG_EXT.test(url)) return 'image';
  if (VIDEO_EXT.test(url)) return 'video';

  if (/music|audio|mp3|song|sound/.test(p)) return 'audio';
  if (/image|photo|picture|slide|gif/.test(p)) return 'image';
  if (/zip|rar|archive/.test(p)) return 'archive';
  if (/video|play|hdplay|wmplay|hd_?no_?watermark|no_?watermark|nowm|no_?wm|mp4|hd|sd|watermark|stream|origin|download|dl$|dl\./.test(p)) return 'video';

  if (/^(url|link|src)$/.test(p.split('.').pop())) return 'video';
  return null;
}

function extFromUrl(url, fallback) {
  const m = url.split('?')[0].match(/\.([a-z0-9]{2,5})$/i);
  return (m ? m[1] : fallback).toLowerCase();
}

const EXT_BY_TYPE = { audio: 'mp3', image: 'jpg', video: 'mp4', archive: 'zip' };

const SKIP_PATTERN = /thumb|cover|avatar|icon|poster|preview_?image/i;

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

function fmtBytes(n) {
  if (typeof n !== 'number' || !n) return null;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${n} B`;
}

export function toTikTokResult(raw) {
  const r = (raw && raw.result) || {};
  const medias = [];

  if (r.type === 'image') {
    const photos = Array.isArray(r.data) ? r.data : r.data ? [r.data] : [];
    photos.forEach((url, i) => {
      if (typeof url !== 'string') return;
      medias.push({
        url: `/dl/${makeToken(url, `foto-${i + 1}.jpg`)}`,
        extension: 'jpg',
        quality: `Foto ${i + 1}`,
        type: 'image',
        size: null,
      });
    });
  } else {
    const alt = r.alternatives || {};
    const hd = alt.hd || (typeof r.data === 'string' ? r.data : undefined);
    const sd = alt.sd;
    const wm = alt.wm;
    if (hd) {
      medias.push({ url: `/dl/${makeToken(hd, 'video-hd.mp4')}`, extension: 'mp4', quality: 'hd_no_watermark', type: 'video', size: fmtBytes(r.size?.nowm_hd) });
    }
    if (sd && sd !== hd) {
      medias.push({ url: `/dl/${makeToken(sd, 'video-sd.mp4')}`, extension: 'mp4', quality: 'no_watermark', type: 'video', size: fmtBytes(r.size?.nowm) });
    }
    if (wm && wm !== hd && wm !== sd) {
      medias.push({ url: `/dl/${makeToken(wm, 'video-watermark.mp4')}`, extension: 'mp4', quality: 'watermark', type: 'video', size: fmtBytes(r.size?.wm) });
    }
  }

  if (r.music_info && typeof r.music_info.url === 'string') {
    medias.push({
      url: `/dl/${makeToken(r.music_info.url, 'sound.mp3')}`,
      extension: 'mp3',
      quality: r.music_info.title || 'audio',
      type: 'audio',
      size: null,
    });
  }

  return {
    title: r.title,
    thumbnail: r.cover,
    statistics: r.stats
      ? {
          play_count: r.stats.views,
          digg_count: r.stats.likes,
          comment_count: r.stats.comment,
          share_count: r.stats.share,
        }
      : undefined,
    medias,
  };
}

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
