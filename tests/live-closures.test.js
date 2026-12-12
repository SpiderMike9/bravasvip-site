'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
function load() {
  const win = { addEventListener() {} };
  const store = {};
  const ctx = { window: win, localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } }, document: { hidden: false }, console, fetch: async () => { throw new Error('no net'); }, AbortController, setTimeout, clearTimeout, Date, JSON, Math, Number, Array, Object, Set, Map, RegExp, Error };
  ctx.self = win; Object.assign(win, ctx);
  new Function('window', 'localStorage', 'document', 'fetch', 'AbortController', 'setTimeout', 'clearTimeout',
    fs.readFileSync(path.join(__dirname, '..', 'assets', 'live-feed.js'), 'utf8'))(win, ctx.localStorage, ctx.document, ctx.fetch, AbortController, setTimeout, clearTimeout);
  return win.BravasLive;
}
const base = () => ({ flyers: [{ id: 'real', date: '2027-01-08', title: 'Real show' }] });
test('closures become closed entries on empty dates only', () => {
  const L = load();
  const feed = L._sane({ flyers: [], removed: [], closures: [{ date: '2027-01-09', title: 'Closed for the holiday' }, { date: '2027-01-08', title: 'Closed' }] });
  assert.equal(feed.closures.length, 2);
  const out = L._apply(base(), feed);
  const closed = out.flyers.filter(f => f.closed);
  assert.equal(closed.length, 1);
  assert.equal(closed[0].date, '2027-01-09');
  assert.ok(out.flyers.some(f => f.id === 'real'));
});
test('malformed closures are dropped', () => {
  const L = load();
  const feed = L._sane({ flyers: [], closures: [{ date: 'x', title: 'a' }, { date: '2027-01-09' }, null, { date: '2027-01-10', title: 'x'.repeat(200) }] });
  assert.equal(feed.closures.length, 0);
});
test('feed without closures still works', () => {
  const L = load();
  const feed = L._sane({ flyers: [], removed: [] });
  assert.deepEqual(feed.closures, []);
  assert.equal(L._apply(base(), feed).flyers.length, 1);
});
