import { useEffect, useState } from 'react';
import { TopBar } from '../components/TopBar.jsx';
import { Scoreboard } from '../components/Scoreboard.jsx';
import { StateMessage } from '../components/StateMessage.jsx';
import { BottomNav, tabLabel } from '../components/BottomNav.jsx';
import { Feed } from '../components/Feed.jsx';
import { ScorecardTab } from '../components/ScorecardTab.jsx';
import { GraphsTab } from '../components/GraphsTab.jsx';
import { Predict } from '../components/Predict.jsx';
import { Chat } from '../components/Chat.jsx';
import { Ask } from '../components/Ask.jsx';
import { Account } from '../components/Account.jsx';
import { MissedBanner } from '../components/MissedBanner.jsx';
import { useLiveMatch } from '../hooks/useLiveMatch.js';
import { canPredictMatch } from '../lib/router.js';

export function MatchPage({ matchId, auth, setAuth, theme, onToggleTheme, onBack }) {
  const [tab, setTab] = useState('feed');
  const [highlightedLabel, setHighlightedLabel] = useState(null);
  const live = useLiveMatch({ matchId, auth });
  const showPredict = canPredictMatch(matchId, live.match, live.balls.length);

  const jumpToBall = async (label) => {
    setTab('feed');
    setHighlightedLabel(label);
    let found = live.balls.some((b) => b.label === label);
    let cursor = live.balls[0]?.seq ?? null;
    let attempts = 0;
    while (!found && attempts < 5 && cursor && cursor > 1) {
      const older = await live.loadOlderBalls(cursor);
      attempts += 1;
      if (!older.length) break;
      cursor = older[0].seq;
      found = older.some((b) => b.label === label);
    }
    window.setTimeout(() => {
      const el = document.querySelector(`[data-ball-label="${CSS.escape(label)}"]`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
    window.setTimeout(() => {
      setHighlightedLabel((curr) => (curr === label ? null : curr));
    }, 3500);
  };
  const noBallByBall = matchId !== 'demo' && live.match && Number(live.match.lastSeq || 0) === 0 && live.balls.length === 0;

  const mobileTabs = showPredict
    ? ['feed', 'scorecard', 'graphs', 'predict', 'chat', 'ask', 'account']
    : ['feed', 'scorecard', 'graphs', 'chat', 'ask', 'account'];
  const desktopLeftTabs = ['feed', 'scorecard', 'graphs', 'ask', 'account'];

  useEffect(() => {
    if (!showPredict && tab === 'predict') setTab('feed');
  }, [showPredict, tab]);

  const connectionLabel = live.status === 'live' && live.balls.length === 0
    ? (noBallByBall ? 'Score only' : 'Waiting')
    : live.status;

  return (
    <div className="app-shell">
      <TopBar
        status={live.status}
        connectionLabel={connectionLabel}
        theme={theme}
        onToggleTheme={onToggleTheme}
        showBack
        onBack={onBack}
      />

      <main className="page-container">
        <Scoreboard match={live.match} status={live.status} eventFlash={live.eventFlash} />

        {live.missedSummary && (
          <MissedBanner summary={live.missedSummary} onDismiss={live.dismissMissed} />
        )}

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
          {desktopLeftTabs.map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={(desktopLeftTabs.includes(tab) ? tab : 'feed') === name}
              className={(desktopLeftTabs.includes(tab) ? tab : 'feed') === name ? 'active' : ''}
              onClick={() => setTab(name)}
            >
              {tabLabel(name, auth)}
            </button>
          ))}
        </div>

        <div className="match-grid">
          <div className="match-main-col">
            <div className={tab === 'feed' || !desktopLeftTabs.includes(tab) ? 'show-desktop' : 'hide-desktop'}>
              {tab === 'feed' && (
                noBallByBall ? (
                  <StateMessage title="Ball-by-ball not available" detail="Only the match score is provided for this fixture." />
                ) : (
                  <Feed
                    balls={live.balls}
                    summaries={live.summaries}
                    status={live.status}
                    hasMoreOlder={live.hasMoreOlder}
                    loadingOlder={live.loadingOlder}
                    onLoadOlder={live.loadOlderBalls}
                    highlightedLabel={highlightedLabel}
                  />
                )
              )}
              {!desktopLeftTabs.includes(tab) && (
                <div className="desktop-only">
                  {noBallByBall ? (
                    <StateMessage title="Ball-by-ball not available" detail="Only the match score is provided for this fixture." />
                  ) : (
                    <Feed
                      balls={live.balls}
                      summaries={live.summaries}
                      status={live.status}
                      hasMoreOlder={live.hasMoreOlder}
                      loadingOlder={live.loadingOlder}
                      onLoadOlder={live.loadOlderBalls}
                    />
                  )}
                </div>
              )}
            </div>
            {tab === 'scorecard' && (
              <ScorecardTab matchId={matchId} refreshToken={live.scorecardRefreshToken} />
            )}
            {tab === 'graphs' && (
              <GraphsTab matchId={matchId} refreshToken={live.scorecardRefreshToken} />
            )}
            {tab === 'ask' && <Ask matchId={matchId} auth={auth} onJumpToBall={jumpToBall} />}
            {tab === 'account' && <Account auth={auth} setAuth={setAuth} setMine={live.setMine} />}
            <div className="mobile-only">
              {showPredict && tab === 'predict' && (
                <Predict
                  matchId={matchId}
                  match={live.match}
                  auth={auth}
                  mine={live.mine}
                  leaderboard={live.leaderboard}
                  lastScoredOver={live.lastScoredOver}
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
            {showPredict && (
              <Predict
                matchId={matchId}
                match={live.match}
                auth={auth}
                mine={live.mine}
                leaderboard={live.leaderboard}
                lastScoredOver={live.lastScoredOver}
                refreshMine={live.refreshMine}
              />
            )}
            <Chat
              matchId={matchId}
              auth={auth}
              messages={live.messages}
              onSent={live.appendMessage}
            />
          </aside>
        </div>
      </main>

      <BottomNav tabs={mobileTabs} activeTab={tab} onSelect={setTab} auth={auth} />
      <div className="sr-only" aria-live="polite" aria-atomic="true">{live.announced}</div>
    </div>
  );
}
