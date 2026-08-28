import { useState } from 'react';

const STEPS = [
  'Choose the downloader service you want',
  'Paste the link',
  'Click Process',
  'Once conversion is done, download your media',
];

export default function HelpTutorial() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="help-fab"
        onClick={() => setOpen(true)}
        aria-label="How to use"
        title="How to use"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9.5" />
          <line x1="12" y1="10.5" x2="12" y2="16" />
          <circle cx="12" cy="7.4" r="0.9" fill="currentColor" stroke="none" />
        </svg>
      </button>

      {open && (
        <div className="help-overlay" onClick={() => setOpen(false)}>
          <div className="help-modal" onClick={(e) => e.stopPropagation()}>
            <div className="help-modal-head">
              <span>How to use shpayz download</span>
              <button type="button" className="help-close" onClick={() => setOpen(false)} aria-label="Close">
                ×
              </button>
            </div>
            <ol className="help-steps">
              {STEPS.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </>
  );
}
