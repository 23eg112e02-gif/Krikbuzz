import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './config/env.js';
import { routes } from './routes/index.js';

const CLIENT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use('/api', cors({ origin: env.clientOrigin.split(',') }), express.json({ limit: '10kb' }), routes());
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
  if (existsSync(CLIENT)) { // one service serves web + API + WebSocket: one link to submit
    app.use(express.static(CLIENT));
    app.use((req, res, next) => (req.method === 'GET' ? res.sendFile(path.join(CLIENT, 'index.html')) : next()));
  }
  app.use((err, _req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status ?? 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Internal error' : 'Bad request' });
  });
  return app;
}
