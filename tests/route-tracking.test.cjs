/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { DatabaseSync } = require('node:sqlite');
const ts = require('typescript');

const START = Date.parse('2026-05-04T08:00:00Z');
const PACE = { interval_seconds: 10, heartbeat_seconds: 60, min_distance_meters: 25 };

/** The real tracking files on a real SQLite database; only Expo, the clock and the server are replaced. */
function phone({ server = () => ({ track: true }), expoGo = false } = {}) {
  const p = { now: START, sent: [], server, sqlite: new DatabaseSync(':memory:'), native: { started: [], stopped: 0, running: false }, tasks: {} };
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [p.now])); }
    static now() { return p.now; }
  }
  const db = {
    execAsync: async (sql) => { p.sqlite.exec(sql); },
    runAsync: async (sql, ...values) => p.sqlite.prepare(sql).run(...values),
    getAllAsync: async (sql, ...values) => p.sqlite.prepare(sql).all(...values),
    getFirstAsync: async (sql, ...values) => p.sqlite.prepare(sql).get(...values) ?? null,
  };
  p.permission = { granted: true, canAskAgain: true, android: { accuracy: 'fine' } };
  p.servicesOn = true;
  const location = {
    Accuracy: { High: 4 },
    getForegroundPermissionsAsync: async () => p.permission,
    requestForegroundPermissionsAsync: async () => { p.asked = (p.asked ?? 0) + 1; return p.permission; },
    startLocationUpdatesAsync: async (name, options) => { p.native.started.push({ name, options }); p.native.running = true; },
    stopLocationUpdatesAsync: async () => { p.native.stopped++; p.native.running = false; },
    hasStartedLocationUpdatesAsync: async () => p.native.running,
    hasServicesEnabledAsync: async () => p.servicesOn,
    enableNetworkProviderAsync: async () => { p.servicesOn = true; },
  };
  const modules = {
    'react-native': { Platform: { OS: 'android' } },
    expo: { isRunningInExpoGo: () => expoGo },
    'expo-sqlite': { openDatabaseAsync: async () => db },
    'expo-location': location,
    'expo-task-manager': { defineTask: (name, run) => { p.tasks[name] = run; } },
    '@/config/apiClient': { apiClient: { post: async (url, body) => {
      const answer = await p.server(body);
      if (answer instanceof Error) throw answer;
      p.sent.push(body);
      return { data: answer };
    } } },
  };
  const load = (name) => {
    if (name in modules) return modules[name];
    const file = path.join(__dirname, '..', 'services/tracking', `${path.basename(name)}.ts`);
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const exports = {};
    modules[name] = exports;
    vm.runInNewContext(code, { exports, Date: Clock, require: load, console: { warn() {} } });
    return exports;
  };
  p.tracker = load('./locationTracker');
  p.recorder = load('./recorder');
  p.uploader = load('./positionUploader');
  p.start = (routeId = 7, instruction = {}) => p.tracker.startTracking({
    routeId, instruction: { track: true, ...PACE, ...instruction }, askPermission: false });
  /** One location from the phone, some meters north of the start. */
  p.move = async (meters, seconds = 10, coords = {}) => {
    p.now += seconds * 1000;
    await p.tasks['syncnox-route-location']({ data: { locations: [{
      timestamp: p.now, coords: { latitude: 45.5 + meters / 111195, longitude: -73.6, accuracy: 8, speed: -1, heading: 90, ...coords } }] } });
  };
  p.waiting = () => p.sqlite.prepare('SELECT COUNT(*) AS n FROM position').get().n;
  p.positions = () => p.sent.flatMap((body) => body.positions);
  p.seconds = () => p.positions().map((item) => (Date.parse(item.recorded_at) - START) / 1000);
  return p;
}
const refusal = (status, detail) => Object.assign(new Error('refused'), { response: { status, data: { detail } } });
const offline = () => new Error('Network Error');

test('a parked phone reports once a minute and a moving one at every step', async () => {
  const p = phone();
  await p.start();
  for (let i = 0; i < 12; i++) await p.move(0);
  assert.deepEqual(p.seconds(), [10, 70]);
  await p.move(100);
  // The moment before leaving is sent as well: it tells when the driver left.
  assert.deepEqual(p.seconds(), [10, 70, 120, 130]);
  await p.move(200);
  assert.equal(p.seconds().at(-1), 140);
});

test('unknown values are sent as unknown', async () => {
  const p = phone();
  await p.start();
  await p.move(0, 10, { accuracy: NaN });
  const [position] = p.positions();
  assert.equal(position.speed_mps, null);
  assert.equal(position.accuracy_meters, null);
  assert.equal(position.heading_degrees, 90);
});

test('positions recorded without signal are sent later, once and in order', async () => {
  const p = phone({ server: offline });
  await p.start();
  for (let i = 0; i < 300; i++) await p.move(i * 100);
  assert.equal(p.waiting(), 300);
  p.server = () => ({ track: true });
  await p.move(40000, 600);
  assert.equal(p.waiting(), 0);
  assert.deepEqual(p.sent.map((body) => body.positions.length), [200, 101]);
  const times = p.seconds();
  assert.deepEqual(times, [...times].sort((a, b) => a - b));
  assert.equal(new Set(times).size, 301);
});

test('without signal the phone tries less and less often', async () => {
  let attempts = 0;
  const p = phone({ server: () => { attempts++; return offline(); } });
  await p.start();
  for (let i = 0; i < 180; i++) await p.move(i * 100); // half an hour
  assert.ok(attempts >= 6 && attempts <= 12, `${attempts} attempts`);
});

test('positions the server can never accept do not block the next ones', async () => {
  const p = phone({ server: () => refusal(422) });
  await p.start();
  await p.move(0);
  assert.equal(p.waiting(), 0);
  p.server = () => ({ track: true });
  await p.move(100);
  assert.equal(p.sent.length, 1);
});

test('a server error keeps the positions', async () => {
  for (const error of [refusal(503), refusal(429), refusal(404, 'Not Found')]) {
    const p = phone({ server: () => error });
    await p.start();
    await p.move(0);
    assert.equal(p.waiting(), 1);
    assert.equal(p.native.running, true);
  }
});

test('recording stops when the server says so or the key no longer works', async () => {
  for (const server of [() => ({ track: false, reason: 'planned_end_passed' }), () => refusal(401), () => refusal(404, 'Invalid activation code or driver not found')]) {
    const p = phone({ server });
    await p.start();
    await p.move(0);
    assert.equal(p.native.running, false);
    await p.move(100); // a location that was already on its way
    assert.equal(p.sqlite.prepare('SELECT COUNT(*) AS n FROM session').get().n, 0);
  }
});

test('an answer about the previous route does not stop the current one', async () => {
  const p = phone({ server: offline });
  await p.start(7);
  await p.move(0);
  p.server = (body) => ({ track: body.route_id === 8 });
  await p.start(8);
  await p.move(100, 60);
  assert.deepEqual(p.sent.map((body) => body.route_id), [7, 8]);
  assert.equal(p.native.running, true);
});

test('the server can change how often to record', async () => {
  const p = phone({ server: () => ({ track: true, ...PACE, heartbeat_seconds: 30 }) });
  await p.start();
  for (let i = 0; i < 7; i++) await p.move(0);
  assert.deepEqual(p.seconds(), [10, 40, 70]);
});

test('finishing a route sends the rest at once', async () => {
  const p = phone({ server: offline });
  await p.start();
  await p.move(0);
  p.server = () => ({ track: false });
  await p.tracker.stopTracking();
  assert.equal(p.waiting(), 0);
  assert.equal(p.native.running, false);
});

test('signing out leaves nothing for the next driver', async () => {
  const p = phone({ server: offline });
  await p.start();
  await p.move(0);
  await p.tracker.forgetTracking();
  assert.equal(p.waiting(), 0);
  await p.move(100, 600);
  assert.equal(p.waiting(), 0);
});

test('old positions are dropped, because the server refuses them', async () => {
  const p = phone({ server: offline });
  await p.start();
  await p.move(0);
  await p.move(100, 25 * 3600);
  assert.equal(p.waiting(), 1);
});

test('Android keeps recording with the app closed and is never told to skip a parked phone', async () => {
  const p = phone();
  assert.equal(await p.start(), 'tracking');
  const [{ options }] = p.native.started;
  assert.equal(options.foregroundService.killServiceOnDestroy, false);
  assert.equal(options.distanceInterval, 0);
  assert.equal(options.timeInterval, 10000);
});

test('the driver is told why the dispatcher cannot follow the route', async () => {
  const p = phone();
  p.servicesOn = false;
  assert.equal(await p.start(), 'location_off');
  assert.equal(await p.tracker.switchLocationOn(), true);
  p.permission = { granted: true, canAskAgain: true, android: { accuracy: 'coarse' } };
  assert.equal(await p.start(), 'approximate');
  p.permission = { granted: false, canAskAgain: true };
  assert.equal(await p.start(), 'permission_needed');
  assert.equal(p.asked, undefined); // only after the app explained why
  assert.equal(p.native.running, false);
});

test('the Android build asks for location only while the app is in use', () => {
  const { expo } = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'app.json'), 'utf8'));
  const [, options] = expo.plugins.find((plugin) => plugin[0] === 'expo-location');
  assert.equal(options.isAndroidForegroundServiceEnabled, true);
  assert.equal(options.isAndroidBackgroundLocationEnabled, false);
});

test('Expo Go, which cannot record in the background, is never asked to', async () => {
  const p = phone({ expoGo: true });
  assert.equal(p.tracker.canTrack, false);
  p.native.running = true;
  await p.tracker.stopTracking();
  await p.tracker.forgetTracking();
  assert.equal(p.native.stopped, 0);
  assert.equal(phone().tracker.canTrack, true);
});

// ── The hook that starts and stops recording ──

const settle = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };

function screen({ instruction = { track: true, route_id: 7 }, canTrack = true, explain = false, answer = 'Continue' } = {}) {
  const s = { calls: [], status: 'off', alerts: 0, instruction, app: 'active' };
  const listeners = { route: null, app: null };
  let route = { routesOwnerId: 1, error: null, allRoutes: [] };
  const auth = { activationCode: 'key', driverId: 1, isLoading: false };
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', 'hooks/useRouteTracking.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  let cleanup;
  const modules = {
    react: { useEffect: (run) => { cleanup?.(); cleanup = run(); } },
    'react-native': { AppState: { get currentState() { return s.app; }, addEventListener: (_n, run) => { listeners.app = run; return { remove() { listeners.app = null; } }; } } },
    '@/services/tracking/locationTask': {},
    '@/config/apiClient': { apiClient: { get: async () => { if (s.instruction instanceof Error) throw s.instruction; return { data: s.instruction }; } } },
    '@/services/tracking/locationTracker': {
      canTrack,
      forgetTracking: async () => { s.calls.push('forget'); },
      sendWaitingPositions: async () => true,
      shouldExplainPermission: async () => explain,
      startTracking: async ({ routeId, askPermission }) => { s.calls.push(`start ${routeId} ${askPermission}`); return 'tracking'; },
      stopTracking: async () => { s.calls.push('stop'); },
    },
    '@/services/tracking/driverMessages': { PERMISSION_REASON: 'why' },
    '@/store/auth.store': { useAuthStore: (select) => select(auth) },
    '@/store/route.store': { useRouteStore: { getState: () => route, subscribe: (run) => { listeners.route = run; return () => { listeners.route = null; }; } } },
    '@/store/tracking.store': { useTrackingStore: { getState: () => ({ setStatus: (value) => { s.status = value; } }) } },
    '@/utils/alert': { Alert: { alert: (_t, _m, buttons) => { s.alerts++; buttons.find((button) => button.text === answer).onPress(); } } },
  };
  vm.runInNewContext(code, { exports, Promise, setInterval: () => 1, clearInterval() {}, console: { warn() {} }, require: (name) => modules[name] });
  s.render = async (changes = {}) => { Object.assign(auth, changes); exports.useRouteTracking(); await settle(); };
  s.routes = async (allRoutes, more = {}) => {
    const previous = route;
    route = { ...route, allRoutes, ...more };
    listeners.route?.(route, previous);
    await settle();
  };
  s.open = async () => { s.app = 'active'; listeners.app('active'); await settle(); };
  return s;
}
const routeIn = (status, id = 7) => ({ route_id: id, assignment_status: status });

test('recording follows the route from start to finish', async () => {
  const s = screen();
  await s.render();
  await s.routes([routeIn('acknowledged')]);
  s.calls.length = 0;
  await s.routes([routeIn('in_progress')]);
  assert.deepEqual([s.calls, s.status], [['start 7 false'], 'tracking']);
  await s.routes([routeIn('completed')]);
  assert.deepEqual([s.calls.at(-1), s.status], ['stop', 'off']);
});

test('opening the app during a route continues the recording', async () => {
  const s = screen();
  s.app = 'background';
  await s.render();
  await s.routes([routeIn('in_progress')]);
  assert.ok(!s.calls.includes('start 7 false')); // Android would refuse
  await s.open();
  assert.equal(s.calls.at(-1), 'start 7 false');
});

test('a failed refresh or missing signal changes nothing', async () => {
  const s = screen();
  await s.render();
  await s.routes([routeIn('in_progress')]);
  s.calls.length = 0;
  s.instruction = Object.assign(new Error('Network Error'), { isAxiosError: true });
  await s.open();
  await s.routes([], { error: 'Failed to load routes' });
  assert.deepEqual([s.calls, s.status], [[], 'tracking']);
});

test('nothing is recorded or asked when the company does not use live tracking', async () => {
  const s = screen({ instruction: { track: false, reason: 'disabled' }, explain: true });
  await s.render();
  await s.routes([routeIn('in_progress')]);
  assert.deepEqual([s.alerts, s.status, s.calls.includes('start 7 false')], [0, 'off', false]);
});

test('the reason is explained once per route, and declining keeps the route working', async () => {
  const s = screen({ explain: true, answer: 'Not now' });
  await s.render();
  await s.routes([routeIn('in_progress')]);
  await s.open();
  assert.equal(s.alerts, 1);
  assert.equal(s.calls.at(-1), 'start 7 false');
  const accepted = screen({ explain: true });
  await accepted.render();
  await accepted.routes([routeIn('in_progress')]);
  assert.equal(accepted.calls.at(-1), 'start 7 true');
});

test('a device that cannot track says so only when it matters', async () => {
  const s = screen({ canTrack: false });
  await s.render();
  assert.equal(s.status, 'off');
  await s.routes([routeIn('in_progress')]);
  assert.equal(s.status, 'unsupported');
});

test('signing out clears everything', async () => {
  const s = screen();
  await s.render();
  await s.routes([routeIn('in_progress')]);
  await s.render({ activationCode: null });
  assert.deepEqual([s.calls.at(-1), s.status], ['forget', 'off']);
});
