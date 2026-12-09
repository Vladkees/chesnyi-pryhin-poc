const test = require('node:test');
const assert = require('node:assert/strict');
const Rating = require('../js/rating.js');
const { COMPANIES } = require('../js/data.js');

const company = (id) => COMPANIES.find((c) => c.id === id);

test('Полин Драйв: стеля 20, але сума фактів нижча — рейтинг дорівнює сумі', () => {
  const r = Rating.trustScore(company('polyn'));
  assert.equal(r.cap, 20);
  assert.ok(r.rawScore < r.cap);
  assert.equal(r.score, Math.min(r.cap, r.rawScore));
});

test('стеля спрацьовує: хороші факти + 100% на картку фізособи дають рейтинг 20', () => {
  const r = Rating.trustScore({ ...company('burshtyn'), prepayment: 'card-100' });
  assert.equal(r.cap, 20);
  assert.ok(r.rawScore > 60, `сума фактів ${r.rawScore}`);
  assert.equal(r.score, 20);
  assert.equal(r.score, Math.min(r.cap, r.rawScore));
});

test('надійна компанія без стелі: cap = 100, рейтинг дорівнює сумі частин', () => {
  const r = Rating.trustScore(company('burshtyn'));
  assert.equal(r.cap, 100);
  assert.equal(r.score, r.rawScore);
  assert.equal(r.rawScore, r.parts.reduce((s, p) => s + p.points, 0));
});

test('молода компанія без угод отримує стелю 25, а найнижча стеля виграє', () => {
  const young = { ...company('soika'), ageMonths: 3, confirmedDeals: 0, medianOverrunPct: null };
  assert.equal(Rating.trustScore(young).cap, 25);
  const both = { ...young, prepayment: 'card-100' };
  assert.equal(Rating.trustScore(both).cap, 20);
});

test('для всіх компаній частини в межах max, а рейтинг не перевищує 100', () => {
  for (const c of COMPANIES) {
    const r = Rating.trustScore(c);
    for (const p of r.parts) assert.ok(p.points >= 0 && p.points <= p.max, `${c.id}: ${p.label}`);
    assert.ok(r.score <= r.cap && r.score <= 100, c.id);
  }
});
