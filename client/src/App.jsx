import { useCallback, useEffect, useRef, useState } from 'react';
import { mergeBalls, replaySince } from './lib/feed.js';

const MATCH_ID = 'demo';
const TAB_LIST = ['feed', 'predict', 'chat', 'ask', 'account'];

function readAuth() {
  try { return JSON.parse(localStorage.getItem('krikbuzz-auth')) || null; } catch { return null; }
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
  const [announced, setAnnounced] = useState('');
  const socketRef = useRef(null);
  const reconnectRef = useRef(0);
  const reconnectTimerRef = useRef(null);
  const heldSeqRef = useRef(0);

  const saveMatch = useCallback((nextMatch) => {
    setMatch(nextMatch);
    localStorage.setItem('krikbuzz-match', JSON.stringify(nextMatch));
  }, []);

  const handleLiveMessage = useCallback((raw) => {
    if (raw.type === 'ball') {
      setBalls((current) => {
        const merged = mergeBalls(current, [raw]);
        heldSeqRef.current = merged.at(-1)?.seq ?? heldSeqRef.current;
        localStorage.setItem('krikbuzz-balls', JSON.stringify(merged.slice(-30)));
        if (raw.wicket) setAnnounced(`Wicket. ${raw.battingTeam} ${raw.score?.runs}/${raw.score?.wickets}.`);
        else if ([4, 6].includes(raw.runsBatter)) setAnnounced(`${raw.runsBatter} runs boundary.`);
        else if (raw.overComplete) setAnnounced(`End of over ${raw.over}.`);
        return merged;
      });
    } else if (raw.type === 'commentary') {
      setBalls((current) => current.map((ball) => ball.seq === raw.ballSeq ? { ...ball, liveCommentary: raw.commentary } : ball));
    } else if (raw.type === 'chat') {
      setMessages((current) => [...current.filter((item) => item.id !== raw.id), raw]);
    } else if (raw.type === 'leaderboard') {
      api(`/api/matches/${MATCH_ID}/leaderboard`).then((body) => setLeaderboard(body.leaderboard)).catch(() => {});
    } else if (raw.type === 'summary') {
      setAnnounced(`Innings summary: ${raw.headline}`);
    }
  }, []);

  const connect = useCallback(() => {
    if (!navigator.onLine) {
      setStatus('offline');
      return;
    }
    if (socketRef.current?.readyState === WebSocket.OPEN) return;
    setStatus(reconnectRef.current ? 'reconnecting' : 'loading');
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${location.host}/ws?matchId=${MATCH_ID}&since=${heldSeqRef.current}`);
    socketRef.current = ws;
    ws.onopen = () => {};
    ws.onmessage = (event) => {
      try {
        const raw = JSON.parse(event.data);
        if (raw.type === 'synced') {
          reconnectRef.current = 0;
          setStatus('live');
          if (Number.isInteger(raw.seq_upto)) heldSeqRef.current = raw.seq_upto;
          return;
        }
        handleLiveMessage(raw);
      } catch {
        setError('Received an unreadable live update.');
      }
    };
    ws.onclose = () => scheduleReconnect();
    ws.onerror = () => ws.close();
  }, [handleLiveMessage]);

  const scheduleReconnect = useCallback(() => {
    if (reconnectTimerRef.current) return;
    setStatus(navigator.onLine ? 'reconnecting' : 'offline');
    const attempt = reconnectRef.current++;
    const delay = Math.min(30000, 500 * (2 ** attempt)) + Math.floor(Math.random() * 500);
    reconnectTimerRef.current = window.setTimeout(() => {
      reconnectTimerRef.current = null;
      connect();
    }, delay);
  }, [connect]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setStatus('loading');
      setError('');
      try {
        const [matchBody, leaderboardBody, chatBody] = await Promise.all([
          api(`/api/matches/${MATCH_ID}`),
          api(`/api/matches/${MATCH_ID}/leaderboard`),
          api(`/api/matches/${MATCH_ID}/chat`),
        ]);
        if (cancelled) return;
        saveMatch(matchBody.match);
        setLeaderboard(leaderboardBody.leaderboard);
        setMessages(chatBody.messages);

        const recentSince = replaySince(matchBody.match.lastSeq);
        const ballsBody = await api(`/api/matches/${MATCH_ID}/balls?since=${recentSince}`);
        if (cancelled) return;
        const recent = mergeBalls([], ballsBody.balls);
        setBalls(recent);
        heldSeqRef.current = recent.at(-1)?.seq ?? Math.max(0, matchBody.match.lastSeq);
        localStorage.setItem('krikbuzz-balls', JSON.stringify(recent));
        setStatus(navigator.onLine ? 'live' : 'offline');
        if (auth?.token) api(`/api/matches/${MATCH_ID}/predictions/me`).then((body) => setMine(body.predictions)).catch(() => {});
        connect();
      } catch (err) {
        if (cancelled) return;
        const cachedMatch = localStorage.getItem('krikbuzz-match');
        const cachedBalls = localStorage.getItem('krikbuzz-balls');
        if (cachedMatch && cachedBalls) {
          setMatch(JSON.parse(cachedMatch));
          setBalls(JSON.parse(cachedBalls));
          setStatus(navigator.onLine ? 'error' : 'offline');
        } else {
          setStatus('error');
        }
        setError(err.message);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [auth?.token, connect, saveMatch]);

  useEffect(() => {
    const online = () => { reconnectRef.current = 0; if (reconnectTimerRef.current) { clearTimeout(reconnectTimerRef.current); reconnectTimerRef.current = null; } connect(); };
    const offline = () => setStatus('offline');
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    return () => { window.removeEventListener('online', online); window.removeEventListener('offline', offline); socketRef.current?.close(); };
  }, [connect]);

  useEffect(() => () => {
    if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
  }, []);

  const score = match?.score || {};
  return (
    <div className="app-shell">
      <header className="scoreboard" aria-label="Match scoreboard">
        <div className="teams"><strong>{match?.teams?.[0] || 'Team 1'}</strong><span> vs </span><strong>{match?.teams?.[1] || 'Team 2'}</strong></div>
        <div className="score-line">
          <b>{score.runs ?? 0}/{score.wickets ?? 0}</b>
          <span>{score.overs ?? '0.0'} overs</span>
          <span>RR {Number(score.runRate ?? 0).toFixed(2)}</span>
          {score.target != null && <span>Target {score.target}</span>}
        </div>
      </header>

      <main>
        {status === 'loading' && <StateMessage title="Loading live match" />}
        {status === 'error' && <StateMessage title="Could not load the match" detail={error} />}
        {status === 'offline' && <StateMessage title="Offline" detail="Scorecard is available from the last synced data." />}
        {status === 'reconnecting' && <StateMessage title="Reconnecting" detail="Missed balls are replayed automatically." />}

        {tab === 'feed' && <Feed balls={balls} />}
        {tab === 'predict' && <Predict match={match} auth={auth} mine={mine} leaderboard={leaderboard} refreshMine={async () => { if (auth?.token) setMine((await api(`/api/matches/${MATCH_ID}/predictions/me`)).predictions); }} />}
        {tab === 'chat' && <Chat auth={auth} messages={messages} onSent={(message) => setMessages((current) => [...current, message])} />}
        {tab === 'ask' && <Ask auth={auth} />}
        {tab === 'account' && <Account auth={auth} setAuth={setAuth} />}
      </main>

      <nav className="tabbar" aria-label="Main sections">
        {TAB_LIST.map((name) => (
          <button key={name} type="button" className={tab === name ? 'active' : ''} aria-current={tab === name ? 'page' : undefined} onClick={() => setTab(name)}>
            {name === 'account' ? 'Login' : name[0].toUpperCase() + name.slice(1)}
          </button>
        ))}
      </nav>
      <div className="sr-only" aria-live="polite" aria-atomic="true">{announced}</div>
    </div>
  );
}

function StateMessage({ title, detail }) {
  return <section className="state-message" role={detail ? 'alert' : 'status'}><strong>{title}</strong>{detail && <span>{detail}</span>}</section>;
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

  async function submit(event) {
    event.preventDefault();
    if (!auth) { setMessage('Log in to predict.'); return; }
    setBusy(true);
    setMessage('');
    try {
      await api(`/api/matches/${MATCH_ID}/predictions`, {
        method: 'POST',
        body: JSON.stringify({ innings: open.innings, over: open.over, bucket }),
      });
      await refreshMine();
      setMessage('Prediction locked.');
    } catch (err) { setMessage(err.message); }
    finally { setBusy(false); }
  }

  return (
    <section className="panel" aria-labelledby="predict-heading">
      <h1 id="predict-heading">Predict</h1>
      {open ? <p className="muted">Game {open.cycle}, innings {open.innings}, over {open.over}</p> : <p className="muted">Prediction window unavailable.</p>}
      {mine.length > 0 && <p className="points">My points: <strong>{mine.reduce((sum, item) => sum + item.points, 0)}</strong></p>}
      {auth ? (
        <form onSubmit={submit} className="predict-form">
          {['0-5', '6-10', '11+'].map((value) => (
            <label key={value} className={bucket === value ? 'selected' : ''}>
              <input type="radio" name="bucket" value={value} checked={bucket === value} onChange={() => setBucket(value)} />
              {value} runs
            </label>
          ))}
          <button type="submit" disabled={busy || !open}>Lock prediction</button>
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

function Account({ auth, setAuth }) {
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
      localStorage.setItem('krikbuzz-auth', JSON.stringify(body));
      setAuth(body);
    } catch (err) { setError(err.message); }
  }

  function logout() {
    localStorage.removeItem('krikbuzz-auth');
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
