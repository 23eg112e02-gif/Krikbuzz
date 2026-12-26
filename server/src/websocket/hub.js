// Race-safe fan-out: register (buffering) -> replay from DB -> drain buffer -> live.
import { WebSocketServer, WebSocket } from 'ws';
import { Ball, Match } from '../models/index.js';
import { onEvent } from '../services/bus.js';

const MAX_BUFFERED = 8 * 1024 * 1024; // a client slower than this is dropped and reconnects with `since`
const rooms = new Map();              // matchId -> Set<client>
export const viewers = (matchId) => rooms.get(matchId)?.size ?? 0;

export const toBallMessage = (b) => {
  const { _id, __v, sourceEventId, ...rest } = b;
  return { type: 'ball', ...rest };
};

function raw(client, text) {
  const { ws } = client;
  if (ws.readyState !== WebSocket.OPEN) return;
  if (ws.bufferedAmount > MAX_BUFFERED) return ws.terminate();
  ws.send(text);
}

function sendBall(client, seq, text) {
  if (client.lastSent !== null && seq <= client.lastSent) return; // already sent
  raw(client, text);
  client.lastSent = seq;
}

async function catchUp(client) {
  client.live = false;
  try {
    const cursor = Ball.find({ matchId: client.matchId, seq: { $gt: client.lastSent } }).sort({ seq: 1 }).lean().cursor({ batchSize: 500 });
    for await (const ball of cursor) {
      if (client.ws.readyState !== WebSocket.OPEN) return;
      sendBall(client, ball.seq, JSON.stringify(toBallMessage(ball)));
      while (client.ws.bufferedAmount > 1024 * 1024 && client.ws.readyState === WebSocket.OPEN) await new Promise((r) => setTimeout(r, 20));
    }
    // No `await` from here to `live = true`: Node cannot run a publish in between, so nothing slips through.
    client.buffer.sort((a, b) => a.seq - b.seq);
    for (const { seq, text } of client.buffer) sendBall(client, seq, text);
    client.buffer = [];
    client.live = true;
    raw(client, JSON.stringify({ type: 'synced', seq_upto: client.lastSent }));
  } catch (err) {
    console.error('replay failed', err.message);
    client.ws.close(1011, 'replay failed');
  }
}

function broadcast({ kind, matchId, data }) {
  const room = rooms.get(matchId);
  if (!room?.size) return;
  const text = JSON.stringify(kind === 'ball' ? toBallMessage(data) : { type: kind, ...data }); // serialise once
  for (const client of room) {
    if (kind !== 'ball') { raw(client, text); continue; }
    if (!client.live) { client.buffer.push({ seq: data.seq, text }); continue; }
    if (client.lastSent !== null && data.seq > client.lastSent + 1) { // a hole: refill from the DB
      client.buffer.push({ seq: data.seq, text });
      catchUp(client);
      continue;
    }
    sendBall(client, data.seq, text);
  }
}

export function attachHub(server) {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024 });
  const off = onEvent(broadcast);

  wss.on('connection', async (ws, req) => {
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('error', () => ws.terminate());

    const url = new URL(req.url, 'http://x');
    const matchId = url.searchParams.get('matchId');
    const sinceRaw = url.searchParams.get('since');
    const since = sinceRaw === null || sinceRaw === '' ? null : Number(sinceRaw);
    if (!matchId || (since !== null && !(Number.isInteger(since) && since >= 0))) return ws.close(1008, 'bad matchId or since');

    // 1) Register BEFORE any await, so balls committed from now on are buffered.
    const client = { ws, matchId, lastSent: since, live: since === null, buffer: [] };
    if (!rooms.has(matchId)) rooms.set(matchId, new Set());
    rooms.get(matchId).add(client);
    ws.on('close', () => {
      rooms.get(matchId)?.delete(client);
      if (rooms.get(matchId)?.size === 0) rooms.delete(matchId);
    });

    try {
      if (!(await Match.exists({ matchId }))) return ws.close(1008, 'unknown match');
    } catch { return ws.close(1011, 'database unavailable'); }
    if (since !== null) await catchUp(client); // 2) replay 3) drain 4) live
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false;
      ws.ping();
    }
  }, 30000);
  heartbeat.unref();

  return { close: () => { off(); clearInterval(heartbeat); wss.clients.forEach((c) => c.terminate()); wss.close(); } };
}
