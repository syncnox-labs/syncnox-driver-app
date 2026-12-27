/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const START = Date.parse('2026-05-04T08:00:00Z');
const PACE = { interval_seconds: 10, heartbeat_seconds: 60, min_distance_meters: 25 };
const settle = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); };

/** The real browser files; only the browser, the clock and the server are replaced. */
function browser({ server = () => ({ track: true }), state = 'granted', stored = {}, storageFull = false, queries = true, lock = true } = {}) {
  const p = { now: START, server, sent: [], stored, state, watches: new Map(), started: 0, lock: null, locks: 0, visible: true, listeners: new Set(), timers: new Map() };
  let ids = 0;
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [p.now])); }
    static now() { return p.now; }
  }
  const navigator = {
    geolocation: {
      watchPosition: (found, failed) => { p.started++; p.watches.set(++ids, { found, failed }); return ids; },
      clearWatch: (id) => { p.watches.delete(id); },
    },
  };
  if (queries) navigator.permissions = { query: async () => ({ state: p.state }) };
  if (lock) navigator.wakeLock = { request: async () => {
    p.locks++;
    const held = { release: async () => { if (p.lock === held) p.lock = null; held.ended?.(); }, addEventListener: (_n, run) => { held.ended = run; } };
    return (p.lock = held);
  } };
  const timer = (run, ms, every) => { p.timers.set(++ids, { run, at: p.now + ms, every }); return ids; };
  const context = {
    navigator, Date: Clock, console: { warn() {} },
    localStorage: {
      getItem: (key) => p.stored[key] ?? null,
      setItem: (key, value) => { if (storageFull) throw new Error('QuotaExceededError'); p.stored[key] = value; },
      removeItem: (key) => { delete p.stored[key]; },
    },
    document: {
      get visibilityState() { return p.visible ? 'visible' : 'hidden'; },
      addEventListener: (_n, run) => p.listeners.add(run), removeEventListener: (_n, run) => p.listeners.delete(run),
    },
    setTimeout: (run, ms) => timer(run, ms), clearTimeout: (id) => p.timers.delete(id),
    setInterval: (run, ms) => timer(run, ms, ms), clearInterval: (id) => p.timers.delete(id),
  };
  const modules = { '@/config/apiClient': { apiClient: { post: async (_url, body) => {
    const answer = await p.server(body);
    if (answer instanceof Error) throw answer;
    p.sent.push(body);
    return { data: answer };
  } } } };
  const load = (name) => {
    if (name in modules) return modules[name];
    const base = path.join(__dirname, '..', 'services/tracking', path.basename(name));
    const file = fs.existsSync(`${base}.web.ts`) ? `${base}.web.ts` : `${base}.ts`;
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const exports = {};
    modules[name] = exports;
    vm.runInNewContext(code, { ...context, exports, require: load });
    return exports;
  };
  p.tracker = load('./locationTracker');
  p.fix = async (meters = 0, coords = {}) => {
    for (const { found } of [...p.watches.values()]) {
      found({ timestamp: p.now, coords: { latitude: 45.5 + meters / 111195, longitude: -73.6, accuracy: 8, speed: null, heading: null, ...coords } });
    }
    await settle();
  };
  p.fail = async (code) => { for (const { failed } of [...p.watches.values()]) failed({ code, PERMISSION_DENIED: 1 }); await settle(); };
  p.wait = async (seconds) => {
    const end = p.now + seconds * 1000;
    for (;;) {
      const next = [...p.timers].filter(([, item]) => item.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      const [id, item] = next;
      p.now = Math.max(p.now, item.at);
      if (item.every) item.at += item.every; else p.timers.delete(id);
      item.run();
      await settle();
    }
    p.now = end;
  };
  p.show = async (visible) => {
    p.visible = visible;
    if (!visible) await p.lock?.release(); // The browser does this itself.
    p.listeners.forEach((run) => run());
    await settle();
  };
  p.begin = (more = {}) => p.tracker.startTracking({ routeId: 7, instruction: { track: true, ...PACE }, askPermission: false, ...more });
  p.start = async (more) => { const result = p.begin(more); await settle(); await p.fix(); return result; };
  p.seconds = () => p.sent.flatMap((body) => body.positions).map((item) => (Date.parse(item.recorded_at) - START) / 1000);
  p.waiting = () => JSON.parse(p.stored['syncnox-tracking-positions'] ?? '[]').length;
  return p;
}
const offline = () => new Error('Network Error');

test('an open page shares the position at the pace of the company and keeps the screen on', async () => {
  const p = browser();
  assert.equal(await p.start(), 'tracking');
  await settle();
  assert.ok(p.lock);
  for (let second = 1; second <= 30; second++) { p.now += 1000; await p.fix(second * 15); }
  assert.deepEqual(p.seconds(), [0, 10, 20, 30]);
  assert.equal(p.sent[0].route_id, 7);
});

test('a parked phone that reports nothing is asked again', async () => {
  const p = browser();
  await p.start();
  const { started } = p;
  await p.wait(50);
  assert.equal(p.started, started);
  await p.wait(10);
  assert.equal(p.started, started + 1);
  await p.fix();
  assert.deepEqual(p.seconds(), [0, 60]);
  assert.equal(p.watches.size, 1);
});

test('coming back to the page starts sharing again at once, also without signal', async () => {
  const p = browser();
  await p.start();
  await p.show(false);
  assert.equal(p.lock, null);
  p.now += 600_000;
  p.server = offline;
  const { started } = p;
  await p.show(true);
  assert.equal(p.started, started + 1);
  assert.ok(p.lock);
  await p.fix(5000);
  assert.equal(p.waiting(), 1);
  assert.equal(p.watches.size, 1);
});

test('coming back while the first location is still awaited does not lose the start', async () => {
  const p = browser();
  const result = p.begin();
  await settle();
  await p.show(false);
  await p.show(true);
  await p.fix();
  assert.equal(await result, 'tracking');
});

test('positions without signal survive a reload and are sent later in order', async () => {
  const p = browser({ server: offline });
  await p.start();
  for (let i = 1; i <= 5; i++) { p.now += 10_000; await p.fix(i * 100); }
  assert.equal(p.waiting(), 6);
  const reloaded = browser({ stored: p.stored });
  reloaded.now = p.now + 1000;
  assert.equal(await reloaded.tracker.sendWaitingPositions(), true);
  assert.deepEqual(reloaded.seconds(), [0, 10, 20, 30, 40, 50]);
  assert.equal(reloaded.waiting(), 0);
});

test('a position recorded during an upload is kept', async () => {
  let answer;
  const p = browser({ server: () => new Promise((resolve) => { answer = resolve; }) });
  await p.start();
  p.now += 10_000;
  const next = p.fix(100);
  answer({ track: true });
  await next;
  answer({ track: true });
  await settle();
  assert.deepEqual(p.seconds(), [0, 10]);
  assert.equal(p.waiting(), 0);
});

test('a full or blocked browser storage does not stop sharing', async () => {
  const p = browser({ storageFull: true });
  assert.equal(await p.start({ askPermission: true }), 'tracking');
  p.now += 10_000;
  await p.fix(100);
  assert.deepEqual(p.seconds(), [0, 10]);
});

test('nothing asks the browser before the driver agreed, and the app explains it only once', async () => {
  const p = browser({ state: 'prompt' });
  assert.equal(await p.tracker.shouldExplainPermission(), true);
  assert.equal(await p.begin(), 'permission_needed');
  assert.equal(p.started, 0);
  assert.equal(await p.start({ askPermission: true }), 'tracking');
  const reloaded = browser({ state: 'prompt', stored: p.stored });
  assert.equal(await reloaded.tracker.shouldExplainPermission(), false);
  assert.equal(await reloaded.start(), 'tracking');
});

test('older browsers that cannot tell the permission work too', async () => {
  const p = browser({ queries: false, lock: false });
  assert.equal(await p.tracker.shouldExplainPermission(), true);
  assert.equal(await p.start({ askPermission: true }), 'screen_may_lock');
  assert.equal(p.watches.size, 1);
});

test('a refusal is respected until the driver tries again', async () => {
  const p = browser({ state: 'prompt' });
  const result = p.begin({ askPermission: true });
  await settle();
  await p.fail(1);
  assert.equal(await result, 'permission_needed');
  assert.deepEqual([p.watches.size, p.timers.size, p.listeners.size], [0, 0, 0]);
  const { started } = p;
  assert.equal(await p.begin(), 'permission_needed'); // the check every minute
  assert.equal(p.started, started);
  const retry = p.tracker.switchLocationOn();
  await settle();
  await p.fix();
  assert.equal(await retry, true);
});

test('a missing or approximate location is reported to the driver', async () => {
  const p = browser();
  const result = p.begin();
  await settle();
  await p.fail(2);
  assert.equal(await result, 'location_off');
  assert.equal(p.watches.size, 1); // it keeps trying
  await p.fix(0, { accuracy: 4000 });
  assert.equal(await p.begin(), 'approximate');
  const silent = browser();
  const never = silent.begin();
  await settle();
  await silent.wait(25);
  assert.equal(await never, 'location_off');
});

test('sharing ends with the route, when the server says so, and at sign-out', async () => {
  const ended = (p) => assert.deepEqual([p.watches.size, p.timers.size, p.listeners.size, p.lock], [0, 0, 0, null]);
  const p = browser();
  await p.start();
  await p.tracker.stopTracking();
  ended(p);
  const stopped = browser({ server: () => ({ track: false, reason: 'planned_end_passed' }) });
  await stopped.start();
  await settle();
  ended(stopped);
  const out = browser({ server: offline });
  await out.start();
  const late = out.begin({ routeId: 8 });
  await out.tracker.forgetTracking();
  assert.equal(await late, 'off');
  ended(out);
  assert.equal(out.waiting(), 0);
  assert.equal(await out.tracker.shouldExplainPermission(), false); // the browser itself still allows it
});
