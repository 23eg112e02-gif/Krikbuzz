import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cricketDataProvider,
  currentMatches,
  fetchJson,
  isLiveMatch,
  mapDelivery,
  providerRequest,
  resetCricketDataCache,
  startCricketData,
} from '../src/services/cricketData.js';

const match = { battingTeam: 'Team A', bowlingTeam: 'Team B' };
const delivery = {
  id: 'event-1',
  innings: 1,
  over: '0.1',
  runsBatter: 4,
  extras: 0,
  totalRuns: 4,
  wicket: false,
  score: { runs: 4, wickets: 0, overs: '0.1' },
};

test('selects CricketData.org first, then RapidAPI, and sends credentials in provider-specific locations', () => {
  assert.equal(cricketDataProvider({ cricketDataKey: '', rapidApiKey: '' }), null);
  assert.equal(cricketDataProvider({ cricketDataKey: 'cd', rapidApiKey: 'rapid' }).name, 'cricketdata');

  const cricketData = providerRequest({ name: 'cricketdata', key: 'cd' }, 'currentMatches', { offset: '0' });
  assert.equal(new URL(cricketData.url).searchParams.get('apikey'), 'cd');

  const rapid = providerRequest({ name: 'rapidapi', key: 'rapid' }, 'currentMatches');
  assert.equal(new URL(rapid.url).searchParams.has('apikey'), false);
  assert.equal(rapid.headers['x-rapidapi-key'], 'rapid');
  assert.equal(rapid.headers['x-rapidapi-host'], 'cricapi.p.rapidapi.com');
});

test('normalizes match list envelopes and ignores non-live or completed matches', () => {
  const live = { id: 'm1', status: 'In Progress', matchStarted: true };
  assert.deepEqual(currentMatches({ data: [live] }), [live]);
  assert.deepEqual(currentMatches({ data: { matches: [live] } }), [live]);
  assert.equal(isLiveMatch(live), true);
  assert.equal(isLiveMatch({ status: 'Live', matchEnded: true }), false);
  assert.equal(isLiveMatch({ status: 'Upcoming', matchStarted: false }), false);
});

test('maps an explicit ball event and rejects incomplete or inconsistent statistics', () => {
  const mapped = mapDelivery(delivery, match);
  assert.deepEqual(
    [mapped.over, mapped.ballInOver, mapped.label, mapped.runsBatter, mapped.totalRuns, mapped.score],
    [1, 1, '0.1', 4, 4, { runs: 4, wickets: 0, legalBalls: 1, overs: '0.1', runRate: 24, target: null }],
  );
  assert.equal(mapped.wicket, false);
  assert.equal(mapDelivery({ ...delivery, score: undefined }, match), null);
  assert.equal(mapDelivery({ ...delivery, wicket: undefined }, match), null);
  assert.equal(mapDelivery({ ...delivery, totalRuns: 5 }, match), null);
});

test('caches a successful provider response for repeated requests', async () => {
  resetCricketDataCache();
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    return { ok: true, json: async () => ({ data: ['live'] }) };
  };
  const request = providerRequest({ name: 'cricketdata', key: 'test-key' }, 'currentMatches');
  const [first, second] = await Promise.all([
    fetchJson(fetchImpl, request),
    fetchJson(fetchImpl, request),
  ]);
  assert.deepEqual(first, { data: ['live'] });
  assert.deepEqual(second, first);
  assert.equal(calls, 1);
  resetCricketDataCache();
});

test('starts the demo simulator when the provider has no live match', async () => {
  let markStarted;
  const started = new Promise((resolve) => { markStarted = resolve; });
  let starts = 0;
  const service = await startCricketData({
    config: { cricketDataKey: 'fallback-test-key', rapidApiKey: '', simAutostart: true },
    simulator: { start: () => { starts++; markStarted(); }, stop: async () => {} },
    fetchImpl: async () => ({ ok: true, json: async () => ({ data: [] }) }),
    intervalMs: 60_000,
  });
  try {
    await Promise.race([
      started,
      new Promise((_, reject) => setTimeout(() => reject(new Error('simulator fallback did not start')), 2_000)),
    ]);
    assert.equal(starts, 1);
  } finally {
    await service.stop();
  }
});

test('starts the demo simulator and reports a provider failure', async () => {
  let markStarted;
  const started = new Promise((resolve) => { markStarted = resolve; });
  const logged = [];
  const originalError = console.error;
  let starts = 0;
  console.error = (...args) => logged.push(args);
  const service = await startCricketData({
    config: { cricketDataKey: 'failure-test-key', rapidApiKey: '', simAutostart: true },
    simulator: { start: () => { starts++; markStarted(); }, stop: async () => {} },
    fetchImpl: async () => { throw new Error('offline'); },
    intervalMs: 60_000,
  });
  try {
    await Promise.race([
      started,
      new Promise((_, reject) => setTimeout(() => reject(new Error('simulator fallback did not start')), 2_000)),
    ]);
    assert.equal(starts, 1);
    assert.deepEqual(logged, [['cricket data', 'offline']]);
  } finally {
    console.error = originalError;
    await service.stop();
  }
});

test('keeps the demo simulator running even when the provider returns a live match', async () => {
  let markStarted;
  const started = new Promise((resolve) => { markStarted = resolve; });
  let starts = 0;
  let stops = 0;
  const service = await startCricketData({
    config: { cricketDataKey: 'live-sim-test-key', rapidApiKey: '', simAutostart: true },
    simulator: {
      start: () => { starts++; markStarted(); },
      stop: async () => { stops++; },
    },
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        data: [{
          id: 'live-match-1',
          status: 'Live',
          matchStarted: true,
          teams: ['Alpha', 'Beta'],
          balls: [],
        }],
      }),
    }),
    intervalMs: 60_000,
  });
  try {
    await Promise.race([
      started,
      new Promise((_, reject) => setTimeout(() => reject(new Error('simulator did not stay running')), 2_000)),
    ]);
    assert.equal(starts, 1);
    assert.equal(stops, 0);
  } finally {
    await service.stop();
  }
});
