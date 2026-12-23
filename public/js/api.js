/* Talks to the server. The key never comes near this file: the server holds it. */
(function () {
  'use strict';
  function trouble(message, code) { var e = new Error(message); e.code = code; return e; }

  async function send(path, options) {
    var res;
    try {
      res = await fetch('/api' + path, Object.assign({ headers: { 'Content-Type': 'application/json' } }, options));
    } catch (e) {
      if (e.name === 'AbortError') throw trouble('', 'stopped');
      throw trouble(navigator.onLine === false ? 'You are not connected to the internet. Your message is still here.' : 'Your message didn’t reach YouGpt. It is still here. Send it again.', 'offline');
    }
    if (!res.ok) {
      var body = await res.json().catch(function () { return {}; });
      throw trouble(body.error || 'Something went wrong. Your message is still here. Send it again.', body.code);
    }
    return res;
  }
  var get = function (path, options) { return send(path, options).then(function (r) { return r.json(); }); };
  var post = function (path, body) { return get(path, { method: 'POST', body: JSON.stringify(body || {}) }); };

  var http = {
    agents: function () { return get('/agents'); },
    create: function (problem) { return post('/session', { problem: problem }); },
    load: function (id) { return get('/session/' + id); },
    page: function (id) { return post('/session/' + id + '/page'); },
    mark: function (id, mark, dropped) { return post('/session/' + id + '/mark', { id: mark, dropped: dropped }); },
    erase: function (id) { return get('/session/' + id, { method: 'DELETE' }); },
    /** One answer in, each step as it happens, then the question. */
    message: async function (id, body, onStep, signal) {
      var res = await send('/session/' + id + '/message', {
        method: 'POST', body: JSON.stringify(body), signal: signal,
        headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' }
      });
      var reader = res.body.getReader(), decoder = new TextDecoder(), rest = '', done = null;
      for (;;) {
        var part;
        try { part = await reader.read(); } catch (e) { break; }
        rest += part.value ? decoder.decode(part.value, { stream: true }) : '';
        var lines = rest.split('\n');
        rest = part.done ? '' : lines.pop();
        lines.forEach(function (line) {
          if (!line.trim()) return;
          var event = JSON.parse(line);
          if (event.type === 'error') throw trouble(event.error, event.code);
          if (event.type === 'done') done = event; else onStep(event);
        });
        if (part.done) break;
      }
      if (!done) throw trouble('The connection dropped. Your message is still here. Send it again.', 'offline');
      return done;
    }
  };

  // A preview page can bring its own host and run the same agents without a server.
  window.YouGptApi = window.YouGptHost || http;
})();
