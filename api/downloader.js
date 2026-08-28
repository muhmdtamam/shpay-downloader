import {
  extFromName,
  extFromUrl,
  iconFor,
  formatBytes,
  makeToken,
  verifyMediaUrlPatient,
  sanitizeUrl,
  resolveRedirect,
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

const YOUTUBE_FETCH_HEADERS = { Referer: 'https://www.youtube.com/', Origin: 'https://www.youtube.com' };

async function pickVerified(candidates, type, headers = {}) {
  for (const getSource of candidates) {
    let data;
    try {
      data = await getSource();
    } catch {
      continue;
    }
    if (!data) continue;
    const media = (data.result.medias || []).find((m) => m.type === type);
    if (media && (await verifyMediaUrlPatient(media.url, headers))) {
      return { media, meta: data.result };
    }
  }
  return null;
}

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
    pickVerified(audioCandidates, 'audio', YOUTUBE_FETCH_HEADERS),
    pickVerified(videoCandidates, 'video', YOUTUBE_FETCH_HEADERS),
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

async function resolveVerified(sources) {
  for (const getSource of sources) {
    let data;
    try {
      data = await getSource();
    } catch {
      continue;
    }
    if (!data) continue;

    const medias = data.result.medias || [];
    const checked = await Promise.all(
      medias.map(async (m) => ((await verifyMediaUrlPatient(m.url)) ? m : null))
    );
    const verified = checked.filter(Boolean);

    if (verified.length > 0) {
      return { ...data, result: { ...data.result, medias: verified } };
    }
  }
  return null;
}

async function resolveSource(url) {
  if (SPOTIFY_REGEX.test(url)) {
    return resolveVerified([() => P.rahmadSpotify(url), () => AB.spotify(url)]);
  }

  if (YOUTUBE_REGEX.test(url)) {
    return resolveYoutube(url);
  }

  if (INSTAGRAM_REGEX.test(url)) {
    return resolveVerified([() => P.rahmadInstagram(url), () => AB.igdl(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (TIKTOK_REGEX.test(url)) {
    return resolveVerified([() => P.rahmadTiktok(url), () => AB.ttdl(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (FACEBOOK_REGEX.test(url)) {
    return resolveVerified([() => P.rahmadFacebook(url), () => AB.fbdown(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (TWITTER_REGEX.test(url)) {
    return resolveVerified([() => P.rahmadTwitter(url), () => AB.twitter(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (PINTEREST_REGEX.test(url)) {
    return resolveVerified([() => P.rahmadPinterest(url), () => AB.pinterest(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (THREADS_REGEX.test(url)) {
    return resolveVerified([() => P.rahmadThreads(url), () => AB.threads(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (CAPCUT_REGEX.test(url)) {
    return resolveVerified([() => P.rahmadCapcut(url), () => AB.capcut(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (GDRIVE_REGEX.test(url)) {
    return resolveVerified([() => AB.gdrive(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (MEDIAFIRE_REGEX.test(url)) {
    return resolveVerified([() => P.mediafire(url), () => AB.mediafire(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (DOUYIN_REGEX.test(url)) {
    return resolveVerified([() => P.rahmadDouyin(url), () => P.douyin(url), () => AB.aio(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
  }

  if (BLUESKY_REGEX.test(url)) {
    return resolveVerified([() => P.rahmadBluesky(url), () => AB.aio(url), () => P.aio(url)]);
  }

  if (SNAPCHAT_REGEX.test(url)) {
    return resolveVerified([() => P.rahmadSnapchat(url), () => AB.aio(url), () => P.aio(url)]);
  }

  if (SOUNDCLOUD_REGEX.test(url)) {
    return resolveVerified([() => P.rahmadSoundcloud(url), () => AB.aio(url), () => P.aio(url)]);
  }

  return resolveVerified([() => AB.aio(url), () => P.aio(url), () => P.synoxAllInOne(url)]);
}

export default async function handler(req, res) {
  const rawUrl = req.query.url;

  if (!rawUrl) {
    return res.status(400).json({ status: false, message: 'Parameter url wajib diisi' });
  }

  let url;
  try {
    url = sanitizeUrl(rawUrl);
    url = await resolveRedirect(url);
  } catch {
    url = sanitizeUrl(rawUrl);
  }

  const host = `https://${req.headers.host}`;

  try {
    if (TERABOX_REGEX.test(url)) {
      let data = await P.terabox(url);

      if (!data) {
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

    const data = await resolveSource(url);

    if (!data) {
      return res
        .status(400)
        .json({ status: false, message: 'Gagal memproses link. Semua sumber gagal ngasih file yang valid — coba lagi sebentar lagi atau cek link-nya.' });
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
        url: makeToken(host, m.url, ext, type),
      };
    });

    const videos = medias.filter((m) => m.type === 'video');
    const audios = medias.filter((m) => m.type === 'audio');
    const others = medias.filter((m) => m.type !== 'video' && m.type !== 'audio');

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
