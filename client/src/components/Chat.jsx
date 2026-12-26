import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';

export function Chat({ matchId, auth, messages, onSent }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef(null);
  const stickBottomRef = useRef(true);

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    stickBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
  };

  useEffect(() => {
    const el = listRef.current;
    if (!el || !stickBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  async function submit(event) {
    event.preventDefault();
    if (!auth) { setError('Log in to chat.'); return; }
    setError('');
    setSending(true);
    try {
      const body = await api(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      stickBottomRef.current = true;
      onSent(body.message);
      setText('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="card panel" aria-labelledby="chat-heading">
      <div className="panel-head">
        <h1 id="chat-heading">Fan Chat</h1>
        <span className="pill tabular">{messages.length}</span>
      </div>
      <div ref={listRef} onScroll={handleScroll} className="chat-list" aria-live="polite">
        {messages.length === 0 ? (
          <p className="muted small">No chat messages yet.</p>
        ) : (
          messages.map((message) => (
            <article key={message.id} className="chat-msg">
              <strong>{message.name}</strong>
              <p>{message.text}</p>
            </article>
          ))
        )}
      </div>
      {auth ? (
        <form onSubmit={submit} className="stack-form">
          <label htmlFor="chat-text" className="sr-only">Message</label>
          <textarea
            id="chat-text"
            maxLength={280}
            placeholder="Share a reaction..."
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={!text.trim() || sending}>
            {sending ? 'Sending...' : 'Send'}
          </button>
        </form>
      ) : (
        <p className="muted small">Log in to join chat.</p>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  );
}
