/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '..', 'utils/serviceDate.utils.ts'), 'utf8');
const exported = {};
new Function('exports', ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(exported);
const { formatServiceDate, isServiceDateInMonth } = exported;

const originalZone = process.env.TZ;
test.after(() => {
  if (originalZone === undefined) delete process.env.TZ;
  else process.env.TZ = originalZone;
});

for (const [zone, offset] of [['America/Toronto', 300], ['Pacific/Honolulu', 600], ['UTC', 0], ['Asia/Kolkata', -330], ['Pacific/Auckland', -780]]) {
  test(`a service date is the same day in ${zone}`, () => {
    process.env.TZ = zone;
    assert.equal(new Date(2026, 11, 30).getTimezoneOffset(), offset, 'the test must really run in this timezone');
    assert.equal(formatServiceDate('2026-12-30'), 'Wed, Dec 30');
    assert.equal(formatServiceDate('2027-01-01'), 'Fri, Jan 1');
    assert.equal(isServiceDateInMonth('2027-01-01', 2027, 0), true);
    assert.equal(isServiceDateInMonth('2027-01-01', 2026, 11), false);
    assert.equal(isServiceDateInMonth('2026-12-31', 2026, 11), true);
  });
}

test('a missing or unreadable date has no label and no month', () => {
  for (const value of [undefined, null, '', 'soon']) {
    assert.equal(formatServiceDate(value), null);
    assert.equal(isServiceDateInMonth(value, 2026, 11), false);
  }
});
