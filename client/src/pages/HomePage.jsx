import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { matchHref } from '../lib/router.js';
import { readJson, writeJson } from '../lib/storage.js';
import { TopBar } from '../components/TopBar.jsx';
import { TeamBadge } from '../components/TeamBadge.jsx';
import { StateMessage } from '../components/StateMessage.jsx';
import { SkeletonLine } from '../components/Skeleton.jsx';

const MATCHES_CACHE_KEY = 'krikbuzz-matches';

export function HomePage({ theme, onToggleTheme }) {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);

  const loadMatches = useCallback(async () => {
    setError('');
    try {
      const body = await api('/api/matches');
      const list = body.matches || [];
      setMatches(list);
      writeJson(MATCHES_CACHE_KEY, list);
      setOffline(false);
    } catch (err) {
      const cached = readJson(MATCHES_CACHE_KEY);
      if (Array.isArray(cached) && cached.length) {
        setMatches(cached);
      }
      setOffline(!navigator.onLine);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMatches();
    const timer = window.setInterval(loadMatches, 20_000);
    const onOnline = () => { setOffline(false); loadMatches(); };
    const onOffline = () => setOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [loadMatches]);

  return (
    <div className="app-shell">
      <TopBar
        status={offline ? 'offline' : 'live'}
        connectionLabel={offline ? 'Offline' : 'Matches'}
        theme={theme}
        onToggleTheme={onToggleTheme}
      />
      <main className="page-container home-container">
        <div className="home-heading">
          <h1>Live &amp; Recent Matches</h1>
          <p className="muted small">Tap a match card to follow ball-by-ball updates.</p>
        </div>

        {offline && (
          <StateMessage
            tone="warn"
            title="Offline"
            detail={matches.length ? 'Showing cached matches.' : 'No cached match list available yet.'}
          />
        )}
        {error && !offline && (
          <StateMessage
            tone="error"
            title="Could not refresh matches"
            detail={error}
            action={<button type="button" className="btn" onClick={loadMatches}>Retry</button>}
          />
        )}

        {loading && !matches.length ? (
          <div className="match-card-grid">
            {[0, 1].map((i) => (
              <div key={i} className="card match-card">
                <SkeletonLine width="64px" height="18px" />
                <SkeletonLine width="80%" height="20px" />
                <SkeletonLine width="55%" height="20px" />
              </div>
            ))}
          </div>
        ) : matches.length === 0 ? (
          <StateMessage title="No matches found" detail="Check back soon for live cricket." />
        ) : (
          <div className="match-card-grid">
            {matches.map((item) => {
              const score = item.score || {};
              const isLive = item.status === 'live';
              const batting = item.battingTeam || item.teams?.[0];
              const bowling = item.bowlingTeam || item.teams?.find((t) => t !== batting) || item.teams?.[1];
              return (
                <a
                  key={item.matchId}
                  href={matchHref(item.matchId)}
                  className="card match-card"
                >
                  <div className="mc-top">
                    <span className={`mc-status ${isLive ? 'mc-live' : ''}`}>
                      {isLive && <span className="mc-live-dot" aria-hidden="true" />}
                      {isLive ? 'LIVE' : String(item.status || 'FINAL').toUpperCase()}
                    </span>
                    <span className="muted small tabular">
                      {item.matchId === 'demo' ? 'Demo' : 'Live Feed'}
                    </span>
                  </div>

                  <div className="mc-team-row">
                    <div className="mc-team-name">
                      <TeamBadge name={batting} size="sm" />
                      <strong>{batting || item.matchId}</strong>
                    </div>
                    <strong className="mc-score tabular">
                      {score.runs ?? 0}/{score.wickets ?? 0}{' '}
                      <span className="muted small">({score.overs ?? '0.0'})</span>
                    </strong>
                  </div>

                  {bowling && (
                    <div className="mc-team-row">
                      <div className="mc-team-name">
                        <TeamBadge name={bowling} size="sm" />
                        <span className="muted">{bowling}</span>
                      </div>
                      {score.target != null && (
                        <span className="muted small tabular">Target {score.target}</span>
                      )}
                    </div>
                  )}

                  {item.result?.text && (
                    <p className="mc-result">{item.result.text}</p>
                  )}
                  {!item.result?.text && item.inningsBreak && (
                    <p className="mc-result mc-break">Innings Break</p>
                  )}
                  {item.matchId !== 'demo' && !item.lastSeq && (
                    <p className="muted small mc-note">Ball-by-ball not available</p>
                  )}
                </a>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
