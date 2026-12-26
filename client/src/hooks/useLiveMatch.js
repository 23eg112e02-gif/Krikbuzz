import { useCallback, useEffect, useRef, useState } from 'react';
import { applyBallToMatch, mergeBalls, reconnectDelay, replaySince } from '../lib/feed.js';
import { api } from '../lib/api.js';
import { matchCacheKey, readJson, safeJsonParse, writeJson } from '../lib/storage.js';
import { readLastSeen, shouldShowMissed, summarizeMissed, writeLastSeen } from '../lib/missed.js';

export function useLiveMatch({ matchId, auth }) {
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [messages, setMessages] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [summaries, setSummaries] = useState([]);
  const [mine, setMine] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [liveError, setLiveError] = useState('');
  const [announced, setAnnounced] = useState('');
  const [eventFlash, setEventFlash] = useState(null);
  const [scorecardRefreshToken, setScorecardRefreshToken] = useState(0);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [missedSummary, setMissedSummary] = useState(null);
  const [lastScoredOver, setLastScoredOver] = useState(null);

  const socketRef = useRef(null);
  const reconnectRef = useRef(0);
  const loadRetryRef = useRef(0);
  const reconnectTimerRef = useRef(null);
  const loadRetryTimerRef = useRef(null);
  const flashTimerRef = useRef(null);
  const heldSeqRef = useRef(0);
  const connectRef = useRef(null);
  const loadRef = useRef(null);
  const matchRef = useRef(null);
  const mountedRef = useRef(false);

  const triggerFlash = useCallback((kind, seq) => {
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    setEventFlash({ kind, seq });
    flashTimerRef.current = window.setTimeout(() => {
      setEventFlash(null);
      flashTimerRef.current = null;
    }, 1400);
  }, []);

  const saveMatch = useCallback((nextMatch) => {
    matchRef.current = nextMatch;
    setMatch(nextMatch);
    if (nextMatch?.matchId) writeJson(matchCacheKey('match', nextMatch.matchId), nextMatch);
  }, []);

  const handleLiveMessage = useCallback((raw) => {
    if (raw.type === 'ball') {
      const isNewBall = Number.isInteger(raw.seq) && raw.seq > heldSeqRef.current;
      if (isNewBall) {
        heldSeqRef.current = raw.seq;
        writeLastSeen(matchId, raw.seq);
        const nextMatch = applyBallToMatch(matchRef.current, raw);
        if (nextMatch) saveMatch(nextMatch);
      }
      setBalls((current) => {
        const merged = mergeBalls(current, [raw]);
        writeJson(matchCacheKey('balls', matchId), merged.slice(-30));
        return merged;
      });
      if (isNewBall) {
        if (raw.wicket) {
          triggerFlash('wicket', raw.seq);
          setScorecardRefreshToken((n) => n + 1);
          setAnnounced(`Wicket. ${raw.battingTeam} ${raw.score?.runs}/${raw.score?.wickets}.`);
        } else if (raw.runsBatter === 6) {
          triggerFlash('six', raw.seq);
          setAnnounced('Six runs boundary.');
        } else if (raw.runsBatter === 4) {
          triggerFlash('four', raw.seq);
          setAnnounced('Four runs boundary.');
        }
        if (raw.overComplete || raw.inningsComplete) {
          setScorecardRefreshToken((n) => n + 1);
          if (!raw.wicket && raw.overComplete) setAnnounced(`End of over ${raw.over}.`);
        }
      }
    } else if (raw.type === 'commentary') {
      setBalls((current) => {
        const updated = current.map((ball) => (ball.seq === raw.ballSeq ? { ...ball, commentary: raw.commentary, liveCommentary: raw.commentary } : ball));
        writeJson(matchCacheKey('balls', matchId), updated.slice(-30));
        return updated;
      });
    } else if (raw.type === 'chat') {
      setMessages((current) => [...current.filter((item) => item.id !== raw.id), raw]);
    } else if (raw.type === 'leaderboard') {
      if (raw.over != null) {
        setLastScoredOver({ cycle: raw.cycle, innings: raw.innings, over: raw.over, runs: raw.runs });
      }
      api(`/api/matches/${encodeURIComponent(matchId)}/leaderboard`)
        .then((body) => { setLeaderboard(body.leaderboard); setLiveError(''); })
        .catch((err) => setLiveError(`Leaderboard refresh failed: ${err.message}`));
      if (auth?.token) {
        api(`/api/matches/${encodeURIComponent(matchId)}/predictions/me`)
          .then((body) => { if (mountedRef.current) setMine(body.predictions || []); })
          .catch(() => {});
      }
    } else if (raw.type === 'summary') {
      setSummaries((current) => [
        { cycle: raw.cycle, innings: raw.innings, headline: raw.headline, highlights: raw.highlights || [] },
        ...current.filter((s) => !(s.cycle === raw.cycle && s.innings === raw.innings)),
      ].slice(0, 2));
      setAnnounced(`Innings summary: ${raw.headline}`);
    }
  }, [auth?.token, matchId, saveMatch, triggerFlash]);

  const scheduleReconnect = useCallback(() => {
    if (!mountedRef.current || reconnectTimerRef.current) return;
    if (!navigator.onLine) {
      setStatus('offline');
      return;
    }
    setStatus('reconnecting');
    const attempt = reconnectRef.current++;
    const delay = reconnectDelay(attempt);
    reconnectTimerRef.current = window.setTimeout(() => {
      reconnectTimerRef.current = null;
      connectRef.current?.();
    }, delay);
  }, []);

  const connect = useCallback(() => {
    if (!matchId) return;
    if (!navigator.onLine) {
      setStatus('offline');
      return;
    }
    if ([WebSocket.CONNECTING, WebSocket.OPEN].includes(socketRef.current?.readyState)) return;
    setStatus(reconnectRef.current ? 'reconnecting' : 'loading');
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${location.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${heldSeqRef.current}`);
    socketRef.current = ws;
    ws.onmessage = (event) => {
      const raw = safeJsonParse(event.data);
      if (!raw) {
        setLiveError('Received an unreadable live update.');
        return;
      }
      if (raw.type === 'synced') {
        reconnectRef.current = 0;
        setStatus('live');
        if (Number.isInteger(raw.seq_upto)) heldSeqRef.current = Math.max(heldSeqRef.current, raw.seq_upto);
        setScorecardRefreshToken((n) => n + 1);
        api(`/api/matches/${encodeURIComponent(matchId)}`)
          .then((body) => { if (mountedRef.current && body?.match) saveMatch(body.match); })
          .catch(() => {});
        return;
      }
      handleLiveMessage(raw);
    };
    ws.onclose = () => {
      if (socketRef.current !== ws) return;
      socketRef.current = null;
      scheduleReconnect();
    };
    ws.onerror = () => ws.close();
  }, [handleLiveMessage, matchId, scheduleReconnect]);
  connectRef.current = connect;

  useEffect(() => {
    const previous = socketRef.current;
    socketRef.current = null;
    previous?.close();
    heldSeqRef.current = 0;
    reconnectRef.current = 0;
    loadRetryRef.current = 0;
    matchRef.current = null;
    setMatch(null);
    setBalls([]);
    setMessages([]);
    setLeaderboard([]);
    setSummaries([]);
    setMine([]);
    setMissedSummary(null);
    setLastScoredOver(null);
  }, [matchId]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!matchId) return;
      if (loadRetryTimerRef.current) {
        clearTimeout(loadRetryTimerRef.current);
        loadRetryTimerRef.current = null;
      }
      setStatus('loading');
      setError('');
      const matchPath = `/api/matches/${encodeURIComponent(matchId)}`;
      try {
        const [matchBody, leaderboardBody, chatBody, summaryBody] = await Promise.all([
          api(matchPath),
          api(`${matchPath}/leaderboard`),
          api(`${matchPath}/chat`),
          api(`${matchPath}/summary`).catch(() => ({ summaries: [] })),
        ]);
        if (cancelled) return;
        loadRetryRef.current = 0;
        saveMatch(matchBody.match);
        setLeaderboard(leaderboardBody.leaderboard || []);
        setMessages(chatBody.messages || []);
        setSummaries(summaryBody.summaries || []);

        const recentSince = replaySince(matchBody.match.lastSeq);
        const ballsBody = await api(`${matchPath}/balls?since=${recentSince}`);
        if (cancelled) return;
        const recent = mergeBalls([], ballsBody.balls || []);
        setBalls(recent);
        setHasMoreOlder((recent[0]?.seq ?? 1) > 1);
        const latestSeq = recent.at(-1)?.seq ?? Math.max(0, matchBody.match.lastSeq || 0);
        heldSeqRef.current = latestSeq;
        writeJson(matchCacheKey('balls', matchId), recent.slice(-30));

        const prevSeen = readLastSeen(matchId);
        if (shouldShowMissed(prevSeen, latestSeq)) {
          api(`${matchPath}/balls?since=${prevSeen.seq}`)
            .then((missedBody) => {
              if (cancelled) return;
              const recap = summarizeMissed(missedBody.balls || [], prevSeen.seq);
              if (recap) setMissedSummary(recap);
            })
            .catch(() => {});
        }
        writeLastSeen(matchId, latestSeq);
        setStatus(navigator.onLine ? 'live' : 'offline');
        setLiveError('');
        if (auth?.token) {
          api(`${matchPath}/predictions/me`)
            .then((body) => { if (!cancelled) setMine(body.predictions || []); })
            .catch((err) => { if (!cancelled) setLiveError(`Prediction status refresh failed: ${err.message}`); });
        } else {
          setMine([]);
        }
        connect();
      } catch (err) {
        if (cancelled) return;
        const cachedMatch = readJson(matchCacheKey('match', matchId));
        const cachedBalls = readJson(matchCacheKey('balls', matchId));
        if (cachedMatch && Array.isArray(cachedBalls)) {
          saveMatch(cachedMatch);
          setBalls(cachedBalls);
        }
        setStatus(navigator.onLine ? 'error' : 'offline');
        setError(err.message);
        if (navigator.onLine && !loadRetryTimerRef.current) {
          const delay = reconnectDelay(loadRetryRef.current++);
          loadRetryTimerRef.current = window.setTimeout(() => {
            loadRetryTimerRef.current = null;
            if (!cancelled) load();
          }, delay);
        }
      }
    }
    loadRef.current = load;
    load();
    return () => {
      cancelled = true;
      if (loadRetryTimerRef.current) {
        clearTimeout(loadRetryTimerRef.current);
        loadRetryTimerRef.current = null;
      }
      if (loadRef.current === load) loadRef.current = null;
    };
  }, [auth?.token, connect, matchId, saveMatch]);

  useEffect(() => {
    mountedRef.current = true;
    const online = () => {
      reconnectRef.current = 0;
      loadRetryRef.current = 0;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (loadRetryTimerRef.current) {
        clearTimeout(loadRetryTimerRef.current);
        loadRetryTimerRef.current = null;
      }
      const previous = socketRef.current;
      socketRef.current = null;
      previous?.close();
      if (loadRef.current) loadRef.current();
      else connectRef.current?.();
    };
    const offline = () => setStatus('offline');
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    return () => {
      mountedRef.current = false;
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [connect]);

  useEffect(() => () => {
    if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
    if (loadRetryTimerRef.current) clearTimeout(loadRetryTimerRef.current);
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
  }, []);

  const retryLoad = useCallback(() => {
    loadRetryRef.current = 0;
    if (loadRetryTimerRef.current) {
      clearTimeout(loadRetryTimerRef.current);
      loadRetryTimerRef.current = null;
    }
    loadRef.current?.();
  }, []);

  const refreshMine = useCallback(async (created) => {
    if (created) {
      setMine((current) => [
        created,
        ...current.filter((item) => !(item.cycle === created.cycle && item.innings === created.innings && item.over === created.over)),
      ]);
    }
    if (auth?.token) {
      try {
        const body = await api(`/api/matches/${encodeURIComponent(matchId)}/predictions/me`);
        setMine(body.predictions || []);
      } catch (err) {
        setLiveError(`Prediction status refresh failed: ${err.message}`);
      }
    }
  }, [auth?.token, matchId]);

  const appendMessage = useCallback((message) => {
    setMessages((current) => [...current.filter((item) => item.id !== message.id), message]);
  }, []);

  const loadOlderBalls = useCallback(async (beforeOverride = null) => {
    const oldest = beforeOverride ?? balls[0]?.seq;
    if (!oldest || oldest <= 1) {
      setHasMoreOlder(false);
      return [];
    }
    if (loadingOlder && beforeOverride === null) return [];
    setLoadingOlder(true);
    try {
      const body = await api(`/api/matches/${encodeURIComponent(matchId)}/balls/page?before=${oldest}&limit=30`);
      const older = body.balls || [];
      setBalls((current) => mergeBalls(older, current));
      setHasMoreOlder(Boolean(body.hasMore));
      return older;
    } catch (err) {
      setLiveError(`Could not load older commentary: ${err.message}`);
      return [];
    } finally {
      setLoadingOlder(false);
    }
  }, [balls, loadingOlder, matchId]);

  return {
    match,
    balls,
    setBalls,
    messages,
    leaderboard,
    summaries,
    mine,
    setMine,
    status,
    error,
    liveError,
    announced,
    eventFlash,
    scorecardRefreshToken,
    hasMoreOlder,
    loadingOlder,
    missedSummary,
    lastScoredOver,
    dismissMissed: () => setMissedSummary(null),
    loadOlderBalls,
    retryLoad,
    refreshMine,
    appendMessage,
  };
}
