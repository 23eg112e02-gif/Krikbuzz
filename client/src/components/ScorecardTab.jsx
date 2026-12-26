import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { StateMessage } from './StateMessage.jsx';
import { FeedSkeleton } from './Skeleton.jsx';
import { TeamBadge } from './TeamBadge.jsx';

export function ScorecardTab({ matchId, refreshToken }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedInnings, setSelectedInnings] = useState(null);

  const loadScorecard = useCallback(async () => {
    setError('');
    try {
      const body = await api(`/api/matches/${encodeURIComponent(matchId)}/scorecard`);
      setData(body);
      const inningsList = body.scorecard?.innings || [];
      if (inningsList.length) {
        setSelectedInnings((prev) =>
          inningsList.some((i) => i.innings === prev) ? prev : inningsList.at(-1).innings
        );
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    setLoading(true);
    setData(null);
    setSelectedInnings(null);
    loadScorecard();
  }, [loadScorecard]);

  useEffect(() => {
    if (refreshToken > 0) loadScorecard();
  }, [loadScorecard, refreshToken]);

  if (loading && !data) return <FeedSkeleton />;
  if (error && !data) {
    return (
      <StateMessage
        tone="error"
        title="Could not load scorecard"
        detail={error}
        action={<button type="button" className="btn" onClick={loadScorecard}>Retry</button>}
      />
    );
  }
  const inningsList = data?.scorecard?.innings;
  if (!data?.available || !Array.isArray(inningsList) || !inningsList.length) {
    return (
      <StateMessage
        title="Scorecard not available yet"
        detail="Full batting and bowling tables appear once ball-by-ball data is available."
      />
    );
  }

  const current = inningsList.find((i) => i.innings === selectedInnings) || inningsList.at(-1);

  return (
    <section className="card panel scorecard-tab" aria-labelledby="scorecard-heading">
      <div className="panel-head">
        <h1 id="scorecard-heading">Scorecard</h1>
        <span className="pill tabular">Game {data.scorecard.game}</span>
      </div>

      {inningsList.length > 1 && (
        <div className="segmented" role="tablist" aria-label="Innings switcher">
          {inningsList.map((inn) => (
            <button
              key={inn.innings}
              type="button"
              role="tab"
              aria-selected={inn.innings === current.innings}
              className={inn.innings === current.innings ? 'active' : ''}
              onClick={() => setSelectedInnings(inn.innings)}
            >
              <span className="tab-team-chip">
                <TeamBadge name={inn.battingTeam} size="sm" />
                <span>{inn.battingTeam}</span>
              </span>
            </button>
          ))}
        </div>
      )}

      <div className="sc-innings-banner">
        <div className="sc-innings-team">
          <TeamBadge name={current.battingTeam} size="md" />
          <strong>{current.battingTeam}</strong>
        </div>
        <div className="sc-innings-total tabular">
          <strong>{current.total.runs}/{current.total.wickets}</strong>{' '}
          <span className="muted">({current.total.overs})</span>
        </div>
      </div>

      <div className="sc-table-wrap">
        <table className="sc-table tabular" aria-label={`${current.battingTeam} batting`}>
          <thead>
            <tr>
              <th scope="col">Batter</th>
              <th scope="col">R</th>
              <th scope="col">B</th>
              <th scope="col">4s</th>
              <th scope="col">6s</th>
              <th scope="col">SR</th>
            </tr>
          </thead>
          <tbody>
            {current.batting.map((b) => (
              <tr key={b.name}>
                <td className="sc-name-cell">
                  <span className="sc-player-name">{b.name}</span>
                  <span className="sc-subtext">{b.status === 'out' ? b.dismissal : 'not out'}</span>
                </td>
                <td><strong>{b.runs}</strong></td>
                <td>{b.balls}</td>
                <td>{b.fours}</td>
                <td>{b.sixes}</td>
                <td>{Number(b.strikeRate).toFixed(0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="sc-summary-row tabular">
        <span>Extras</span>
        <span>
          <strong>{current.extras.total}</strong>{' '}
          <span className="muted small">(wd {current.extras.wides}, nb {current.extras.noBalls})</span>
        </span>
      </div>
      <div className="sc-summary-row sc-total-row tabular">
        <span>Total</span>
        <span>
          <strong>{current.total.runs}/{current.total.wickets}</strong>{' '}
          <span className="muted small">({current.total.overs} ov, RR {Number(current.total.runRate).toFixed(2)})</span>
        </span>
      </div>

      {current.yetToBat?.length > 0 && (
        <div className="sc-block">
          <h2>Yet to bat</h2>
          <p className="muted small sc-inline-list">{current.yetToBat.join(', ')}</p>
        </div>
      )}

      <div className="sc-block">
        <h2>Bowling</h2>
        <div className="sc-table-wrap">
          <table className="sc-table tabular" aria-label={`${current.bowlingTeam} bowling`}>
            <thead>
              <tr>
                <th scope="col">Bowler</th>
                <th scope="col">O</th>
                <th scope="col">M</th>
                <th scope="col">R</th>
                <th scope="col">W</th>
                <th scope="col">Eco</th>
              </tr>
            </thead>
            <tbody>
              {current.bowling.map((bw) => (
                <tr key={bw.name}>
                  <td className="sc-name-cell">
                    <span className="sc-player-name">{bw.name}</span>
                    {(bw.wides > 0 || bw.noBalls > 0) && (
                      <span className="sc-subtext">wd {bw.wides}, nb {bw.noBalls}</span>
                    )}
                  </td>
                  <td>{bw.overs}</td>
                  <td>{bw.maidens}</td>
                  <td>{bw.runs}</td>
                  <td><strong>{bw.wickets}</strong></td>
                  <td>{Number(bw.economy).toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {current.fallOfWickets?.length > 0 && (
        <div className="sc-block">
          <h2>Fall of wickets</h2>
          <p className="sc-fow-list tabular">
            {current.fallOfWickets.map((f) => (
              <span key={f.wicket} className="fow-chip">
                {f.runs}-{f.wicket} ({f.batter}, {f.over})
              </span>
            ))}
          </p>
        </div>
      )}

      {current.partnerships?.length > 0 && (
        <div className="sc-block">
          <h2>Partnerships</h2>
          <ul className="sc-partner-list tabular">
            {current.partnerships.map((p, idx) => (
              <li key={idx}>
                <span className="sc-partner-names">{p.batter1} &amp; {p.batter2}</span>
                <span><strong>{p.runs}</strong> <span className="muted">({p.balls})</span></span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
