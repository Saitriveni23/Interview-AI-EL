/**
 * Accounts, per-user synced progress and the leaderboard.
 *
 * Mounted by routes/resume.js, so the public URLs stay under /api/resume/…
 *
 *   POST   /auth/register        create an account            -> { user, token }
 *   POST   /auth/login           sign in (account must exist) -> { user, token }
 *   GET    /auth/me              validate a stored token
 *   GET    /user/data            all of the signed-in user's synced progress
 *   PUT    /user/data/:key       save one progress document
 *   DELETE /user/data            erase the signed-in user's progress
 *   GET    /leaderboard          ranking built from real accounts only
 *   POST   /sessions/save, GET /sessions, GET /sessions/progress
 *
 * Everything except register/login requires `Authorization: Bearer <token>`, and the
 * user id always comes from the verified token — never from the URL or the body.
 */

import { Router } from 'express';
import { createAccounts, AccountError } from '../services/accounts.js';
import { requireAuth } from '../services/auth.js';
import { ensureStoreReady, KINDS } from '../db/store.js';
import { User, isDBConnected } from '../db/mongo.js';
import { authLimiter } from '../middleware/rateLimiter.js';
import { buildLeaderboardRow, computeProgress, sanitizeSessionRecord } from '../services/progressService.js';

const router = Router();

const KEY_PATTERN = /^[a-z0-9][a-z0-9-]{0,47}$/;
const MAX_VALUE_BYTES = 1_000_000;
const MAX_KEYS_PER_USER = 60;

let accountsPromise = null;
function getAccounts() {
  if (!accountsPromise) {
    accountsPromise = ensureStoreReady().then((store) => ({
      store,
      accounts: createAccounts({ store, getUserModel: () => User, isMongoConnected: isDBConnected })
    }));
  }
  return accountsPromise;
}

function fail(res, err, fallbackMessage) {
  if (err instanceof AccountError) {
    return res.status(err.status).json({ success: false, error: err.message });
  }
  console.error(`[account] ${fallbackMessage}:`, err?.message || err);
  return res.status(500).json({ success: false, error: fallbackMessage });
}

// ---------------------------------------------------------------------------
// Authentication
// ---------------------------------------------------------------------------

router.post('/auth/register', authLimiter, async (req, res) => {
  try {
    const { accounts } = await getAccounts();
    const { user, token, storage } = await accounts.register(req.body || {});
    return res.json({ success: true, user, token, storage });
  } catch (err) {
    return fail(res, err, 'Could not create the account. Please try again.');
  }
});

router.post('/auth/login', authLimiter, async (req, res) => {
  try {
    const { accounts } = await getAccounts();
    const { user, token, storage } = await accounts.login(req.body || {});
    return res.json({ success: true, user, token, storage });
  } catch (err) {
    return fail(res, err, 'Could not sign in. Please try again.');
  }
});

router.get('/auth/me', requireAuth, async (req, res) => {
  try {
    const { accounts, store } = await getAccounts();
    const user = await accounts.me(req.userId);
    if (!user) {
      return res.status(401).json({ success: false, code: 'UNKNOWN_ACCOUNT', error: 'This account no longer exists. Please sign in again.' });
    }
    return res.json({ success: true, user, storage: store.status() });
  } catch (err) {
    return fail(res, err, 'Could not verify the session.');
  }
});

// ---------------------------------------------------------------------------
// Per-user synced progress (one JSON document per key)
// ---------------------------------------------------------------------------

async function refreshLeaderboardRow(store, accounts, userId) {
  const user = await accounts.me(userId);
  if (!user) return;
  const sessionsDoc = await store.get(userId, KINDS.USER_DATA, 'sessions');
  const settingsDoc = await store.get(userId, KINDS.USER_DATA, 'settings');
  const row = buildLeaderboardRow({
    userId,
    name: user.name,
    sessions: sessionsDoc?.value,
    settings: settingsDoc?.value
  });
  if (row) await store.put(store.SYSTEM_OWNER, KINDS.LEADERBOARD, userId, row);
  else await store.remove(store.SYSTEM_OWNER, KINDS.LEADERBOARD, userId);
}

router.get('/user/data', requireAuth, async (req, res) => {
  try {
    const { store } = await getAccounts();
    const docs = await store.list(req.userId, KINDS.USER_DATA);
    const data = {};
    const updatedAt = {};
    for (const doc of docs) {
      data[doc.id] = doc.value;
      updatedAt[doc.id] = doc.updatedAt;
    }
    return res.json({ success: true, data, updatedAt, storage: store.status() });
  } catch (err) {
    return fail(res, err, 'Could not load your saved progress.');
  }
});

router.put('/user/data/:key', requireAuth, async (req, res) => {
  try {
    const { key } = req.params;
    if (!KEY_PATTERN.test(key)) {
      return res.status(400).json({ success: false, error: 'Invalid data key.' });
    }
    if (!req.body || !('value' in req.body)) {
      return res.status(400).json({ success: false, error: 'Missing "value".' });
    }
    const value = req.body.value;
    const size = Buffer.byteLength(JSON.stringify(value) ?? '', 'utf8');
    if (size > MAX_VALUE_BYTES) {
      return res.status(413).json({ success: false, error: 'This item is too large to save.' });
    }

    const { store, accounts } = await getAccounts();
    const existing = await store.list(req.userId, KINDS.USER_DATA);
    if (!existing.some((d) => d.id === key) && existing.length >= MAX_KEYS_PER_USER) {
      return res.status(400).json({ success: false, error: 'Too many saved items for this account.' });
    }

    const saved = await store.put(req.userId, KINDS.USER_DATA, key, { value });
    if (key === 'sessions' || key === 'settings') {
      await refreshLeaderboardRow(store, accounts, req.userId);
    }
    return res.json({ success: true, key, updatedAt: saved.updatedAt });
  } catch (err) {
    return fail(res, err, 'Could not save your progress.');
  }
});

router.delete('/user/data', requireAuth, async (req, res) => {
  try {
    const { store } = await getAccounts();
    const docs = await store.list(req.userId, KINDS.USER_DATA);
    for (const doc of docs) await store.remove(req.userId, KINDS.USER_DATA, doc.id);
    await store.remove(store.SYSTEM_OWNER, KINDS.LEADERBOARD, req.userId);
    return res.json({ success: true, removed: docs.length });
  } catch (err) {
    return fail(res, err, 'Could not erase your progress.');
  }
});

// ---------------------------------------------------------------------------
// Leaderboard — real, opted-in accounts with at least one completed interview
// ---------------------------------------------------------------------------

router.get('/leaderboard', requireAuth, async (req, res) => {
  try {
    const { store } = await getAccounts();
    const rows = await store.list(store.SYSTEM_OWNER, KINDS.LEADERBOARD);
    rows.sort((a, b) => b.score - a.score || b.sessions - a.sessions || b.streak - a.streak || String(a.name).localeCompare(String(b.name)));
    const ranked = rows.slice(0, 100).map((row, index) => ({
      rank: index + 1,
      name: row.name,
      role: row.role,
      company: row.company,
      score: row.score,
      basis: row.basis || 'ai',
      sessions: row.sessions,
      streak: row.streak,
      isCurrentUser: row.userId === req.userId
    }));
    const you = ranked.find((r) => r.isCurrentUser) || null;
    return res.json({ success: true, entries: ranked, you, total: rows.length, storage: store.status() });
  } catch (err) {
    return fail(res, err, 'Could not load the leaderboard.');
  }
});

// ---------------------------------------------------------------------------
// Server-side session records (scoped to the signed-in user)
// ---------------------------------------------------------------------------

router.post('/sessions/save', requireAuth, async (req, res) => {
  try {
    const record = sanitizeSessionRecord(req.body || {});
    const { store } = await getAccounts();
    const saved = await store.put(req.userId, KINDS.SESSIONS, record.id, record);
    return res.json({ success: true, sessionId: saved.id });
  } catch (err) {
    return fail(res, err, 'Failed to save session.');
  }
});

router.get('/sessions', requireAuth, async (req, res) => {
  try {
    const { store } = await getAccounts();
    const sessions = (await store.list(req.userId, KINDS.SESSIONS)).slice(0, 50);
    return res.json({ success: true, sessions });
  } catch (err) {
    return fail(res, err, 'Failed to fetch sessions.');
  }
});

router.get('/sessions/progress', requireAuth, async (req, res) => {
  try {
    const { store } = await getAccounts();
    const sessions = await store.list(req.userId, KINDS.SESSIONS);
    // `null` means "no completed interviews yet" — never a made-up default.
    return res.json({ success: true, progress: computeProgress(sessions) });
  } catch (err) {
    return fail(res, err, 'Failed to fetch progress.');
  }
});

export default router;
