import { TeamBadge } from './TeamBadge.jsx';
import { ScoreboardSkeleton } from './Skeleton.jsx';

export function Scoreboard({ match, status, eventFlash }) {
  if (!match && status === 'loading') return <ScoreboardSkeleton />;
  if (!match) return null;

  const score = match.score || {};
  const battingTeam = match.battingTeam || match.teams?.[0] || 'Krikbuzz Live';
  const bowlingTeam = match.bowlingTeam || match.teams?.find((t) => t !== battingTeam) || '';
  const flashClass = eventFlash ? `flash-${eventFlash.kind}` : '';
  const flashLabel = eventFlash?.kind === 'wicket' ? 'WICKET' : eventFlash?.kind === 'six' ? 'SIX' : eventFlash?.kind === 'four' ? 'FOUR' : null;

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

      <div className="sb-metrics tabular">
        <div className="sb-metric">
          <span className="sb-metric-label">CRR</span>
          <strong>{Number(score.runRate || 0).toFixed(2)}</strong>
        </div>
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
    </section>
  );
}
