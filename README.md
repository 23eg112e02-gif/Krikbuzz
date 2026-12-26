# Krikbuzz Live

Real-time cricket match centre: live scoreboard, ball-by-ball feed, over predictions + leaderboard, fan chat, and grounded AI (commentary + Ask the match).

**Status:** Server complete and tested (auth, sequenced balls, WebSocket replay, predictions, chat moderation, AI, Redis fan-out, cricket data poller, simulator). Mobile-first React client complete. `docs/ARCHITECTURE.md` included.

## Stack

- **Client:** React 18 + Vite + Tailwind (PWA-ready, voice Ask)
- **Server:** Node 20 + Express 5 + raw WebSocket + MongoDB (Mongoose)
- **Optional:** Redis (multi-instance), Groq / Gemini (commentary, Ask, moderation), RapidAPI CricAPI / CricketData (real live scores)

## Required contract (evaluation)

| Endpoint | Notes |
|----------|--------|
| `GET /api/health` | `{ "status": "ok" }` |
| `POST /api/auth/signup` `{email,password,name}` | Bearer token + user |
| `POST /api/auth/login` `{email,password}` | Bearer token + user |
| `GET /api/matches` | List |
| `GET /api/matches/:id` | Match + score snapshot |
| `GET /api/matches/:id/balls?since=<seq>` | Balls after seq |
| `WS /ws?matchId=&since=` | JSON messages; `type: "ball"` with increasing `seq` |
| `POST /api/matches/:id/predictions` `{innings,over,bucket}` | bucket `0-5` \| `6-10` \| `11+` |
| `GET /api/matches/:id/leaderboard` | |
| `POST /api/matches/:id/chat` `{text}` | rate-limited + AI moderation |
| `POST /api/matches/:id/ask` `{question}` | `{ "answer": "..." }` grounded |
| `POST /api/matches/:id/simulate` | **admin only** |

## Setup

```bash
# Server
cd server
npm install
cp .env.example .env
# Edit .env: MONGODB_URI, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
# Optional: RAPIDAPI_KEY, GROQ_API_KEY / GEMINI_API_KEY, REDIS_URL
npm run dev          # http://localhost:4000

# Client (dev)
cd ../client
npm install
npm run dev          # http://localhost:5173  (proxies /api and /ws)

# Production-style (one process serves API + static + WS)
cd client && npm run build && cd ../server && npm start
```

### .env (never commit real values)

See `server/.env.example`. Minimum:

```env
MONGODB_URI=mongodb+srv://...
JWT_SECRET=long-random-string
CLIENT_ORIGIN=http://localhost:5173
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=change-me
# Optional live scores
RAPIDAPI_KEY=
# Optional AI
GROQ_API_KEY=
GEMINI_API_KEY=
```

### Test logins

| Role  | How |
|-------|-----|
| Admin | Values of `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env` (seeded on boot) |
| Fan   | `POST /api/auth/signup` with any email/name/password (min 6 chars) |

## Feature status

| Requirement | Status |
|-------------|--------|
| M1 Auth + roles (fan/admin server-side) | Done |
| M2 Sequenced balls, correct scorecard | Done |
| M3 WebSocket fan-out + reconnect replay | Done |
| M4 Predictions lock/score/leaderboard | Done |
| M5 Chat rate limit + AI moderation | Done |
| M6 AI commentary (off critical path) + grounded Ask | Done |
| M7 Mobile UI, loading/empty/error, a11y basics | Done |
| G1 Redis multi-instance | Done (optional) |
| G2 AI innings summary | Done |
| Bonus PWA offline scorecard cache | Done |
| Bonus Voice Ask | Done (Web Speech API) |
| Real live scores (RapidAPI) | Done (falls back to simulator) |

## Tests

```bash
cd server
npm test                 # unit + contract (uses mongodb-memory-server)
node tests/load.js http://localhost:4000 50 20
```

## AI usage log

- **Commentary:** Generated in a bounded background queue from ball data only; template fallback; lines inventing other numbers/events rejected; never blocks ball publish.
- **Ask:** Rule-based intents first; LLM only classifies; answers assembled from stored balls/score; explicit refusal when data cannot answer.
- **Moderation:** Keyword list (incl. common slang) + optional LLM classifier with timeout; blocked messages still count toward rate limit; HTTP 422.
- Providers: Groq and/or Gemini via env keys. Without keys the app still runs (templates + rules).

## Architecture

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for diagram, data model, reconnect protocol, scaling limits, and trade-offs.

## Deploy notes

One service can serve web + API + WebSocket:

- Build: `cd client && npm ci --include=dev && npm run build && cd ../server && npm ci --omit=dev`
- Start: `cd server && npm start`
- Env: `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_ORIGIN`, admin + optional AI/RapidAPI keys
- Health: `GET /api/health` every few minutes so free hosts stay awake

## What I would do next

- Short-lived access tokens + refresh rotation
- Account lockout after failed logins
- Full CSP / audit log / GDPR export
- Push notifications on wickets
- Stronger real-match ball-by-ball mapping as providers improve payload quality
