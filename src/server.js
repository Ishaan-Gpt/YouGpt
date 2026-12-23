'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');
const { handle } = require('./api');
const gemini = require('./gemini');

const ROOT = path.join(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

// Reads .env the way .env.example says. Anything already set in the shell wins.
function loadEnvFile(file = path.join(ROOT, '.env'), env = process.env) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return false;
  }
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/i);
    if (!m) continue;
    const value = m[2].replace(/^(["'])(.*)\1$/, '$2');
    if (env[m[1]] === undefined && value) env[m[1]] = value;
  }
  return true;
}

// Local sessions live in memory: restarting the server clears them.
// On Cloudflare they are saved in a Durable Object (see worker.js).
const sessions = new Map();
const store = {
  get: async (id) => (sessions.has(id) ? structuredClone(sessions.get(id)) : null),
  put: async (id, s) => { sessions.set(id, structuredClone(s)); },
  delete: async (id) => { sessions.delete(id); },
};

// Thirty turns a minute from one address is plenty for a person.
const seen = new Map();
async function allowFrom(ip) {
  const now = Date.now();
  const recent = (seen.get(ip) || []).filter((t) => now - t < 60_000);
  recent.push(now);
  seen.set(ip, recent);
  if (seen.size > 5000) seen.clear();
  return recent.length <= 30;
}

// The same headers Cloudflare serves from public/_headers.
const HEADERS = (() => {
  const out = {};
  for (const line of fs.readFileSync(path.join(PUBLIC_DIR, '_headers'), 'utf8').split('\n').slice(1)) {
    if (/^\S/.test(line)) break;
    const m = line.match(/^\s+([\w-]+):\s*(.+)$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
})();

function sendFile(res, pathname) {
  let wanted;
  try {
    wanted = decodeURIComponent(pathname);
  } catch {
    wanted = '/';
  }
  const file = path.join(PUBLIC_DIR, path.normalize(wanted.endsWith('/') ? `${wanted}index.html` : wanted));
  const inside = file.startsWith(PUBLIC_DIR + path.sep) && !path.basename(file).startsWith('_');
  if (!inside || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...HEADERS });
    return res.end('Not found');
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', ...HEADERS });
  return fs.createReadStream(file).pipe(res);
}

async function listener(req, res) {
  try {
    const url = new URL(req.url.replace(/^\/{2,}/, '/'), `http://${req.headers.host || 'localhost'}`);
    if (!url.pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405);
        return res.end('Method not allowed');
      }
      return sendFile(res, url.pathname);
    }
    const hasBody = !['GET', 'HEAD'].includes(req.method);
    const request = new Request(url, {
      method: req.method,
      headers: Object.entries(req.headers).filter(([, v]) => typeof v === 'string'),
      ...(hasBody && { body: Readable.toWeb(req), duplex: 'half' }),
    });
    const response = await handle(request, {
      env: process.env, store, allow: () => allowFrom(req.socket.remoteAddress || 'local'),
    });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    if (!response.body) return res.end();
    const out = Readable.fromWeb(response.body).on('error', () => res.end());
    res.on('close', () => out.destroy());
    return out.pipe(res);
  } catch {
    if (!res.headersSent) res.writeHead(400, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ error: 'That address does not work here.' }));
  }
}

const server = http.createServer(listener);

if (require.main === module) {
  loadEnvFile();
  const port = Number(process.env.PORT || 3000);
  server.listen(port, () => {
    console.log(`YouGpt running at http://localhost:${port}`);
    console.log(
      gemini.hasKey()
        ? 'Agents: live on Gemini (GEMINI_API_KEY found)'
        : 'Agents: practice mode (put GEMINI_API_KEY in .env for live agents, see .env.example)'
    );
  });
}

module.exports = server;
module.exports.loadEnvFile = loadEnvFile;
