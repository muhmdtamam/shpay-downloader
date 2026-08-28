import {
  extFromName,
  extFromUrl,
  iconFor,
  formatBytes,
  makeToken,
  verifyMediaUrl,
  verifyMedias,
} from './_lib.js';
import * as P from './_providers.js';
import * as AB from './_ab.js';

const TERABOX_REGEX = /1024tera|terabox|teraboxapp|momerybox|4funbox|mirrobox|nephobox|terasharelink/i;
const MEDIAFIRE_REGEX = /mediafire\.com/i;
const DOUYIN_REGEX = /douyin\.com/i;
const YOUTUBE_REGEX = /youtube\.com|youtu\.be/i;
const INSTAGRAM_REGEX = /instagram\.com/i;
const TIKTOK_REGEX = /tiktok\.com/i;
const TWITTER_REGEX = /twitter\.com|x\.com/i;
const FACEBOOK_REGEX = /facebook\.com|fb\.watch/i;
const PINTEREST_REGEX = /pinterest\.com|pin\.it/i;
const THREADS_REGEX = /threads\.net/i;
const CAPCUT_REGEX = /capcut\.com/i;
const GDRIVE_REGEX = /drive\.google\.com/i;
const SPOTIFY_REGEX = /open\.spotify\.com/i;
const BLUESKY_REGEX = /bsky\.app/i;
const SNAPCHAT_REGEX = /snapchat\.com/i;
const SOUNDCLOUD_REGEX = /soundcloud\.com/i;

// YouTube's CDN (googlevideo.com) checks this on some links — without it,
// a perfectly valid link can 403 when fetched from a server instead of a
// browser tab.
const YOUTUBE_FETCH_HEADERS = { Referer: 'https://www.youtube.com/', Origin: 'https://www.youtube.com' };

// TikTok's CDN (muscdn/tiktokcdn/ibyteimg) is picky about a fetch showing up
// with no Referer the way YouTube's is — used both when verifying a link and
// when actually streaming it, so a "verified" link and the real download hit
// the CDN the same way instead of getting treated differently.
const TIKTOK_FETCH_HEADERS = { Referer: 'https://www.tiktok.com/' };

// ---------------------------------------------------------------
// Source priority: npm ab-downloader FIRST, direct-API providers as
// fallback ONLY if ab-downloader errors/times out/returns nothing usable.
// This is what lets a dead upstream inside ab-downloader "fail over" to
// _providers.js instead of taking the whole request down with it.
//
// Both the ab-downloader result and every fallback candidate are verified
// (see resolveVerified below) before being accepted — a source "succeeding"
// with a link that's already dead is exactly what used to slip through as a
// token the client could get, then fail on, turning into a broken/garbled
// download on the client side.
// ---------------------------------------------------------------
async function abThenApi(abCall, apiCandidates, headers = {}) {
  let data;
  try {
    data = await abCall();
  } catch {
    data = null;
  }
  if (data) {
    const verified = await verifyMedias(data.result.medias || data.result.media || [], headers);
    if (verified.length > 0) return { ...data, result: { ...data.result, medias: verified } };
  }
  return resolveVerified(apiCandidates, headers);
}

// Tries each candidate source in order; for whichever one returns data, only
// the media entries that actually verify (stream, aren't an error page) are
// kept. If a source's links all turn out dead, its result is discarded
// entirely and the next candidate is tried — so a partially-broken or fully
// broken source never reaches the client as a usable-looking result.
async function resolveVerified(sourceFns, headers = {}) {
  for (const getSource of sourceFns) {
    let data;
    try {
      data = await getSource();
    } catch {
      continue;
    }
    if (!data) continue;

    const medias = data.result.medias || data.result.media || [];
    const verified = await verifyMedias(medias, headers);
    if (verified.length > 0) {
      return { ...data, result: { ...data.result, medias: verified } };
    }
  }
  return null;
}

// ---------------------------------------------------------------
// YouTube MP3 fix: don't just trust whichever source answers first. Try
// each source in priority order and VERIFY the audio link actually streams
// (HEAD/ranged-GET, see _lib.js) before returning it. This is what stops a
// dead/403 googlevideo link from ever reaching the user as a fake "MP3"
// that turns into a failed .txt download.
// ---------------------------------------------------------------
async function resolveYoutube(url) {
  const sources = [
    () => P.rahmadYoutubeCombined(url), // rahmad.cloud ytmp3+ytmp4 — confirmed working, tried first
    () => P.youtubeSavefromDirect(url), // direct savefrom.net scrape — primary MP3 fix
    () => AB.youtube(url), // ab-downloader
    () => P.youtubeFaa(url), // fast dedicated mp4 endpoint (video only, no mp3)
    () => P.youtubeSavefrom(url), // savefrom via siputzx wrapper
    () => P.synoxYoutube(url),
    () => P.synoxAllInOne(url),
  ];

  let bestVideoOnly = null;

  for (const getSource of sources) {
    let data;
    try {
      data = await getSource();
    } catch {
      continue;
    }
    if (!data) continue;

    const medias = data.result.medias || [];
    const audio = medias.find((m) => m.type === 'audio');
    const video = medias.find((m) => m.type === 'video');

    if (audio && (await verifyMediaUrl(audio.url, YOUTUBE_FETCH_HEADERS))) {
      // Got a verified working MP3 track. If this source's video link is
      // dead but an earlier source had a working one, keep the good video.
      if (video && !(await verifyMediaUrl(video.url, YOUTUBE_FETCH_HEADERS)) && bestVideoOnly) {
        const goodVideo = (bestVideoOnly.result.medias || []).find((m) => m.type === 'video');
        if (goodVideo) data.result.medias = [goodVideo, ...medias.filter((m) => m.type !== 'video')];
      }
      return data;
    }

    if (!bestVideoOnly && video && (await verifyMediaUrl(video.url, YOUTUBE_FETCH_HEADERS))) {
      bestVideoOnly = data;
    }
  }

  // Nothing produced a working MP3 anywhere — hand back whatever working
  // video we found (if any) rather than failing the whole request.
  return bestVideoOnly;
}

async function resolveSource(url) {
  // Spotify: ab-downloader first, rahmad.cloud as a fallback now that a
  // direct-API provider for it finally exists.
  if (SPOTIFY_REGEX.test(url)) {
    return abThenApi(() => AB.spotify(url), [() => P.rahmadSpotify(url)]);
  }

  if (YOUTUBE_REGEX.test(url)) {
    return resolveYoutube(url);
  }

  // Bluesky, Snapchat, SoundCloud: no other provider in this project covers
  // them, so rahmad.cloud is the only source.
  if (BLUESKY_REGEX.test(url)) {
    return P.rahmadBluesky(url);
  }

  if (SNAPCHAT_REGEX.test(url)) {
    return P.rahmadSnapchat(url);
  }

  if (SOUNDCLOUD_REGEX.test(url)) {
    return P.rahmadSoundcloud(url);
  }

  if (INSTAGRAM_REGEX.test(url)) {
    return abThenApi(() => AB.igdl(url), [() => P.rahmadInstagram(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (TIKTOK_REGEX.test(url)) {
    // Order: ab-downloader first, then rahmad.cloud, then nexray, then
    // api-faa — each candidate's media is verified (with a TikTok Referer
    // header, since that CDN can 403 a plain server fetch) before being
    // accepted; a candidate that fails verification is discarded and the
    // next one is tried automatically.
    return abThenApi(
      () => AB.ttdl(url),
      [() => P.rahmadTiktok(url), () => P.tiktokNexray(url), () => P.faaTiktok(url)],
      TIKTOK_FETCH_HEADERS
    );
  }

  if (FACEBOOK_REGEX.test(url)) {
    return abThenApi(() => AB.fbdown(url), [() => P.rahmadFacebook(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (TWITTER_REGEX.test(url)) {
    return abThenApi(() => AB.twitter(url), [() => P.rahmadTwitter(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (PINTEREST_REGEX.test(url)) {
    return abThenApi(() => AB.pinterest(url), [() => P.rahmadPinterest(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (THREADS_REGEX.test(url)) {
    return abThenApi(() => AB.threads(url), [() => P.rahmadThreads(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (CAPCUT_REGEX.test(url)) {
    return abThenApi(() => AB.capcut(url), [() => P.rahmadCapcut(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (GDRIVE_REGEX.test(url)) {
    return abThenApi(() => AB.gdrive(url), [() => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (MEDIAFIRE_REGEX.test(url)) {
    return abThenApi(() => AB.mediafire(url), [() => P.mediafire(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (DOUYIN_REGEX.test(url)) {
    return abThenApi(() => AB.aio(url), [() => P.rahmadDouyin(url), () => P.douyin(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  // Anything unrecognized: ab-downloader's generic aio() first, then the
  // existing API aio/synox chain.
  return abThenApi(() => AB.aio(url), [() => P.aio(url), () => P.synoxAllInOne(url)]);
}

export default async function handler(req, res) {
  const { url } = req.query;

  if (!url) {
    return res.status(400).json({ status: false, message: 'Parameter url wajib diisi' });
  }

  const host = `https://${req.headers.host}`;

  try {
    // --- TeraBox: distinct response shape (file list), single endpoint,
    // not covered by ab-downloader ---
    if (TERABOX_REGEX.test(url)) {
      const data = await P.terabox(url);

      // Primary (nexray) TeraBox source returns a distinct file-list shape
      // (result.file/result.files). rahmad.cloud is a different shape
      // (normalized to result.medias like every other provider), so it's
      // only used as a fallback here and adapted into the same file-list
      // format rather than assumed to match nexray's structure.
      if (!data) {
        const fallback = await P.rahmadTerabox(url);
        if (!fallback) {
          return res
            .status(400)
            .json({ status: false, message: 'Gagal ambil data dari TeraBox. Link mungkin invalid/private.' });
        }

        const files = (fallback.result.medias || []).map((m, i) => {
          const ext = m.extension || extFromUrl(m.url) || 'bin';
          const meta = iconFor(ext);
          return {
            name: `${(fallback.result.title || 'file').slice(0, 40)} #${i + 1}`,
            size: null,
            is_folder: false,
            extension: ext,
            icon: meta.icon,
            type: m.type || meta.type,
            url: makeToken(host, m.url, ext, m.type || meta.type),
          };
        });

        return res.status(200).json({
          status: true,
          kind: 'terabox',
          author: fallback.author,
          result: { total_file: files.length, total_folder: 0, files },
        });
      }

      const rawFiles = data.result.file || data.result.files || [];
      const files = rawFiles.map((f) => {
        const ext = extFromName(f.filename || f.name || '');
        const meta = iconFor(ext);
        const isFolder = !!f.is_folder;
        return {
          name: f.filename || f.name || 'file',
          size: f.size_formatted || formatBytes(f.size) || null,
          is_folder: isFolder,
          extension: ext,
          icon: meta.icon,
          type: meta.type,
          url: isFolder || !f.download_url ? null : makeToken(host, f.download_url, ext, meta.type),
        };
      });

      return res.status(200).json({
        status: true,
        kind: 'terabox',
        author: data.author,
        result: {
          total_file: data.result.total_file ?? files.filter((f) => !f.is_folder).length,
          total_folder: data.result.total_folder ?? files.filter((f) => f.is_folder).length,
          files,
        },
      });
    }

    // --- Everything else: TikTok, IG, YouTube, X, Facebook, Pinterest,
    // Threads, CapCut, Gdrive, Spotify, Douyin, MediaFire, dll ---
    const data = await resolveSource(url);

    if (!data) {
      return res
        .status(400)
        .json({ status: false, message: 'Gagal memproses link. Cek lagi link-nya atau coba platform lain.' });
    }

    const rawMedias = data.result.medias || data.result.media || [];
    const medias = rawMedias.map((m) => {
      const ext = m.extension || extFromUrl(m.url) || 'mp4';
      const meta = iconFor(ext);
      const type = m.type || meta.type;
      return {
        ...m,
        extension: ext,
        type,
        size: formatBytes(m.data_size) || null,
        // token carries the *expected* type/ext; the streamer still verifies
        // this against the real Content-Type before it ever reaches the user
        url: makeToken(host, m.url, ext, type),
      };
    });

    const videos = medias.filter((m) => m.type === 'video');
    const audios = medias.filter((m) => m.type === 'audio');
    const others = medias.filter((m) => m.type !== 'video' && m.type !== 'audio');

    // Classic post (TikTok/IG reel/Spotify track etc.) -> MP4/MP3 stub UI.
    // Anything else (photo carousel / documents / mixed) -> file-list UI,
    // shared with TeraBox. Audio-only (Spotify) counts as classic too, so a
    // track download gets the same clean single-stub treatment as a video.
    const isClassicVideoPost =
      others.length === 0 && videos.length <= 1 && audios.length <= 1 && videos.length + audios.length >= 1;

    if (isClassicVideoPost) {
      return res.status(200).json({
        status: true,
        kind: 'social',
        author: data.author,
        result: { ...data.result, medias },
      });
    }

    const files = medias.map((m, i) => ({
      name: `${(data.result.title || 'media').slice(0, 40)} #${i + 1}`,
      size: m.size,
      is_folder: false,
      extension: m.extension,
      icon: iconFor(m.extension).icon,
      type: m.type,
      url: m.url,
    }));

    return res.status(200).json({
      status: true,
      kind: 'terabox',
      author: data.author,
      result: { total_file: files.length, total_folder: 0, files },
    });
  } catch (err) {
    return res.status(500).json({ status: false, message: err.message });
  }
}
