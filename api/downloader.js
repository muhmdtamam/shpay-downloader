import axios from 'axios';
import { detectPlatform } from './_lib/platforms.js';
import { toSocialResult, toManifestResult, toTikTokResult } from './_lib/normalize.js';
import { makeToken } from './_lib/token.js';

const API_BASE = process.env.API_BASE_URL || 'https://api.rahmad.cloud/api';
const TIKTOK_API_URL = process.env.TIKTOK_API_URL || 'https://api-faa.my.id/faa/tiktok';

const client = axios.create({ timeout: 20000 });

async function callTikTok(url) {
  const { data } = await client.get(TIKTOK_API_URL, { params: { url } });
  return data;
}

async function resolveShortLink(url) {
  try {
    const res = await client.get(url, {
      maxRedirects: 5,
      headers: { 'User-Agent': 'Mozilla/5.0' },
      validateStatus: () => true,
    });
    const resolved = res.request?.res?.responseUrl;
    return typeof resolved === 'string' && resolved ? resolved : url;
  } catch {
    return url;
  }
}

function fail(res, status, message) {
  res.status(status).json({ status: false, message });
}

async function callEndpoint(endpoint, url, noDownloadSuffix) {
  const path = noDownloadSuffix ? endpoint : `${endpoint}/download`;
  const { data } = await client.get(`${API_BASE}/${path}`, { params: { url } });
  return data;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return fail(res, 405, 'Method not allowed.');
  }

  const link = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!link) {
    return fail(res, 400, 'Tautan tidak boleh kosong.');
  }
  if (!/^https?:\/\//i.test(link)) {
    return fail(res, 400, 'Tautan tidak valid.');
  }

  const platform = detectPlatform(link);
  if (!platform) {
    return fail(res, 400, 'Platform belum didukung.');
  }

  const debug = req.query.debug === '1';

  try {
    if (platform.kind === 'terabox') {
      const raw = await callEndpoint(platform.endpoint, link, false);
      if (debug) return res.status(200).json({ platform: platform.name, raw });
      if (!raw || raw.status === false) {
        return fail(res, 502, raw?.message || 'Gagal memproses tautan Terabox.');
      }
      return res.status(200).json({
        status: true,
        kind: 'terabox',
        author: raw.creator,
        result: toManifestResult(raw),
      });
    }

    if (platform.kind === 'tiktok') {
      const raw = await callTikTok(link);
      if (debug) return res.status(200).json({ platform: platform.name, raw });

      if (!raw || raw.status === false) {
        return fail(res, 502, raw?.message || 'Gagal memproses tautan TikTok.');
      }

      const result = toTikTokResult(raw);
      if (result.medias.length === 0) {
        return fail(res, 502, 'Tidak ada file yang terdeteksi dari TikTok.');
      }

      const author = raw.result?.author?.nickname || raw.result?.author?.username || raw.creator;

      return res.status(200).json({
        status: true,
        kind: 'social',
        author,
        result,
      });
    }

    if (platform.kind === 'yt') {
      const [videoRes, audioRes] = await Promise.allSettled([
        callEndpoint('ytmp4', link, false),
        callEndpoint('ytmp3', link, false),
      ]);

      const video = videoRes.status === 'fulfilled' && videoRes.value?.status !== false ? videoRes.value : null;
      const audio = audioRes.status === 'fulfilled' && audioRes.value?.status !== false ? audioRes.value : null;

      if (debug) return res.status(200).json({ platform: platform.name, video, audio });

      if (!video && !audio) {
        return fail(res, 502, 'Gagal memproses tautan YouTube.');
      }

      const source = video || audio;
      const medias = [];
      const videoUrl = video?.video_url || video?.url || video?.download_url;
      const audioUrl = audio?.audio_url || audio?.url || audio?.download_url;
      if (videoUrl) medias.push({ url: `/dl/${makeToken(videoUrl)}`, extension: 'mp4', quality: 'video', type: 'video', size: null });
      if (audioUrl) medias.push({ url: `/dl/${makeToken(audioUrl)}`, extension: 'mp3', quality: 'audio', type: 'audio', size: null });

      return res.status(200).json({
        status: true,
        kind: 'social',
        author: source.creator,
        result: {
          title: source.title,
          thumbnail: source.thumbnail,
          medias,
        },
      });
    }

    let targetLink = link;
    if (platform.name === 'Pinterest' && /(^|\.)pin\.it$/i.test(new URL(link).hostname)) {
      targetLink = await resolveShortLink(link);
    }

    const raw = await callEndpoint(platform.endpoint, targetLink, platform.noDownloadSuffix);
    if (debug) return res.status(200).json({ platform: platform.name, link, targetLink, raw });

    if (!raw || raw.status === false || raw.success === false) {
      return fail(res, 502, raw?.message || `Gagal memproses tautan ${platform.name}.`);
    }

    const result = toSocialResult(raw);
    if (result.medias.length === 0) {
      if (platform.name === 'Pinterest') {
        return fail(
          res,
          502,
          'Pin ini tidak punya gambar/video yang bisa diambil — kemungkinan sudah dihapus, bersifat privat, atau berupa story/idea pin. Coba pakai link pinterest.com penuh (bukan pin.it) kalau masih gagal.'
        );
      }
      const keys = raw && typeof raw === 'object' ? Object.keys(raw.result || raw.data || raw).join(', ') : '(none)';
      return fail(res, 502, `Tidak ada file yang terdeteksi dari ${platform.name}. Field upstream: ${keys}`);
    }

    return res.status(200).json({
      status: true,
      kind: 'social',
      author: raw.creator,
      result,
    });
  } catch (err) {
    const upstreamMessage = err?.response?.data?.message;
    return fail(res, 502, upstreamMessage || 'Sumber sedang tidak merespons, coba lagi.');
  }
}
