// Run with node --test tests/winter.mjs. The New Year snow must come and go by itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const boot = fs.readFileSync(new URL('../site/boot.js', import.meta.url), 'utf8');

function classesOn(year, month, date, home = true) {
  const classes = new Set();
  const element = () => ({ setAttribute() {} });
  class Today extends Date { constructor() { super(year, month - 1, date, 12); } }
  const root = { classList: { add: (c) => classes.add(c) }, setAttribute() {},
    getAttribute: () => 'tr', hasAttribute: () => true };
  vm.runInNewContext(boot, {
    Date: Today, URLSearchParams, navigator: { language: 'tr' }, location: { hostname: 'burak.pm', search: '' },
    localStorage: { getItem: () => null }, matchMedia: () => ({ matches: false }), performance: { getEntriesByType: () => [] },
    window: { matchMedia: () => ({ matches: false }) },
    document: { documentElement: root, currentScript: { hasAttribute: () => home }, createElement: element, head: { appendChild() {} }, querySelector: () => null }
  });
  assert.ok(classes.has('js'), 'boot.js ran to the end');
  return classes.has('winter');
}

test('snow falls from 15 December to 7 January, every year', () => {
  for (const day of [[2026, 12, 15], [2026, 12, 31], [2027, 1, 1], [2027, 1, 7], [2030, 12, 26]]) assert.equal(classesOn(...day), true, day.join('.'));
  for (const day of [[2026, 12, 14], [2027, 1, 8], [2027, 3, 1], [2027, 7, 15], [2027, 11, 30]]) assert.equal(classesOn(...day), false, day.join('.'));
});

test('only the home page gets the season', () => assert.equal(classesOn(2026, 12, 31, false), false));
