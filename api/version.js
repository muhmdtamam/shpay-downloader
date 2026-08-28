export default function handler(req, res) {
  res.status(200).json({
    version: 'multi-platform-v7',
    updated_at: '2026-08-28',
    features: [
      'source utama: npm ab-downloader untuk ig/tiktok/fb/x/pinterest/threads/capcut/gdrive/mediafire/douyin',
      'youtube mp3+mp4 fix: dicari terpisah & paralel — rahmad.cloud ytmp3/ytmp4 jadi prioritas utama, savefrom.net (scrape langsung) & ab-downloader sebagai cadangan',
      'rahmad.cloud juga jadi fallback tambahan untuk semua platform lain (ig/tiktok/fb/x/pinterest/threads/capcut/douyin/spotify/terabox), plus platform baru: bluesky, snapchat, soundcloud',
      'setiap link mp3/mp4 diverifikasi (HEAD/ranged-GET) sebelum dikasih ke user — link mati otomatis skip ke sumber berikutnya',
      'terabox: nexray dulu, rahmad.cloud jadi cadangan (di-adaptasi ke format file-list)',
      'provider racing: sumber cadangan otomatis dicoba paralel, bukan berurutan',
      'validasi content-type saat streaming: menolak file rusak/HTML/JSON yang menyamar sebagai file',
      'edge streaming (no file size cutoff)',
    ],
  });
}
