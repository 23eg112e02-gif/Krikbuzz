// Owns only the "demo" match. One writer at a time (Mongo lease), balls written strictly one after another.
import { randomUUID } from 'node:crypto';
import { Ball, Lease, Match } from '../models/index.js';
import { env } from '../config/env.js';
import { TEAMS, newInnings, nextState, applyDelivery, randomDelivery } from './engine.js';
import { publish } from '../services/bus.js';
import { scoreOver, scorePending, voidUnplayed } from '../services/predictionScoring.js';
import { summarizeInnings } from '../services/ai/summary.js';
import { enqueueCommentary, sweepPending } from '../workers/commentaryQueue.js';

export const MATCH_ID = 'demo';
const ME = randomUUID();
const LEASE_MS = 10_000;
let running = false, timer = null, state = null;

export async function ensureDemoMatch() {
  await Match.updateOne({ matchId: MATCH_ID }, {
    $setOnInsert: { teams: TEAMS.map((t) => t.name), battingTeam: TEAMS[0].name, bowlingTeam: TEAMS[1].name },
  }, { upsert: true });
}

async function holdLease() {
  const now = new Date();
  try {
    await Lease.findOneAndUpdate(
      { _id: `sim:${MATCH_ID}`, $or: [{ owner: ME }, { expiresAt: { $lt: now } }] },
      { owner: ME, expiresAt: new Date(+now + LEASE_MS) },
      { upsert: true },
    );
    return true;
  } catch (e) {
    if (e.code === 11000) return false; // someone else holds it
    throw e;
  }
}

// Rebuild the engine purely by replaying stored balls.
async function recover() {
  const last = await Ball.findOne({ matchId: MATCH_ID }).sort({ seq: -1 }).lean();
  if (!last) return newInnings();
  await Match.updateOne({ matchId: MATCH_ID }, { $max: { lastSeq: last.seq } });
  const balls = await Ball.find({ matchId: MATCH_ID, cycle: last.cycle, innings: last.innings }).sort({ seq: 1 }).lean();
  let s = newInnings(last.cycle, last.innings, last.score.target);
  for (const b of balls) s = applyDelivery(s, b, env.oversPerInnings).state;
  return s;
}

export async function bowlOne(delivery = randomDelivery()) {
  state ??= await recover();
  if (state.done) state = nextState(state);
  const { state: after, ball } = applyDelivery(state, delivery, env.oversPerInnings);

  const firstOfOver = await Match.findOne({ matchId: MATCH_ID }, { startedOver: 1, innings: 1, cycle: 1 }).lean();
  // Lock predictions BEFORE the ball exists.
  if (firstOfOver.cycle !== ball.cycle || firstOfOver.innings !== ball.innings || firstOfOver.startedOver !== ball.over) {
    await Match.updateOne({ matchId: MATCH_ID }, {
      cycle: ball.cycle, innings: ball.innings, startedOver: ball.over, inningsComplete: false,
      battingTeam: ball.battingTeam, bowlingTeam: ball.bowlingTeam,
    });
  }

  const { lastSeq } = await Match.findOneAndUpdate({ matchId: MATCH_ID }, { $inc: { lastSeq: 1 } }, { returnDocument: 'after' }).lean();
  const doc = (await Ball.create({ ...ball, matchId: MATCH_ID, seq: lastSeq })).toObject();
  state = after; // only after the write succeeded
  await Match.updateOne({ matchId: MATCH_ID }, { score: ball.score, inningsComplete: ball.inningsComplete });

  await publish('ball', MATCH_ID, doc);
  enqueueCommentary(doc);
  // Follow-up work must not delay the next ball.
  if (ball.overComplete) {
    scoreOver(MATCH_ID, ball.cycle, ball.innings, ball.over)
      .then(() => ball.inningsComplete && voidUnplayed(MATCH_ID, ball.cycle, ball.innings, ball.over))
      .catch((e) => console.error('scoring', e.message));
  }
  if (ball.inningsComplete) summarizeInnings(MATCH_ID, ball.cycle, ball.innings).catch((e) => console.error('summary', e.message));
  return doc;
}

async function tick() {
  const started = Date.now();
  try {
    if (await holdLease()) {
      if (!state) { state = await recover(); await scorePending(MATCH_ID); await sweepPending(MATCH_ID); }
      await bowlOne();
    } else state = null; // follower: recover again if we take over
  } catch (e) {
    console.error('simulator', e.message);
    state = null;
  }
  if (running) timer = setTimeout(tick, Math.max(0, env.ballMs - (Date.now() - started)));
}

export function startSimulator() {
  if (running) return false;
  running = true;
  tick();
  return true;
}
export async function stopSimulator() {
  running = false;
  clearTimeout(timer);
  state = null;
  await Lease.deleteOne({ _id: `sim:${MATCH_ID}`, owner: ME });
}
export const resetSimulatorState = () => { state = null; };
