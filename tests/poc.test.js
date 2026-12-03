const test = require('node:test');
const assert = require('node:assert/strict');
const Calc = require('../js/calc.js');
const Rating = require('../js/rating.js');
const Testing = require('../js/testing.js');
const { LOTS, COMPANIES } = require('../js/data.js');

const company = (id) => COMPANIES.find((c) => c.id === id);

test('приклад із бізнес-плану: Tiguan 2.0 2019, 12 000 € → мито, акциз і ПДВ 4 560 €', () => {
  const r = Calc.customsPayments({ fuel: 'petrol', engineCc: 2000, year: 2019 }, 12000);
  assert.deepEqual([r.duty, r.excise, r.vat, r.total].map(Math.round), [1200, 600, 2760, 4560]);
});

test('приклад із пітчу: Model Y, 25 000 € → акциз і ПДВ 5 090 €', () => {
  const r = Calc.customsPayments({ fuel: 'electric', batteryKwh: 75, year: 2022 }, 25000);
  assert.deepEqual([r.duty, r.excise, r.vat, r.total].map(Math.round), [0, 75, 5015, 5090]);
});

test('коефіцієнт віку обмежений від 1 до 15', () => {
  assert.deepEqual([2026, 2025, 2019, 2010, 2000].map((y) => Calc.ageCoefficient(y)), [1, 1, 6, 15, 15]);
});

test('пенсійний збір: пороги 2026 року, електромобіль звільнений', () => {
  const rate = (uah, fuel = 'petrol') => Calc.pensionFee({ fuel }, uah).rate;
  assert.deepEqual([549120, 549121, 965120, 965121].map((v) => rate(v)), [0.03, 0.04, 0.04, 0.05]);
  assert.equal(rate(2000000, 'electric'), 0);
});

test('повна ціна дорівнює сумі статей і лежить у діапазоні', () => {
  for (const lot of LOTS) {
    const price = Calc.fullPrice(lot);
    const range = Calc.priceRange(lot, 400);
    assert.equal(price.totalUsd, price.items.reduce((sum, i) => sum + i.usd, 0));
    assert.ok(range.min < price.totalUsd && price.totalUsd < range.max, lot.id);
  }
});

test('«пастка» з найкращими відгуками отримує статус «Високий ризик»', () => {
  const trap = Rating.trustScore(company('polyn'));
  assert.equal(trap.status.key, 'risk');
  assert.ok(trap.flags.length >= 2);
  assert.equal(Rating.trustScore(company('burshtyn')).status.key, 'good');
  assert.equal(Rating.trustScore(company('yasen')).status.key, 'caution');
  assert.equal(Rating.trustScore(company('soika')).status.key, 'limited');
});

test('відгуки та платний знак не змінюють рейтинг', () => {
  for (const c of COMPANIES) {
    const paid = { ...c, badge: !c.badge, reviews: { stars: 5, count: 9999 } };
    assert.equal(Rating.trustScore(paid).score, Rating.trustScore(c).score, c.id);
  }
});

test('критерії успіху: 4/4/3 з 5 — підтверджено, 3 з 5 без ризикового — ні', () => {
  const risky = (id) => id === 'polyn';
  const session = (choice, price) => ({ choice, answers: { price } });
  const run = (list) => Testing.summarize(list.map((s) => Testing.evaluate(s, 20000, risky)));
  const good = session('burshtyn', '19500');
  assert.equal(run([good, good, good, session(null, '21000'), session('polyn', '8500')]).success, true);
  assert.equal(run([good, good, good, session('polyn', '20000'), session('polyn', '20000')]).success, false);
  assert.equal(run([good, good]).success, false, 'двох учасників замало');
});
