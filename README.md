# Krikbuzz Live

A mobile-first, real-time cricket match centre. Open the link and the demo match is already being played: no login, no setup.

**Live app:** https://krikbuzz-ja5q.onrender.com

| Mobile | Desktop |
|---|---|
| <img src="docs/screenshots/mobile.png" width="240" alt="Mobile match view with score and commentary"> | <img src="docs/screenshots/desktop.png" width="620" alt="Desktop match view with commentary, predictions and chat"> |

## Try it in 2 minutes

1. Open the live app. A ball arrives about every 2.5 seconds.
2. Switch commentary between English, Telugu and Hindi.
3. Open **Scorecard** and **Graphs**.
4. Sign up, predict the next over, and send a chat message.
5. Ask "What is the score?", then "Who will win?" (it refuses, because match data cannot answer that).
6. Turn your network off and on. Missed balls are replayed.

The demo teams and players are fictional and the match is simulated.

## What makes it different

- **No missed balls:** every delivery has a sequence number, and reconnecting clients replay from the last one they saw.
- **AI that cannot invent numbers:** the model only picks what was asked; answers are built from stored balls.
- **AI never slows the score:** balls are published first, commentary follows.
- **Answers you can check:** Ask links to the balls behind each answer.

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
| Fan   | `fan@krikbuzz.demo` / `fan-demo-123` (seeded on boot), or sign up with any email (password min 6 chars) |

## Feature status

| Requirement | Status |
|-------------|--------|
| M1 Auth and server-side roles | Built |
| M2 Sequenced balls and scorecard | Built |
| M3 WebSocket fan-out and reconnect replay | Built |
| M4 Predictions and leaderboard | Built |
| M5 Chat rate limit and moderation | Built |
| M6 AI commentary and grounded Ask | Built |
| M7 Mobile UI, states, accessibility | Built |
| G1 Redis multi-instance | Built (optional) |
| G2 Innings summary | Built |
| Extras | Offline PWA, voice Ask, three commentary languages, graphs |
| Real match scores | Experimental. Not verified against a live provider; leave the cricket keys empty |

## Tests

```bash
cd server
npm test                 # unit + contract (uses mongodb-memory-server)
node tests/load.js http://localhost:4000 50 20
```

GitHub Actions runs the client tests, client build and server tests on every push (`.github/workflows/test.yml`).

## AI usage log

**Building the project:** AI assistants helped with prompts, code review and fixes (including Claude).

**Inside the app:**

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
