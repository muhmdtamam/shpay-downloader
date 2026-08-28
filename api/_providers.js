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

// Dedicated nexray TikTok endpoint (as opposed to the generic aio() catch-all
// above) — tried before aio for TikTok specifically since a platform-specific
// endpoint is less likely to mis-handle slideshow/photo posts.
export async function tiktokNexray(url) {
  return nexray('tiktok', url);
}

// api-faa.my.id TikTok endpoint. Response shape isn't confirmed the way
// ytmp4's is, so this normalizes a few plausible shapes (a flat
// download_url/video, or a photo-post shape with an `images` array plus a
// separate music/audio track) before handing off to normalizeFlexible.
export async function faaTiktok(url) {
  try {
    const { data } = await httpGet('https://api-faa.my.id/faa/tiktok', { url });
    if (data && data.result && !data.result.medias) {
      const images = data.result.images || data.result.photo || data.result.slides;
      if (Array.isArray(images) && images.length > 0) {
        data.result.medias = images.map((img) => ({
          url: typeof img === 'string' ? img : img.url,
          extension: 'jpg',
          type: 'image',
        }));
        const music = data.result.music || data.result.audio_url || data.result.music_url;
        if (music) data.result.medias.push({ url: music, extension: 'mp3', type: 'audio' });
      }
    }
    return normalizeFlexible(data, 'api-faa');
  } catch {
    return null;
  }
}

// --- rahmad.cloud: multi-platform provider, used as an extra fallback
// alongside ab-downloader/nexray/synox for most platforms, and as the only
// source for platforms (Bluesky, Snapchat, SoundCloud) that had none before.
// Response shapes aren't uniform across its endpoints (ytmp3 for example
// returns a flat { title, thumbnail, audio_url } with no nested "result"),
// so normalizeRahmad() below is deliberately loose about where it looks.
// ---------------------------------------------------------------

function guessExt(u = '') {
  const clean = u.split('?')[0].split('#')[0];
  const m = clean.match(/\.([a-zA-Z0-9]{2,5})$/);
  return m ? m[1].toLowerCase() : '';
}

function guessType(u = '') {
  const ext = guessExt(u);
  if (['mp3', 'm4a', 'aac', 'wav', 'ogg', 'opus'].includes(ext)) return 'audio';
  if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'].includes(ext)) return 'image';
  return 'video';
}

function normalizeRahmad(raw, sourceLabel) {
  if (!raw || raw.status !== true) return null;
  const r = raw.result || raw.data || raw;
  const medias = [];

  const arr = r.medias || r.media || r.formats || r.downloads || r.urls;
  if (Array.isArray(arr)) {
    arr.forEach((m) => {
      if (typeof m === 'string') {
        medias.push({ url: m, extension: guessExt(m) || 'mp4', quality: '', type: guessType(m) });
        return;
      }
      const mUrl = m.url || m.download_url || m.link || m.download;
      if (!mUrl) return;
      medias.push({
        url: mUrl,
        extension: m.extension || m.ext || m.format || guessExt(mUrl) || 'mp4',
        quality: m.quality || m.resolution || '',
        type: m.type || (m.audio ? 'audio' : guessType(mUrl)),
      });
    });
  }

  // Photo/slideshow posts (TikTok photo mode etc.): a list of image URLs
  // plus a separate background-music track, rather than a video.
  const images = r.images || r.photo || r.slides;
  if (Array.isArray(images)) {
    images.forEach((img) => {
      const u = typeof img === 'string' ? img : img && img.url;
      if (u) medias.push({ url: u, extension: guessExt(u) || 'jpg', quality: '', type: 'image' });
    });
  }
  if (r.music || r.music_url) {
    const m = r.music || r.music_url;
    medias.push({ url: m, extension: guessExt(m) || 'mp3', quality: '', type: 'audio' });
  }

  if (r.audio_url) {
    medias.push({ url: r.audio_url, extension: r.audio_format || guessExt(r.audio_url) || 'mp3', quality: '', type: 'audio' });
  }
  if (r.video_url) {
    medias.push({ url: r.video_url, extension: r.video_format || guessExt(r.video_url) || 'mp4', quality: '', type: 'video' });
  }

  if (medias.length === 0) {
    const single = r.download_url || r.url;
    if (single) {
      medias.push({
        url: single,
        extension: r.format || r.ext || guessExt(single) || 'mp4',
        quality: r.quality || '',
        type: r.type || guessType(single),
      });
    }
  }

  if (medias.length === 0) return null;

  return {
    status: true,
    author: r.creator || sourceLabel,
    result: {
      title: r.title || '',
      thumbnail: r.thumbnail || r.thumb || '',
      statistics: {},
      medias,
    },
  };
}

async function rahmad(path, url) {
  try {
    const { data } = await httpGet(`https://api.rahmad.cloud/api/${path}`, { url });
    return normalizeRahmad(data, `rahmad.cloud/${path}`);
  } catch {
    return null;
  }
}

export async function rahmadYtmp3(url) {
  return rahmad('ytmp3/download', url);
}

export async function rahmadYtmp4(url) {
  return rahmad('ytmp4/download', url);
}

// Combined YouTube source: hits ytmp3 + ytmp4 in parallel and merges them
// into one result so the caller gets both an audio and a video media entry
// from a single "source" slot, same as the other YouTube providers do.
export async function rahmadYoutubeCombined(url) {
  const [mp3, mp4] = await Promise.all([
    rahmad('ytmp3/download', url).catch(() => null),
    rahmad('ytmp4/download', url).catch(() => null),
  ]);
  if (!mp3 && !mp4) return null;

  const medias = [];
  if (mp4 && mp4.result.medias[0]) medias.push({ ...mp4.result.medias[0], type: 'video' });
  if (mp3 && mp3.result.medias[0]) medias.push({ ...mp3.result.medias[0], type: 'audio' });
  if (medias.length === 0) return null;

  const base = mp4 || mp3;
  return {
    status: true,
    author: 'rahmad.cloud',
    result: {
      title: base.result.title || '',
      thumbnail: base.result.thumbnail || '',
      statistics: {},
      medias,
    },
  };
}

export async function rahmadBluesky(url) {
  return rahmad('bluesky/download', url);
}

export async function rahmadCapcut(url) {
  return rahmad('capcut/download', url);
}

export async function rahmadDouyin(url) {
  return rahmad('douyin/download', url);
}

export async function rahmadFacebook(url) {
  return rahmad('facebook/download', url);
}

// Note: no "/download" segment on this one — matches the endpoint as given.
export async function rahmadInstagram(url) {
  return rahmad('instagram', url);
}

export async function rahmadSnapchat(url) {
  return rahmad('snapchat/download', url);
}

export async function rahmadPinterest(url) {
  return rahmad('pinterest/download', url);
}

export async function rahmadSpotify(url) {
  return rahmad('spotify/download', url);
}

export async function rahmadSoundcloud(url) {
  return rahmad('soundcloud/download', url);
}

export async function rahmadTerabox(url) {
  return rahmad('terabox/download', url);
}

export async function rahmadTiktok(url) {
  return rahmad('tiktok/download', url);
}

export async function rahmadThreads(url) {
  return rahmad('threads/download', url);
}

export async function rahmadTwitter(url) {
  return rahmad('twitter/download', url);
}
