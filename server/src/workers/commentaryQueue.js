// Off the critical path: enqueue() returns immediately; scoring and fan-out never wait.
import { Ball } from '../models/index.js';
import { env } from '../config/env.js';
import { commentaryFor } from '../services/ai/commentary.js';
import { publish } from '../services/bus.js';
import { viewers } from '../websocket/hub.js';

const CONCURRENCY = 2, MAX_QUEUE = 50;
const queue = [];
let active = 0;
let minute = { at: 0, used: 0 }, day = { at: 0, used: 0 };

// Free LLM quotas are far below one call per ball, so spend them on the moments that matter.
function takeBudget(ball, matchId) {
  if (!env.redisUrl && viewers(matchId) === 0) return false;
  if (!(ball.wicket || ball.runsBatter >= 4)) return false;
  const now = Date.now();
  if (now - minute.at >= 60_000) minute = { at: now, used: 0 };
  if (now - day.at >= 86_400_000) day = { at: now, used: 0 };
  if (minute.used >= env.commentaryPerMin || day.used >= env.commentaryPerDay) return false;
  minute.used++; day.used++;
  return true;
}

async function run(ball) {
  const commentary = await commentaryFor(ball, takeBudget(ball, ball.matchId));
  await Ball.updateOne({ _id: ball._id }, { commentary });
  await publish('commentary', ball.matchId, { ballSeq: ball.seq, commentary });
}

function pump() {
  while (active < CONCURRENCY && queue.length) {
    active++;
    run(queue.shift())
      .catch((e) => console.error('commentary', e.message))
      .finally(() => { active--; pump(); });
  }
}

export function enqueueCommentary(ball) {
  queue.push(ball);
  if (queue.length > MAX_QUEUE) queue.shift(); // oldest stays 'pending' until the recovery sweep
  pump();
}

export async function sweepPending(matchId) {
  const stale = await Ball.find({ matchId, 'commentary.status': 'pending' }).sort({ seq: -1 }).limit(200).lean();
  for (const b of stale) await Ball.updateOne({ _id: b._id }, { commentary: await commentaryFor(b, false) });
}
