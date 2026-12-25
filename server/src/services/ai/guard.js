// Output check: model text may only contain numbers, players and events that are in the facts.
import { TEAMS } from '../../simulator/engine.js';

const NUMBER_WORDS = /\b(zero|one|two|three|five|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|century|half[- ]century|hat[- ]?trick|double|triple|dozen|couple|first|second|third)\b/i;
const PLAYERS = TEAMS.flatMap((t) => t.players);
const mentions = (text, name) => name.split(' ').some((part) => new RegExp(`\\b${part}\\b`, 'i').test(text));

export function commentaryIsGrounded(text, ball) {
  if (!text || text.length > 200 || text.includes('\n')) return false;
  if (NUMBER_WORDS.test(text)) return false;
  const allowed = new Set([ball.totalRuns, ball.runsBatter].map(String));
  if ((text.match(/\d+(\.\d+)?/g) ?? []).some((n) => !allowed.has(n))) return false;
  if (PLAYERS.some((p) => ![ball.batter, ball.bowler].includes(p) && mentions(text, p))) return false;
  if (!ball.wicket && /\b(wicket|out|bowled|caught|dismiss\w*|lbw|stumped|departs|gone)\b/i.test(text)) return false;
  if (ball.runsBatter !== 6 && /\b(six|sixer|maximum)\b/i.test(text)) return false;
  if (ball.runsBatter !== 4 && /\b(four|boundary)\b/i.test(text)) return false;
  return true;
}
