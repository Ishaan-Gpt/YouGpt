// Cloudflare entry. Static files come from ./public; everything under /api/ runs here.
// Each session lives in its own Durable Object, so a chat survives restarts and
// always finds its way back to the same memory.
import api from './api.js';

const KEEP_DAYS = 30;

const allowFor = (env) => async (req) => {
  if (!env.LIMITER) return true;
  const { success } = await env.LIMITER.limit({ key: req.headers.get('cf-connecting-ip') || 'unknown' });
  return success;
};

// Used only if the Durable Object binding is missing, so the site still opens.
const memory = new Map();
const memoryStore = {
  get: async (id) => memory.get(id) || null,
  put: async (id, s) => { memory.set(id, s); },
  delete: async (id) => { memory.delete(id); },
};

export class ThinkingSession {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  fetch(req) {
    const { storage } = this.ctx;
    const store = {
      get: () => storage.get('session'),
      put: async (_id, session) => {
        await storage.put('session', session);
        await storage.setAlarm(Date.now() + KEEP_DAYS * 86_400_000);
      },
      delete: async () => {
        await storage.deleteAlarm();
        await storage.deleteAll();
      },
    };
    return api.handle(req, { env: this.env, store, allow: allowFor(this.env), newId: req.headers.get('x-session-id') || undefined });
  }

  // Nobody has touched this session for a month, so forget it.
  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);

    const existing = url.pathname.match(/^\/api\/session\/([\w-]{8,64})(?:\/|$)/);
    const creating = url.pathname === '/api/session' && req.method === 'POST';
    if (env.SESSIONS && (existing || creating)) {
      const id = creating ? crypto.randomUUID() : existing[1];
      const forward = new Request(req);
      forward.headers.set('x-session-id', id);
      return env.SESSIONS.get(env.SESSIONS.idFromName(id)).fetch(forward);
    }
    return api.handle(req, { env, store: memoryStore, allow: allowFor(env) });
  },
};
