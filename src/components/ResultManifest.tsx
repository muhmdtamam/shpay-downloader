import { ApiSuccess, isManifestResult, MediaItem } from '../types';
import Stamp from './Stamp';

function fmtNum(n?: number | string) {
  if (n === undefined || n === null || n === '') return '-';
  if (typeof n === 'string') return n;
  return new Intl.NumberFormat('id-ID', { notation: 'compact' }).format(n);
}

export default function ResultManifest({ data }: { data: ApiSuccess }) {
  const { result } = data;

  if (isManifestResult(result)) {
    return (
      <div className="result">
        <Stamp />
        <p className="summary">
          {result.total_file} berkas · {result.total_folder} folder
        </p>
        <div className="manifest-list">
          {result.files.map((f, i) =>
            f.is_folder ? (
              <div className="manifest-line folder" key={i}>
                <span className="idx">{String(i + 1).padStart(2, '0')}</span>
                <span className="name">{f.icon} {f.name}</span>
                <span className="filler" />
                <span className="meta">folder</span>
              </div>
            ) : (
              <a className="manifest-line" href={f.url ?? undefined} download key={i}>
                <span className="idx">{String(i + 1).padStart(2, '0')}</span>
                <span className="name">{f.icon} {f.name}</span>
                <span className="filler" />
                <span className="meta">{f.size || f.extension.toUpperCase()}</span>
                <span className="action">ambil ↓</span>
              </a>
            )
          )}
        </div>
      </div>
    );
  }

  const stats = result.statistics || {};
  const medias: MediaItem[] = result.medias || [];
  const videos = medias.filter((m) => m.type === 'video');
  const bestVideo =
    videos.find((m) => m.quality === 'hd_no_watermark') ||
    videos.find((m) => m.quality === 'no_watermark') ||
    videos[0];
  const bestAudio = medias.find((m) => m.type === 'audio');
  const photos = medias.filter((m) => m.type === 'image');
  const stubCount = [bestVideo, bestAudio].filter(Boolean).length;

  return (
    <div className="result">
      <Stamp />
      {result.thumbnail && (
        <div className="thumb-wrap">
          <img src={result.thumbnail} alt="" />
        </div>
      )}
      {result.title && <p className="item-title">{result.title}</p>}
      {(stats.play_count !== undefined || stats.digg_count !== undefined) && (
        <div className="stats">
          <span>tayang {fmtNum(stats.play_count)}</span>
          <span>suka {fmtNum(stats.digg_count)}</span>
          <span>komentar {fmtNum(stats.comment_count)}</span>
          <span>bagikan {fmtNum(stats.share_count)}</span>
        </div>
      )}
      {(bestVideo || bestAudio) && (
        <div className={`pickup ${stubCount < 2 ? 'single' : ''}`}>
          {bestVideo && (
            <a className="stub video" href={bestVideo.url} download>
              <span className="kind">stub · video</span>
              <span className="label">MP4</span>
              <span className="sub">{bestVideo.quality ? bestVideo.quality.replace(/_/g, ' ') : 'video'}</span>
            </a>
          )}
          {bestAudio && (
            <a className="stub audio" href={bestAudio.url} download>
              <span className="kind">stub · audio</span>
              <span className="label">MP3</span>
              <span className="sub">audio</span>
            </a>
          )}
        </div>
      )}
      {photos.length > 0 && (
        <div className="photo-grid">
          {photos.map((p, i) => (
            <a className="photo-item" href={p.url} download key={i}>
              <img src={p.url} alt={p.quality || `foto ${i + 1}`} loading="lazy" />
              <span className="photo-label">{p.quality || `foto ${i + 1}`}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
