export function computeStreak(predictions = []) {
  // Server returns /predictions/me sorted newest first.
  const scored = predictions.filter((p) => p.status === 'scored');
  let streak = 0;
  for (const p of scored) {
    if (Number(p.points || 0) > 0) streak += 1;
    else break;
  }
  return streak;
}

export function buildPredictionReveal(predictions = [], lastScoredEvent = null) {
  const streak = computeStreak(predictions);
  let target = null;
  if (lastScoredEvent && lastScoredEvent.over != null) {
    target = predictions.find(
      (p) => p.cycle === lastScoredEvent.cycle
        && p.innings === lastScoredEvent.innings
        && p.over === lastScoredEvent.over
        && p.status === 'scored'
    );
  }
  if (!target) {
    target = predictions.find((p) => p.status === 'scored');
  }
  if (!target) return null;
  const actualRuns = target.actualRuns ?? lastScoredEvent?.runs ?? null;
  if (actualRuns === null || actualRuns === undefined) return null;
  const points = Number(target.points || 0);
  const outcome = points === 10 ? 'exact' : points === 3 ? 'adjacent' : 'miss';
  return {
    cycle: target.cycle,
    innings: target.innings,
    over: target.over,
    bucket: target.bucket,
    actualRuns,
    points,
    streak,
    outcome,
  };
}
