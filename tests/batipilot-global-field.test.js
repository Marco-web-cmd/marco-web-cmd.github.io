const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {configuration, translations} = require('../global/field/locale.js');
const {area} = require('../global/field/field.js');
const {calculate} = require('../assets/bp-hourly-cost.js');

const form = readFileSync(new URL('../global/field/index.html', 'file://' + __filename), 'utf8');

test('Romanian, Polish and Portuguese cover every form and validation label', () => {
  const keys = [...form.matchAll(/data-i18n="([A-Za-z]+)"/g)].map(match => match[1]);
  for (const language of ['ro', 'pl', 'pt']) {
    for (const key of [...keys, 'invalid', 'invalidArea']) assert.ok(translations[language][key], `${language}: ${key}`);
  }
  assert.match(form, /content="noindex, nofollow"/);
  assert.equal((form.match(/method="dialog"/g) || []).length, 2);
});

test('Country defaults remain separate from configurable project, language and billing', () => {
  assert.equal(configuration({language: 'ro'}).projectCurrency, 'RON');
  assert.equal(configuration({language: 'pl'}).projectCurrency, 'PLN');
  assert.equal(configuration({language: 'pt'}).projectCurrency, 'EUR');
  const mixed = configuration({language: 'ro', companyCountry: 'FR', projectCountry: 'PL', projectCurrency: 'EUR', timezone: 'Europe/Lisbon'});
  assert.deepEqual(mixed, {
    language: 'ro', locale: 'ro-RO', companyCountry: 'FR', projectCountry: 'PL', projectCurrency: 'EUR',
    timezone: 'Europe/Lisbon', projectUnits: {length: 'm', area: 'm²'}, billing: {currency: null, enabled: false},
  });
  const translated = configuration({...mixed, language: 'pt'});
  assert.deepEqual(translated, {...mixed, language: 'pt', locale: 'pt-PT'});
  assert.equal(configuration({language: '__proto__'}).language, 'ro');
});

test('Pilot uses the unchanged hourly cost calculation and rejects invalid quantities', () => {
  assert.deepEqual(calculate({pay: 1200, fixed: 400, other: 200, hours: 100, margin: 20}), {cost: 18, rate: 22.5});
  assert.throws(() => calculate({pay: 1000, fixed: 0, other: 0, hours: 0, margin: 20}));
  assert.throws(() => calculate({pay: 1000, fixed: 0, other: 0, hours: 100, margin: 100}));
  assert.equal(area(12.5, 4), 50);
  assert.throws(() => area(0, 4));
  assert.throws(() => area(Infinity, 4));
});
