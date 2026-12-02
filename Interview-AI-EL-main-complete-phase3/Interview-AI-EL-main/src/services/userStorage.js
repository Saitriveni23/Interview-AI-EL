/**
 * Identity-aware browser storage.
 *
 * Every piece of progress (sessions, reports, study tasks, …) is stored under a key that
 * contains WHO it belongs to:
 *
 *     ia:v2:<identity>:<name>        identity = "guest"  or  "u-<account id>"
 *
 * so signing in as another person, or signing out, can never show someone else's data.
 * Signed-in accounts additionally sync each value to the server (`/api/resume/user/data`),
 * which is what makes progress follow the account across browsers and devices.
 *
 * Plain functions with a module-level identity: the app sets the identity once on start-up
 * and again on login/logout, and remounts the UI when it changes.
 */

const PREFIX = 'ia:v2:';
const AUTH_KEY = 'interview-ai-auth';
const LEGACY_KEYS = {
  'interview-ai-sessions': 'sessions',
  'interview-ai-session': 'session',
  'interview-ai-defense-report': 'defense-report',
  'interview-ai-saved-reports': 'saved-reports',
  'interview-ai-completed-tasks': 'completed-tasks'
};
// Pre-accounts builds stored a "logged in" user without any credentials check. Never trusted.
const LEGACY_FAKE_USER_KEY = 'interview-ai-current-user';

/** Keys that describe this browser, not a person; never synced and shared by everyone. */
const DEVICE_KEYS = new Set(['dark-mode']);

let identity = 'guest';
let token = null;
let onAuthExpired = null;
let syncState = { mode: 'guest', status: 'idle', error: '' };
const listeners = new Set();
const timers = new Map(); // key -> timeout id
const queued = new Map(); // key -> latest value awaiting upload
let inflight = Promise.resolve();

function safe(fn, fallback) {
  try {
    return fn();
  } catch (_) {
    return fallback;
  }
}

const storage = () => (typeof window !== 'undefined' ? window.localStorage : null);
const fullKey = (name) => (DEVICE_KEYS.has(name) ? `${PREFIX}device:${name}` : `${PREFIX}${identity}:${name}`);

function emit(next) {
  syncState = { ...syncState, ...next };
  listeners.forEach((fn) => safe(() => fn(syncState)));
}

export function subscribeSync(fn) {
  listeners.add(fn);
  fn(syncState);
  return () => listeners.delete(fn);
}

export function getSyncState() {
  return syncState;
}

// ---------------------------------------------------------------------------
// Auth session (token + public user), stored once per browser
// ---------------------------------------------------------------------------

export function loadAuth() {
  return safe(() => {
    const raw = storage()?.getItem(AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.token && parsed.user?.id ? parsed : null;
  }, null);
}

export function saveAuth(auth) {
  safe(() => storage()?.setItem(AUTH_KEY, JSON.stringify({ user: auth.user, token: auth.token })));
}

export function clearAuth() {
  safe(() => storage()?.removeItem(AUTH_KEY));
}

export function identityFor(user) {
  return user?.id ? `u-${String(user.id).replace(/[^A-Za-z0-9_-]/g, '')}` : 'guest';
}

export function getIdentity() {
  return identity;
}

export function getToken() {
  return token;
}

/** Authorization header for API calls that need the signed-in account. */
export function authHeaders() {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/**
 * Switch the active identity. Pass `null` for a guest.
 * @param {{user:{id:string}, token:string}|null} auth
 */
export function setIdentity(auth, { onExpired } = {}) {
  flushTimers();
  identity = identityFor(auth?.user);
  token = auth?.token || null;
  onAuthExpired = onExpired || onAuthExpired;
  queued.clear();
  emit({ mode: token ? 'account' : 'guest', status: 'idle', error: '' });
  if (identity === 'guest') migrateLegacyData();
}

/** One-time: adopt data written by pre-accounts builds as GUEST data (never as an account's). */
function migrateLegacyData() {
  safe(() => {
    const ls = storage();
    if (!ls) return;
    ls.removeItem(LEGACY_FAKE_USER_KEY);
    for (const [legacy, name] of Object.entries(LEGACY_KEYS)) {
      const value = ls.getItem(legacy);
      if (value === null) continue;
      if (ls.getItem(`${PREFIX}guest:${name}`) === null) ls.setItem(`${PREFIX}guest:${name}`, value);
      ls.removeItem(legacy);
    }
  });
}

// ---------------------------------------------------------------------------
// Reading and writing values
// ---------------------------------------------------------------------------

export function get(name, fallback = null) {
  return safe(() => {
    const raw = storage()?.getItem(fullKey(name));
    return raw === null || raw === undefined ? fallback : JSON.parse(raw);
  }, fallback);
}

export function set(name, value) {
  safe(() => storage()?.setItem(fullKey(name), JSON.stringify(value)));
  if (token && !DEVICE_KEYS.has(name)) scheduleUpload(name, value);
}

export function remove(name) {
  safe(() => storage()?.removeItem(fullKey(name)));
}

/** Names (without prefix) stored for the current identity. */
export function keys() {
  return safe(() => {
    const ls = storage();
    const prefix = `${PREFIX}${identity}:`;
    const out = [];
    for (let i = 0; i < (ls?.length || 0); i += 1) {
      const k = ls.key(i);
      if (k && k.startsWith(prefix)) out.push(k.slice(prefix.length));
    }
    return out;
  }, []);
}

/** Erase everything stored for the current identity in this browser (not the server copy). */
export function clearLocal() {
  for (const name of keys()) remove(name);
}

// ---------------------------------------------------------------------------
// Server sync (accounts only)
// ---------------------------------------------------------------------------

function flushTimers() {
  for (const id of timers.values()) clearTimeout(id);
  timers.clear();
}

function scheduleUpload(name, value) {
  queued.set(name, value);
  if (timers.has(name)) clearTimeout(timers.get(name));
  timers.set(name, setTimeout(() => {
    timers.delete(name);
    upload(name);
  }, 600));
  emit({ status: 'saving' });
}

function upload(name) {
  const value = queued.get(name);
  if (value === undefined || !token) return inflight;
  queued.delete(name);
  const sentWith = token;
  inflight = inflight.then(async () => {
    try {
      const res = await fetch(`/api/resume/user/data/${encodeURIComponent(name)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sentWith}` },
        body: JSON.stringify({ value })
      });
      if (res.status === 401) {
        emit({ status: 'error', error: 'Your session expired. Please sign in again.' });
        if (sentWith === token) safe(() => onAuthExpired && onAuthExpired());
        return;
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Save failed (${res.status}).`);
      }
      if (timers.size === 0 && queued.size === 0) emit({ status: 'saved', error: '' });
    } catch (err) {
      emit({ status: 'error', error: `Not saved to your account: ${err.message}` });
    }
  });
  return inflight;
}

/** Upload anything still waiting (call before signing out). */
export async function flush() {
  for (const [name, id] of [...timers.entries()]) {
    clearTimeout(id);
    timers.delete(name);
    upload(name);
  }
  await inflight;
}

/**
 * Load the account's saved progress from the server into this browser (server copy wins).
 * @returns {Promise<{ok:boolean, error?:string, status?:number}>}
 */
export async function pull() {
  if (!token) return { ok: true };
  emit({ status: 'loading' });
  try {
    const res = await fetch('/api/resume/user/data', { headers: authHeaders() });
    if (res.status === 401) {
      emit({ status: 'error', error: 'Your session expired. Please sign in again.' });
      return { ok: false, status: 401, error: 'expired' };
    }
    const body = await res.json();
    if (!res.ok || !body.success) throw new Error(body.error || `Could not load saved progress (${res.status}).`);
    for (const [name, value] of Object.entries(body.data || {})) {
      safe(() => storage()?.setItem(fullKey(name), JSON.stringify(value)));
    }
    emit({ status: 'saved', error: '' });
    return { ok: true, storage: body.storage };
  } catch (err) {
    emit({ status: 'error', error: `Could not load your saved progress: ${err.message}` });
    return { ok: false, error: err.message };
  }
}

/** Remove the account's data on the server too (Settings → clear). */
export async function clearRemote() {
  if (!token) return { ok: true };
  try {
    const res = await fetch('/api/resume/user/data', { method: 'DELETE', headers: authHeaders() });
    return { ok: res.ok };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
