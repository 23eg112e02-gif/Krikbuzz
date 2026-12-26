import { useState } from 'react';
import { api } from '../lib/api.js';

export function Ask({ matchId, auth, onJumpToBall }) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [labels, setLabels] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const recognitionSupported = typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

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
    setLabels([]);
    setBusy(true);
    try {
      const body = await api(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
        method: 'POST',
        body: JSON.stringify({ question }),
      });
      setAnswer(body.answer);
      setLabels(Array.isArray(body.labels) ? body.labels : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card panel" aria-labelledby="ask-heading">
      <div className="panel-head">
        <h1 id="ask-heading">Ask Match Data</h1>
      </div>
      {auth ? (
        <form onSubmit={submit} className="stack-form">
          <label htmlFor="ask-question" className="field-label">Question</label>
          <textarea
            id="ask-question"
            maxLength={200}
            placeholder="e.g. What is the score? Who is the top scorer?"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
          />
          <div className="btn-row">
            {recognitionSupported && (
              <button type="button" className="btn" onClick={listen}>Voice Ask</button>
            )}
            <button type="submit" className="btn btn-primary" disabled={!question.trim() || busy}>
              {busy ? 'Checking...' : 'Ask'}
            </button>
          </div>
        </form>
      ) : (
        <p className="muted small">Log in to ask grounded match questions.</p>
      )}
      {answer && (
        <blockquote className="answer-box">
          <p className="answer-text">{answer}</p>
          {labels.length > 0 && onJumpToBall && (
            <div className="ref-chips" aria-label="Jump to ball in commentary">
              <span className="muted small">Balls:</span>
              {labels.map((label) => (
                <button
                  key={label}
                  type="button"
                  className="ref-chip tabular"
                  onClick={() => onJumpToBall(label)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </blockquote>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  );
}
