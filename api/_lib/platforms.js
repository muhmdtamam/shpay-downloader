

const RULES = [
  { name: 'YouTube', test: /(^|\.)youtube\.com$|(^|\.)youtu\.be$|(^|\.)music\.youtube\.com$/i, kind: 'yt' },
  { name: 'TikTok', test: /(^|\.)tiktok\.com$/i, endpoint: 'tiktok' },
  { name: 'Douyin', test: /(^|\.)douyin\.com$/i, endpoint: 'douyin' },
  { name: 'Instagram', test: /(^|\.)instagram\.com$|(^|\.)instagr\.am$/i, endpoint: 'instagram', noDownloadSuffix: true },
  { name: 'Facebook', test: /(^|\.)facebook\.com$|(^|\.)fb\.watch$|(^|\.)fb\.com$/i, endpoint: 'facebook' },
  { name: 'Snapchat', test: /(^|\.)snapchat\.com$/i, endpoint: 'snapchat' },
  { name: 'Spotify', test: /(^|\.)open\.spotify\.com$|(^|\.)spotify\.link$/i, endpoint: 'spotify' },
  { name: 'Twitter / X', test: /(^|\.)twitter\.com$|(^|\.)x\.com$/i, endpoint: 'twitter' },
  { name: 'SoundCloud', test: /(^|\.)soundcloud\.com$|(^|\.)on\.soundcloud\.com$/i, endpoint: 'soundcloud' },
  { name: 'Bluesky', test: /(^|\.)bsky\.app$/i, endpoint: 'bluesky' },
  { name: 'Pinterest', test: /(^|\.)pinterest\.com$|(^|\.)pin\.it$/i, endpoint: 'pinterest' },
  { name: 'CapCut', test: /(^|\.)capcut\.com$/i, endpoint: 'capcut' },
  { name: 'Terabox', test: /(^|\.)terabox\.com$|(^|\.)1024terabox\.com$|(^|\.)teraboxapp\.com$|(^|\.)terabox\.app$/i, endpoint: 'terabox', kind: 'terabox' },
  { name: 'Threads', test: /(^|\.)threads\.net$|(^|\.)threads\.com$/i, endpoint: 'threads' },
];

export function detectPlatform(rawUrl) {
  let host;
  try {
    host = new URL(rawUrl).hostname.replace(/^www\./i, '');
  } catch {
    return null;
  }
  for (const rule of RULES) {
    if (rule.test.test(host)) return rule;
  }
  return null;
}
