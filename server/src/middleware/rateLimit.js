// Rolling-window limiter. Uses Redis when configured so the limit holds across instances.
import { randomUUID } from 'node:crypto';
import { redis } from '../services/bus.js';

const LUA = `
redis.call('ZREMRANGEBYSCORE', KEYS[1], 0, ARGV[1] - ARGV[2])
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[3]) then return 0 end
redis.call('ZADD', KEYS[1], ARGV[1], ARGV[4])
redis.call('PEXPIRE', KEYS[1], ARGV[2])
return 1`;

export function rateLimit({ name, limit, windowMs, key = (req) => req.user?.id ?? req.ip }) {
  const hits = new Map();
  setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [k, v] of hits) if (v.at(-1) <= cutoff) hits.delete(k);
  }, windowMs).unref();

  const allowLocal = (k) => {
    const now = Date.now();
    const recent = (hits.get(k) ?? []).filter((t) => t > now - windowMs);
    const ok = recent.length < limit;
    if (ok) recent.push(now);
    hits.set(k, recent);
    return ok;
  };

  return async (req, res, next) => {
    const k = `rl:${name}:${key(req)}`;
    let ok;
    try {
      ok = redis() ? (await redis().eval(LUA, 1, k, Date.now(), windowMs, limit, randomUUID())) === 1 : allowLocal(k);
    } catch { ok = allowLocal(k); }
    if (ok) return next();
    res.set('Retry-After', String(Math.ceil(windowMs / 1000))).status(429).json({ error: 'Too many requests, slow down' });
  };
}
