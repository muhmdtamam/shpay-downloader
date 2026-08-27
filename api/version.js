export default function handler(req, res) {
  res.status(200).json({
    version: 'multi-platform-v6',
    updated_at: '2026-08-28',
    features: [
      'source utama: npm ab-downloader untuk semua platform (tiktok/ig/fb/x/pinterest/threads/capcut/gdrive/mediafire/douyin)',
      'fallback otomatis ke API langsung (_providers.js) hanya jika ab-downloader gagal/timeout',
      'spotify: khusus ab-downloader, tidak ada fallback API',
      'youtube mp3 fix: scrape savefrom.net LANGSUNG (@bochilteam/scraper-savefrom) sebagai sumber utama, bukan lewat API pihak ketiga yang bisa mati; ab-downloader & provider lama jadi cadangan berikutnya',
      'terabox: tetap lewat API langsung (di luar cakupan ab-downloader)',
      'provider racing: sumber cadangan otomatis dicoba paralel, bukan berurutan',
      'validasi content-type saat streaming: menolak file rusak/HTML/JSON yang menyamar sebagai file',
      'edge streaming (no file size cutoff)',
    ],
  });
}
