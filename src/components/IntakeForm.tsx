import { FormEvent, useEffect, useRef, useState } from 'react';
import PlatformIcons from './PlatformIcons';

const STEPS = ['menghubungi sumber...', 'membaca sinyal media...', 'menyusun manifest...'];

export default function IntakeForm({
  loading,
  onSubmit,
}: {
  loading: boolean;
  onSubmit: (url: string) => void;
}) {
  const [url, setUrl] = useState('');
  const [step, setStep] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval>>();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (loading) {
      setStep(0);
      timer.current = setInterval(() => setStep((s) => (s + 1) % STEPS.length), 900);
    } else if (timer.current) {
      clearInterval(timer.current);
    }
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [loading]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = url.trim();
    if (!trimmed || loading) return;
    onSubmit(trimmed);
  }

  async function handlePaste() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setUrl(text.trim());
    } catch {

    }
  }

  function handleClear() {
    setUrl('');
  }

  function handlePlatformPick() {
    inputRef.current?.focus();
  }

  return (
    <>
      <form className="intake" onSubmit={handleSubmit}>
        <div className="input-wrap">
          <input
            ref={inputRef}
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="tempel tautan di sini..."
            autoComplete="off"
            disabled={loading}
          />
          {!loading &&
            (url ? (
              <button
                type="button"
                className="inline-btn"
                onClick={handleClear}
                aria-label="Hapus tautan"
                title="Hapus"
              >
                ×
              </button>
            ) : (
              <button
                type="button"
                className="inline-btn text"
                onClick={handlePaste}
                aria-label="Tempel dari clipboard"
                title="Tempel"
              >
                paste
              </button>
            ))}
        </div>
        <button type="submit" disabled={loading}>
          {loading ? 'Memproses' : 'Proses'}
        </button>
      </form>
      {!loading && <PlatformIcons onPick={handlePlatformPick} />}
      {loading && (
        <>
          <div className="scan" />
          <p className="scan-label">{STEPS[step]}</p>
        </>
      )}
    </>
  );
}
