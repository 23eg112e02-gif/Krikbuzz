// Delivers events to every API instance. Single instance: in process. With REDIS_URL: Redis pub/sub.
import Redis from 'ioredis';
import { env } from '../config/env.js';

const CHANNEL = 'krikbuzz';
const handlers = new Set();
const local = (event) => handlers.forEach((h) => h(event));
let pub = null, sub = null;

export async function startBus() {
  if (!env.redisUrl) return;
  pub = new Redis(env.redisUrl, { maxRetriesPerRequest: 1 });
  sub = new Redis(env.redisUrl);
  pub.on('error', (e) => console.error('redis', e.message));
  sub.on('error', (e) => console.error('redis', e.message));
  sub.on('message', (_c, raw) => local(JSON.parse(raw)));
  await sub.subscribe(CHANNEL);
}
export const onEvent = (handler) => { handlers.add(handler); return () => handlers.delete(handler); };
export async function publish(kind, matchId, data) {
  const event = JSON.parse(JSON.stringify({ kind, matchId, data }));
  if (!pub) return local(event);
  try { await pub.publish(CHANNEL, JSON.stringify(event)); } catch { local(event); } // gaps are refilled by the hub
}
export const redis = () => pub;
export async function stopBus() { await pub?.quit(); await sub?.quit(); pub = sub = null; }
