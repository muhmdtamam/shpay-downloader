type Platform = {
  name: string;
  color: string;
  icon: JSX.Element;
};

const PLATFORMS: Platform[] = [
  {
    name: 'YouTube',
    color: '#c4302b',
    icon: (
      <>
        <rect x="2" y="5.5" width="20" height="13" rx="4" />
        <path d="M10.5 9.3v5.4l5-2.7z" fill="var(--card)" stroke="none" />
      </>
    ),
  },
  {
    name: 'TikTok',
    color: '#111111',
    icon: (
      <path d="M14 3v10.6a2.9 2.9 0 1 1-2.4-2.86M14 3c.3 2.1 1.9 3.7 4 3.9M14 6.9c.9.7 2 1.1 3.2 1.1" />
    ),
  },
  {
    name: 'Douyin',
    color: '#25f4ee',
    icon: (
      <path d="M14 3v10.6a2.9 2.9 0 1 1-2.4-2.86M14 3c.3 2.3 2.1 4 4.4 4.1M14 3h1.6" />
    ),
  },
  {
    name: 'Instagram',
    color: '#c13584',
    icon: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4.2" />
        <circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" stroke="none" />
      </>
    ),
  },
  {
    name: 'Facebook',
    color: '#1877f2',
    icon: (
      <path d="M15.5 8.2h-2c-.6 0-1.1.5-1.1 1.1V11h3l-.4 3h-2.6v7h-3v-7H7.5v-3h1.9V9c0-2.1 1.5-3.6 3.6-3.6h2.5z" />
    ),
  },
  {
    name: 'Snapchat',
    color: '#fffc00',
    icon: (
      <path d="M12 3c2.5 0 4.3 2 4.3 4.6 0 1 0 2.1.2 2.9.5.2 1 .1 1.4-.1.4-.2.9 0 1 .5.1.5-.2.9-.6 1.1-.5.2-1.2.5-1.2 1 0 .8 1.8 1.5 2.7 1.7.3.1.5.4.4.8-.2.7-1.3 1-2.1 1.2-.2.5-.4 1-1 1-.5 0-1.1-.2-1.9-.1-.8.1-1.4.9-2.7.9-1.3 0-2-.8-2.7-.9-.8-.1-1.4.1-1.9.1-.6 0-.8-.5-1-1-.8-.2-1.9-.5-2.1-1.2-.1-.4.1-.7.4-.8.9-.2 2.7-.9 2.7-1.7 0-.5-.7-.8-1.2-1-.4-.2-.7-.6-.6-1.1.1-.5.6-.7 1-.5.4.2.9.3 1.4.1.2-.8.2-1.9.2-2.9C7.7 5 9.5 3 12 3z" />
    ),
  },
  {
    name: 'Spotify',
    color: '#1db954',
    icon: (
      <>
        <circle cx="12" cy="12" r="9.2" />
        <path d="M7 10.2c3-.8 6.6-.6 9 .8M7.6 13.2c2.5-.6 5.5-.4 7.6.8M8.2 16c2-.5 4.3-.3 6 .6" strokeWidth="1.3" />
      </>
    ),
  },
  {
    name: 'Twitter / X',
    color: '#0a0a0a',
    icon: <path d="M4 4l16 16M20 4L4 20" strokeWidth="2" />,
  },
  {
    name: 'SoundCloud',
    color: '#ff5500',
    icon: (
      <>
        <path d="M3 14v3M6 12v5M9 10v7" strokeLinecap="round" />
        <path d="M12 8v9h6.5a3.3 3.3 0 0 0 .4-6.6 4.2 4.2 0 0 0-7.9-1.4" />
      </>
    ),
  },
  {
    name: 'Bluesky',
    color: '#0085ff',
    icon: (
      <path d="M12 8.5c-1-2-3.4-4-5.5-4-.8 0-1.5.4-1.5 1.6 0 3 4 6.5 7 8.9 3-2.4 7-5.9 7-8.9 0-1.2-.7-1.6-1.5-1.6-2.1 0-4.5 2-5.5 4z" />
    ),
  },
  {
    name: 'Pinterest',
    color: '#e60023',
    icon: (
      <>
        <circle cx="12" cy="12" r="9.2" />
        <path d="M9.5 18c.6-1.8 1.4-4.6 1.4-4.6m0 0c-.4-.7-.4-2.4.5-2.4 1 0 1.1 1 .8 2.2-.2 1 .5 1.9 1.5 1.9 1.8 0 3-2 3-4.4 0-1.9-1.5-3.4-3.9-3.4-3 0-4.6 2.1-4.6 4.2 0 .8.3 1.6.9 2" strokeLinecap="round" />
      </>
    ),
  },
  {
    name: 'CapCut',
    color: '#000000',
    icon: (
      <>
        <circle cx="7" cy="6" r="2.2" />
        <circle cx="7" cy="18" r="2.2" />
        <path d="M8.8 7.4L18 17M8.8 16.6L18 7" />
      </>
    ),
  },
  {
    name: 'Terabox',
    color: '#1c6dd0',
    icon: (
      <>
        <path d="M12 3l8 4.4v9.2L12 21l-8-4.4V7.4z" />
        <path d="M4 7.4L12 12l8-4.6M12 12v9" />
      </>
    ),
  },
  {
    name: 'Videy',
    color: '#7c3aed',
    icon: (
      <>
        <rect x="2.5" y="4.5" width="19" height="15" rx="3.2" />
        <path d="M10 9.2v5.6l4.8-2.8z" fill="var(--card)" stroke="none" />
      </>
    ),
  },
];

export default function PlatformIcons({ onPick }: { onPick?: (name: string) => void }) {
  return (
    <div className="platforms" role="group" aria-label="Platform yang didukung">
      {PLATFORMS.map((p) => (
        <button
          key={p.name}
          type="button"
          className="platform-btn"
          title={p.name}
          aria-label={p.name}
          style={{ ['--pf' as string]: p.color }}
          onClick={() => onPick?.(p.name)}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
            {p.icon}
          </svg>
        </button>
      ))}
    </div>
  );
}
