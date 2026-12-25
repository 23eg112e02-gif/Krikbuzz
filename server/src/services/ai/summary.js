// Innings summary + 3 highlights, computed from balls (no model writes any number).
import { Ball, Summary } from '../../models/index.js';
import { publish } from '../bus.js';

export function buildSummary(balls) {
  const last = balls.at(-1);
  const bat = {}, bowl = {}, overs = {};
  for (const b of balls) {
    bat[b.batter] = (bat[b.batter] ?? 0) + b.runsBatter;
    if (b.wicket) bowl[b.bowler] = (bowl[b.bowler] ?? 0) + 1;
    overs[b.over] = (overs[b.over] ?? 0) + b.totalRuns;
  }
  const best = (o) => Object.entries(o).sort((a, b) => b[1] - a[1])[0];
  const s = best(bat), w = best(bowl), o = best(overs);
  return {
    headline: `${last.battingTeam} finished ${last.score.runs}/${last.score.wickets} in ${last.score.overs} overs.`,
    highlights: [
      `Top scorer: ${s[0]} with ${s[1]} runs.`,
      w ? `Best bowler: ${w[0]} with ${w[1]} wicket(s).` : 'No wickets fell.',
      `Biggest over: over ${o[0]} went for ${o[1]} runs.`,
    ],
  };
}

export async function summarizeInnings(matchId, cycle, innings) {
  const balls = await Ball.find({ matchId, cycle, innings }).sort({ seq: 1 }).lean();
  if (!balls.length) return;
  const doc = buildSummary(balls);
  await Summary.updateOne({ matchId, cycle, innings }, doc, { upsert: true });
  await publish('summary', matchId, { cycle, innings, ...doc });
}
