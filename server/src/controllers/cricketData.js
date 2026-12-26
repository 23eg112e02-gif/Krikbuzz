import { env } from '../config/env.js';
import { cricketDataProvider, fetchCricketDataResource } from '../services/cricketData.js';

const PROFILE_TTL = 24 * 60 * 60_000;
const SERIES_TTL = 10 * 60_000;
const MAX_OFFSET = 100_000;

const dataOf = (payload) => payload?.data ?? null;
const statsOf = (data) =>
  data?.careerStats ?? data?.career_stats ?? data?.currentStats ?? data?.current_stats ??
  data?.playerStats ?? data?.player_stats ?? data?.statistics ?? data?.stats ?? null;

function providerConfigured(res) {
  if (cricketDataProvider(env)) return true;
  res.status(503).json({ error: 'Cricket data provider is not configured' });
  return false;
}

function resourceError(message, status = 502) {
  const error = new Error(message);
  error.status = status;
  return error;
}

export async function searchPlayers(req, res) {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const offset = req.query.offset === undefined ? 0 : Number(req.query.offset);
  if (search.length < 2 || search.length > 80) {
    return res.status(400).json({ error: 'search must be 2-80 characters' });
  }
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_OFFSET) {
    return res.status(400).json({ error: `offset must be an integer from 0 to ${MAX_OFFSET}` });
  }
  if (!providerConfigured(res)) return;

  const payload = await fetchCricketDataResource('players', 'players', { search, offset }, { ttlMs: PROFILE_TTL });
  const players = dataOf(payload);
  if (!Array.isArray(players)) throw resourceError('Player search returned an invalid response');
  res.json({ players, info: payload.info ?? null });
}

function validId(id) {
  return typeof id === 'string' && id.trim().length > 0 && id.length <= 120;
}

async function loadPlayer(playerId, resourceType) {
  const payload = await fetchCricketDataResource(resourceType, 'players_info', { id: playerId }, { ttlMs: PROFILE_TTL });
  const player = dataOf(payload);
  if (!player || typeof player !== 'object' || Array.isArray(player)) {
    throw resourceError('Player details returned an invalid response');
  }
  return { player, info: payload.info ?? null };
}

export async function playerProfile(req, res) {
  const playerId = req.params.playerId;
  if (!validId(playerId)) return res.status(400).json({ error: 'invalid player ID' });
  if (!providerConfigured(res)) return;
  const result = await loadPlayer(playerId, 'player');
  res.json(result);
}

export async function playerCareerStats(req, res) {
  const playerId = req.params.playerId;
  if (!validId(playerId)) return res.status(400).json({ error: 'invalid player ID' });
  if (!providerConfigured(res)) return;
  const { player } = await loadPlayer(playerId, 'career-stats');
  const stats = statsOf(player);
  res.json({ playerId, available: stats !== null, stats });
}

export async function seriesStats(req, res) {
  const seriesId = req.params.seriesId;
  if (!validId(seriesId)) return res.status(400).json({ error: 'invalid series ID' });
  if (!providerConfigured(res)) return;
  const payload = await fetchCricketDataResource('series-stats', 'series_info', { id: seriesId }, { ttlMs: SERIES_TTL });
  const data = dataOf(payload);
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw resourceError('Series details returned an invalid response');
  }
  const stats = statsOf(data);
  res.json({ seriesId, series: data.info ?? null, available: stats !== null, stats });
}
