import { httpGet } from './_lib.js';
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

// --- YouTube MP3 fix: scrape savefrom.net DIRECTLY (@bochilteam/scraper-savefrom) ---
// This is the actual fix for the "no yt mp3 api" problem: instead of calling
// a third-party API that merely wraps savefrom (and can die on its own), this
// talks to savefrom.net itself. savefrom always gives back a real audio-only
// track alongside the video, so this is what downloader.js tries FIRST for
// every YouTube link.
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
