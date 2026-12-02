/**
 * Interview AI — authentication primitives.
 *
 * - Password hashing (scrypt) with transparent support for the legacy base64
 *   credentials that earlier versions stored.
 * - Stateless HMAC-signed bearer tokens (no extra dependencies).
 * - Express middleware that resolves `req.userId` from the Authorization header.
 *
 * Every piece of per-user interview data is keyed by the `userId` produced here,
 * which is how user isolation is enforced (see src/db/store.js).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
const SCRYPT_KEYLEN = 64;

// Must start with a letter/digit so a user id can never collide with the
// reserved "__system__" owner scope or with object prototype keys.
export const USER_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{2,79}$/;

export function getDataDir() {
  if (process.env.DATA_DIR) return process.env.DATA_DIR;
  // Serverless file systems are read-only except for the temp directory.
  if (process.env.VERCEL) return path.join(os.tmpdir(), 'interview-ai-data');
  return path.join(process.cwd(), '.data');
}

// ---------------------------------------------------------------------------
// Signing secret
// ---------------------------------------------------------------------------

let cachedSecret = null;
let secretInfo = { source: 'unset', persistent: false };

/**
 * Resolution order:
 *  1. AUTH_SECRET environment variable (recommended for production / Vercel)
 *  2. A random secret persisted to <DATA_DIR>/.auth-secret (local development)
 *  3. An in-memory random secret (tokens stop working after a restart)
 */
export function getAuthSecret() {
  if (cachedSecret) return cachedSecret;

  const fromEnv = process.env.AUTH_SECRET;
  if (fromEnv && fromEnv.length >= 16) {
    cachedSecret = fromEnv;
    secretInfo = { source: 'env', persistent: true };
    return cachedSecret;
  }

  try {
    const dir = getDataDir();
    const file = path.join(dir, '.auth-secret');
    fs.mkdirSync(dir, { recursive: true });
    if (fs.existsSync(file)) {
      const existing = fs.readFileSync(file, 'utf8').trim();
      if (existing.length >= 32) {
        cachedSecret = existing;
        secretInfo = { source: 'file', persistent: true };
        return cachedSecret;
      }
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(file, generated, { mode: 0o600 });
    cachedSecret = generated;
    secretInfo = { source: 'file', persistent: true };
    return cachedSecret;
  } catch (_) {
    cachedSecret = crypto.randomBytes(32).toString('hex');
    secretInfo = { source: 'ephemeral', persistent: false };
    return cachedSecret;
  }
}

export function getAuthSecretInfo() {
  getAuthSecret();
  return { ...secretInfo };
}

/** Test helper: forget the cached secret so env/file changes are re-read. */
export function _resetAuthForTests() {
  cachedSecret = null;
  secretInfo = { source: 'unset', persistent: false };
}

// ---------------------------------------------------------------------------
// Passwords
// ---------------------------------------------------------------------------

function scryptAsync(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, SCRYPT_KEYLEN, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = await scryptAsync(String(password), salt);
  return `scrypt$${salt}$${key.toString('hex')}`;
}

/**
 * @returns {Promise<{ok: boolean, legacy: boolean}>}
 *   `legacy` is true when the stored credential was the old base64 format, so
 *   the caller can upgrade it to a real hash after a successful login.
 */
export async function verifyPassword(password, stored) {
  const pw = String(password ?? '');
  const value = String(stored ?? '');

  if (value.startsWith('scrypt$')) {
    const [, salt, hashHex] = value.split('$');
    if (!salt || !hashHex) return { ok: false, legacy: false };
    const expected = Buffer.from(hashHex, 'hex');
    const actual = await scryptAsync(pw, salt);
    const ok = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
    return { ok, legacy: false };
  }

  // Legacy format used by earlier releases: plain base64 of the password.
  const legacyValue = Buffer.from(pw).toString('base64');
  const a = Buffer.from(legacyValue);
  const b = Buffer.from(value);
  const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
  return { ok, legacy: ok };
}

// ---------------------------------------------------------------------------
// Tokens
// ---------------------------------------------------------------------------

const b64url = (buf) => Buffer.from(buf).toString('base64url');

function sign(data) {
  return crypto.createHmac('sha256', getAuthSecret()).update(data).digest();
}

export function signToken({ userId, type = 'account' }, ttlSeconds = TOKEN_TTL_SECONDS) {
  if (!USER_ID_PATTERN.test(String(userId))) {
    throw new Error('Cannot issue a token for an invalid user id.');
  }
  const now = Math.floor(Date.now() / 1000);
  const payload = b64url(JSON.stringify({ sub: String(userId), typ: type, iat: now, exp: now + ttlSeconds }));
  const signature = b64url(sign(payload));
  return `${payload}.${signature}`;
}

/** @returns {{userId: string, type: string} | null} */
export function verifyToken(token) {
  if (typeof token !== 'string' || token.length > 2048) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;

  let given;
  try {
    given = Buffer.from(signature, 'base64url');
  } catch (_) {
    return null;
  }
  const expected = sign(payload);
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data || typeof data.sub !== 'string' || !USER_ID_PATTERN.test(data.sub)) return null;
    if (!Number.isFinite(data.exp) || data.exp < Math.floor(Date.now() / 1000)) return null;
    return { userId: data.sub, type: data.typ === 'guest' ? 'guest' : 'account' };
  } catch (_) {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Express middleware
// ---------------------------------------------------------------------------

export function authenticate(req) {
  const header = req?.headers?.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) return null;
  return verifyToken(match[1].trim());
}

/** Rejects the request with 401 unless a valid bearer token is supplied. */
export function requireAuth(req, res, next) {
  const identity = authenticate(req);
  if (!identity) {
    return res.status(401).json({
      success: false,
      code: 'UNAUTHENTICATED',
      error: 'Please sign in (or continue as guest) to use this feature.'
    });
  }
  req.userId = identity.userId;
  req.authType = identity.type;
  return next();
}

/** Attaches `req.userId` when a valid token is present but never rejects. */
export function optionalAuth(req, _res, next) {
  const identity = authenticate(req);
  if (identity) {
    req.userId = identity.userId;
    req.authType = identity.type;
  }
  return next();
}

export function stableLocalUserId(email) {
  const digest = crypto.createHash('sha256').update(String(email).toLowerCase().trim()).digest('hex');
  return `u_${digest.slice(0, 24)}`;
}

export function newGuestId() {
  return `g_${crypto.randomBytes(12).toString('hex')}`;
}
