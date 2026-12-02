/**
 * Interview AI — user-scoped document store.
 *
 * Every read and write goes through (userId, kind, id). There is intentionally
 * no API that reads across users, so isolation is enforced in one place.
 *
 * Backends (chosen per call):
 *   1. MongoDB (existing mongoose connection) when connected
 *   2. Local JSON files under DATA_DIR  -> "local demo mode", persistent
 *   3. In-memory                        -> "memory mode", lost on restart
 *
 * `status()` reports which backend is active so the UI can say so honestly.
 */

import fsp from 'node:fs/promises';
import path from 'node:path';
import { getDataDir, USER_ID_PATTERN } from '../services/auth.js';

export const KINDS = Object.freeze({
  SESSIONS: 'interview_sessions', // server-side session records (/sessions/*)
  USER_DATA: 'user_data',         // one document per (user, key): the user's synced progress
  LEADERBOARD: 'leaderboard',     // public, opt-out summary per account (owner = SYSTEM_OWNER)
  USERS: 'local_users'            // accounts when MongoDB is not connected
});

const SYSTEM_OWNER = '__system__';
const ID_PATTERN = /^[A-Za-z0-9_.@-]{1,120}$/;

function assertScope(userId, kind, id) {
  if (userId !== SYSTEM_OWNER && !USER_ID_PATTERN.test(String(userId))) {
    throw new Error('Invalid user scope.');
  }
  if (!Object.values(KINDS).includes(kind)) throw new Error(`Unknown document kind: ${kind}`);
  if (id !== undefined && !ID_PATTERN.test(String(id))) throw new Error('Invalid document id.');
}

const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

// ---------------------------------------------------------------------------
// Local (file / memory) backend
// ---------------------------------------------------------------------------

class LocalBackend {
  constructor({ dir, memoryOnly = false } = {}) {
    this.dir = dir;
    this.memoryOnly = memoryOnly;
    this.persistent = !memoryOnly;
    this.cache = new Map(); // kind -> { [userId]: { [id]: doc } }
    this.writeChain = Promise.resolve();
    this.warned = false;
  }

  fileFor(kind) {
    return path.join(this.dir, `${kind}.json`);
  }

  async load(kind) {
    if (this.cache.has(kind)) return this.cache.get(kind);
    let data = Object.create(null);
    if (!this.memoryOnly) {
      try {
        const raw = await fsp.readFile(this.fileFor(kind), 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          for (const [owner, docs] of Object.entries(parsed)) {
            data[owner] = Object.assign(Object.create(null), docs);
          }
        }
      } catch (err) {
        if (err.code !== 'ENOENT') {
          console.warn(`[store] Could not read ${kind} (${err.message}); starting empty.`);
        }
      }
    }
    this.cache.set(kind, data);
    return data;
  }

  persist(kind) {
    if (this.memoryOnly || !this.persistent) return this.writeChain;
    this.writeChain = this.writeChain.then(async () => {
      try {
        await fsp.mkdir(this.dir, { recursive: true });
        const target = this.fileFor(kind);
        const tmp = `${target}.${process.pid}.tmp`;
        await fsp.writeFile(tmp, JSON.stringify(this.cache.get(kind)), 'utf8');
        await fsp.rename(tmp, target);
      } catch (err) {
        this.persistent = false;
        if (!this.warned) {
          this.warned = true;
          console.warn(`[store] Disk persistence unavailable (${err.message}); using in-memory storage.`);
        }
      }
    });
    return this.writeChain;
  }

  async put(userId, kind, id, doc) {
    const data = await this.load(kind);
    if (!data[userId]) data[userId] = Object.create(null);
    data[userId][id] = clone(doc);
    await this.persist(kind);
    return clone(doc);
  }

  async get(userId, kind, id) {
    const data = await this.load(kind);
    return clone(data[userId]?.[id] ?? null);
  }

  async list(userId, kind) {
    const data = await this.load(kind);
    return Object.values(data[userId] || {}).map(clone);
  }

  async remove(userId, kind, id) {
    const data = await this.load(kind);
    const existed = Boolean(data[userId]?.[id]);
    if (existed) {
      delete data[userId][id];
      await this.persist(kind);
    }
    return existed;
  }

  async flush() {
    await this.writeChain;
  }
}

// ---------------------------------------------------------------------------
// MongoDB backend (thin adapter over a single mongoose model)
// ---------------------------------------------------------------------------

class MongoBackend {
  constructor(model) {
    this.model = model;
  }

  async put(userId, kind, id, doc) {
    await this.model.findOneAndUpdate(
      { userId, kind, docId: id },
      { $set: { data: clone(doc) } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return clone(doc);
  }

  async get(userId, kind, id) {
    const row = await this.model.findOne({ userId, kind, docId: id }).lean();
    return row ? clone(row.data) : null;
  }

  async list(userId, kind) {
    const rows = await this.model.find({ userId, kind }).sort({ updatedAt: -1 }).limit(500).lean();
    return rows.map((row) => clone(row.data));
  }

  async remove(userId, kind, id) {
    const result = await this.model.deleteOne({ userId, kind, docId: id });
    return Boolean(result?.deletedCount);
  }
}

// ---------------------------------------------------------------------------
// Public factory
// ---------------------------------------------------------------------------

/**
 * @param {object} [options]
 * @param {string} [options.dir]            directory for the local file backend
 * @param {boolean} [options.memoryOnly]    never touch the disk
 * @param {() => boolean} [options.isMongoConnected]
 * @param {() => any} [options.getMongoModel]
 */
export function createStore(options = {}) {
  const local = new LocalBackend({
    dir: options.dir || path.join(getDataDir()),
    memoryOnly: Boolean(options.memoryOnly)
  });
  const isMongoConnected = options.isMongoConnected || (() => false);
  const getMongoModel = options.getMongoModel || (() => null);

  const backend = () => {
    if (isMongoConnected()) {
      const model = getMongoModel();
      if (model) return { impl: new MongoBackend(model), mode: 'mongodb' };
    }
    return { impl: local, mode: local.persistent ? 'local-file' : 'memory' };
  };

  return {
    async put(userId, kind, id, doc) {
      assertScope(userId, kind, id);
      const stamped = { ...doc, id, updatedAt: new Date().toISOString() };
      return backend().impl.put(userId, kind, id, stamped);
    },
    async get(userId, kind, id) {
      assertScope(userId, kind, id);
      return backend().impl.get(userId, kind, id);
    },
    async list(userId, kind) {
      assertScope(userId, kind);
      const docs = await backend().impl.list(userId, kind);
      return docs.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    },
    async remove(userId, kind, id) {
      assertScope(userId, kind, id);
      return backend().impl.remove(userId, kind, id);
    },
    /** Honest description of where data is going right now. */
    status() {
      const { mode } = backend();
      const labels = {
        mongodb: 'MongoDB — data is stored in your database.',
        'local-file': 'Local demo mode — data is saved to a file on the server machine (MongoDB is not connected).',
        memory: 'Temporary mode — data is kept in server memory only and will be lost on restart.'
      };
      return { mode, persistent: mode !== 'memory', demo: mode !== 'mongodb', label: labels[mode] };
    },
    async flush() {
      await local.flush();
    },
    SYSTEM_OWNER
  };
}

// ---------------------------------------------------------------------------
// Default shared instance wired to the existing mongoose connection.
// mongo.js is imported lazily so unit tests (and tooling) can run without
// mongoose installed.
// ---------------------------------------------------------------------------

let mongoModule = null;
let mongoLoadAttempted = false;

async function loadMongoModule() {
  if (mongoLoadAttempted) return mongoModule;
  mongoLoadAttempted = true;
  try {
    mongoModule = await import('./mongo.js');
  } catch (err) {
    console.warn(`[store] MongoDB module unavailable (${err.message}); using local storage.`);
    mongoModule = null;
  }
  return mongoModule;
}

let defaultStore = null;

export function getStore() {
  if (!defaultStore) {
    defaultStore = createStore({
      isMongoConnected: () => Boolean(mongoModule?.isDBConnected?.()),
      getMongoModel: () => mongoModule?.InterviewDoc || null
    });
    // Kick off the lazy import; calls made before it resolves safely use local storage.
    loadMongoModule();
  }
  return defaultStore;
}

/** Awaitable so callers (server start-up, tests) can be sure the module is loaded. */
export async function ensureStoreReady() {
  await loadMongoModule();
  return getStore();
}

export function _setDefaultStoreForTests(store) {
  defaultStore = store;
}
