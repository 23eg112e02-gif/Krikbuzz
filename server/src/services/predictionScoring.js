import { Ball, Prediction } from '../models/index.js';
import { pointsFor } from './scoring.js';
import { publish } from './bus.js';

// Idempotent: only 'locked' rows change, so a crash and re-run cannot double-score.
export async function scoreOver(matchId, cycle, innings, over) {
  const balls = await Ball.find({ matchId, cycle, innings, over }).sort({ seq: 1 }).lean();
  if (!balls.length) return;
  const runs = balls.reduce((sum, b) => sum + b.totalRuns, 0);
  const key = { matchId, cycle, innings, over, status: 'locked' };
  // Anything that arrived after the first delivery (possible across instances) does not count.
  await Prediction.updateMany({ ...key, createdAt: { $gte: balls[0].createdAt } }, { status: 'void', points: 0 });
  for (const bucket of ['0-5', '6-10', '11+']) {
    await Prediction.updateMany({ ...key, bucket }, { status: 'scored', actualRuns: runs, points: pointsFor(bucket, runs) });
  }
  await publish('leaderboard', matchId, { cycle, innings, over, runs });
}

export async function voidUnplayed(matchId, cycle, innings, lastOver) {
  await Prediction.updateMany({ matchId, cycle, innings, over: { $gt: lastOver }, status: 'locked' }, { status: 'void' });
}

// Recovery after a restart: score any finished over that was missed.
export async function scorePending(matchId) {
  const open = await Prediction.aggregate([
    { $match: { matchId, status: 'locked' } },
    { $group: { _id: { cycle: '$cycle', innings: '$innings', over: '$over' } } },
  ]);
  for (const { _id: k } of open) {
    const q = { matchId, cycle: k.cycle, innings: k.innings };
    if (await Ball.exists({ ...q, over: k.over, overComplete: true })) await scoreOver(matchId, k.cycle, k.innings, k.over);
    else {
      const end = await Ball.findOne({ ...q, inningsComplete: true }).lean();
      if (end && k.over > end.over) await voidUnplayed(matchId, k.cycle, k.innings, end.over);
    }
  }
}
