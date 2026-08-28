import { useState } from 'react';

const STEPS = ['Paste your link', 'Click process and wait', 'Once converted, your media is ready to download'];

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
            <div className="help-modal-foot">
              <span>&copy;2026 muhmdtamam</span>
              <a
                className="help-dev-btn"
                href="https://me.shzpay.biz.id"
                target="_blank"
                rel="noopener noreferrer"
              >
                dev info
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
