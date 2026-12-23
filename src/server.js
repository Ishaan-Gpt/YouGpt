'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { createSession, getSession, nextTurn, publicAgents } = require('./session');
const { PHASES } = require('./agents');
const gemini = require('./gemini');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 100_000) reject(new Error('Body too large'));
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, mode: gemini.hasKey() ? 'gemini' : 'demo' });
    }
    if (url.pathname === '/api/agents') {
      return sendJson(res, 200, {
        agents: publicAgents(),
        phases: PHASES.map(({ id, label }) => ({ id, label })),
        mode: gemini.hasKey() ? 'gemini' : 'demo',
      });
    }
    if (url.pathname === '/api/session' && req.method === 'POST') {
      const body = await readBody(req);
      const session = createSession(body);
      return sendJson(res, 201, { id: session.id, mode: gemini.hasKey() ? 'gemini' : 'demo' });
    }
    const msgMatch = url.pathname.match(/^\/api\/session\/([\w-]+)\/message$/);
    if (msgMatch && req.method === 'POST') {
      const session = getSession(msgMatch[1]);
      if (!session) return sendJson(res, 404, { error: 'Session not found. Start a new one.' });
      const body = await readBody(req);
      if (body.phase) session.phaseOverride = body.phase;
      const result = await nextTurn(session, body.text);
      return sendJson(res, 200, result);
    }
    if (req.method === 'GET') {
      const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      const filePath = path.join(PUBLIC_DIR, path.normalize(file));
      if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath)) {
        res.writeHead(404);
        return res.end('Not found');
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'text/plain' });
      return res.end(fs.readFileSync(filePath));
    }
    return sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }
});

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  server.listen(port, () => {
    console.log(`YouGpt running at http://localhost:${port}`);
    console.log(
      gemini.hasKey()
        ? 'Mode: Gemini (GEMINI_API_KEY found)'
        : 'Mode: DEMO (set GEMINI_API_KEY for live agents, see .env.example)'
    );
  });
}

module.exports = server;
