# Krikbuzz Live — Architecture

## Overview

Krikbuzz Live is a real-time cricket match centre. Fans open one mobile-first screen and stay on it for the whole match: live score, ball-by-ball feed, over predictions, leaderboard, chat, and grounded AI answers.

```
[Browser / PWA]
      |
      |  HTTP /api/*  +  WebSocket /ws?matchId&since
      v
[Express + raw ws]  ── Redis pub/sub (optional) ── other instances
      |
      +── MongoDB (users, matches, balls, predictions, chat, summaries, leases)
      |
      +── Ball simulator (demo match, always live)
      +── Cricket data poller (RapidAPI / CricAPI, optional)
      +── AI workers (commentary queue, Ask, moderation) — never on the critical path
```

## Data model (MongoDB)

| Collection   | Purpose |
|--------------|---------|
| User         | email, passwordHash (bcrypt 12), role `fan` \| `admin` |
| Match        | matchId, teams, cycle (game loop), innings, score snapshot, lastSeq, nextPredictableOver |
| Ball         | matchId + unique seq; sourceEventId for external dedupe; score **after** this ball; over 1-based |
| Prediction   | unique (matchId, cycle, userId, innings, over); bucket 0-5 / 6-10 / 11+; points |
| ChatMessage  | match-scoped, moderationStatus |
| Summary      | AI innings summary (headline + 3 highlights) |
| Lease        | single-writer lock for simulator / cricket poller across instances |

Balls are the source of truth. Scoreboard is never recomputed on the client from a partial feed; every ball carries `score` after it.

## Live feed and reconnect (M2 + M3)

1. Every delivery is stored with a monotonically increasing `seq` per match.
2. Client loads recent balls via `GET /api/matches/:id/balls?since=` then opens `ws://.../ws?matchId=&since=`.
3. Hub registers the client as **buffering** before any await, streams seq > since from DB, drains the live buffer, then flips to live with no gap.
4. On disconnect the client reconnects with exponential backoff + jitter and the last held seq; missed balls are replayed in order before new live ones.
5. Message types: `ball`, `commentary`, `chat`, `leaderboard`, `summary`, `synced`.

## Predictions (M4)

- One prediction per fan per over per game cycle (unique index).
- Only the next unstarted over is accepted (403 if locked).
- Scoring at over end is idempotent: exact bucket 10 pts, adjacent 3, else 0; unplayed overs voided.

## Chat and AI (M5 + M6)

- Chat: 5 messages / 10 s per user (Redis or in-memory rolling window). Local blocklist then LLM classifier with 1.5 s timeout; abuse → 422, not stored.
- Commentary: background queue with budget and timeout. Template fallback. Model lines that invent other numbers/players/events are rejected. Live ball is published **before** commentary is ready.
- Ask: rule intents first; LLM only classifies intent. Answers are built from stored balls/score only. If data cannot answer → explicit refusal. Never invents stats.

## Why AI is off the critical path

Ball publish and WebSocket fan-out never await an LLM. Commentary is enqueued; Ask is a separate HTTP request. Free-tier rate limits and timeouts therefore cannot stall the live feed.

## Scaling and what breaks first at 100k fans

| Bottleneck | Why | Mitigation |
|------------|-----|------------|
| WebSocket connections per process | OS / Node fd limits, broadcast CPU | More instances + Redis pub/sub (already supported) |
| Reconnect storms | Mass reconnect after a blip hits DB for replay | Jittered backoff (client), recent-ball cache, limit replay window |
| Broadcast CPU | One write → N clients on one process | Shard matches across instances; Redis fan-out |
| DB write/read on seq gaps | Replay under load | Index (matchId, seq); keep since-window small |

G1 is implemented: Redis optional; when present, rate limits and ball fan-out work across instances via lease + pub/sub.

## Security notes

- Roles enforced on the server (`requireAuth`, `requireAdmin` re-reads role from DB).
- Signup always creates `fan`; admin seeded from env.
- JWT HS256, password bcrypt cost 12, string-only body fields to blunt NoSQL injection.
- Helmet, CORS locked to CLIENT_ORIGIN, rate limits on auth/chat/ask.
- No secrets in the repo; `.env.example` only.

## Deployment shape

One process serves API + static client (`client/dist`) + WebSocket. Recommended: Render / Railway / Fly with MongoDB Atlas and optional Redis. Build: client then server; start server. Health check `GET /api/health`.

## Trade-offs

- Raw `ws` instead of Socket.IO: smaller surface, explicit contract matching the evaluation tests.
- Demo match loops forever with a `cycle` field so unique prediction indexes survive the loop.
- External cricket APIs are best-effort; simulator is the always-on source of truth for demos and judging.
