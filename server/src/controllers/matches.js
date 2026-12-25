import { Ball, Match, Summary } from '../models/index.js';
import { env } from '../config/env.js';
import { toBallMessage } from '../websocket/hub.js';
import { startSimulator } from '../simulator/demoSimulator.js';

// The one over a fan can predict right now: the next one that has not started.
export function nextOver(m) {
  if (!m.startedOver) return { cycle: m.cycle, innings: 1, over: 1 };
  if (!m.inningsComplete && m.startedOver < env.oversPerInnings) return { cycle: m.cycle, innings: m.innings, over: m.startedOver + 1 };
  return m.innings === 1 ? { cycle: m.cycle, innings: 2, over: 1 } : { cycle: m.cycle + 1, innings: 1, over: 1 };
}

const view = (m) => ({
  id: m.matchId, matchId: m.matchId, status: m.status, teams: m.teams, game: m.cycle, innings: m.innings,
  battingTeam: m.battingTeam, bowlingTeam: m.bowlingTeam, score: m.score, lastSeq: m.lastSeq,
  oversPerInnings: env.oversPerInnings, nextPredictableOver: nextOver(m),
});

export async function loadMatch(req, res, next) {
  req.match = await Match.findOne({ matchId: req.params.id }).lean();
  if (!req.match) return res.status(404).json({ error: 'Match not found' });
  next();
}

export const list = async (_req, res) => res.json({ matches: (await Match.find().lean()).map(view) });
export const get = (req, res) => res.json({ match: view(req.match) });

// Streams, so "every ball after seq" never loads days of play into memory.
export async function balls(req, res) {
  const since = Number(req.query.since ?? 0);
  if (!Number.isInteger(since) || since < 0) return res.status(400).json({ error: 'since must be a non-negative integer' });
  res.type('application/json');
  res.write('{"balls":[');
  let first = true;
  const cursor = Ball.find({ matchId: req.match.matchId, seq: { $gt: since } }).sort({ seq: 1 }).lean().cursor({ batchSize: 500 });
  for await (const b of cursor) {
    if (!res.write(`${first ? '' : ','}${JSON.stringify(toBallMessage(b))}`)) {
      await new Promise((r) => { res.once('drain', r); res.once('close', r); });
    }
    if (res.destroyed) return;
    first = false;
  }
  res.end(']}');
}

export async function summaries(req, res) {
  res.json({ summaries: await Summary.find({ matchId: req.match.matchId }, { _id: 0, __v: 0 }).sort({ cycle: -1, innings: -1 }).limit(2).lean() });
}

export function simulate(req, res) {
  if (req.match.matchId !== 'demo') return res.status(400).json({ error: 'Only the demo match is simulated' });
  const started = startSimulator();
  res.json({ running: true, started });
}
