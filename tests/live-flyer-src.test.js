'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const S = require('../assets/bravas-schedule.js');
const base = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'assets', 'flyers', 'flyers.json'), 'utf8'));
const errorsFor = src => {
  const c = JSON.parse(JSON.stringify(base));
  c.flyers = c.flyers.concat([{ id: 't-live', slug: 't-live', date: '2027-02-03', title: 'T', category: 'dj', status: 'PUBLISHED', src, lead: 'x', alt: 'x', ticketing: 'not_available' }]);
  return S.validate(c, {}).errors;
};
test('an event whose flyer was uploaded in the manager is accepted, not silently dropped', () => {
  assert.deepEqual(errorsFor('https://bravas-entertainment.noledgeborns.workers.dev/img/bf1d2a6a277d'), []);
  assert.deepEqual(errorsFor('/assets/flyers/x.webp'), []);
});
test('other hosts, look-alike hosts and traversal are still refused', () => {
  for (const s of ['https://evil.example/img/a', 'https://bravas-entertainment.noledgeborns.workers.dev.evil.com/img/a', 'https://bravas-entertainment.noledgeborns.workers.dev/img/../x', 'http://bravas-entertainment.noledgeborns.workers.dev/img/a'])
    assert.ok(errorsFor(s).length > 0, s);
});
