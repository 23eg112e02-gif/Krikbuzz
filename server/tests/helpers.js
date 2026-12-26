import WebSocket from 'ws';
import { MongoMemoryServer } from 'mongodb-memory-server';

// Set at import time: config/env.js reads these once, when the app modules load.
process.env.ADMIN_EMAIL = 'admin@test.io';
process.env.ADMIN_PASSWORD = 'admin-pass';
process.env.INNINGS_BREAK_MS = '0';

export async function boot() {
  const mongo = process.env.MONGODB_TEST_URI ? null : await MongoMemoryServer.create();
  const uri = process.env.MONGODB_TEST_URI ?? mongo.getUri('krik-test');
  const { start } = await import('../src/server.js');
  const app = await start({ port: 0, mongoUri: uri, simulate: false });
  const base = `http://127.0.0.1:${app.port}`;
  const api = async (path, { token, body, method = body ? 'POST' : 'GET' } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { ...(body && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };
  const connectMatch = (matchId, since) => {
    const ws = new WebSocket(`ws://127.0.0.1:${app.port}/ws?matchId=${encodeURIComponent(matchId)}${since === undefined ? '' : `&since=${since}`}`);
    const messages = [];
    ws.on('message', (d) => messages.push(JSON.parse(d)));
    const open = new Promise((r, j) => { ws.once('open', r); ws.once('error', j); });
    return { ws, messages, open, seqs: () => messages.filter((m) => m.type === 'ball').map((m) => m.seq) };
  };
  const connect = (since) => connectMatch('demo', since);
  const close = async () => { await app.stop(); await mongo?.stop(); };
  return { api, connect, connectMatch, close };
}

export async function until(fn, ms = 5000) {
  const end = Date.now() + ms;
  while (!(await fn())) {
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 20));
  }
}
