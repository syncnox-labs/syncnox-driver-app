/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function loadUtils() {
  const exports = {};
  const code = ts.transpileModule(
    fs.readFileSync(path.join(__dirname, '..', 'utils/shuttleRoute.utils.ts'), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } },
  ).outputText;
  vm.runInNewContext(code, { exports, require: () => ({}), Date, Math, Number, Set, Map, Array, String });
  return exports;
}

const { isRouteMissed } = loadUtils();
const now = new Date(2026, 11, 2, 9, 0); // Dec 2, 2026, 9:00 local
const route = (over) => ({ assignment_status: 'pending', scheduled_date: '2026-11-19', stops: [], ...over });

test('a route from a past day that was never started is missed', () => {
  assert.equal(isRouteMissed(route(), now), true);
  assert.equal(isRouteMissed(route({ assignment_status: 'acknowledged' }), now), true);
});

test('today and future routes are not missed', () => {
  assert.equal(isRouteMissed(route({ scheduled_date: '2026-12-02' }), now), false);
  assert.equal(isRouteMissed(route({ scheduled_date: '2026-12-03T00:00:00' }), now), false);
});

test('a started or finished route is never missed, whatever its date', () => {
  assert.equal(isRouteMissed(route({ assignment_status: 'in_progress' }), now), false);
  assert.equal(isRouteMissed(route({ assignment_status: 'completed' }), now), false);
});

test('a night route dated yesterday is not missed while its last stop is still ahead', () => {
  const lastStop = new Date(2026, 11, 2, 10, 30).toISOString();
  const overnight = route({ scheduled_date: '2026-12-01', stops: [{ planned_arrival_time: lastStop }] });
  assert.equal(isRouteMissed(overnight, now), false);
  assert.equal(isRouteMissed(overnight, new Date(2026, 11, 2, 11, 0)), true);
});

test('a route with no date is not missed', () => {
  assert.equal(isRouteMissed(route({ scheduled_date: null }), now), false);
});
