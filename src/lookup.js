'use strict';

// Scout's bookshelf: Wikipedia. It is free, needs no key, and every fact comes
// with a page the person can open. Google's own live search is not part of the
// free Gemini plan, so nothing here depends on it.

const TIMEOUT_MS = 3500;
const API = 'https://en.wikipedia.org/w/api.php?format=json&utf8=1&action=query&';
const plain = (html) => String(html || '').replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/** Up to three pages: [{ title, url, text }]. An empty list when nothing fits or the site doesn't answer. */
async function lookup(query, { fetchImpl = fetch } = {}) {
  const get = async (params) => {
    const res = await fetchImpl(API + new URLSearchParams(params), { headers: { 'User-Agent': 'YouGpt/0.3 (https://github.com/Ishaan-Gpt/YouGpt)' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    return res.ok ? (await res.json()).query : null;
  };
  // One call finds the sentences that match, the other the start of each page.
  const [hits, pages] = await Promise.all([
    get({ list: 'search', srsearch: query, srlimit: 3 }),
    get({ generator: 'search', gsrsearch: query, gsrlimit: 3, prop: 'extracts|info', inprop: 'url', exintro: 1, explaintext: 1, exlimit: 3, exchars: 900 }),
  ]);
  const byId = pages?.pages || {};
  return (hits?.search || []).map((h) => {
    const page = byId[h.pageid];
    const url = String(page?.fullurl || '');
    if (!url.startsWith('https://en.wikipedia.org/')) return null;
    return { title: h.title, url, text: `${plain(page.extract)}\nAlso on that page: ${plain(h.snippet)}`.slice(0, 1400) };
  }).filter(Boolean);
}

module.exports = { lookup };
