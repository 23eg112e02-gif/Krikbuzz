import { useState } from 'react';
import { api } from '../lib/api.js';
import { removeStorage, writeJson } from '../lib/storage.js';

export function Account({ auth, setAuth, setMine }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const body = await api(`/api/auth/${mode}`, {
        method: 'POST',
        body: JSON.stringify(mode === 'signup' ? { name, email, password } : { email, password }),
      });
      writeJson('krikbuzz-auth', body);
      setAuth(body);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function logout() {
    removeStorage('krikbuzz-auth');
    setMine([]);
    setAuth(null);
  }

  if (auth) {
    return (
      <section className="card panel" aria-labelledby="account-heading">
        <div className="panel-head">
          <h1 id="account-heading">Account</h1>
          <span className="pill">{auth.user.role}</span>
        </div>
        <p className="account-name"><strong>{auth.user.name}</strong></p>
        <p className="muted small">{auth.user.email}</p>
        <button type="button" className="btn" onClick={logout}>Log out</button>
      </section>
    );
  }

  return (
    <section className="card panel" aria-labelledby="account-heading">
      <div className="panel-head">
        <h1 id="account-heading">{mode === 'signup' ? 'Sign up' : 'Log in'}</h1>
      </div>
      <div className="segmented" role="tablist" aria-label="Authentication mode">
        <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Log in</button>
        <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'active' : ''} onClick={() => setMode('signup')}>Sign up</button>
      </div>
      <form onSubmit={submit} className="stack-form">
        {mode === 'signup' && (
          <label className="field">
            <span>Name</span>
            <input value={name} onChange={(event) => setName(event.target.value)} maxLength={40} required autoComplete="name" />
          </label>
        )}
        <label className="field">
          <span>Email</span>
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="email" />
        </label>
        <label className="field">
          <span>Password</span>
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={6} maxLength={72} required autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
        </label>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Please wait...' : mode === 'signup' ? 'Create account' : 'Log in'}
        </button>
      </form>
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  );
}
