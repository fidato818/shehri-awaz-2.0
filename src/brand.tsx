import { useId, type ReactNode } from 'react';

/** The Shehri Awaz mark: a map pin (the place) sending out voice waves (the citizen's voice). */
export function LogoMark({ size = 32, tile = true }: { size?: number; tile?: boolean }) {
  const grad = `sa-pin-${useId().replace(/[^\w-]/g, '')}`;
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5eead4" />
          <stop offset="1" stopColor="#14b8a6" />
        </linearGradient>
      </defs>
      {tile && <rect width="64" height="64" rx="16" fill="#14302d" />}
      <path d="M26 51C26 51 12.5 38 12.5 27.5a13.5 13.5 0 0 1 27 0C39.5 38 26 51 26 51Z" fill={`url(#${grad})`} />
      <circle cx="26" cy="27.5" r="5.5" fill={tile ? '#14302d' : '#0d1b1a'} />
      <path d="M44 21.5a8.5 8.5 0 0 1 0 12" fill="none" stroke="#5eead4" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M48.5 16.5a15 15 0 0 1 0 22" fill="none" stroke="#5eead4" strokeWidth="3.2" strokeLinecap="round" opacity=".55" />
    </svg>
  );
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

export const TAB_ICONS = {
  home: (
    <Icon>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V20h5v-6h4v6h5V9.5" />
    </Icon>
  ),
  complaints: (
    <Icon>
      <rect x="4" y="3" width="16" height="18" rx="3" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </Icon>
  ),
  nearby: (
    <Icon>
      <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </Icon>
  ),
  alerts: (
    <Icon>
      <path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9Z" />
      <path d="M10 20a2.2 2.2 0 0 0 4 0" />
    </Icon>
  ),
  profile: (
    <Icon>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </Icon>
  ),
} as const;
