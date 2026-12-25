// Pure functions. Every number on the scoreboard comes from here and only from balls.
export const formatOvers = (legalBalls) => `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;

export const runRate = (runs, legalBalls) =>
  legalBalls === 0 ? 0 : Math.round((runs * 600) / legalBalls) / 100;

export function summarize(balls) {
  let runs = 0, wickets = 0, legalBalls = 0;
  for (const b of balls) {
    runs += b.totalRuns;
    if (b.wicket) wickets += 1;
    if (b.isLegal) legalBalls += 1;
  }
  return { runs, wickets, legalBalls, overs: formatOvers(legalBalls), runRate: runRate(runs, legalBalls) };
}

export const bucketFor = (runs) => (runs <= 5 ? '0-5' : runs <= 10 ? '6-10' : '11+');
const ORDER = ['0-5', '6-10', '11+'];
export function pointsFor(predicted, actualRuns) {
  const d = Math.abs(ORDER.indexOf(predicted) - ORDER.indexOf(bucketFor(actualRuns)));
  return d === 0 ? 10 : d === 1 ? 3 : 0;
}
