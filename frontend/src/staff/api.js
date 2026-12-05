// Talks to the staff API (backend/app/routers/staff.py, built by Tsion).
// The token lives in sessionStorage: closing the tab signs the staff member out.

const KEY = 'mela-staff';

export class ApiError extends Error {
  constructor(status, detail) {
    super(detail || `HTTP ${status}`);
    this.status = status;
    this.detail = detail;
  }
}

// The token is "payload.signature"; the payload says who is signed in (id, partner, exp).
function readToken(token) {
  try {
    const b64 = token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)));
  } catch {
    return null;
  }
}

export const session = {
  get() {
    try {
      const s = JSON.parse(sessionStorage.getItem(KEY));
      if (s?.token && s.exp * 1000 > Date.now()) return s;
    } catch { /* nothing saved */ }
    return null;
  },
  start(token) {
    const p = readToken(token);
    if (!p) throw new ApiError(0, 'Bad token');
    const s = { token, id: p.id, partner: p.partner, exp: p.exp };
    sessionStorage.setItem(KEY, JSON.stringify(s));
    return s;
  },
  end() { sessionStorage.removeItem(KEY); },
};

export async function call(path, { method = 'GET', body, token, raw = false } = {}) {
  let res;
  try {
    res = await fetch(`/api/staff${path}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'offline');
  }
  if (!res.ok) {
    let detail = '';
    try { const j = await res.json(); detail = typeof j.detail === 'string' ? j.detail : ''; } catch { /* not JSON */ }
    throw new ApiError(res.status, detail);
  }
  return raw ? res : res.json();
}

// A short, plain message for staff.
export function errorText(e) {
  if (e?.status === 0) return 'Cannot reach the server. Check the internet and try again.';
  if (e?.status === 401) return 'Your session ended. Please sign in again.';
  if (e?.status === 429) return 'Too many tries. Wait a minute and try again.';
  if (e?.status === 503) return 'Staff login is not set up on the server yet (SECRET_KEY).';
  if (e?.status >= 500) return 'The server had a problem. Try again in a moment.';
  return e?.detail || 'Something went wrong. Try again.';
}
