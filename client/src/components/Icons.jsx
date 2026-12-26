export function LogoIcon({ className = '' }) {
  return (
    <svg className={className} width="26" height="26" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <circle cx="16" cy="16" r="14" stroke="var(--accent)" strokeWidth="2.5" fill="var(--bg-elevated)" />
      <rect x="9.5" y="9" width="2.2" height="14" rx="1" fill="var(--text)" />
      <rect x="13" y="9" width="2.2" height="14" rx="1" fill="var(--text)" />
      <rect x="16.5" y="9" width="2.2" height="14" rx="1" fill="var(--text)" />
      <rect x="9" y="7" width="10.2" height="1.8" rx="0.9" fill="var(--six)" />
      <circle cx="20.5" cy="18.5" r="4.6" fill="var(--wicket)" />
      <path d="M17.6 21.4L23.4 15.6" stroke="#fef3c7" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function SunIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  );
}

export function MoonIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

export function TabIcon({ name }) {
  const props = { width: 19, height: 19, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  switch (name) {
    case 'feed':
      return <svg {...props}><path d="M4 6h16M4 12h16M4 18h10" /></svg>;
    case 'scorecard':
      return <svg {...props}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M9 4v16" /></svg>;
    case 'graphs':
      return <svg {...props}><path d="M4 19V5M4 19h16M8 15l4-5 4 3 4-6" /></svg>;
    case 'predict':
      return <svg {...props}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
    case 'chat':
      return <svg {...props}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>;
    case 'ask':
      return <svg {...props}><circle cx="12" cy="12" r="9" /><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01" /></svg>;
    case 'account':
      return <svg {...props}><circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" /></svg>;
    default:
      return <svg {...props}><circle cx="12" cy="12" r="6" /></svg>;
  }
}

export function BackIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
}
