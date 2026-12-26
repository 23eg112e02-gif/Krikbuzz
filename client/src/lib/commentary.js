export function filterBalls(balls, filter = 'all') {
  if (filter === 'wickets') return balls.filter((b) => Boolean(b.wicket));
  if (filter === 'boundaries') return balls.filter((b) => !b.wicket && (b.runsBatter === 4 || b.runsBatter === 6));
  return balls;
}

export function ballChipInfo(ball) {
  if (ball.wicket) return { label: 'W', className: 'chip-w' };
  if (ball.extraType === 'wide') return { label: ball.totalRuns > 1 ? `${ball.totalRuns}Wd` : 'Wd', className: 'chip-extra' };
  if (ball.extraType === 'noball') return { label: ball.runsBatter > 0 ? `${ball.runsBatter}Nb` : 'Nb', className: 'chip-extra' };
  if (ball.runsBatter === 6) return { label: '6', className: 'chip-6' };
  if (ball.runsBatter === 4) return { label: '4', className: 'chip-4' };
  if (ball.runsBatter === 0) return { label: '0', className: 'chip-0' };
  return { label: String(ball.runsBatter), className: 'chip-run' };
}

function formatOvers(legalBalls) {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

export function buildFeedEntries(balls, filter = 'all') {
  if (!balls.length) return [];
  const filtered = filterBalls(balls, filter);
  if (filter !== 'all') {
    return [...filtered].reverse().map((ball) => ({ type: 'ball', key: `b-${ball.seq}`, ball }));
  }

  // Group by (cycle, innings, over) in ascending order to compute accurate over summaries & bowler figures.
  const overGroups = new Map();
  const bowlerTotals = new Map();
  const ordered = [...balls].sort((a, b) => a.seq - b.seq);

  for (const b of ordered) {
    const overKey = `${b.cycle ?? 1}:${b.innings ?? 1}:${b.over}`;
    if (!overGroups.has(overKey)) {
      overGroups.set(overKey, {
        key: overKey,
        cycle: b.cycle ?? 1,
        innings: b.innings ?? 1,
        over: b.over,
        runs: 0,
        wickets: 0,
        complete: false,
        score: null,
        battingTeam: b.battingTeam,
        bowler: b.bowler,
        bowlerFigures: null,
      });
    }
    const g = overGroups.get(overKey);
    g.runs += b.totalRuns ?? 0;
    if (b.wicket) g.wickets += 1;
    if (b.overComplete) g.complete = true;
    g.score = b.score;
    g.bowler = b.bowler;

    if (b.bowler) {
      const bKey = `${b.cycle ?? 1}:${b.innings ?? 1}:${b.bowler}`;
      if (!bowlerTotals.has(bKey)) bowlerTotals.set(bKey, { legalBalls: 0, runs: 0, wickets: 0 });
      const bw = bowlerTotals.get(bKey);
      const isLegal = b.isLegal !== undefined ? b.isLegal : !b.extraType;
      if (isLegal) bw.legalBalls += 1;
      bw.runs += b.totalRuns ?? 0;
      if (b.wicket) bw.wickets += 1;
      g.bowlerFigures = {
        name: b.bowler,
        overs: formatOvers(bw.legalBalls),
        runs: bw.runs,
        wickets: bw.wickets,
      };
    }
  }

  const entries = [];
  const emittedOverSummaries = new Set();
  for (let i = ordered.length - 1; i >= 0; i--) {
    const ball = ordered[i];
    const overKey = `${ball.cycle ?? 1}:${ball.innings ?? 1}:${ball.over}`;
    const group = overGroups.get(overKey);
    if (group?.complete && !emittedOverSummaries.has(overKey)) {
      emittedOverSummaries.add(overKey);
      entries.push({ type: 'summary', key: `o-${overKey}`, summary: group });
    }
    entries.push({ type: 'ball', key: `b-${ball.seq}`, ball });
  }
  return entries;
}
