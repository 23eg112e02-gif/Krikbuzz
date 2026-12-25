import { complete, llmEnabled } from './llm.js';
import { commentaryIsGrounded } from './guard.js';

export function templateLine(b) {
  const pick = (list) => list[b.seq % list.length];
  if (b.wicket) return pick([`OUT! ${b.bowler} removes ${b.batter}.`, `${b.batter} has to walk back. ${b.bowler} strikes!`]);
  if (b.extraType === 'wide') return `Wide from ${b.bowler}, an extra run.`;
  if (b.extraType === 'noball') return `No-ball from ${b.bowler}; ${b.totalRuns} added.`;
  if (b.runsBatter === 6) return pick([`SIX! ${b.batter} launches ${b.bowler} into the stands.`, `Huge from ${b.batter}, all the way for six.`]);
  if (b.runsBatter === 4) return pick([`FOUR! ${b.batter} finds the gap off ${b.bowler}.`, `Crisp from ${b.batter}, racing to the boundary.`]);
  if (b.runsBatter === 0) return pick([`Dot ball. ${b.bowler} keeps ${b.batter} quiet.`, `No run, tight from ${b.bowler}.`]);
  return `${b.batter} takes ${b.runsBatter} off ${b.bowler}.`;
}

const SYSTEM = 'Write ONE short, lively cricket commentary line (max 20 words) about the single delivery in the JSON. Use only those facts. No statistics, no score, no other players, no quotes.';

export async function commentaryFor(ball, useModel) {
  if (useModel && llmEnabled()) {
    const facts = { batter: ball.batter, bowler: ball.bowler, runsBatter: ball.runsBatter, totalRuns: ball.totalRuns, extraType: ball.extraType, wicket: ball.wicket };
    const text = await complete(SYSTEM, JSON.stringify(facts), { timeoutMs: 4000 });
    if (commentaryIsGrounded(text, ball)) return { text, source: 'ai', status: 'succeeded' };
  }
  return { text: templateLine(ball), source: 'template', status: 'succeeded' };
}
