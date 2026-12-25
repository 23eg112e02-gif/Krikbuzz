// Usage: node tests/load.js https://your-app.onrender.com [clients] [seconds]
import WebSocket from 'ws';
const [base = 'http://localhost:4000', n = '50', secs = '20'] = process.argv.slice(2);
const since = (await (await fetch(`${base}/api/matches`)).json()).matches[0].lastSeq;
const clients = Array.from({ length: Number(n) }, () => {
  const got = new Map();
  const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/ws?matchId=demo&since=${since}`);
  ws.on('message', (d) => { const m = JSON.parse(d); if (m.type === 'ball') got.set(m.seq, Date.now()); });
  ws.on('error', (e) => console.error(e.message));
  return { ws, got };
});
await new Promise((r) => setTimeout(r, Number(secs) * 1000));
clients.forEach((c) => c.ws.close());
const max = Math.max(...clients.flatMap((c) => [...c.got.keys()]));
const complete = Array.from({ length: max - since - 1 }, (_, i) => since + 1 + i);
let missing = 0, spread = 0;
for (const seq of complete) {
  const times = clients.map((c) => c.got.get(seq));
  missing += times.filter((x) => !x).length;
  if (times.every(Boolean)) spread = Math.max(spread, Math.max(...times) - Math.min(...times));
}
console.log({ clients: Number(n), ballsChecked: complete.length, missingDeliveries: missing, worstSpreadMs: spread });
process.exit(missing ? 1 : 0);
