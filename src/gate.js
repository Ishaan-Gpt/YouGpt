/* The Gatekeeper. A subagent made of rules, not of a model.
   It reads every agent's draft and stops the ones that do the thinking for you. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.YouGptGate = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ADVICE = [
    /(?:^|[.!?:;,]\s*|\b(?:i think|i believe|i feel|so|then|maybe|perhaps|probably|means|clearly|here|(?:is|seems|think|believe|clear) that) )you (?:should|need to|must|ought to|could (?:just |simply )?try)\b/i,
    /\bwhat you (?:need|have|ought) to do\b|\bif i were you\b/i,
    /\bI(?:'d| would)? (?:suggest|recommend|advise)\b/i,
    /\bmy (?:advice|suggestion|recommendation|answer)\b/i,
    /\bthe (?:answer|solution|best (?:option|choice|way|idea|approach|bet)|right (?:move|choice)|first step) (?:is|would be)\b/i,
    /\bhere(?:'s| is| are) (?:a|an|the|my|some|\w+) (?:plan|idea|ideas|solution|answer|steps?|options?|suggestions?)\b/i,
    /\bhow about (?:just |simply )?(?:a |an |the )?\w+(?:ing\b| app\b)/i,
    /\bwhat if you (?:just |simply )?(?:built|build|made|make|used|use|tried|try|sold|sell|started|start|launched|launch|wrote|write|switched|focus(?:ed)?|picked|pick|hired|added|add)\b/i,
    /\b(?:start|begin) (?:by|with) (?!(?:telling|naming|saying|describing|finishing|defining|listing|your|what|the word|one word)\b)\w+/i,
    /(?:^|[.!:;,]\s+|\band )(?:just |simply )?(?:build|launch|go with|consider|focus on|switch to|quit|try (?!(?:to )?(?:say|put|name|explain|describ|finish|remember|pictur|imagin)))\s*\w+/i,
    /\boption (?:a|1|one)\b/i
  ];

  function plain(s) {
    return String(s || '').toLowerCase()
      .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
      .replace(/\s+/g, ' ').replace(/^[\s"'.,;:!?\u2026-]+|[\s"'.,;:!?\u2026-]+$/g, '');
  }
  function words(s) { return (String(s).match(/\S+/g) || []).length; }
  function saidIt(quote, theirWords) { return plain(theirWords).indexOf(plain(quote)) !== -1; }

  function withoutQuotes(text) { return text.replace(/\u201c[^\u201d]*\u201d|"[^"\n]*"/g, ' '); }

  /** check(draft, { theirWords, agentId }) -> { ok, reasons: [{ code, say, match }] } */
  function check(draft, opts) {
    opts = opts || {};
    var text = String(draft || '').trim();
    var mirror = opts.agentId === 'summarizer';
    var reasons = [];
    function stop(code, say, match) { reasons.push({ code: code, say: say, match: match || '' }); }

    if (!text) { stop('empty', 'There was nothing in it.'); return { ok: false, reasons: reasons }; }

    // Your own quoted words can hold anything, so only the agent's words are judged.
    var own = withoutQuotes(text);
    for (var i = 0; i < ADVICE.length; i++) {
      var hit = own.match(ADVICE[i]);
      if (hit) { stop('advice', 'It told you what to do.', hit[0].replace(/^[.!:;,\s]+/, '').trim()); break; }
    }
    if (/```/.test(text)) stop('code', 'It wrote the work for you.');

    var items = text.split(/\n/).filter(function (l) { return /^\s*(?:[-*\u2022]|\d+[.)])\s+/.test(l); });
    if (items.length > 1 && !mirror) stop('list', 'It handed you a list to pick from.');

    if (opts.theirWords !== undefined) {
      var quotes = text.match(/\u201c[^\u201d]{8,}\u201d|"[^"\n]{8,}"/g) || [];
      if (mirror) quotes = quotes.concat(items.map(function (l) { return l.replace(/^\s*(?:[-*\u2022]|\d+[.)])\s+/, ''); }));
      for (var q = 0; q < quotes.length; q++) {
        if (words(quotes[q]) >= 2 && !saidIt(quotes[q], opts.theirWords)) {
          stop('misquote', 'It put words in your mouth.', quotes[q]); break;
        }
      }
    }

    var asks = (own.match(/\?/g) || []).length;
    if (!/\?["\u201d')\]]*\s*$/.test(text)) stop('no-question', 'It didn\u2019t end by asking you something.');
    else if (asks > 2) stop('many', 'It asked too many things at once.');
    if (words(text) > (mirror ? 190 : 75)) stop('long', 'It talked more than you did.');

    return { ok: reasons.length === 0, reasons: reasons };
  }

  return { check: check, saidIt: saidIt, plain: plain };
});
