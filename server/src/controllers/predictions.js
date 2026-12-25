import mongoose from 'mongoose';
import { Match, Prediction, Ball } from '../models/index.js';
import { nextOver } from './matches.js';

export async function create(req, res) {
  const { innings, over, bucket } = req.body ?? {};
  if (![1, 2].includes(innings) || !Number.isInteger(over) || over < 1 || !['0-5', '6-10', '11+'].includes(bucket)) {
    return res.status(400).json({ error: 'innings (1|2), over (1-based integer) and bucket (0-5|6-10|11+) required' });
  }
  const { matchId } = req.match;
  const open = nextOver(req.match);
  // Innings 2 over 1 exists in the current game; after innings 2 ends the same numbers belong to the next game.
  const cycle = innings === open.innings ? open.cycle : req.match.cycle;
  const key = { matchId, cycle, userId: req.user.id, innings, over };

  if (await Prediction.exists(key)) return res.status(409).json({ error: 'You already predicted this over' });
  const isOpen = innings === open.innings && over === open.over;
  if (!isOpen) return res.status(403).json({ error: 'Prediction window is closed for that over', nextPredictableOver: open });

  let doc;
  try {
    doc = await Prediction.create({ ...key, bucket });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ error: 'You already predicted this over' });
    throw e;
  }
  // Re-check: if the over started while we were saving, undo.
  const now = await Match.findOne({ matchId }).lean();
  const started = (now.cycle === cycle && now.innings === innings && now.startedOver >= over) ||
    (await Ball.exists({ matchId, cycle, innings, over }));
  if (started) {
    await doc.deleteOne();
    return res.status(403).json({ error: 'Prediction window is closed for that over' });
  }
  res.status(201).json({ prediction: { id: doc.id, cycle, innings, over, bucket, status: doc.status, points: 0 } });
}

export async function mine(req, res) {
  const rows = await Prediction.find({ matchId: req.match.matchId, userId: req.user.id }, { _id: 0, cycle: 1, innings: 1, over: 1, bucket: 1, status: 1, points: 1, actualRuns: 1 })
    .sort({ createdAt: -1 }).limit(30).lean();
  res.json({ predictions: rows });
}

export async function leaderboard(req, res) {
  const rows = await Prediction.aggregate([
    { $match: { matchId: req.match.matchId } },
    { $group: { _id: '$userId', points: { $sum: '$points' }, exact: { $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] } }, played: { $sum: 1 } } },
    { $lookup: { from: mongoose.model('User').collection.name, localField: '_id', foreignField: '_id', as: 'u' } },
    { $unwind: '$u' },
    { $sort: { points: -1, exact: -1, 'u.name': 1, _id: 1 } }, // fully deterministic
    { $limit: 100 },
  ]);
  res.json({ leaderboard: rows.map((r, i) => ({ rank: i + 1, userId: String(r._id), name: r.u.name, points: r.points, exact: r.exact, played: r.played })) });
}
