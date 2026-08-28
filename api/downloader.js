import {
  extFromName,
  extFromUrl,
  iconFor,
  formatBytes,
  makeToken,
  firstSuccess,
  verifyMediaUrl,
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

// ---------------------------------------------------------------
// Source priority: npm ab-downloader FIRST, direct-API providers as
// fallback ONLY if ab-downloader errors/times out/returns nothing usable.
// This is what lets a dead upstream inside ab-downloader "fail over" to
// _providers.js instead of taking the whole request down with it.
// ---------------------------------------------------------------
async function abThenApi(abCall, apiCandidates) {
  const data = await abCall();
  if (data) return data;
  return firstSuccess(apiCandidates);
}

// Tries each candidate in order, returns the first one whose requested
// media `type` (audio/video) is present AND verified as actually streamable.
async function pickVerified(candidates, type) {
  for (const getSource of candidates) {
    let data;
    try {
      data = await getSource();
    } catch {
      continue;
    }
    if (!data) continue;
    const media = (data.result.medias || []).find((m) => m.type === type);
    if (media && (await verifyMediaUrl(media.url, YOUTUBE_FETCH_HEADERS))) {
      return { media, meta: data.result };
    }
  }
  return null;
}

// ---------------------------------------------------------------
// YouTube MP3 fix: video and audio are resolved as two INDEPENDENT chains
// (run in parallel), each with its own priority order, instead of trusting
// one combined result. rahmad.cloud's dedicated ytmp3/ytmp4 endpoints go
// first — confirmed working — with savefrom/ab-downloader/etc. as backups.
// Every candidate is verified (HEAD/ranged-GET, see _lib.js) before it's
// trusted, so a dead/403 link never reaches the user as a fake MP3 that
// turns into a failed .txt download.
// ---------------------------------------------------------------
async function resolveYoutube(url) {
  const audioCandidates = [
    () => P.rahmadYtmp3(url),
    () => P.youtubeSavefromDirect(url),
    () => AB.youtube(url),
    () => P.youtubeSavefrom(url),
  ];
  const videoCandidates = [
    () => P.rahmadYtmp4(url),
    () => P.youtubeSavefromDirect(url),
    () => AB.youtube(url),
    () => P.youtubeFaa(url),
    () => P.youtubeSavefrom(url),
    () => P.synoxYoutube(url),
    () => P.synoxAllInOne(url),
  ];

  const [audioResult, videoResult] = await Promise.all([
    pickVerified(audioCandidates, 'audio'),
    pickVerified(videoCandidates, 'video'),
  ]);

  if (!audioResult && !videoResult) return null;

  const medias = [];
  if (videoResult) medias.push(videoResult.media);
  if (audioResult) medias.push(audioResult.media);

  const meta = (videoResult && videoResult.meta) || (audioResult && audioResult.meta) || {};

  return {
    status: true,
    author: 'youtube (multi-source)',
    result: {
      title: meta.title || '',
      thumbnail: meta.thumbnail || '',
      statistics: {},
      medias,
    },
  };
}

async function resolveSource(url) {
  // Spotify: ab-downloader first, rahmad.cloud as backup.
  if (SPOTIFY_REGEX.test(url)) {
    return abThenApi(() => AB.spotify(url), [() => P.rahmadSpotify(url)]);
  }

  if (YOUTUBE_REGEX.test(url)) {
    return resolveYoutube(url);
  }

  if (INSTAGRAM_REGEX.test(url)) {
    return abThenApi(() => AB.igdl(url), [() => P.rahmadInstagram(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (TIKTOK_REGEX.test(url)) {
    return abThenApi(() => AB.ttdl(url), [() => P.rahmadTiktok(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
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

  if (BLUESKY_REGEX.test(url)) {
    return abThenApi(() => P.rahmadBluesky(url), [() => AB.aio(url), () => P.aio(url)]);
  }

  if (SNAPCHAT_REGEX.test(url)) {
    return abThenApi(() => P.rahmadSnapchat(url), [() => AB.aio(url), () => P.aio(url)]);
  }

  if (SOUNDCLOUD_REGEX.test(url)) {
    return abThenApi(() => P.rahmadSoundcloud(url), [() => AB.aio(url), () => P.aio(url)]);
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
      let data = await P.terabox(url);

      if (!data) {
        // rahmad.cloud's terabox endpoint returns the generic medias shape,
        // not TeraBox's native file-list shape — adapt it so the rest of
        // this branch (which expects data.result.file) still works.
        const alt = await P.rahmadTerabox(url);
        if (alt) {
          const altMedias = alt.result.medias || [];
          data = {
            status: true,
            author: alt.author,
            result: {
              total_file: altMedias.length,
              total_folder: 0,
              file: altMedias.map((m, i) => ({
                filename: `${(alt.result.title || 'file').slice(0, 40)}_${i + 1}.${m.extension || 'bin'}`,
                size: null,
                is_folder: false,
                download_url: m.url,
              })),
            },
          };
        }
      }

      if (!data) {
        return res
          .status(400)
          .json({ status: false, message: 'Gagal ambil data dari TeraBox. Link mungkin invalid/private.' });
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
