import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clubSupporterName, countryFromName, countryDisplay, demonymFor } from '../src/lib/fanIdentity.js';

test('user-directed supporter names: Arsenal is Gunners, Chelsea is World Champion', () => {
  assert.equal(clubSupporterName('Arsenal'), 'Gunners');       // not "Gooner(s)"
  assert.equal(clubSupporterName('Chelsea'), 'World Champion'); // not "Blue"
  assert.equal(clubSupporterName('Wrexham'), 'Wrexham fan');   // unlisted club stays neutral
});

test('country name fallback resolves flag and demonym (no more "Country unavailable")', () => {
  const ng = countryFromName('Nigeria');
  assert.equal(ng.demonym, 'Nigerian');
  assert.equal(ng.flag, '🇳🇬');
  const eng = countryFromName('England');
  assert.ok(eng.demonym === 'English' || eng.demonym === 'British');
  assert.ok(eng.flag);
});

test('unknown country degrades gracefully instead of breaking the header', () => {
  const x = countryFromName('Atlantis');
  assert.equal(x.name, 'Atlantis');
  assert.equal(x.flag, null);
  assert.equal(countryFromName(''), null);
});

test('region-code display path unchanged', () => {
  assert.equal(countryDisplay('NG').demonym, 'Nigerian');
  assert.equal(demonymFor('Nigeria'), 'Nigerian');
  assert.equal(countryDisplay('ng'), null); // codes must be uppercase
});

test('clubs without a supporter name get a short name plus fan', () => {
  assert.equal(clubSupporterName('Bayern Munich'), 'Bayern fan');
  assert.equal(clubSupporterName('Borussia Dortmund'), 'BVB fan');
  assert.equal(clubSupporterName('Manchester City'), 'Citizens');
  assert.equal(clubSupporterName('Manchester United'), 'Red Devils fan');
  assert.equal(clubSupporterName('Tottenham Hotspur'), 'Spurs fan');
  assert.equal(clubSupporterName('Example FC'), 'Example fan');
});
test('widely used supporter names are applied', () => {
  assert.equal(clubSupporterName('Atlético Madrid'), 'Colchonero');
  assert.equal(clubSupporterName('Juventus'), 'Bianconero');
});
