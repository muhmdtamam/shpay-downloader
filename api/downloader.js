import {
  extFromName,
  extFromUrl,
  iconFor,
  formatBytes,
  makeToken,
  firstSuccess,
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

// For YouTube specifically: if whichever source won didn't come back with
// an audio-only track, ask the savefrom scraper (direct first, siputzx-
// wrapped as backup) to fill it in. Runs *after* we already have a result,
// so it never blocks the response — best-effort enrichment, not a dependency.
async function ensureYoutubeAudio(data, url) {
  const hasAudio = (data.result.medias || []).some((m) => m.type === 'audio');
  if (hasAudio) return data;
  const extra = (await P.youtubeSavefromDirect(url)) || (await P.youtubeSavefrom(url));
  const extraAudio = extra && (extra.result.medias || []).find((m) => m.type === 'audio');
  if (extraAudio) data.result.medias.push(extraAudio);
  return data;
}

async function resolveSource(url) {
  // Spotify: ab-downloader only — no direct-API provider exists for it in
  // this project, so there is nothing to fall back to.
  if (SPOTIFY_REGEX.test(url)) {
    return AB.spotify(url);
  }

  if (YOUTUBE_REGEX.test(url)) {
    // FIX for YouTube MP3: scrape savefrom.net DIRECTLY first. It reliably
    // returns a real audio-only track alongside video — this is what
    // actually solves the "no yt mp3 api" problem, since it doesn't depend
    // on any third-party wrapper API that could die on its own.
    let data = await P.youtubeSavefromDirect(url);
    // ab-downloader next (also ships its own audio track for most videos).
    if (!data) data = await AB.youtube(url);
    // Last resort: race the older direct-API providers against each other.
    if (!data) {
      data = await firstSuccess([
        () => P.youtubeFaa(url),
        () => P.youtubeSavefrom(url),
        () => P.synoxYoutube(url),
        () => P.synoxAllInOne(url),
      ]);
    }
    if (!data) return null;
    return ensureYoutubeAudio(data, url);
  }

  if (INSTAGRAM_REGEX.test(url)) {
    return abThenApi(() => AB.igdl(url), [() => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (TIKTOK_REGEX.test(url)) {
    return abThenApi(() => AB.ttdl(url), [() => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (FACEBOOK_REGEX.test(url)) {
    return abThenApi(() => AB.fbdown(url), [() => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (TWITTER_REGEX.test(url)) {
    return abThenApi(() => AB.twitter(url), [() => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (PINTEREST_REGEX.test(url)) {
    return abThenApi(() => AB.pinterest(url), [() => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (THREADS_REGEX.test(url)) {
    return abThenApi(() => AB.threads(url), [() => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (CAPCUT_REGEX.test(url)) {
    return abThenApi(() => AB.capcut(url), [() => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (GDRIVE_REGEX.test(url)) {
    return abThenApi(() => AB.gdrive(url), [() => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (MEDIAFIRE_REGEX.test(url)) {
    return abThenApi(() => AB.mediafire(url), [() => P.mediafire(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (DOUYIN_REGEX.test(url)) {
    return abThenApi(() => AB.aio(url), [() => P.douyin(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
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
