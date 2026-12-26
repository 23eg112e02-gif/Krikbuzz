import { useEffect, useMemo, useRef, useState } from 'react';
import { StateMessage } from './StateMessage.jsx';
import { FeedSkeleton } from './Skeleton.jsx';
import { ballChipInfo, buildFeedEntries } from '../lib/commentary.js';
import { COMMENTARY_LANGUAGES, formatCommentaryLine, readCommentaryLang, writeCommentaryLang } from '../lib/commentaryLang.js';

export function Feed({
  balls,
  summaries = [],
  status,
  hasMoreOlder = false,
  loadingOlder = false,
  onLoadOlder,
  highlightedLabel = null,
}) {
  const [filter, setFilter] = useState('all');
  const [lang, setLang] = useState(readCommentaryLang);
  const [readingOlder, setReadingOlder] = useState(false);
  const [displayBalls, setDisplayBalls] = useState(balls);
  const [pendingCount, setPendingCount] = useState(0);
  const headingRef = useRef(null);
  const maxSeenSeqRef = useRef(balls.at(-1)?.seq ?? 0);

  const changeLang = (next) => {
    setLang(writeCommentaryLang(next));
  };

  useEffect(() => {
    const onScroll = () => {
      const scrolledDown = window.scrollY > 280;
      setReadingOlder(scrolledDown);
      if (!scrolledDown) {
        setDisplayBalls(balls);
        setPendingCount(0);
        maxSeenSeqRef.current = balls.at(-1)?.seq ?? 0;
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [balls]);

  useEffect(() => {
    if (!balls.length) {
      setDisplayBalls([]);
      setPendingCount(0);
      maxSeenSeqRef.current = 0;
      return;
    }

    const latestIncomingSeq = balls.at(-1)?.seq ?? 0;
    const oldestDisplaySeq = displayBalls[0]?.seq ?? Infinity;
    const oldestIncomingSeq = balls[0]?.seq ?? Infinity;
    const loadedOlder = oldestIncomingSeq < oldestDisplaySeq;

    if (!readingOlder || !displayBalls.length) {
      setDisplayBalls(balls);
      setPendingCount(0);
      maxSeenSeqRef.current = latestIncomingSeq;
      return;
    }

    // Always allow older balls to append smoothly when the user taps "Load older",
    // and always merge updated commentary onto already-visible balls.
    if (loadedOlder || latestIncomingSeq <= maxSeenSeqRef.current) {
      const visibleMax = maxSeenSeqRef.current;
      const mergedVisible = balls.filter((b) => b.seq <= visibleMax);
      setDisplayBalls(mergedVisible);
      return;
    }

    const newerCount = balls.filter((b) => b.seq > maxSeenSeqRef.current).length;
    setPendingCount(newerCount);
    // Keep live commentary updates for balls currently displayed without shifting scroll.
    const visibleMax = maxSeenSeqRef.current;
    setDisplayBalls(balls.filter((b) => b.seq <= visibleMax));
  }, [balls, displayBalls.length, readingOlder]);

  const flushNewBalls = () => {
    setDisplayBalls(balls);
    setPendingCount(0);
    maxSeenSeqRef.current = balls.at(-1)?.seq ?? 0;
    headingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const entries = useMemo(() => buildFeedEntries(displayBalls, filter), [displayBalls, filter]);

  if (!balls.length && status === 'loading') return <FeedSkeleton />;
  if (!balls.length) {
    return (
      <StateMessage
        title="No balls yet"
        detail="Ball-by-ball commentary will appear here as deliveries arrive."
      />
    );
  }

  return (
    <section className="card panel commentary-panel" aria-labelledby="feed-heading">
      <div className="panel-head">
        <h1 id="feed-heading" ref={headingRef}>Commentary</h1>
        <div className="lang-pills" role="group" aria-label="Commentary language">
          {COMMENTARY_LANGUAGES.map((opt) => (
            <button
              key={opt.code}
              type="button"
              aria-label={opt.aria}
              aria-pressed={lang === opt.code}
              className={`filter-pill ${lang === opt.code ? 'active' : ''}`}
              onClick={() => changeLang(opt.code)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="filter-bar">
        <div className="filter-pills" role="tablist" aria-label="Commentary filter">
          {[
            ['all', 'All'],
            ['wickets', 'Wickets'],
            ['boundaries', 'Boundaries'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              className={`filter-pill ${filter === key ? 'active' : ''}`}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {summaries.length > 0 && (
        <aside className="innings-summary-card" aria-label="Innings summary">
          <div className="summary-tag">Innings {summaries[0].innings} Summary</div>
          <p className="summary-headline">{summaries[0].headline}</p>
          {summaries[0].highlights?.length > 0 && (
            <ul className="summary-highlights">
              {summaries[0].highlights.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          )}
        </aside>
      )}

      {pendingCount > 0 && (
        <div className="new-balls-banner">
          <button type="button" className="btn btn-primary new-balls-btn" onClick={flushNewBalls}>
            {pendingCount} new ball{pendingCount === 1 ? '' : 's'} · Jump to latest
          </button>
        </div>
      )}

      {entries.length === 0 ? (
        <p className="muted small">No {filter} in the loaded balls yet.</p>
      ) : (
        <ol className="ball-feed">
          {entries.map((entry) => {
            if (entry.type === 'summary') {
              const s = entry.summary;
              return (
                <li key={entry.key} className="over-summary-row tabular">
                  <div className="over-summary-top">
                    <strong>End of Over {s.over}</strong>
                    <span className="over-summary-score">
                      {s.runs} run{s.runs === 1 ? '' : 's'}
                      {s.wickets > 0 ? `, ${s.wickets} wkt${s.wickets === 1 ? '' : 's'}` : ''}
                      {s.score ? ` · ${s.battingTeam} ${s.score.runs}/${s.score.wickets}` : ''}
                    </span>
                  </div>
                  {s.bowlerFigures && (
                    <div className="over-summary-bowler muted small">
                      {s.bowlerFigures.name}: {s.bowlerFigures.overs}-{s.bowlerFigures.runs}-{s.bowlerFigures.wickets}
                    </div>
                  )}
                </li>
              );
            }

            const ball = entry.ball;
            const chip = ballChipInfo(ball);
            const isHighlighted = highlightedLabel && ball.label === highlightedLabel;
            return (
              <li
                key={entry.key}
                data-ball-label={ball.label}
                className={`ball-row ${ball.wicket ? 'is-wicket' : ''} ${isHighlighted ? 'is-highlighted' : ''}`}
              >
                <span className="ball-label tabular">{ball.label}</span>
                <span className={`ball-chip tabular ${chip.className}`}>{chip.label}</span>
                <p className="ball-text">
                  {ball.batter && ball.bowler && (
                    <strong className="ball-actors">{ball.bowler} to {ball.batter}: </strong>
                  )}
                  {formatCommentaryLine(ball, lang)}
                </p>
              </li>
            );
          })}
        </ol>
      )}

      {hasMoreOlder && onLoadOlder && (
        <div className="load-older-wrap">
          <button
            type="button"
            className="btn load-older-btn"
            disabled={loadingOlder}
            onClick={() => onLoadOlder()}
          >
            {loadingOlder ? 'Loading older balls...' : 'Load older'}
          </button>
        </div>
      )}
    </section>
  );
}
