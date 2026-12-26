import { createHash, randomUUID } from 'node:crypto';
import { Ball, CricketDataCache, Lease, Match } from '../models/index.js';
import { env } from '../config/env.js';
import { publish } from './bus.js';
import { scoreOver, voidUnplayed } from './predictionScoring.js';
import { enqueueCommentary } from '../workers/commentaryQueue.js';
import { startSimulator, stopSimulator } from '../simulator/demoSimulator.js';

const POLL_MS = 25_000;
const CACHE_MS = 20_000;
const REQUEST_TIMEOUT_MS = 10_000;
const LEASE_MS = 30_000;
const cache = new Map();
const resourceRequests = new Map();
const owner = randomUUID();

export function cricketDataProvider(config = env, preferredName = null) {
  if (preferredName === 'cricketdata' && config.cricketDataKey) return { name: 'cricketdata', key: config.cricketDataKey };
  if (preferredName === 'rapidapi' && config.rapidApiKey) return { name: 'rapidapi', key: config.rapidApiKey };
  if (preferredName) return null;
  if (config.cricketDataKey) return { name: 'cricketdata', key: config.cricketDataKey };
  if (config.rapidApiKey) return { name: 'rapidapi', key: config.rapidApiKey };
  return null;
}

export function providerRequest(provider, path, params = {}) {
  const url = new URL(path, provider.name === 'cricketdata'
    ? 'https://api.cricapi.com/v1/'
    : 'https://cricapi.p.rapidapi.com/');
  if (provider.name === 'cricketdata') {
    url.searchParams.set('apikey', provider.key);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    return { url: url.toString(), headers: {} };
  }
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return {
    url: url.toString(),
    headers: { 'x-rapidapi-key': provider.key, 'x-rapidapi-host': 'cricapi.p.rapidapi.com' },
  };
}

export async function fetchJson(fetchImpl, request) {
  const now = Date.now();
  for (const [url, entry] of cache) {
    if (!entry.pending && entry.expiresAt <= now) cache.delete(url);
  }
  const cached = cache.get(request.url);
  if (cached?.pending) return cached.pending;
  if (cached && cached.expiresAt > now) return cached.value;

  const pending = (async () => {
    const response = await fetchImpl(request.url, {
      headers: request.headers,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Cricket data request failed (${response.status})`);
    const value = await response.json();
    if (value?.error || value?.status === 'failure') throw new Error('Cricket data provider returned an error');
    cache.set(request.url, { value, expiresAt: Date.now() + CACHE_MS });
    return value;
  })();
  cache.set(request.url, { pending, expiresAt: now + CACHE_MS });
  try {
    return await pending;
  } catch (error) {
    cache.delete(request.url);
    throw error;
  }
}

const RESOURCE_TTLS = {
  players: 24 * 60 * 60_000,
  player: 24 * 60 * 60_000,
  'career-stats': 24 * 60 * 60_000,
  'series-stats': 10 * 60_000,
  scorecard: 20_000,
};

export async function fetchCricketDataResource(resourceType, path, params = {}, {
  config = env,
  fetchImpl = fetch,
  ttlMs = RESOURCE_TTLS[resourceType],
  providerName = null,
} = {}) {
  const provider = cricketDataProvider(config, providerName);
  if (!provider) {
    const error = new Error('Cricket data provider is not configured');
    error.status = 503;
    throw error;
  }
  if (!Number.isFinite(ttlMs) || ttlMs <= 0) throw new Error('A positive cricket-data cache TTL is required');

  const sortedParams = Object.entries(params).sort(([a], [b]) => a.localeCompare(b));
  const keyMaterial = JSON.stringify([
    provider.name,
    createHash('sha256').update(provider.key).digest('hex'),
    path,
    sortedParams,
  ]);
  const cacheKey = createHash('sha256').update(keyMaterial).digest('hex');
  if (resourceRequests.has(cacheKey)) return resourceRequests.get(cacheKey);

  const request = (async () => {
    const now = new Date();
    const cached = await CricketDataCache.findOne({ _id: cacheKey, expiresAt: { $gt: now } }).lean();
    if (cached) return cached.payload;

    const payload = await fetchJson(fetchImpl, providerRequest(provider, path, params));
    await CricketDataCache.updateOne({ _id: cacheKey }, {
      $set: { provider: provider.name, resourceType, payload, expiresAt: new Date(Date.now() + ttlMs) },
    }, { upsert: true });
    return payload;
  })();
  resourceRequests.set(cacheKey, request);
  try {
    return await request;
  } finally {
    if (resourceRequests.get(cacheKey) === request) resourceRequests.delete(cacheKey);
  }
}

function responseData(payload) {
  return payload?.data ?? payload;
}

export function currentMatches(payload) {
  const data = responseData(payload);
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.matches)) return data.matches;
  if (Array.isArray(payload?.matches)) return payload.matches;
  return [];
}

export function isLiveMatch(match) {
  if (match.matchEnded === true || match.matchStarted === false) return false;
  const status = String(match.status ?? '').toLowerCase();
  return match.matchStarted === true ||
    /\blive\b|\bin progress\b|\binnings break\b|\bstumps\b/.test(status);
}

const valueOf = (value) => (value && typeof value === 'object' ? value.name ?? value.fullName : value);
const numeric = (value) => value === null || value === undefined || value === ''
  ? null
  : Number.isFinite(Number(value)) ? Number(value) : null;

function scoreAfter(event) {
  const score = event.scoreAfter ?? event.score ?? event.scorecard;
  if (!score || typeof score !== 'object') return null;
  const runs = numeric(score.runs ?? score.totalRuns);
  const wickets = numeric(score.wickets);
  let legalBalls = numeric(score.legalBalls);
  const overs = score.overs ?? score.over;
  if (legalBalls === null && typeof overs === 'string' && /^\d+\.\d+$/.test(overs)) {
    const [completed, balls] = overs.split('.').map(Number);
    if (balls < 6) legalBalls = completed * 6 + balls;
  }
  if (runs === null || wickets === null || legalBalls === null) return null;
  const runRate = numeric(score.runRate ?? score.run_rate) ?? (legalBalls === 0 ? 0 : Math.round((runs * 600) / legalBalls) / 100);
  return { runs, wickets, legalBalls, overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`, runRate, target: numeric(score.target) };
}

function overPosition(event) {
  const raw = event.over ?? event.overNumber ?? event.over_number;
  const ball = numeric(event.ballInOver ?? event.ball ?? event.deliveryNumber);
  if (typeof raw === 'string' && /^\d+\.\d+$/.test(raw)) {
    const [completed, ballInOver] = raw.split('.').map(Number);
    return { over: completed + 1, ballInOver };
  }
  const over = numeric(raw);
  if (over === null) return null;
  if (ball !== null) return { over: over >= 1 ? over : over + 1, ballInOver: ball };
  return null;
}

function eventRuns(event) {
  const runs = event.runs && typeof event.runs === 'object' ? event.runs : {};
  const extrasRaw = event.extras ?? runs.extras ?? event.extraRuns;
  let extras = numeric(typeof extrasRaw === 'object' ? extrasRaw.total ?? extrasRaw.runs : extrasRaw);
  if (extras === null && extrasRaw && typeof extrasRaw === 'object') {
    const parts = Object.values(extrasRaw).map(numeric).filter((value) => value !== null);
    if (parts.length) extras = parts.reduce((sum, value) => sum + value, 0);
  }
  const batter = numeric(event.runsBatter ?? event.batterRuns ?? event.batsmanRuns ?? runs.batter ?? runs.batsman);
  const total = numeric(event.totalRuns ?? runs.total ?? (typeof event.runs === 'number' ? event.runs : null));
  if (extras === null && batter !== null && total !== null) extras = total - batter;
  if (batter === null && total !== null && extras !== null) {
    if (total < extras) return null;
    return { batter: total - extras, extras, total };
  }
  if (batter === null || extras === null || batter < 0 || extras < 0) return null;
  const calculatedTotal = batter + extras;
  if (total !== null && total !== calculatedTotal) return null;
  return { batter, extras, total: calculatedTotal };
}

export function mapDelivery(event, match, index = 0) {
  const position = overPosition(event);
  const runs = eventRuns(event);
  const score = scoreAfter(event);
  const innings = numeric(event.innings ?? event.inningsNumber ?? event.innings_number);
  const hasWicket = typeof event.wicket === 'boolean' || typeof event.isWicket === 'boolean' ||
    Object.hasOwn(event, 'dismissal') || event.wicketType !== undefined || event.wicket_type !== undefined;
  if (!position || position.over < 1 || position.ballInOver < 1 || position.ballInOver > 6 ||
    !runs || !score || innings === null || !hasWicket) return null;

  const extraType = event.extraType ?? event.extra_type ?? event.extra ?? null;
  const isLegal = typeof event.isLegal === 'boolean' ? event.isLegal
    : typeof event.is_legal === 'boolean' ? event.is_legal
      : !/wide|no.?ball/i.test(String(extraType ?? ''));
  const wicket = typeof event.wicket === 'boolean' ? event.wicket
    : typeof event.isWicket === 'boolean' ? event.isWicket
      : Boolean(event.dismissal ?? event.wicketType ?? event.wicket_type);
  const eventKey = event.id ?? event.eventId ?? event.timestamp ?? event.dateTime ??
    `${innings}:${position.over}:${position.ballInOver}:${index}:${JSON.stringify(event)}`;
  const sourceEventId = createHash('sha256').update(String(eventKey)).digest('hex');
  const label = event.label ?? `${position.over - 1}.${position.ballInOver}`;

  return {
    sourceEventId,
    cycle: 1,
    innings,
    over: position.over,
    ballInOver: position.ballInOver,
    label: String(label),
    battingTeam: valueOf(event.battingTeam ?? event.batting_team) ?? match.battingTeam,
    bowlingTeam: valueOf(event.bowlingTeam ?? event.bowling_team) ?? match.bowlingTeam,
    batter: valueOf(event.batter ?? event.striker ?? event.batsman) ?? null,
    nonStriker: valueOf(event.nonStriker ?? event.non_striker) ?? null,
    bowler: valueOf(event.bowler) ?? null,
    runsBatter: runs.batter,
    extras: runs.extras,
    extraType: extraType ? String(extraType).toLowerCase() : null,
    totalRuns: runs.total,
    wicket,
    isLegal,
    overComplete: Boolean(event.overComplete ?? event.over_complete) || (isLegal && position.ballInOver === 6),
    inningsComplete: Boolean(event.inningsComplete ?? event.innings_complete),
    score,
  };
}

function eventList(data) {
  for (const name of ['balls', 'deliveries', 'ballByBall', 'ball_by_ball', 'commentary', 'events']) {
    if (Array.isArray(data?.[name])) return data[name];
  }
  return [];
}

function matchId(providerName, externalId) {
  return `real-${providerName}-${encodeURIComponent(String(externalId))}`;
}

function matchTeams(match) {
  const teams = (match.teams ?? []).map(valueOf).filter((team) => typeof team === 'string' && team);
  if (teams.length >= 2) return teams.slice(0, 2);
  const name = String(match.name ?? '');
  const split = name.split(/\s+vs\.?\s+/i);
  return split.length === 2 ? split : null;
}

async function acquireLease(providerName) {
  const now = new Date();
  try {
    await Lease.findOneAndUpdate(
      { _id: `cricket-data:${providerName}`, $or: [{ owner }, { expiresAt: { $lt: now } }] },
      { owner, expiresAt: new Date(+now + LEASE_MS) },
      { upsert: true },
    );
    return true;
  } catch (error) {
    if (error.code === 11000) return false;
    throw error;
  }
}

async function syncLiveMatch(provider, liveMatch, data) {
  const externalId = liveMatch.id ?? liveMatch.matchId ?? liveMatch.match_id;
  const teams = matchTeams(liveMatch);
  if (externalId === undefined || externalId === null || !teams) throw new Error('Live match is missing its ID or teams');
  const id = matchId(provider.name, externalId);
  const events = eventList(data);
  const incoming = events.map((event, index) => mapDelivery(event, liveMatch, index)).filter(Boolean);

  await Match.updateOne({ matchId: id }, {
    $setOnInsert: { cycle: 1 },
    $set: { provider: provider.name, providerMatchId: String(externalId), status: 'live', teams },
  }, { upsert: true });

  for (const mapped of incoming) {
    const exists = await Ball.exists({ matchId: id, sourceEventId: mapped.sourceEventId });
    if (exists) continue;

    await Match.updateOne({ matchId: id }, {
      $set: {
        innings: mapped.innings,
        battingTeam: mapped.battingTeam,
        bowlingTeam: mapped.bowlingTeam,
        startedOver: mapped.over,
        score: mapped.score,
        inningsComplete: mapped.inningsComplete,
      },
    });
    const { lastSeq } = await Match.findOneAndUpdate(
      { matchId: id },
      { $inc: { lastSeq: 1 } },
      { returnDocument: 'after' },
    ).lean();

    try {
      const ball = (await Ball.create({ ...mapped, matchId: id, seq: lastSeq })).toObject();
      await publish('ball', id, ball);
      enqueueCommentary(ball);
      if (mapped.overComplete) {
        scoreOver(id, mapped.cycle, mapped.innings, mapped.over)
          .then(() => mapped.inningsComplete && voidUnplayed(id, mapped.cycle, mapped.innings, mapped.over))
          .catch((error) => console.error('scoring', error.message));
      }
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  }
}

export async function startCricketData({
  config = env,
  fetchImpl = fetch,
  simulatorEnabled = config.simAutostart,
  simulator = { start: startSimulator, stop: stopSimulator },
  intervalMs = POLL_MS,
} = {}) {
  const provider = cricketDataProvider(config);
  if (!provider) return null;

  let running = true;
  let timer = null;
  let simulatorRunning = false;
  let leaseHeld = false;
  const setSimulator = async (enabled) => {
    if (!simulatorEnabled || simulatorRunning === enabled) return;
    simulatorRunning = enabled;
    if (enabled) simulator.start();
    else await simulator.stop();
  };

  const poll = async () => {
    if (!running) return;
    try {
      const matchesPayload = await fetchJson(fetchImpl, providerRequest(provider, 'currentMatches', { offset: '0' }));
      const matches = currentMatches(matchesPayload);
      const liveMatch = matches.find(isLiveMatch);
      if (!liveMatch) {
        await setSimulator(true);
      } else {
        let detail = responseData(liveMatch);
        const externalId = liveMatch.id ?? liveMatch.matchId ?? liveMatch.match_id;
        if (!eventList(detail).length && externalId !== undefined) {
          const detailRequest = provider.name === 'cricketdata'
            ? providerRequest(provider, 'match_scorecard', { id: String(externalId) })
            : providerRequest(provider, 'match_scorecard', { id: String(externalId) });
          detail = responseData(await fetchJson(fetchImpl, detailRequest));
        }
        await setSimulator(false);
        leaseHeld = await acquireLease(provider.name);
        if (leaseHeld) await syncLiveMatch(provider, liveMatch, detail);
      }
    } catch (error) {
      console.error('cricket data', error.message);
      await setSimulator(true);
    } finally {
      if (running) timer = setTimeout(poll, intervalMs);
    }
  };

  poll().catch((error) => console.error('cricket data', error.message));
  return {
    stop: async () => {
      running = false;
      clearTimeout(timer);
      if (leaseHeld) await Lease.deleteOne({ _id: `cricket-data:${provider.name}`, owner });
    },
  };
}

export const resetCricketDataCache = () => cache.clear();
