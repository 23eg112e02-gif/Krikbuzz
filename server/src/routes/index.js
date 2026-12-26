import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import * as auth from '../controllers/auth.js';
import * as matches from '../controllers/matches.js';
import * as predictions from '../controllers/predictions.js';
import * as chat from '../controllers/chat.js';
import * as cricketData from '../controllers/cricketData.js';
import { askWithRefs } from '../services/ai/ask.js';

export function routes() {
  const r = Router();
  const authLimit = rateLimit({ name: 'auth', limit: 120, windowMs: 60_000, key: (req) => req.ip });
  const chatLimit = rateLimit({ name: 'chat', limit: 5, windowMs: 10_000 }); // counts blocked messages too
  const askLimit = rateLimit({ name: 'ask', limit: 30, windowMs: 60_000 });
  const cricketDataLimit = rateLimit({ name: 'cricket-data', limit: 60, windowMs: 60_000, key: (req) => req.ip });
  const m = matches.loadMatch;

  r.get('/health', (_req, res) => res.json({ status: 'ok' }));
  r.post('/auth/signup', authLimit, auth.signup);
  r.post('/auth/login', authLimit, auth.login);

  r.get('/matches', matches.list);
  r.get('/matches/:id', m, matches.get);
  r.get('/matches/:id/balls', m, matches.balls);
  r.get('/matches/:id/balls/page', m, matches.ballsPage);
  r.get('/matches/:id/summary', m, matches.summaries);
  r.get('/matches/:id/graphs', m, matches.graphs);
  r.get('/matches/:id/scorecard', m, cricketDataLimit, matches.scorecard);
  r.post('/matches/:id/simulate', requireAuth, requireAdmin, m, matches.simulate);

  r.get('/players', cricketDataLimit, cricketData.searchPlayers);
  r.get('/players/:playerId/career-stats', cricketDataLimit, cricketData.playerCareerStats);
  r.get('/players/:playerId', cricketDataLimit, cricketData.playerProfile);
  r.get('/series/:seriesId/stats', cricketDataLimit, cricketData.seriesStats);

  r.post('/matches/:id/predictions', requireAuth, m, predictions.create);
  r.get('/matches/:id/predictions/me', requireAuth, m, predictions.mine);
  r.get('/matches/:id/leaderboard', m, predictions.leaderboard);

  r.get('/matches/:id/chat', m, chat.history);
  r.post('/matches/:id/chat', requireAuth, chatLimit, m, chat.post);

  r.post('/matches/:id/ask', requireAuth, askLimit, m, async (req, res) => {
    const q = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    if (!q || q.length > 200) return res.status(400).json({ error: 'question must be 1-200 characters' });
    res.json(await askWithRefs(req.match.matchId, q));
  });
  return r;
}
