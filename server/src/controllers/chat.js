import { ChatMessage } from '../models/index.js';
import { isAbusive } from '../services/ai/moderation.js';
import { publish } from '../services/bus.js';

const view = (m) => ({ id: String(m._id), userId: String(m.userId), name: m.name, text: m.text, createdAt: m.createdAt });

export async function post(req, res) {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > 280) return res.status(400).json({ error: 'text must be 1-280 characters' });
  if (await isAbusive(text)) return res.status(422).json({ error: 'Message blocked by moderation' });
  const doc = await ChatMessage.create({ matchId: req.match.matchId, userId: req.user.id, name: req.user.name, text });
  const message = view(doc);
  await publish('chat', req.match.matchId, message);
  res.status(201).json({ message });
}

export async function history(req, res) {
  const rows = await ChatMessage.find({ matchId: req.match.matchId }).sort({ createdAt: -1 }).limit(50).lean();
  res.json({ messages: rows.reverse().map(view) });
}
