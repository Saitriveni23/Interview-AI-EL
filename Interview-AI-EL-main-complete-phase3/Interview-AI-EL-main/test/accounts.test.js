import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';

import { createStore, KINDS } from '../src/db/store.js';
import { createAccounts, AccountError } from '../src/services/accounts.js';
import { verifyToken, verifyPassword, hashPassword, stableLocalUserId } from '../src/services/auth.js';
import { buildLeaderboardRow, publicDisplayName, sanitizeSessionRecord } from '../src/services/progressService.js';

process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'unit-test-secret-that-is-long-enough-0123456789';

const fresh = () => {
  const store = createStore({ memoryOnly: true });
  return { store, accounts: createAccounts({ store }) };
};

const rejects = async (promise, status, pattern) => {
  await assert.rejects(promise, (err) => {
    assert.ok(err instanceof AccountError, `expected AccountError, got ${err}`);
    assert.equal(err.status, status);
    if (pattern) assert.match(err.message, pattern);
    return true;
  });
};

describe('Accounts: register and login', () => {
  it('creates a real account and returns a signed token for that user', async () => {
    const { accounts } = fresh();
    const res = await accounts.register({ name: 'Asha Rao', email: 'Asha@Example.com', password: 'correct horse' });
    assert.equal(res.user.email, 'asha@example.com');
    assert.equal(res.user.password, undefined);
    assert.equal(verifyToken(res.token).userId, res.user.id);
  });

  it('rejects a duplicate email', async () => {
    const { accounts } = fresh();
    await accounts.register({ name: 'A', email: 'dup@example.com', password: 'password123' });
    await rejects(accounts.register({ name: 'B', email: 'DUP@example.com', password: 'another-pass' }), 400, /already exists/i);
  });

  it('enforces name, valid email and an 8+ character password', async () => {
    const { accounts } = fresh();
    await rejects(accounts.register({ name: '', email: 'a@b.co', password: 'password123' }), 400);
    await rejects(accounts.register({ name: 'A', email: 'not-an-email', password: 'password123' }), 400, /valid email/i);
    await rejects(accounts.register({ name: 'A', email: 'a@b.co', password: 'short' }), 400, /8 characters/i);
  });

  it('logs in with the right password', async () => {
    const { accounts } = fresh();
    const reg = await accounts.register({ name: 'Asha', email: 'asha@example.com', password: 'password123' });
    const login = await accounts.login({ email: 'asha@example.com', password: 'password123' });
    assert.equal(login.user.id, reg.user.id);
  });

  it('rejects a wrong password (the old app accepted anything)', async () => {
    const { accounts } = fresh();
    await accounts.register({ name: 'Asha', email: 'asha@example.com', password: 'password123' });
    await rejects(accounts.login({ email: 'asha@example.com', password: 'WRONG-password' }), 401, /invalid/i);
  });

  it('rejects an unknown email instead of silently creating the account', async () => {
    const { accounts } = fresh();
    await rejects(accounts.login({ email: 'nobody@example.com', password: 'password123' }), 401, /create an account/i);
    // ...and it really was not created
    await rejects(accounts.login({ email: 'nobody@example.com', password: 'password123' }), 401);
  });

  it('never stores the password in plain text', async () => {
    const { accounts, store } = fresh();
    const reg = await accounts.register({ name: 'Asha', email: 'asha@example.com', password: 'password123' });
    const stored = await store.get(store.SYSTEM_OWNER, KINDS.USERS, reg.user.id);
    assert.ok(stored.password.startsWith('scrypt$'));
    assert.ok(!JSON.stringify(stored).includes('password123'));
  });
});

describe('Per-user data isolation', () => {
  let store;
  before(() => { store = createStore({ memoryOnly: true }); });

  it('keeps each user\'s documents separate', async () => {
    await store.put('user-alpha', KINDS.USER_DATA, 'sessions', { value: [{ id: 's1' }] });
    assert.equal((await store.get('user-alpha', KINDS.USER_DATA, 'sessions')).value[0].id, 's1');
    assert.equal(await store.get('user-bravo', KINDS.USER_DATA, 'sessions'), null);
    assert.deepEqual(await store.list('user-bravo', KINDS.USER_DATA), []);
  });

  it('refuses malformed user scopes and unknown kinds', async () => {
    await assert.rejects(store.get('../etc', KINDS.USER_DATA, 'x'), /Invalid user scope/);
    await assert.rejects(store.get('user-alpha', 'made_up_kind', 'x'), /Unknown document kind/);
  });

  it('reports honestly where data is stored', () => {
    const status = store.status();
    assert.equal(status.mode, 'memory');
    assert.equal(status.persistent, false);
    assert.equal(status.demo, true);
  });
});

describe('Existing (legacy base64) accounts are preserved and upgraded', () => {
  const seedLegacy = async (store, email, password) => {
    const id = stableLocalUserId(email);
    await store.put(store.SYSTEM_OWNER, KINDS.USERS, id, { id, name: 'Old User', email, password: Buffer.from(password).toString('base64') });
    return id;
  };

  it('verifyPassword flags a legacy credential only when the password is right', async () => {
    const stored = Buffer.from('old-password').toString('base64');
    assert.deepEqual(await verifyPassword('old-password', stored), { ok: true, legacy: true });
    assert.deepEqual(await verifyPassword('different', stored), { ok: false, legacy: false });
    const hashed = await hashPassword('old-password');
    assert.match(hashed, /^scrypt\$/);
    assert.ok(!hashed.includes(Buffer.from('old-password').toString('base64')), 'hash must not contain the base64 password');
    assert.deepEqual(await verifyPassword('old-password', hashed), { ok: true, legacy: false });
  });

  it('a legacy user can still log in, and the stored credential becomes an scrypt hash', async () => {
    const { store, accounts } = fresh();
    const id = await seedLegacy(store, 'legacy@example.com', 'old-password');
    const login = await accounts.login({ email: 'legacy@example.com', password: 'old-password' });
    assert.equal(login.user.id, id);
    const after = await store.get(store.SYSTEM_OWNER, KINDS.USERS, id);
    assert.match(after.password, /^scrypt\$/);
    assert.equal(after.name, 'Old User', 'other profile fields are preserved');
    // still works after the upgrade, and a wrong password is still refused
    await accounts.login({ email: 'legacy@example.com', password: 'old-password' });
    await rejects(accounts.login({ email: 'legacy@example.com', password: 'nope-nope-nope' }), 401, /invalid/i);
  });

  it('a wrong password against a legacy user is refused and does not change the stored credential', async () => {
    const { store, accounts } = fresh();
    const id = await seedLegacy(store, 'legacy2@example.com', 'old-password');
    await rejects(accounts.login({ email: 'legacy2@example.com', password: 'wrong-password' }), 401, /invalid/i);
    const after = await store.get(store.SYSTEM_OWNER, KINDS.USERS, id);
    assert.equal(after.password, Buffer.from('old-password').toString('base64'));
  });
});

describe('Leaderboard rows come only from real, opted-in, completed interviews', () => {
  const completed = (id, score) => ({ id, status: 'completed', interviewDone: true, interviewScore: score, completedAt: `2026-11-0${id}T10:00:00.000Z`, targetRole: 'Backend Engineer', company: 'Acme' });

  it('has no row for an account with no completed interview', () => {
    assert.equal(buildLeaderboardRow({ userId: 'u1', name: 'New User', sessions: [], settings: {} }), null);
    assert.equal(buildLeaderboardRow({ userId: 'u1', name: 'New User', sessions: [{ id: '1', status: 'analysed' }], settings: {} }), null);
  });

  it('has no row for an account that opted out', () => {
    assert.equal(buildLeaderboardRow({ userId: 'u1', name: 'A B', sessions: [completed(1, 80)], settings: { leaderboardVisible: false } }), null);
  });

  it('shows only first name and last initial', () => {
    assert.equal(publicDisplayName('Alexandra Morgan Smith'), 'Alexandra S.');
    const row = buildLeaderboardRow({ userId: 'u1', name: 'Alexandra Morgan', sessions: [completed(1, 80)], settings: {} });
    assert.equal(row.name, 'Alexandra M.');
    assert.equal(row.sessions, 1);
    assert.equal(typeof row.score, 'number');
  });

  it('marks how the ranked interviews were scored (ai / estimate / mixed) so an estimate is never shown as AI', () => {
    const ai = { ...completed(1, 80), scoreBasis: 'ai' };
    const est = { ...completed(2, 70), scoreBasis: 'offline-estimate' };
    const row = (sessions) => buildLeaderboardRow({ userId: 'u1', name: 'A B', sessions, settings: {} });
    assert.equal(row([ai]).basis, 'ai');
    assert.equal(row([est]).basis, 'estimate');
    assert.equal(row([ai, est]).basis, 'mixed');
  });

  it('keeps the score basis when a session record is sanitised, and drops unknown values', () => {
    const base = { id: 's1', interviewDone: true, interviewScore: 70 };
    assert.equal(sanitizeSessionRecord({ ...base, scoreBasis: 'offline-estimate' }).scoreBasis, 'offline-estimate');
    assert.equal(sanitizeSessionRecord({ ...base, scoreBasis: 'ai' }).scoreBasis, 'ai');
    assert.equal(sanitizeSessionRecord({ ...base, scoreBasis: '<script>' }).scoreBasis, '');
  });
});
