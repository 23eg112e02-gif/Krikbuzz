import { Ball, Match, Summary } from '../models/index.js';
import { env } from '../config/env.js';
import { toBallMessage } from '../websocket/hub.js';
import { startSimulator } from '../simulator/demoSimulator.js';
import { cricketDataProvider, fetchCricketDataResource } from '../services/cricketData.js';
import { buildGraphData, buildScorecard, computeHeader, computeResult } from '../services/matchStats.js';
import { TEAMS } from '../simulator/engine.js';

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
  inningsComplete: Boolean(m.inningsComplete),
  inningsBreak: Boolean(m.inningsBreak),
  result: m.result ?? null,
});

export async function loadMatch(req, res, next) {
  req.match = await Match.findOne({ matchId: req.params.id }).lean();
  if (!req.match) return res.status(404).json({ error: 'Match not found' });
  next();
}

export const list = async (_req, res) => res.json({ matches: (await Match.find().lean()).map(view) });

export async function get(req, res) {
  const m = req.match;
  const gameBalls = await Ball.find({ matchId: m.matchId, cycle: m.cycle }).sort({ seq: 1 }).lean();
  const inningsBalls = gameBalls.filter((b) => b.innings === m.innings);
  const header = computeHeader(inningsBalls, { maxOvers: env.oversPerInnings, target: m.score?.target ?? null });
  let result = m.result ?? null;
  if (!result && m.inningsComplete && m.innings === 2) {
    result = computeResult(gameBalls.filter((b) => b.innings === 1), inningsBalls);
  }
  res.json({ match: { ...view(m), header, result } });
}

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

export async function ballsPage(req, res) {
  const limitRaw = req.query.limit === undefined ? 30 : Number(req.query.limit);
  if (!Number.isInteger(limitRaw) || limitRaw < 1 || limitRaw > 100) {
    return res.status(400).json({ error: 'limit must be an integer from 1 to 100' });
  }
  const query = { matchId: req.match.matchId };
  if (req.query.before !== undefined && req.query.before !== '') {
    const before = Number(req.query.before);
    if (!Number.isInteger(before) || before < 1) {
      return res.status(400).json({ error: 'before must be a positive integer' });
    }
    query.seq = { $lt: before };
  }
  const rows = await Ball.find(query).sort({ seq: -1 }).limit(limitRaw + 1).lean();
  const hasMore = rows.length > limitRaw;
  const page = rows.slice(0, limitRaw).reverse();
  const nextBefore = hasMore && page.length ? page[0].seq : null;
  res.json({ balls: page.map(toBallMessage), hasMore, nextBefore });
}

export async function summaries(req, res) {
  res.json({ summaries: await Summary.find({ matchId: req.match.matchId }, { _id: 0, __v: 0 }).sort({ cycle: -1, innings: -1 }).limit(2).lean() });
}

export async function graphs(req, res) {
  const gameBalls = await Ball.find({ matchId: req.match.matchId, cycle: req.match.cycle }).sort({ seq: 1 }).lean();
  res.json(buildGraphData(gameBalls, { maxOvers: env.oversPerInnings }));
}

export async function scorecard(req, res) {
  const gameBalls = await Ball.find({ matchId: req.match.matchId, cycle: req.match.cycle }).sort({ seq: 1 }).lean();
  if (gameBalls.length) {
    const teams = req.match.matchId === 'demo' ? TEAMS : [];
    const computed = buildScorecard(gameBalls, { teams });
    return res.json({ matchId: req.match.matchId, available: true, scorecard: computed });
  }

  const legacyMatch = /^real-(cricketdata|rapidapi)-(.+)$/.exec(req.match.matchId);
  const providerName = req.match.provider ?? legacyMatch?.[1] ?? null;
  const providerMatchId = req.match.providerMatchId ?? (legacyMatch ? decodeURIComponent(legacyMatch[2]) : null);
  if (!providerName || !providerMatchId) {
    return res.json({ matchId: req.match.matchId, available: false, scorecard: null });
  }
  if (!cricketDataProvider(env, providerName)) {
    return res.status(503).json({ error: 'The provider used for this match is not configured' });
  }

  const ttlMs = req.match.status === 'live' ? 20_000 : 6 * 60 * 60_000;
  const payload = await fetchCricketDataResource(
    'scorecard',
    'match_scorecard',
    { id: providerMatchId },
    { ttlMs, providerName },
  );
  const scorecard = payload?.data ?? null;
  res.json({ matchId: req.match.matchId, available: Boolean(scorecard), scorecard });
}

export function simulate(req, res) {
  if (req.match.matchId !== 'demo') return res.status(400).json({ error: 'Only the demo match is simulated' });
  const started = startSimulator();
  res.json({ running: true, started });
}
