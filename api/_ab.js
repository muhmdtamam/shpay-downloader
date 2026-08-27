import * as ab from 'ab-downloader';

// ---------------------------------------------------------------
// Wraps the `ab-downloader` npm package (AbroCodes) and normalizes every
// platform's output to the same shape used everywhere else in this codebase:
//
//   { status: true, author, result: { title, thumbnail, statistics, medias } }
//
// or `null` if nothing usable came back. Callers in downloader.js never need
// to know a result came from ab-downloader instead of a raw API provider.
//
// Priority rule (per downloader.js): ab-downloader is tried FIRST for every
// platform. Only when it throws, times out, or returns nothing usable does
// downloader.js fall back to the direct-API providers in _providers.js.
// Spotify has no direct-API provider anywhere in this project, so it is
// ab-downloader only — there's nothing to fall back to.
//
// This package is also the fix for YouTube MP3: there's currently no
// standalone yt-mp3 API left to call, so ab-downloader's own youtube()
// (which ships an audio track alongside video) is what actually produces a
// working MP3 link again.
// ---------------------------------------------------------------

const AB_TIMEOUT = 9000;

function withTimeout(promise, ms) {
  return Promise.race([
    Promise.resolve(promise),
    new Promise((_, reject) => setTimeout(() => reject(new Error('ab-downloader timeout')), ms)),
  ]);
}

// ab-downloader's success shapes aren't uniform across platforms (some
// return one object, some an array; field names vary: video/audio arrays,
// a flat `url`, `download`, `download_url`, etc). This pulls out whatever's
// usable instead of hard-coding one shape per platform, so a shape we
// haven't seen yet still has a chance of working instead of hard-failing.
function pickMedias(raw) {
  const medias = [];
  const items = Array.isArray(raw) ? raw : [raw];

  const GROUP_FIELDS = [
    ['video', 'video'],
    ['videos', 'video'],
    ['audio', 'audio'],
    ['audios', 'audio'],
    ['image', 'image'],
    ['images', 'image'],
  ];

  for (const item of items) {
    if (!item || typeof item !== 'object') continue;

    for (const [field, type] of GROUP_FIELDS) {
      const group = item[field];
      if (Array.isArray(group)) {
        group.forEach((g) => {
          const u = typeof g === 'string' ? g : g && (g.url || g.download_url || g.link || g.download);
          if (!u) return;
          medias.push({
            url: u,
            extension: (g && (g.ext || g.extension)) || (type === 'audio' ? 'mp3' : type === 'image' ? 'jpg' : 'mp4'),
            quality: (g && (g.quality || g.resolution)) || '',
            type,
          });
        });
      } else if (group && typeof group === 'object') {
        const u = group.url || group.download_url || group.link || group.download;
        if (u) {
          medias.push({
            url: u,
            extension: group.ext || group.extension || (type === 'audio' ? 'mp3' : 'mp4'),
            quality: group.quality || group.resolution || '',
            type,
          });
        }
      } else if (typeof group === 'string') {
        medias.push({ url: group, extension: type === 'audio' ? 'mp3' : type === 'image' ? 'jpg' : 'mp4', quality: '', type });
      }
    }

    // Flat single-item shapes (igdl array entries, twitter, mediafire,
    // capcut, gdrive, pinterest, threads, aio, ...).
    const directUrl = item.url || item.download_url || item.link || item.download;
    if (directUrl && typeof directUrl === 'string') {
      const looksAudio = /\.(mp3|m4a|aac|wav|ogg|opus)(\?|$)/i.test(directUrl) || item.type === 'audio';
      const looksImage = /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(directUrl) || item.type === 'image';
      medias.push({
        url: directUrl,
        extension: item.ext || item.extension || (looksAudio ? 'mp3' : looksImage ? 'jpg' : 'mp4'),
        quality: item.resolution || item.quality || '',
        type: looksAudio ? 'audio' : looksImage ? 'image' : 'video',
      });
    }
  }

  return medias;
}

async function run(fn, url, sourceLabel) {
  if (typeof fn !== 'function') return null;
  try {
    const raw = await withTimeout(fn(url), AB_TIMEOUT);
    if (!raw) return null;

    const medias = pickMedias(raw);
    if (medias.length === 0) return null;

    const meta = Array.isArray(raw) ? raw[0] : raw;
    return {
      status: true,
      author: sourceLabel,
      result: {
        title: (meta && (meta.title || meta.title_audio)) || '',
        thumbnail: (meta && (meta.thumbnail || meta.thumb)) || '',
        statistics: {},
        medias,
      },
    };
  } catch {
    return null;
  }
}

export const igdl = (url) => run(ab.igdl, url, 'ab-downloader');
export const ttdl = (url) => run(ab.ttdl || ab.tiktok, url, 'ab-downloader');
export const fbdown = (url) => run(ab.fbdown, url, 'ab-downloader');
export const youtube = (url) => run(ab.youtube, url, 'ab-downloader');
export const twitter = (url) => run(ab.twitter, url, 'ab-downloader');
export const mediafire = (url) => run(ab.mediafire, url, 'ab-downloader');
export const capcut = (url) => run(ab.capcut, url, 'ab-downloader');
export const gdrive = (url) => run(ab.gdrive, url, 'ab-downloader');
export const pinterest = (url) => run(ab.pinterest, url, 'ab-downloader');
export const threads = (url) => run(ab.threads, url, 'ab-downloader');
export const aio = (url) => run(ab.aio, url, 'ab-downloader');

// Spotify: no direct-API provider exists anywhere else in this project, so
// this is the only source — kept separate from the generic list above so
// downloader.js can call it directly instead of pretending a fallback exists.
export async function spotify(url) {
  if (typeof ab.spotify !== 'function') return null;
  try {
    const raw = await withTimeout(ab.spotify(url), AB_TIMEOUT);
    if (!raw) return null;
    const meta = Array.isArray(raw) ? raw[0] : raw;
    const audioUrl = meta && (meta.download || meta.url || meta.download_url);
    if (!audioUrl) return null;
    return {
      status: true,
      author: 'ab-downloader',
      result: {
        title: meta.title || meta.name || '',
        thumbnail: meta.image || meta.thumbnail || '',
        statistics: {},
        medias: [{ url: audioUrl, extension: 'mp3', quality: '', type: 'audio' }],
      },
    };
  } catch {
    return null;
  }
}
