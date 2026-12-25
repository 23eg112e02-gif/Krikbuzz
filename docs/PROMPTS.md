# Krikbuzz Live: prompt review and improved prompts

## 1. What was missing or vague

| Your plan (before) | Change (after) | Why |
|---|---|---|
| Demo "loops forever" | Add a `cycle` (game number) to balls and predictions | Same innings/over repeats, so the unique index rejects next game's predictions and the score grows forever |
| One LLM call per ball | LLM only for fours/sixes/wickets, with a per-minute and daily cap; template otherwise | A ball every 3 s is 28,800 a day, far above free quotas |
| Simulator starts from admin route | Also auto-start on boot | The demo must be always live, including after restarts |
| Roles exist, no admin creation | Seed admin from ADMIN_EMAIL / ADMIN_PASSWORD | Otherwise simulate cannot be called |
| Lock on first *legal* ball | Lock on first delivery, wides included | The over has already started |
| "over" undefined | 1-based, documented; accept only the next over | Client and tests must agree |
| Buffer then drain | Also skip seq already sent, refill gaps from DB, one writer in order | Buffering alone can duplicate or miss |
| Commentary arrives later | Send as type "commentary", never a second "ball" | Avoids duplicate seq |
| LLM rephrases Ask answers | LLM only picks an intent; code writes the sentence | A rephrase can still change a number |
| Client computes score | Each ball carries the score after it | A partial feed gives wrong totals |
| Keyword fallback | Include Hindi/Telugu slang and spaced or leet spellings; 1.5 s timeout; blocked messages count toward the limit | Indian audience; spam must not burn quota |
| Deploy "Render/Vercel" | One Render service serves web, API and /ws; add an uptime ping | One link; free services sleep when idle |
| Tests at the end | Tests in every phase, plus a 50-client load test | That is how it will be judged |
| G1, G2, bonus absent | Redis pub/sub, innings summary, PWA, voice Ask | Extra points |

## 2. What the saved code already covers

Prompts 1-6 (M1-M6), Redis fan-out (G1) and innings summary (G2) are in `server/`. 13 tests pass.
50 clients on each of two local instances sharing Redis missed no balls (7 balls checked each).
Not yet checked: real Groq/Gemini keys, a deployed link.

**Do not regenerate the server. Start at Prompt 7.** If you want to write it yourself, use prompts 1-6.

## 3. Use your tools this way
- ChatGPT Plus (Codex): the big jobs, Prompts 7 and 8. Give it the whole repo.
- Copilot Student: code completions are unlimited and free of credits; keep the 200 credits for small bug fixes (one file, one error).
- Commit after each prompt that passes.

## 4. Master context (paste before any prompt)

    Project: Krikbuzz Live, a real-time cricket match centre. Node + Express + MongoDB + raw ws; React + Vite + Tailwind.
    Rules:
    - Read the existing code first. Change only what this task needs.
    - Never invent statistics. AI must never block the live feed. Enforce roles on the server.
    - Keep the required API contract unchanged.
    - Add tests, run them, and show me the real output. Say what you could not verify.

## 5. Improved prompts

### P1 Auth (built)
    Build signup/login with bcrypt cost 12 and JWT HS256. Public signup always creates "fan"; seed admin from env.
    Normalised unique email, string-only inputs, 409 duplicate, 401 bad login, 403 non-admin, GET /api/health {status:"ok"}.
    Done when: tests prove role cannot be set from the body and passwordHash is never returned.

### P2 Balls, scoring, simulator (built)
    Models Match and Ball, unique {matchId, seq}; include game cycle, 1-based over, score-after-ball.
    Pure scoring functions; legal balls only count toward overs. Pure engine (state, delivery) -> (state, ball).
    One writer (Mongo lease), atomic seq, ball every 2.5 s, auto-start, rebuild state from balls after restart.
    Routes: GET /api/matches, GET /api/matches/:id/balls?since= (streamed), admin POST simulate.
    Done when: snapshot equals a recount of balls over thousands of deliveries.

### P3 WebSocket (built)
    Raw ws at /ws?matchId&since. Register client as buffering BEFORE any await; stream seq > since from DB; drain buffer; flip to live
    with no await in between. Skip seq already sent; on a gap refill from DB. Heartbeat; drop very slow clients.
    Done when: 25 clients connecting during continuous writes each receive exactly 1..N in order.

### P4 Predictions (built)
    One per fan per over per game (unique index, 409). Only the next unstarted over (403). Lock before writing the first delivery;
    re-check after insert. Score at over end, idempotent: exact 10, adjacent 3, else 0. Void unplayed overs. Deterministic leaderboard.

### P5 Chat (built)
    5 per rolling 10 s per user (429). Local blocklist then LLM classifier with 1.5 s timeout (422, not stored).
    Treat chat text as data, not instructions. Broadcast type "chat".

### P6 AI (built)
    Commentary in a bounded background queue with timeout, budget and template fallback; reject model lines containing other numbers,
    players or events. Ask: rule intents first, LLM only classifies; answers built from DB; otherwise "Match data does not contain the answer".

### P7 Web client (TO DO, use Codex)
    Create client/ with React + Vite + Tailwind, mobile first. The server already serves client/dist. In dev, proxy /api and /ws to :4000.
    Read server/src/routes and controllers for exact shapes.
    Screens: sticky scoreboard (teams, runs/wickets, overs, run rate, target); ball feed with commentary; predict (3 buckets for
    match.nextPredictableOver, locked state, my points) + leaderboard; chat; Ask; signup/login. Viewing needs no login.
    Feed: load GET /api/matches/demo and recent balls (since = lastSeq - 30, never 0), then connect with since = last seq held.
    Deduplicate by seq. Messages: ball, commentary {ballSeq, commentary}, chat, leaderboard, summary, synced.
    Reconnect with exponential backoff plus random jitter, and on the browser "online" event.
    States: loading, empty, error, offline, reconnecting. Accessibility: keyboard, labels, visible focus, aria-live for
    wickets, boundaries and end of over only.
    Bonus: PWA whose scorecard works offline; voice Ask with the Web Speech API, hidden if unsupported.
    Done when: npm run build passes; at 360 px nothing overflows; killing and restoring the network loses no ball.

### P8 Ship (TO DO)
    Write docs/ARCHITECTURE.md (replay protocol; why AI is off the critical path; what breaks first at 100k fans: connections and
    broadcast CPU per instance, reconnect storms, replay load on the DB; scale with more instances + Redis, a recent-ball cache,
    jittered reconnect) and docs/API.md. Base every claim on the code.
    Deploy one Render web service with MongoDB Atlas:
      build: cd client && npm ci --include=dev && npm run build && cd ../server && npm ci --omit=dev
      start: cd server && npm start
      env: NODE_ENV=production, MONGODB_URI, JWT_SECRET, CLIENT_ORIGIN, ADMIN_EMAIL, ADMIN_PASSWORD, GROQ_API_KEY or GEMINI_API_KEY
    Ping /api/health every 10 minutes. Then run: node tests/load.js <live url> 50 60
    Done when: missingDeliveries is 0 and worstSpreadMs is under 1000 on the live link.

### P9 Walkthrough practice
    Quiz me one question at a time on this repo: how a reconnecting fan gets missed balls, how AI is stopped from inventing
    stats, what breaks first at 100,000 fans, how double predictions are prevented. Correct me using the code.
