import { useCallback, useState } from 'react';
import Logo from '../ui/Logo.jsx';
import { call, errorText, session } from './api.js';
import Alerts from './Alerts.jsx';
import Reports from './Reports.jsx';

// Partner portal: EWLA sees the reports sent to EWLA. Police see alerts (SOS, emergency PIN,
// Check-in, 731) and the reports sent to police. The server decides who sees what, from the token.
const PARTNER = { ewla: 'EWLA', police: 'Police' };

export default function Staff() {
  const [me, setMe] = useState(() => session.get());
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState(() => (session.get()?.partner === 'police' ? 'alerts' : 'reports'));

  const signOut = useCallback((why = '') => {
    session.end();
    setMe(null);
    setNotice(why);
  }, []);

  // Any 401 from a screen = the token ran out: back to sign-in.
  const api = useCallback(async (path, opts = {}) => {
    try {
      return await call(path, { ...opts, token: me?.token });
    } catch (e) {
      if (e.status === 401) signOut(errorText(e));
      throw e;
    }
  }, [me, signOut]);

  if (!me) {
    return <Login notice={notice} onIn={(s) => { setNotice(''); setMe(s); setTab(s.partner === 'police' ? 'alerts' : 'reports'); }} />;
  }

  const police = me.partner === 'police';
  return (
    <div className="st">
      <header className="st-top">
        <span className="st-brand"><Logo size={30} /><span className="st-word">Mela</span><span className="st-badge">{PARTNER[me.partner] || me.partner}</span></span>
        {police && (
          <nav className="st-tabs" aria-label="Sections">
            <button type="button" className={tab === 'alerts' ? 'on' : ''} aria-current={tab === 'alerts' ? 'page' : undefined} onClick={() => setTab('alerts')}>Alerts</button>
            <button type="button" className={tab === 'reports' ? 'on' : ''} aria-current={tab === 'reports' ? 'page' : undefined} onClick={() => setTab('reports')}>Reports</button>
          </nav>
        )}
        <button type="button" className="st-ghost" onClick={() => signOut()}>Sign out</button>
      </header>
      <main className="st-main">
        {police && tab === 'alerts' ? <Alerts api={api} me={me} /> : <Reports api={api} partner={me.partner} />}
      </main>
    </div>
  );
}

function Login({ notice, onIn }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await call('/login', { method: 'POST', body: { username: username.trim(), password } });
      onIn(session.start(res.token));
    } catch (err) {
      setError(err.status === 401 ? 'Wrong username or password.' : errorText(err));
    } finally {
      setBusy(false);
      setPassword('');
    }
  }

  return (
    <div className="st st-login-page">
      <form className="st-card st-login" onSubmit={submit}>
        <span className="st-brand st-brand-big"><Logo size={44} /><span><span className="st-word">Mela</span><small>Partner portal for EWLA and police</small></span></span>
        {notice && <p className="st-note" role="status">{notice}</p>}
        <label>Username
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
        </label>
        <label>Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </label>
        {error && <p className="st-error" role="alert">{error}</p>}
        <button type="submit" className="st-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <p className="st-hint">Accounts are made by the Mela team on the server. Everything you open is recorded.</p>
      </form>
    </div>
  );
}
