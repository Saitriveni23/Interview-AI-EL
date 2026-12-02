/**
 * Interview AI — account logic (register / login / guest).
 *
 * Works with MongoDB when it is connected (existing `User` model) and with the
 * local store otherwise ("local demo mode"). Both paths issue the same signed
 * bearer token, which is what scopes all interview data to one user.
 *
 * Rules (these replace the old "any email + any password works" behaviour):
 *   - registering creates a real, stored account; a duplicate email is rejected
 *   - login requires an existing account AND the matching password
 *   - an unknown email is rejected with a "create an account" hint, never auto-created
 *   - passwords are hashed with scrypt (legacy base64 credentials are upgraded on login)
 */

import { hashPassword, verifyPassword, signToken, stableLocalUserId } from './auth.js';
import { KINDS } from '../db/store.js';

export class AccountError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_HEADLINE = 'Software Engineering Candidate';

function cleanEmail(email) {
  const value = String(email ?? '').toLowerCase().trim();
  if (value.length > 254) throw new AccountError(400, 'Email address is too long.');
  return value;
}

function publicUser(record) {
  return { id: record.id, name: record.name, email: record.email, headline: record.headline || DEFAULT_HEADLINE };
}

/**
 * @param {object} deps
 * @param {ReturnType<import('../db/store.js').createStore>} deps.store
 * @param {() => any} [deps.getUserModel]       mongoose User model (or null)
 * @param {() => boolean} [deps.isMongoConnected]
 */
export function createAccounts({ store, getUserModel = () => null, isMongoConnected = () => false }) {
  const useMongo = () => Boolean(isMongoConnected() && getUserModel());

  const result = (record, type = 'account') => ({
    user: publicUser(record),
    token: signToken({ userId: record.id, type }),
    storage: store.status()
  });

  return {
    async register({ name, email, password }) {
      if (!name || !email || !password) {
        throw new AccountError(400, 'Name, email, and password are required.');
      }
      const cleanName = String(name).trim().slice(0, 100);
      const mail = cleanEmail(email);
      if (!EMAIL_PATTERN.test(mail)) throw new AccountError(400, 'Please enter a valid email address.');
      if (String(password).length < 8) throw new AccountError(400, 'Password must be at least 8 characters.');
      if (String(password).length > 200) throw new AccountError(400, 'Password is too long.');
      const hashed = await hashPassword(password);

      if (useMongo()) {
        const User = getUserModel();
        if (await User.findOne({ email: mail })) {
          throw new AccountError(400, 'An account with this email already exists.');
        }
        const created = await User.create({ name: cleanName, email: mail, password: hashed, headline: DEFAULT_HEADLINE });
        return result({ id: String(created._id), name: created.name, email: created.email, headline: created.headline });
      }

      const id = stableLocalUserId(mail);
      if (await store.get(store.SYSTEM_OWNER, KINDS.USERS, id)) {
        throw new AccountError(400, 'An account with this email already exists.');
      }
      const record = { id, name: cleanName, email: mail, password: hashed, headline: DEFAULT_HEADLINE };
      await store.put(store.SYSTEM_OWNER, KINDS.USERS, id, record);
      return result(record);
    },

    /** Re-validates a token's account (used on app start). Returns the public user or null. */
    async me(userId) {
      try {
        if (useMongo()) {
          const user = await getUserModel().findById(userId);
          return user ? publicUser({ id: String(user._id), name: user.name, email: user.email, headline: user.headline }) : null;
        }
        const record = await store.get(store.SYSTEM_OWNER, KINDS.USERS, userId);
        return record ? publicUser(record) : null;
      } catch (_) {
        return null;
      }
    },

    async login({ email, password }) {
      if (!email || !password) throw new AccountError(400, 'Email and password are required.');
      const mail = cleanEmail(email);
      if (String(password).length > 200) throw new AccountError(400, 'Password is too long.');

      if (useMongo()) {
        const User = getUserModel();
        const user = await User.findOne({ email: mail });
        if (!user) throw new AccountError(401, 'No account found for this email. Create an account first.');
        const check = await verifyPassword(password, user.password);
        if (!check.ok) throw new AccountError(401, 'Invalid email or password.');
        if (check.legacy) {
          user.password = await hashPassword(password);
          await user.save();
        }
        return result({ id: String(user._id), name: user.name, email: user.email, headline: user.headline });
      }

      const id = stableLocalUserId(mail);
      const existing = await store.get(store.SYSTEM_OWNER, KINDS.USERS, id);
      if (!existing) {
        throw new AccountError(401, 'No account found for this email. Create an account first.');
      }
      const check = await verifyPassword(password, existing.password);
      if (!check.ok) throw new AccountError(401, 'Invalid email or password.');
      if (check.legacy) {
        await store.put(store.SYSTEM_OWNER, KINDS.USERS, id, { ...existing, password: await hashPassword(password) });
      }
      return result(existing);
    }
  };
}
