import { useState } from 'react';
import { TopBar } from '../components/TopBar.jsx';
import { Scoreboard } from '../components/Scoreboard.jsx';
import { StateMessage } from '../components/StateMessage.jsx';
import { BottomNav, tabLabel } from '../components/BottomNav.jsx';
import { Feed } from '../components/Feed.jsx';
import { ScorecardTab } from '../components/ScorecardTab.jsx';
import { Predict } from '../components/Predict.jsx';
import { Chat } from '../components/Chat.jsx';
import { Ask } from '../components/Ask.jsx';
import { Account } from '../components/Account.jsx';
import { useLiveMatch } from '../hooks/useLiveMatch.js';

const MOBILE_TABS = ['feed', 'scorecard', 'predict', 'chat', 'ask', 'account'];
const DESKTOP_LEFT_TABS = ['feed', 'scorecard', 'ask', 'account'];

export function MatchPage({ matchId, auth, setAuth, theme, onToggleTheme }) {
  const [tab, setTab] = useState('feed');
  const live = useLiveMatch({ matchId, auth });
  const connectionLabel = live.status === 'live' && live.balls.length === 0 ? 'Waiting' : live.status;

  return (
    <div className="app-shell">
      <TopBar
        status={live.status}
        connectionLabel={connectionLabel}
        theme={theme}
        onToggleTheme={onToggleTheme}
      />

      <main className="page-container">
        <Scoreboard match={live.match} status={live.status} eventFlash={live.eventFlash} />

        {live.status === 'error' && (
          <StateMessage
            tone="error"
            title="Could not load the match"
            detail={live.error}
            action={<button type="button" className="btn" onClick={live.retryLoad}>Retry</button>}
          />
        )}
        {live.status === 'offline' && (
          <StateMessage
            tone="warn"
            title="Offline"
            detail={live.match ? 'Showing the last synced scorecard.' : 'No cached scorecard is available yet.'}
            action={navigator.onLine ? <button type="button" className="btn" onClick={live.retryLoad}>Retry</button> : null}
          />
        )}
        {live.status === 'reconnecting' && (
          <StateMessage tone="warn" title="Reconnecting" detail="Missed balls are replayed automatically." />
        )}
        {live.liveError && (
          <StateMessage tone="warn" title="Some live data may be stale" detail={live.liveError} />
        )}

        <div className="desktop-subtabs" role="tablist" aria-label="Match sections">
          {DESKTOP_LEFT_TABS.map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={(DESKTOP_LEFT_TABS.includes(tab) ? tab : 'feed') === name}
              className={(DESKTOP_LEFT_TABS.includes(tab) ? tab : 'feed') === name ? 'active' : ''}
              onClick={() => setTab(name)}
            >
              {tabLabel(name, auth)}
            </button>
          ))}
        </div>

        <div className="match-grid">
          <div className="match-main-col">
            <div className={tab === 'feed' || !DESKTOP_LEFT_TABS.includes(tab) ? 'show-desktop' : 'hide-desktop'}>
              {tab === 'feed' && (
                <Feed
                  balls={live.balls}
                  summaries={live.summaries}
                  status={live.status}
                  hasMoreOlder={live.hasMoreOlder}
                  loadingOlder={live.loadingOlder}
                  onLoadOlder={live.loadOlderBalls}
                />
              )}
              {!DESKTOP_LEFT_TABS.includes(tab) && (
                <div className="desktop-only">
                  <Feed
                    balls={live.balls}
                    summaries={live.summaries}
                    status={live.status}
                    hasMoreOlder={live.hasMoreOlder}
                    loadingOlder={live.loadingOlder}
                    onLoadOlder={live.loadOlderBalls}
                  />
                </div>
              )}
            </div>
            {tab === 'scorecard' && (
              <ScorecardTab matchId={matchId} refreshToken={live.scorecardRefreshToken} />
            )}
            {tab === 'ask' && <Ask matchId={matchId} auth={auth} />}
            {tab === 'account' && <Account auth={auth} setAuth={setAuth} setMine={live.setMine} />}
            <div className="mobile-only">
              {tab === 'predict' && (
                <Predict
                  matchId={matchId}
                  match={live.match}
                  auth={auth}
                  mine={live.mine}
                  leaderboard={live.leaderboard}
                  refreshMine={live.refreshMine}
                />
              )}
              {tab === 'chat' && (
                <Chat
                  matchId={matchId}
                  auth={auth}
                  messages={live.messages}
                  onSent={live.appendMessage}
                />
              )}
            </div>
          </div>

          <aside className="match-side-col desktop-only" aria-label="Predictions and fan chat">
            <Predict
              matchId={matchId}
              match={live.match}
              auth={auth}
              mine={live.mine}
              leaderboard={live.leaderboard}
              refreshMine={live.refreshMine}
            />
            <Chat
              matchId={matchId}
              auth={auth}
              messages={live.messages}
              onSent={live.appendMessage}
            />
          </aside>
        </div>
      </main>

      <BottomNav tabs={MOBILE_TABS} activeTab={tab} onSelect={setTab} auth={auth} />
      <div className="sr-only" aria-live="polite" aria-atomic="true">{live.announced}</div>
    </div>
  );
}
