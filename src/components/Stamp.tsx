export default function Stamp({ label = 'DITERIMA' }: { label?: string }) {
  const id = 'stamp-arc';
  return (
    <svg className="stamp" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <path id={id} d="M 12,50 A 38,38 0 1 1 88,50" fill="none" />
      </defs>
      <circle cx="50" cy="50" r="44" fill="none" stroke="var(--red)" strokeWidth="2.2" />
      <circle cx="50" cy="50" r="37" fill="none" stroke="var(--red)" strokeWidth="1" />
      <text fill="var(--red)" fontSize="10.5" fontFamily="'Space Grotesk', sans-serif" fontWeight="700" letterSpacing="1.5">
        <textPath href={`#${id}`} startOffset="50%" textAnchor="middle">
          {label}
        </textPath>
      </text>
      <text
        x="50"
        y="63"
        textAnchor="middle"
        fill="var(--red)"
        fontSize="8"
        fontFamily="'IBM Plex Mono', monospace"
      >
        SHPAYXZ
      </text>
    </svg>
  );
}
