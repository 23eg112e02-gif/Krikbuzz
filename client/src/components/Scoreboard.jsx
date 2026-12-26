import { TeamBadge } from './TeamBadge.jsx';
import { ScoreboardSkeleton } from './Skeleton.jsx';

export function Scoreboard({ match, status, eventFlash }) {
  if (!match && status === 'loading') return <ScoreboardSkeleton />;
  if (!match) return null;

  const score = match.score || {};
  const header = match.header || null;
  const battingTeam = match.battingTeam || match.teams?.[0] || 'Krikbuzz Live';
  const bowlingTeam = match.bowlingTeam || match.teams?.find((t) => t !== battingTeam) || '';
  const flashClass = eventFlash ? `flash-${eventFlash.kind}` : '';
  const flashLabel = eventFlash?.kind === 'wicket' ? 'WICKET' : eventFlash?.kind === 'six' ? 'SIX' : eventFlash?.kind === 'four' ? 'FOUR' : null;
  const hasBatters = header && (header.striker || header.nonStriker);

  return (
    <section className={`card scoreboard-card ${flashClass}`} aria-label="Match scoreboard">
      <div className="sb-header">
        <div className="sb-matchup">
          <span className="sb-matchup-teams">
            {match.teams?.[0]} <span className="muted">vs</span> {match.teams?.[1]}
          </span>
          {match.game != null && (
            <span className="sb-badge tabular">
              G{match.game} · Inn {match.innings || 1}
            </span>
          )}
        </div>
        {flashLabel && (
          <span key={eventFlash.seq} className={`event-pill event-${eventFlash.kind}`} aria-hidden="true">
            {flashLabel}
          </span>
        )}
      </div>

      {match.result?.text && (
        <div className="result-banner" role="status">
          <strong>{match.result.text}</strong>
        </div>
      )}
      {match.inningsBreak && !match.result?.text && (
        <div className="break-banner" role="status">
          <strong>Innings Break</strong>
          <span className="tabular"> · Target {score.runs + 1}</span>
        </div>
      )}

      <div className="sb-main">
        <div className="sb-batting">
          <TeamBadge name={battingTeam} size="lg" />
          <div className="sb-batting-info">
            <div className="sb-team-name">{battingTeam}</div>
            <div className="sb-score-line tabular">
              <strong className="sb-score">{score.runs ?? 0}/{score.wickets ?? 0}</strong>
              <span className="sb-overs">({score.overs ?? '0.0'})</span>
            </div>
          </div>
        </div>
        {bowlingTeam && (
          <div className="sb-bowling-tag">
            <TeamBadge name={bowlingTeam} size="sm" />
            <span className="muted">vs {bowlingTeam}</span>
          </div>
        )}
      </div>

      {header?.chaseText && !match.result?.text && (
        <p className="chase-line tabular">{header.chaseText}</p>
      )}

      <div className="sb-metrics tabular">
        <div className="sb-metric">
          <span className="sb-metric-label">CRR</span>
          <strong>{Number(header?.currentRunRate ?? score.runRate ?? 0).toFixed(2)}</strong>
        </div>
        {header?.requiredRate != null && (
          <div className="sb-metric">
            <span className="sb-metric-label">RRR</span>
            <strong>{Number(header.requiredRate).toFixed(2)}</strong>
          </div>
        )}
        {score.target != null && (
          <div className="sb-metric">
            <span className="sb-metric-label">Target</span>
            <strong>{score.target}</strong>
          </div>
        )}
        <div className="sb-metric">
          <span className="sb-metric-label">Overs</span>
          <strong>{match.oversPerInnings ?? 20}</strong>
        </div>
      </div>

      {hasBatters && (
        <div className="sb-live-grid">
          <div className="sb-players-table-wrap">
            <table className="mini-table tabular" aria-label="Current batters">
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
                {[header.striker, header.nonStriker].filter(Boolean).map((batter, idx) => (
                  <tr key={`${batter.name}-${idx}`}>
                    <td className={`player-cell ${batter.isNewBatter ? 'muted italic' : ''}`}>
                      {batter.name}{idx === 0 && !batter.isNewBatter ? '*' : ''}
                    </td>
                    <td><strong>{batter.runs}</strong></td>
                    <td>{batter.balls}</td>
                    <td>{batter.fours}</td>
                    <td>{batter.sixes}</td>
                    <td>{Number(batter.strikeRate || 0).toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {header.bowler && (
            <div className="sb-bowler-row tabular">
              <span className="sb-bowler-label">Bowling</span>
              <strong className="sb-bowler-name">{header.bowler.name}</strong>
              <span className="sb-bowler-figs">
                {header.bowler.overs} - {header.bowler.runs} - {header.bowler.wickets}
                <span className="muted"> (Econ {Number(header.bowler.economy || 0).toFixed(2)})</span>
              </span>
            </div>
          )}

          {header.thisOver?.length > 0 && (
            <div className="sb-over-row">
              <span className="sb-over-label tabular">Over {header.overNumber}</span>
              <div className="over-chips" aria-label={`This over: ${header.thisOver.map((c) => c.label).join(' ')}`}>
                {header.thisOver.map((chip) => (
                  <span key={chip.seq} className={`over-chip tabular over-chip-${chip.kind}`}>
                    {chip.label}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="sb-foot-stats tabular">
            {header.partnership && (
              <span>
                <span className="muted">P&apos;ship:</span>{' '}
                <strong>{header.partnership.runs}</strong> ({header.partnership.balls})
              </span>
            )}
            {header.lastWicket && (
              <span>
                <span className="muted">Last wkt:</span>{' '}
                <strong>{header.lastWicket.batter}</strong> {header.lastWicket.batterRuns}({header.lastWicket.batterBalls}) b {header.lastWicket.bowler} ({header.lastWicket.label})
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
