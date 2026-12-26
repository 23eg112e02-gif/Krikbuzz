export function mergeBalls(existing, incoming) {
  const bySeq = new Map();
  for (const ball of [...existing, ...incoming]) {
    if (ball?.seq == null) continue;
    bySeq.set(ball.seq, { ...bySeq.get(ball.seq), ...ball });
  }
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
}

export function replaySince(lastSeq) {
  return Math.max(1, lastSeq - 30);
}

export function reconnectDelay(attempt, random = Math.random) {
  const backoff = Math.min(30000, 500 * (2 ** Math.min(Math.max(attempt, 0), 16)));
  return backoff + Math.floor(random() * 500);
}

export function applyBallToMatch(match, ball) {
  if (!match) return match;

  let nextPredictableOver = match.nextPredictableOver;
  const isCurrentWindow = nextPredictableOver
    && ball.cycle === nextPredictableOver.cycle
    && ball.innings === nextPredictableOver.innings
    && ball.over >= nextPredictableOver.over;

  if (isCurrentWindow) {
    if (ball.inningsComplete || ball.over >= match.oversPerInnings) {
      nextPredictableOver = ball.innings === 1
        ? { cycle: ball.cycle, innings: 2, over: 1 }
        : { cycle: ball.cycle + 1, innings: 1, over: 1 };
    } else {
      nextPredictableOver = { cycle: ball.cycle, innings: ball.innings, over: ball.over + 1 };
    }
  }

  return {
    ...match,
    game: ball.inningsComplete && ball.innings === 2 ? ball.cycle + 1 : ball.cycle,
    innings: ball.inningsComplete ? (ball.innings === 1 ? 2 : 1) : ball.innings,
    battingTeam: ball.battingTeam ?? match.battingTeam,
    bowlingTeam: ball.bowlingTeam ?? match.bowlingTeam,
    score: ball.score ?? match.score,
    lastSeq: Math.max(match.lastSeq ?? 0, ball.seq ?? 0),
    nextPredictableOver,
    inningsComplete: Boolean(ball.inningsComplete),
    inningsBreak: ball.inningsBreak !== undefined ? Boolean(ball.inningsBreak) : Boolean(ball.inningsComplete && ball.innings === 1),
    result: ball.result !== undefined ? ball.result : (ball.inningsComplete && ball.innings === 2 ? match.result : null),
    header: ball.header ?? match.header,
  };
}
