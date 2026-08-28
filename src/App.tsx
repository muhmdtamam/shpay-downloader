import { useState } from 'react';
import Barcode from './components/Barcode';
import IntakeForm from './components/IntakeForm';
import ResultManifest from './components/ResultManifest';
import HelpTutorial from './components/HelpTutorial';
import { ApiResponse, ApiSuccess } from './types';

function manifestNo() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(
    d.getHours()
  ).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
}

export default function App() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ApiSuccess | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(url: string) {
    setLoading(true);
    setResult(null);
    setError(null);
    try {
      const res = await fetch('/api/downloader?url=' + encodeURIComponent(url));
      const data: ApiResponse = await res.json();
      if (!data.status) {
        setError(data.message || 'Gagal memproses tautan.');
        return;
      }
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="masthead">
        <div>
          <Barcode />
          <span className="wordmark">shpayz download</span>
        </div>
        <span className="tag">All In One Downloader</span>
      </div>

      <div className="strip">
        <span>manifest no. {manifestNo()}</span>
        <span>loket · all-in-one</span>
      </div>

      <div className="hero">
        <h1>
          Your Link, <em>In Process.</em>
        </h1>
        <p>
          Paste Your Link And Download
        </p>
      </div>

      <div className="card">
        <IntakeForm loading={loading} onSubmit={handleSubmit} />
        {error && <p className="error">! {error}</p>}
        {result && <ResultManifest data={result} />}
      </div>

      <footer>
        <div className="footer-links">
          <Barcode seed="footer" bars={16} />
          <span>shpayz download &copy; {new Date().getFullYear()} muhmdtamam</span>
        </div>
        <a
          className="dev-info-link"
          href="https://me.shzpay.biz.id"
          target="_blank"
          rel="noopener noreferrer"
        >
          dev info
        </a>
      </footer>

      <HelpTutorial />
    </>
  );
}
