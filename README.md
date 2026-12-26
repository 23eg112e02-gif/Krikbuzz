# Krikbuzz Live

Status: **server done and tested; web client, deployment and ARCHITECTURE.md still to do** (see docs/PROMPTS.md).

## Run
    cd server
    npm install
    cp .env.example .env     # set MONGODB_URI, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
    # optionally set CRICKET_DATA_API_KEY or RAPIDAPI_KEY in server/.env
    npm run dev
    npm test                 # downloads a temporary MongoDB, or set MONGODB_TEST_URI (use an empty database)
    node tests/load.js http://localhost:4000 50 20

## Behaviour to know
- `over` is 1-based (first over = 1); `label` uses cricket notation (0.1).
- The demo loops: each loop is a new `game`; `seq` never resets.
- WebSocket message types: ball, commentary, chat, leaderboard, summary, synced.
- Predictions: only the next unstarted over (403 closed, 409 duplicate).
- Live provider polling runs every 25 seconds; real delivery events are streamed when supplied by the provider. The demo simulator is used when there is no live match or the provider request fails.
