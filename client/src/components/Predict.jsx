import { useState } from 'react';
import { api } from '../lib/api.js';
import { buildPredictionReveal, computeStreak } from '../lib/predictions.js';

export function Predict({ matchId, match, auth, mine, leaderboard, lastScoredOver, refreshMine }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [bucket, setBucket] = useState('6-10');
  const open = match?.nextPredictableOver;
  const currentPrediction = open && mine.find((item) =>
    item.cycle === open.cycle && item.innings === open.innings && item.over === open.over
  );
  const totalPoints = mine.reduce((sum, item) => sum + Number(item.points || 0), 0);
  const streak = computeStreak(mine);
  const reveal = auth ? buildPredictionReveal(mine, lastScoredOver) : null;

  async function submit(event) {
    event.preventDefault();
    if (!auth) { setMessage('Log in to predict.'); return; }
    if (!open || currentPrediction) return;
    setBusy(true);
    setMessage('');
    try {
      const body = await api(`/api/matches/${encodeURIComponent(matchId)}/predictions`, {
        method: 'POST',
        body: JSON.stringify({ innings: open.innings, over: open.over, bucket }),
      });
      await refreshMine(body.prediction);
      setMessage('Prediction locked.');
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card panel" aria-labelledby="predict-heading">
      <div className="panel-head">
        <h1 id="predict-heading">Predict</h1>
        {open && <span className="pill tabular">Inn {open.innings} · Over {open.over}</span>}
      </div>
      {open ? (
        <p className="muted small">Game {open.cycle}, innings {open.innings}, over {open.over} runs</p>
      ) : (
        <p className="muted small">Prediction window unavailable.</p>
      )}
      {auth && mine.length > 0 && (
        <div className="stat-strip tabular">
          <span>My points: <strong>{totalPoints} pts</strong></span>
          <span>Streak: <strong>{streak}</strong></span>
        </div>
      )}
      {reveal && (
        <div className={`reveal-card reveal-${reveal.outcome} tabular`} role="status">
          <div className="reveal-head">
            <strong>Over {reveal.over} Result</strong>
            <span className="reveal-pts">+{reveal.points} pts</span>
          </div>
          <p className="reveal-body">
            Actual: <strong>{reveal.actualRuns} runs</strong> · Your pick: <strong>{reveal.bucket}</strong> · Streak: <strong>{reveal.streak}</strong>
          </p>
        </div>
      )}
      {auth ? (
        <form onSubmit={submit} className="stack-form">
          <div className="bucket-grid">
            {['0-5', '6-10', '11+'].map((value) => {
              const selected = (currentPrediction?.bucket || bucket) === value;
              return (
                <label key={value} className={`bucket-option ${selected ? 'selected' : ''} ${currentPrediction ? 'disabled' : ''}`}>
                  <input
                    type="radio"
                    name={`bucket-${matchId}`}
                    value={value}
                    checked={selected}
                    disabled={Boolean(currentPrediction)}
                    onChange={() => setBucket(value)}
                  />
                  <span className="tabular">{value}</span>
                  <small>runs</small>
                </label>
              );
            })}
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy || !open || Boolean(currentPrediction)}>
            {currentPrediction ? 'Prediction locked' : busy ? 'Locking...' : 'Lock prediction'}
          </button>
          {currentPrediction && (
            <p className="form-note" role="status">Your {currentPrediction.bucket} runs pick is locked for this over.</p>
          )}
        </form>
      ) : (
        <p className="muted small">Viewing is public. Log in to predict the next over.</p>
      )}
      {message && <p className="form-note" role="status">{message}</p>}

      <h2 className="section-subhead">Leaderboard</h2>
      {leaderboard.length === 0 ? (
        <p className="muted small">No ranked predictions yet.</p>
      ) : (
        <ol className="leaderboard">
          {leaderboard.map((row) => (
            <li key={row.userId}>
              <span className="lb-rank tabular">{row.rank}</span>
              <span className="lb-name">{row.name}</span>
              <strong className="lb-pts tabular">{row.points} pts</strong>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
