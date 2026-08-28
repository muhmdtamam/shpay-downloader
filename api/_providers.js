import { httpGet, extFromUrl } from './_lib.js';
import { savefrom as savefromScrape } from '@bochilteam/scraper-savefrom';

// Each provider below does exactly one thing: call one upstream source and
// return either a normalized `{ status: true, author, result: { title,
// thumbnail, statistics, medias } }` object, or null if it couldn't produce
// a usable result. Providers never throw past their own boundary — callers
// in downloader.js only ever see a value or null.

export async function nexray(path, url) {
  try {
    const { data } = await httpGet(`https://api.nexray.eu.cc/downloader/${path}`, { url });
    return data && data.status ? data : null;
  } catch {
    return null;
  }
}

export async function terabox(url) {
  return nexray('terabox', url);
}

// --- api.rahmad.cloud ---
// Flat response shape (confirmed working, e.g. ytmp3):
//   { status, creator, title, thumbnail, audio_url }
// Other endpoints on this host may nest under `result`/`data` or use
// video_url/download_url/medias instead — this normalizer tries all of
// those so every endpoint below works off the one function.
function normalizeRahmad(raw, sourceLabel) {
  if (!raw || raw.status !== true) return null;
  const r = raw.result || raw.data || raw;
  const medias = [];

  const arr = r.medias || r.media || r.formats || (Array.isArray(r) ? r : Array.isArray(raw.data) ? raw.data : null);
  if (Array.isArray(arr)) {
    arr.forEach((m) => {
      if (typeof m === 'string') {
        medias.push({ url: m, extension: extFromUrl(m) || 'mp4', quality: '', type: /\.(mp3|m4a|aac)(\?|$)/i.test(m) ? 'audio' : /\.(jpg|jpeg|png|webp)(\?|$)/i.test(m) ? 'image' : 'video' });
        return;
      }
      const mUrl = m.url || m.download_url || m.link || m.video_url || m.audio_url;
      if (!mUrl) return;
      medias.push({
        url: mUrl,
        extension: m.extension || m.ext || m.format || (m.audio_url ? 'mp3' : 'mp4'),
        quality: m.quality || m.resolution || '',
        type: m.type || (m.audio_url ? 'audio' : 'video'),
      });
    });
  }

  // Flat single-field shapes — this is what the confirmed-working ytmp3
  // endpoint uses.
  if (r.audio_url) medias.push({ url: r.audio_url, extension: 'mp3', quality: '', type: 'audio' });
  if (r.video_url) medias.push({ url: r.video_url, extension: 'mp4', quality: '', type: 'video' });
  if (medias.length === 0 && r.download_url) {
    medias.push({ url: r.download_url, extension: r.format || 'mp4', quality: '', type: r.type || 'video' });
  }
  if (medias.length === 0 && typeof r.url === 'string') {
    medias.push({ url: r.url, extension: r.format || 'mp4', quality: '', type: r.type || 'video' });
  }

  if (medias.length === 0) return null;

  return {
    status: true,
    author: raw.creator || sourceLabel,
    result: {
      title: r.title || raw.title || '',
      thumbnail: r.thumbnail || raw.thumbnail || '',
      statistics: {},
      medias,
    },
  };
}

async function rahmad(path, url) {
  try {
    const { data } = await httpGet(`https://api.rahmad.cloud/api/${path}`, { url });
    return normalizeRahmad(data, 'rahmad.cloud');
  } catch {
    return null;
  }
}

export const rahmadYtmp3 = (url) => rahmad('ytmp3/download', url);
export const rahmadYtmp4 = (url) => rahmad('ytmp4/download', url);
export const rahmadTiktok = (url) => rahmad('tiktok/download', url);
export const rahmadInstagram = (url) => rahmad('instagram', url);
export const rahmadFacebook = (url) => rahmad('facebook/download', url);
export const rahmadTwitter = (url) => rahmad('twitter/download', url);
export const rahmadPinterest = (url) => rahmad('pinterest/download', url);
export const rahmadThreads = (url) => rahmad('threads/download', url);
export const rahmadCapcut = (url) => rahmad('capcut/download', url);
export const rahmadDouyin = (url) => rahmad('douyin/download', url);
export const rahmadBluesky = (url) => rahmad('bluesky/download', url);
export const rahmadSnapchat = (url) => rahmad('snapchat/download', url);
export const rahmadSpotify = (url) => rahmad('spotify/download', url);
export const rahmadSoundcloud = (url) => rahmad('soundcloud/download', url);
export const rahmadTerabox = (url) => rahmad('terabox/download', url);

// --- YouTube MP3 fix: scrape savefrom.net DIRECTLY (@bochilteam/scraper-savefrom) ---
// Backup source for both video and audio, used if rahmad.cloud's dedicated
// ytmp3/ytmp4 endpoints don't come through.
export async function youtubeSavefromDirect(url) {
  try {
    const raw = await savefromScrape(url);
    const item = Array.isArray(raw) ? raw[0] : raw;
    if (!item) return null;

    const urlList = Array.isArray(item.url) ? item.url : [];
    const medias = [];

    // Audio/MP3 track — this is the piece that was missing/broken.
    const audioItem =
      urlList.find((u) => /audio/i.test(u.type || '') || /mp3|m4a|aac|opus|ogg/i.test(u.ext || '')) ||
      urlList.find((u) => /mp3|m4a|aac/i.test(u.name || ''));
    if (audioItem) {
      medias.push({
        url: audioItem.url,
        extension: audioItem.ext || 'mp3',
        quality: audioItem.name || 'audio',
        type: 'audio',
      });
    }

    // Video — prefer the dedicated hd/sd fields savefrom returns, otherwise
    // fall back to whatever video-typed entry is in the generic url list.
    if (item.hd && item.hd.url) {
      medias.push({ url: item.hd.url, extension: item.hd.format || 'mp4', quality: 'hd', type: 'video' });
    } else if (item.sd && item.sd.url) {
      medias.push({ url: item.sd.url, extension: item.sd.format || 'mp4', quality: 'sd', type: 'video' });
    } else {
      const videoItem = urlList.find((u) => /video/i.test(u.type || '') || /mp4|webm|mkv/i.test(u.ext || ''));
      if (videoItem) {
        medias.push({
          url: videoItem.url,
          extension: videoItem.ext || 'mp4',
          quality: videoItem.name || '',
          type: 'video',
        });
      }
    }

    if (medias.length === 0) return null;

    return {
      status: true,
      author: 'savefrom (scrape langsung)',
      result: {
        title: (item.meta && item.meta.title) || '',
        thumbnail: item.thumb || '',
        statistics: {},
        medias,
      },
    };
  } catch {
    return null;
  }
}

// YouTube MP4, fast dedicated endpoint (api-faa.my.id)
export async function youtubeFaa(url) {
  try {
    const { data } = await httpGet('https://api-faa.my.id/faa/ytmp4', { url });
    if (!data || !data.status || !data.result || !data.result.download_url) return null;
    return {
      status: true,
      author: data.creator || 'faa',
      result: {
        title: data.result.title || '',
        thumbnail: data.result.thumbnail || '',
        statistics: {},
        medias: [
          {
            url: data.result.download_url,
            extension: data.result.format || 'mp4',
            quality: 'mp4',
            type: 'video',
          },
        ],
      },
    };
  } catch {
    return null;
  }
}

// YouTube backup #1: savefrom via siputzx wrapper (used only if the direct
// scrape above fails). Response has many itags/formats, so we filter down
// to: direct CDN links only (skip anything that routes through a
// "converter" page and isn't an actual file), the best progressive mp4
// (already has audio), and an audio-only track for the MP3 button.
export async function youtubeSavefrom(url) {
  try {
    const { data } = await httpGet('https://api.siputzx.my.id/api/d/savefrom', { url });
    if (!data || !data.status || !Array.isArray(data.data)) return null;

    const videoGroup = data.data.find((d) => d.type === 'video');
    const item = videoGroup && videoGroup.data && videoGroup.data[0];
    if (!item || !Array.isArray(item.url)) return null;

    const usable = item.url.filter(
      (u) => typeof u.url === 'string' && u.url.startsWith('http') && !u.url.includes('sf-converter.com')
    );

    const videoWithAudio = usable
      .filter((u) => u.type === 'mp4' && u.no_audio === false)
      .sort((a, b) => (b.qualityNumber || 0) - (a.qualityNumber || 0))[0];
    const videoOnly = usable
      .filter((u) => (u.type || '').includes('mp4') && u.no_audio === true)
      .sort((a, b) => (b.qualityNumber || 0) - (a.qualityNumber || 0))[0];

    const bestVideo = videoWithAudio || videoOnly;
    if (!bestVideo) return null;

    const bestAudio = usable
      .filter((u) => (u.type || '').includes('audio'))
      .sort((a, b) => (b.qualityNumber || 0) - (a.qualityNumber || 0))[0];

    const medias = [
      {
        url: bestVideo.url,
        extension: bestVideo.ext || 'mp4',
        quality: `${bestVideo.qualityNumber || bestVideo.quality || ''}p`,
        type: 'video',
      },
    ];
    if (bestAudio) {
      medias.push({
        url: bestAudio.url,
        extension: bestAudio.ext || 'm4a',
        quality: `${bestAudio.qualityNumber || bestAudio.quality || ''}kbps`,
        type: 'audio',
      });
    }

    return {
      status: true,
      author: 'siputzx-savefrom',
      result: {
        title: (item.meta && item.meta.title) || '',
        thumbnail: item.thumb || '',
        statistics: {},
        medias,
      },
    };
  } catch {
    return null;
  }
}

// Flexible normalizer for providers whose successful response shape we've
// never directly observed (only their error shape is documented) — tries
// the field names commonly used by this class of downloader API.
function normalizeFlexible(raw, sourceLabel) {
  if (!raw || raw.status !== true || !raw.result) return null;
  const r = raw.result;
  const medias = [];

  const arr = r.medias || r.media || r.formats;
  if (Array.isArray(arr)) {
    arr.forEach((m) => {
      const mUrl = m.url || m.download_url || m.link;
      if (!mUrl) return;
      medias.push({
        url: mUrl,
        extension: m.extension || m.ext || m.format || 'mp4',
        quality: m.quality || m.resolution || '',
        type: m.type || (m.audio ? 'audio' : 'video'),
      });
    });
  }

  if (medias.length === 0 && (r.download_url || r.url)) {
    medias.push({
      url: r.download_url || r.url,
      extension: r.format || r.ext || 'mp4',
      quality: r.quality || '',
      type: r.type || 'video',
    });
  }

  if (r.video_url) medias.push({ url: r.video_url, extension: r.video_format || 'mp4', quality: '', type: 'video' });
  if (r.audio_url) medias.push({ url: r.audio_url, extension: r.audio_format || 'mp3', quality: '', type: 'audio' });

  if (medias.length === 0) return null;

  return {
    status: true,
    author: sourceLabel,
    result: {
      title: r.title || '',
      thumbnail: r.thumbnail || r.thumb || '',
      statistics: {},
      medias,
    },
  };
}

export async function synoxYoutube(url) {
  try {
    const { data } = await httpGet('https://api.synoxcloud.xyz/download/youtube', { url });
    return normalizeFlexible(data, '@lordsaurus');
  } catch {
    return null;
  }
}

export async function synoxAllInOne(url) {
  try {
    const { data } = await httpGet('https://api.synoxcloud.xyz/download/all-in-one', { url });
    return normalizeFlexible(data, '@lordsaurus');
  } catch {
    return null;
  }
}

export async function mediafire(url) {
  return nexray('mediafire', url);
}

export async function douyin(url) {
  return nexray('douyin', url);
}

export async function aio(url) {
  return nexray('aio', url);
}
