import { BackIcon, LogoIcon, MoonIcon, SunIcon } from './Icons.jsx';

export function TopBar({ status, connectionLabel, theme, onToggleTheme, showBack = false, onBack }) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="topbar-left">
          {showBack && (
            <button type="button" className="icon-btn back-btn" onClick={onBack} aria-label="All matches">
              <BackIcon />
            </button>
          )}
          <a href="#/matches" className="brand" onClick={(e) => { if (onBack) { e.preventDefault(); onBack(); } }}>
            <LogoIcon />
            <span className="brand-name">Krikbuzz <em>Live</em></span>
          </a>
        </div>
        <div className="topbar-right">
          {status && (
            <div className={`conn-pill conn-${status}`} role="status" aria-live="polite">
              <span className="conn-dot" aria-hidden="true" />
              <span className="conn-text">{connectionLabel}</span>
            </div>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
          >
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
        </div>
      </div>
    </header>
  );
}
