import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { teamColor } from '../lib/teams.js';
import { StateMessage } from './StateMessage.jsx';
import { FeedSkeleton } from './Skeleton.jsx';

const W = 520;
const H = 220;
const PAD = { top: 20, right: 16, bottom: 32, left: 38 };

export function GraphsTab({ matchId, refreshToken }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedInnings, setSelectedInnings] = useState(null);

  const loadGraphs = useCallback(async () => {
    setError('');
    try {
      const body = await api(`/api/matches/${encodeURIComponent(matchId)}/graphs`);
      setData(body);
      if (body.innings?.length) {
        setSelectedInnings((prev) =>
          body.innings.some((i) => i.innings === prev) ? prev : body.innings.at(-1).innings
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
    loadGraphs();
  }, [loadGraphs]);

  useEffect(() => {
    if (refreshToken > 0) loadGraphs();
  }, [loadGraphs, refreshToken]);

  if (loading && !data) return <FeedSkeleton />;
  if (error && !data) {
    return (
      <StateMessage
        tone="error"
        title="Could not load graphs"
        detail={error}
        action={<button type="button" className="btn" onClick={loadGraphs}>Retry</button>}
      />
    );
  }
  if (!data?.innings?.length) {
    return <StateMessage title="No chart data yet" detail="Over graphs appear once balls are bowled." />;
  }

  const inningsList = data.innings;
  const active = inningsList.find((i) => i.innings === selectedInnings) || inningsList.at(-1);
  const maxOverRuns = Math.max(12, ...active.overs.map((o) => o.runs));
  const maxOversCount = Math.max(
    1,
    ...inningsList.map((i) => (i.overs.at(-1)?.over ?? 0))
  );
  const maxCumRuns = Math.max(
    20,
    ...inningsList.flatMap((i) => i.overs.map((o) => o.cumulativeRuns))
  );

  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  // Bar chart helpers
  const barCount = Math.max(active.overs.length, 1);
  const slotW = innerW / barCount;
  const barW = Math.max(6, Math.min(28, slotW * 0.68));
  const activeColor = teamColor(active.team).accent;

  // Worm helpers
  const wormX = (overNum) => PAD.left + (overNum / maxOversCount) * innerW;
  const wormY = (runs) => PAD.top + innerH - (runs / maxCumRuns) * innerH;

  return (
    <section className="card panel graphs-tab" aria-labelledby="graphs-heading">
      <div className="panel-head">
        <h1 id="graphs-heading">Match Graphs</h1>
        <span className="pill tabular">Game {data.game}</span>
      </div>

      <div className="graph-card">
        <div className="graph-head">
          <h2>Runs per Over</h2>
          {inningsList.length > 1 && (
            <div className="filter-pills" role="tablist" aria-label="Select innings for runs per over">
              {inningsList.map((inn) => (
                <button
                  key={inn.innings}
                  type="button"
                  role="tab"
                  aria-selected={inn.innings === active.innings}
                  className={`filter-pill ${inn.innings === active.innings ? 'active' : ''}`}
                  onClick={() => setSelectedInnings(inn.innings)}
                >
                  Inn {inn.innings}
                </button>
              ))}
            </div>
          )}
        </div>

        <svg
          className="chart-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-labelledby="rpo-title rpo-desc"
        >
          <title id="rpo-title">Runs per over for {active.team}</title>
          <desc id="rpo-desc">
            {active.overs.map((o) => `Over ${o.over}: ${o.runs} runs${o.wickets ? `, ${o.wickets} wicket(s)` : ''}`).join('. ')}
          </desc>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const val = Math.round(maxOverRuns * t);
            const y = PAD.top + innerH * (1 - t);
            return (
              <g key={t}>
                <line x1={PAD.left} y1={y} x2={W - PAD.right} y2={y} stroke="var(--border)" strokeDasharray="3 3" />
                <text x={PAD.left - 8} y={y + 4} textAnchor="end" className="svg-label">{val}</text>
              </g>
            );
          })}
          {active.overs.map((o, idx) => {
            const x = PAD.left + idx * slotW + (slotW - barW) / 2;
            const barH = (o.runs / maxOverRuns) * innerH;
            const y = PAD.top + innerH - barH;
            return (
              <g key={o.over}>
                <rect x={x} y={y} width={barW} height={Math.max(1, barH)} rx="3" fill={activeColor} />
                {Array.from({ length: o.wickets }).map((_, wi) => (
                  <circle
                    key={wi}
                    cx={x + barW / 2}
                    cy={Math.max(8, y - 7 - wi * 9)}
                    r="3.8"
                    fill="var(--wicket)"
                    stroke="var(--bg-surface)"
                    strokeWidth="1"
                  />
                ))}
                <text x={x + barW / 2} y={H - 10} textAnchor="middle" className="svg-label">{o.over}</text>
              </g>
            );
          })}
        </svg>

        <details className="chart-alt">
          <summary>Text alternative: Runs per over table</summary>
          <table className="mini-table tabular">
            <thead>
              <tr>
                <th scope="col">Over</th>
                <th scope="col">Runs</th>
                <th scope="col">Wickets</th>
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {active.overs.map((o) => (
                <tr key={o.over}>
                  <td>{o.over}</td>
                  <td>{o.runs}</td>
                  <td>{o.wickets}</td>
                  <td>{o.cumulativeRuns}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </div>

      <div className="graph-card">
        <div className="graph-head">
          <h2>Worm Comparison</h2>
          <div className="worm-legend">
            {inningsList.map((inn) => (
              <span key={inn.innings} className="legend-item">
                <span className="legend-swatch" style={{ backgroundColor: teamColor(inn.team).accent }} aria-hidden="true" />
                {inn.team}
              </span>
            ))}
          </div>
        </div>

        <svg
          className="chart-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-labelledby="worm-title worm-desc"
        >
          <title id="worm-title">Cumulative runs worm comparison</title>
          <desc id="worm-desc">
            {inningsList.map((inn) => `${inn.team} reached ${inn.overs.at(-1)?.cumulativeRuns ?? 0} runs after ${inn.overs.at(-1)?.over ?? 0} overs`).join('. ')}
          </desc>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const val = Math.round(maxCumRuns * t);
            const y = PAD.top + innerH * (1 - t);
            return (
              <g key={t}>
                <line x1={PAD.left} y1={y} x2={W - PAD.right} y2={y} stroke="var(--border)" strokeDasharray="3 3" />
                <text x={PAD.left - 8} y={y + 4} textAnchor="end" className="svg-label">{val}</text>
              </g>
            );
          })}
          {inningsList.map((inn) => {
            const color = teamColor(inn.team).accent;
            const points = [
              `${wormX(0)},${wormY(0)}`,
              ...inn.overs.map((o) => `${wormX(o.over)},${wormY(o.cumulativeRuns)}`),
            ].join(' ');
            return (
              <g key={inn.innings}>
                <polyline fill="none" stroke={color} strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round" points={points} />
                {inn.overs.filter((o) => o.wickets > 0).map((o) => (
                  <circle
                    key={o.over}
                    cx={wormX(o.over)}
                    cy={wormY(o.cumulativeRuns)}
                    r="4.2"
                    fill="var(--wicket)"
                    stroke="var(--bg-surface)"
                    strokeWidth="1.2"
                  />
                ))}
              </g>
            );
          })}
          {Array.from({ length: Math.min(maxOversCount, 6) }).map((_, i, arr) => {
            const ov = Math.max(1, Math.round(((i + 1) / arr.length) * maxOversCount));
            return (
              <text key={ov} x={wormX(ov)} y={H - 10} textAnchor="middle" className="svg-label">
                {ov}
              </text>
            );
          })}
        </svg>

        <details className="chart-alt">
          <summary>Text alternative: Cumulative score summary</summary>
          <ul className="sc-partner-list tabular">
            {inningsList.map((inn) => (
              <li key={inn.innings}>
                <span>{inn.team} (Inn {inn.innings})</span>
                <strong>{inn.overs.at(-1)?.cumulativeRuns ?? 0} runs in {inn.overs.at(-1)?.over ?? 0} ov</strong>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </section>
  );
}
