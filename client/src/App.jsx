import { useCallback, useEffect, useRef, useState } from 'react';
import { applyBallToMatch, mergeBalls, reconnectDelay, replaySince } from './lib/feed.js';
import { matchCacheKey, readJson, removeStorage, safeJsonParse, writeJson } from './lib/storage.js';

const MATCH_ID = 'demo';
const TAB_LIST = ['feed', 'predict', 'chat', 'ask', 'account'];

export function tabLabel(name, auth) {
  if (name === 'account') return auth ? 'Account' : 'Login';
  return name[0].toUpperCase() + name.slice(1);
}

function readAuth() {
  return readJson('krikbuzz-auth', null);
}

async function api(path, options = {}) {
  const auth = readAuth();
  const headers = { ...(options.headers || {}) };
  if (options.body) headers['Content-Type'] = 'application/json';
  if (auth?.token) headers.Authorization = `Bearer ${auth.token}`;
  const response = await fetch(path, { ...options, headers });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body;
}

export default function App() {
  const [tab, setTab] = useState('feed');
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [messages, setMessages] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [mine, setMine] = useState([]);
  const [auth, setAuth] = useState(readAuth);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [liveError, setLiveError] = useState('');
  const [announced, setAnnounced] = useState('');
  const socketRef = useRef(null);
  const reconnectRef = useRef(0);
  const loadRetryRef = useRef(0);
  const reconnectTimerRef = useRef(null);
  const loadRetryTimerRef = useRef(null);
  const heldSeqRef = useRef(0);
  const connectRef = useRef(null);
  const loadRef = useRef(null);
  const matchRef = useRef(null);
  const mountedRef = useRef(false);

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
        const nextMatch = applyBallToMatch(matchRef.current, raw);
        if (nextMatch) saveMatch(nextMatch);
      }
      setBalls((current) => {
        const merged = mergeBalls(current, [raw]);
        writeJson(matchCacheKey('balls', MATCH_ID), merged.slice(-30));
        return merged;
      });
      if (isNewBall) {
        if (raw.wicket) setAnnounced(`Wicket. ${raw.battingTeam} ${raw.score?.runs}/${raw.score?.wickets}.`);
        else if ([4, 6].includes(raw.runsBatter)) setAnnounced(`${raw.runsBatter} runs boundary.`);
        else if (raw.overComplete) setAnnounced(`End of over ${raw.over}.`);
      }
    } else if (raw.type === 'commentary') {
      setBalls((current) => current.map((ball) => ball.seq === raw.ballSeq ? { ...ball, liveCommentary: raw.commentary } : ball));
    } else if (raw.type === 'chat') {
      setMessages((current) => [...current.filter((item) => item.id !== raw.id), raw]);
    } else if (raw.type === 'leaderboard') {
      api(`/api/matches/${MATCH_ID}/leaderboard`)
        .then((body) => { setLeaderboard(body.leaderboard); setLiveError(''); })
        .catch((err) => setLiveError(`Leaderboard refresh failed: ${err.message}`));
    } else if (raw.type === 'summary') {
      setAnnounced(`Innings summary: ${raw.headline}`);
    }
  }, [saveMatch]);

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
    if (!navigator.onLine) {
      setStatus('offline');
      return;
    }
    if ([WebSocket.CONNECTING, WebSocket.OPEN].includes(socketRef.current?.readyState)) return;
    setStatus(reconnectRef.current ? 'reconnecting' : 'loading');
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${location.host}/ws?matchId=${MATCH_ID}&since=${heldSeqRef.current}`);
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
  }, [handleLiveMessage, scheduleReconnect]);
  connectRef.current = connect;

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (loadRetryTimerRef.current) {
        clearTimeout(loadRetryTimerRef.current);
        loadRetryTimerRef.current = null;
      }
      setStatus('loading');
      setError('');
      try {
        const [matchBody, leaderboardBody, chatBody] = await Promise.all([
          api(`/api/matches/${MATCH_ID}`),
          api(`/api/matches/${MATCH_ID}/leaderboard`),
          api(`/api/matches/${MATCH_ID}/chat`),
        ]);
        if (cancelled) return;
        loadRetryRef.current = 0;
        saveMatch(matchBody.match);
        setLeaderboard(leaderboardBody.leaderboard);
        setMessages(chatBody.messages);

        const recentSince = replaySince(matchBody.match.lastSeq);
        const ballsBody = await api(`/api/matches/${MATCH_ID}/balls?since=${recentSince}`);
        if (cancelled) return;
        const recent = mergeBalls([], ballsBody.balls);
        setBalls(recent);
        heldSeqRef.current = recent.at(-1)?.seq ?? Math.max(0, matchBody.match.lastSeq);
        writeJson(matchCacheKey('balls', MATCH_ID), recent.slice(-30));
        setStatus(navigator.onLine ? 'live' : 'offline');
        setLiveError('');
        if (auth?.token) {
          api(`/api/matches/${MATCH_ID}/predictions/me`)
            .then((body) => setMine(body.predictions))
            .catch((err) => setLiveError(`Prediction status refresh failed: ${err.message}`));
        } else {
          setMine([]);
        }
        connect();
      } catch (err) {
        if (cancelled) return;
        const cachedMatch = readJson(matchCacheKey('match', MATCH_ID));
        const cachedBalls = readJson(matchCacheKey('balls', MATCH_ID));
        if (cachedMatch && Array.isArray(cachedBalls)) {
          saveMatch(cachedMatch);
          setBalls(cachedBalls);
          setStatus(navigator.onLine ? 'error' : 'offline');
        } else {
          setStatus(navigator.onLine ? 'error' : 'offline');
        }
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
  }, [auth?.token, connect, saveMatch]);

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
  }, []);

  const retryLoad = () => {
    loadRetryRef.current = 0;
    if (loadRetryTimerRef.current) {
      clearTimeout(loadRetryTimerRef.current);
      loadRetryTimerRef.current = null;
    }
    loadRef.current?.();
  };

  const score = match?.score || {};
  const connectionLabel = status === 'live' && balls.length === 0 ? 'Waiting for first ball' : status;
  return (
    <div className="app-shell">
      <header className="scoreboard" aria-label="Match scoreboard">
        <div className={`connection-state ${status}`}><span aria-hidden="true" />{connectionLabel}</div>
        <div className="teams">
          <strong>{match?.teams?.[0] || 'Krikbuzz Live'}</strong>
          {match && <><span> vs </span><strong>{match.teams?.[1]}</strong></>}
        </div>
        {match && <div className="score-line">
          <b>{score.runs}/{score.wickets}</b>
          <span>{score.overs} overs</span>
          <span>RR {Number(score.runRate).toFixed(2)}</span>
          {score.target != null && <span>Target {score.target}</span>}
        </div>}
      </header>

      <main>
        {status === 'loading' && <StateMessage title="Loading live match" />}
        {status === 'error' && (
          <StateMessage
            title="Could not load the match"
            detail={error}
            action={<button type="button" onClick={retryLoad}>Retry</button>}
          />
        )}
        {status === 'offline' && (
          <StateMessage
            title="Offline"
            detail={match ? 'Showing the last synced scorecard.' : 'No cached scorecard is available yet.'}
            action={navigator.onLine ? <button type="button" onClick={retryLoad}>Retry</button> : null}
          />
        )}
        {status === 'reconnecting' && <StateMessage title="Reconnecting" detail="Missed balls are replayed automatically." />}
        {liveError && <StateMessage title="Some live data may be stale" detail={liveError} />}

        {tab === 'feed' && <Feed balls={balls} />}
        {tab === 'predict' && <Predict match={match} auth={auth} mine={mine} leaderboard={leaderboard} refreshMine={async (created) => {
          if (created) setMine((current) => [created, ...current.filter((item) => !(item.cycle === created.cycle && item.innings === created.innings && item.over === created.over))]);
          if (auth?.token) {
            try { setMine((await api(`/api/matches/${MATCH_ID}/predictions/me`)).predictions); }
            catch (err) { setLiveError(`Prediction status refresh failed: ${err.message}`); }
          }
        }} />}
        {tab === 'chat' && <Chat auth={auth} messages={messages} onSent={(message) => setMessages((current) => [...current, message])} />}
        {tab === 'ask' && <Ask auth={auth} />}
        {tab === 'account' && <Account auth={auth} setAuth={setAuth} setMine={setMine} />}
      </main>

      <nav className="tabbar" aria-label="Main sections">
        {TAB_LIST.map((name) => (
          <button key={name} type="button" className={tab === name ? 'active' : ''} aria-current={tab === name ? 'page' : undefined} onClick={() => setTab(name)}>
            {tabLabel(name, auth)}
          </button>
        ))}
      </nav>
      <div className="sr-only" aria-live="polite" aria-atomic="true">{announced}</div>
    </div>
  );
}

function StateMessage({ title, detail, action }) {
  return (
    <section className="state-message" role={detail ? 'alert' : 'status'}>
      <strong>{title}</strong>
      {detail && <span>{detail}</span>}
      {action}
    </section>
  );
}

function Feed({ balls }) {
  if (!balls.length) return <StateMessage title="No balls yet" detail="Waiting for the live feed." />;
  return (
    <section className="panel" aria-labelledby="feed-heading">
      <h1 id="feed-heading">Ball feed</h1>
      <ol className="ball-feed">
        {[...balls].reverse().map((ball) => (
          <li key={ball.seq} className={ball.wicket ? 'wicket' : ''}>
            <span className="ball-label">{ball.label}</span>
            <strong>{ball.wicket ? 'W' : ball.extraType === 'wide' ? 'Wd' : ball.extraType === 'noball' ? 'Nb' : ball.runsBatter}</strong>
            <p>{ball.liveCommentary?.text || ball.commentary?.text || 'Commentary pending.'}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Predict({ match, auth, mine, leaderboard, refreshMine }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const open = match?.nextPredictableOver;
  const [bucket, setBucket] = useState('6-10');
  const currentPrediction = open && mine.find((item) =>
    item.cycle === open.cycle && item.innings === open.innings && item.over === open.over
  );

  async function submit(event) {
    event.preventDefault();
    if (!auth) { setMessage('Log in to predict.'); return; }
    if (!open || currentPrediction) return;
    setBusy(true);
    setMessage('');
    try {
      const body = await api(`/api/matches/${MATCH_ID}/predictions`, {
        method: 'POST',
        body: JSON.stringify({ innings: open.innings, over: open.over, bucket }),
      });
      await refreshMine(body.prediction);
      setMessage('Prediction locked.');
    } catch (err) { setMessage(err.message); }
    finally { setBusy(false); }
  }

  return (
    <section className="panel" aria-labelledby="predict-heading">
      <h1 id="predict-heading">Predict</h1>
      {open ? <p className="muted">Game {open.cycle}, innings {open.innings}, over {open.over}</p> : <p className="muted">Prediction window unavailable.</p>}
      {mine.length > 0 && <p className="points">My points: <strong>{mine.reduce((sum, item) => sum + Number(item.points || 0), 0)}</strong></p>}
      {auth ? (
        <form onSubmit={submit} className="predict-form">
          {['0-5', '6-10', '11+'].map((value) => (
            <label key={value} className={(currentPrediction?.bucket || bucket) === value ? 'selected' : ''}>
              <input type="radio" name="bucket" value={value} checked={(currentPrediction?.bucket || bucket) === value} disabled={Boolean(currentPrediction)} onChange={() => setBucket(value)} />
              {value} runs
            </label>
          ))}
          <button type="submit" disabled={busy || !open || Boolean(currentPrediction)}>{currentPrediction ? 'Prediction locked' : 'Lock prediction'}</button>
          {currentPrediction && <p role="status">Your {currentPrediction.bucket} runs pick is locked for this over.</p>}
        </form>
      ) : <p className="muted">Viewing is public. Login is required to predict.</p>}
      {message && <p role="status">{message}</p>}
      <h2>Leaderboard</h2>
      {leaderboard.length === 0 ? <p className="muted">No ranked predictions yet.</p> : (
        <ol className="leaderboard">
          {leaderboard.map((row) => <li key={row.userId}><span>{row.rank}. {row.name}</span><b>{row.points} pts</b></li>)}
        </ol>
      )}
    </section>
  );
}

function Chat({ auth, messages, onSent }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (!auth) { setError('Log in to chat.'); return; }
    setError('');
    try {
      const body = await api(`/api/matches/${MATCH_ID}/chat`, { method: 'POST', body: JSON.stringify({ text }) });
      onSent(body.message);
      setText('');
    } catch (err) { setError(err.message); }
  }

  return (
    <section className="panel" aria-labelledby="chat-heading">
      <h1 id="chat-heading">Chat</h1>
      <div className="chat-list" aria-live="polite">
        {messages.length === 0 ? <p className="muted">No chat messages yet.</p> : messages.map((message) => (
          <article key={message.id}><strong>{message.name}</strong><p>{message.text}</p></article>
        ))}
      </div>
      {auth ? (
        <form onSubmit={submit} className="chat-form">
          <label htmlFor="chat-text">Message</label>
          <textarea id="chat-text" maxLength={280} value={text} onChange={(event) => setText(event.target.value)} />
          <button type="submit" disabled={!text.trim()}>Send</button>
        </form>
      ) : <p className="muted">Log in to join chat.</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

function Ask({ auth }) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const recognitionSupported = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);

  function listen() {
    if (!recognitionSupported) return;
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new Recognition();
    recognition.lang = 'en-IN';
    recognition.onresult = (event) => setQuestion(event.results[0][0].transcript);
    recognition.onerror = () => setError('Voice input was unavailable.');
    recognition.start();
  }

  async function submit(event) {
    event.preventDefault();
    if (!auth) { setError('Log in to ask.'); return; }
    setError('');
    setAnswer('');
    try { setAnswer((await api(`/api/matches/${MATCH_ID}/ask`, { method: 'POST', body: JSON.stringify({ question }) })).answer); }
    catch (err) { setError(err.message); }
  }

  return (
    <section className="panel" aria-labelledby="ask-heading">
      <h1 id="ask-heading">Ask</h1>
      {auth ? (
        <form onSubmit={submit} className="ask-form">
          <label htmlFor="ask-question">Question</label>
          <textarea id="ask-question" maxLength={200} value={question} onChange={(event) => setQuestion(event.target.value)} />
          {recognitionSupported && <button type="button" onClick={listen}>Voice Ask</button>}
          <button type="submit" disabled={!question.trim()}>Ask</button>
        </form>
      ) : <p className="muted">Log in to ask match questions.</p>}
      {answer && <blockquote>{answer}</blockquote>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

function Account({ auth, setAuth, setMine }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setError('');
    try {
      const body = await api(`/api/auth/${mode}`, {
        method: 'POST',
        body: JSON.stringify(mode === 'signup' ? { name, email, password } : { email, password }),
      });
      writeJson('krikbuzz-auth', body);
      setAuth(body);
    } catch (err) { setError(err.message); }
  }

  function logout() {
    removeStorage('krikbuzz-auth');
    setMine([]);
    setAuth(null);
  }

  if (auth) return (
    <section className="panel" aria-labelledby="account-heading">
      <h1 id="account-heading">Account</h1>
      <p><strong>{auth.user.name}</strong></p>
      <p className="muted">{auth.user.email}</p>
      <button type="button" onClick={logout}>Log out</button>
    </section>
  );

  return (
    <section className="panel" aria-labelledby="account-heading">
      <h1 id="account-heading">{mode === 'signup' ? 'Sign up' : 'Log in'}</h1>
      <div className="mode-switch">
        <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Log in</button>
        <button type="button" className={mode === 'signup' ? 'active' : ''} onClick={() => setMode('signup')}>Sign up</button>
      </div>
      <form onSubmit={submit} className="auth-form">
        {mode === 'signup' && <label>Name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={40} required /></label>}
        <label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
        <label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={6} maxLength={72} required /></label>
        <button type="submit">{mode === 'signup' ? 'Create account' : 'Log in'}</button>
      </form>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
