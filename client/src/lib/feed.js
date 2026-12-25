export function mergeBalls(existing, incoming) {
  const bySeq = new Map();
  for (const ball of [...existing, ...incoming]) {
    if (ball?.seq != null && (!bySeq.has(ball.seq) || ball.type)) bySeq.set(ball.seq, ball);
  }
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
}

export function replaySince(lastSeq) {
  return Math.max(1, lastSeq - 30);
}
