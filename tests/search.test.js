const test = require('node:test');
const assert = require('node:assert/strict');
const Search = require('../js/search.js');
const { COMPANIES } = require('../js/data.js');

const ids = (q) => Search.findCompanies(q, COMPANIES).map((c) => c.id);

test('пошук за частиною назви без урахування регістру', () => {
  assert.deepEqual(ids('полин'), ['polyn']);
  assert.deepEqual(ids('ПОЛИН драйв'), ['polyn']);
});

test('лапки й зайві пробіли ігноруються', () => {
  assert.deepEqual(ids('"Бурштин»'), ['burshtyn']);
  assert.deepEqual(ids('  «Бурштин   Авто»  '), ['burshtyn']);
  assert.deepEqual(ids("'ясен"), ['yasen']);
});

test('пошук за кодом компанії', () => {
  assert.deepEqual(ids('ДЕМО-003'), ['yasen']);
  assert.deepEqual(ids('демо-005'), ['polyn']);
  assert.equal(ids('демо').length, COMPANIES.length);
});

test('порожній запит або лише лапки й пробіли дають порожній список', () => {
  assert.deepEqual(ids(''), []);
  assert.deepEqual(ids('   '), []);
  assert.deepEqual(ids('«»'), []);
  assert.deepEqual(ids(null), []);
});

test('нічого не знайдено — порожній список', () => {
  assert.deepEqual(ids('qwerty'), []);
});

test('збіг шукається всередині назви, а не лише з початку', () => {
  assert.deepEqual(ids('драйв'), ['polyn']);
  assert.deepEqual(ids('моторс'), ['yasen']);
  assert.deepEqual(ids('001'), ['burshtyn']);
});
