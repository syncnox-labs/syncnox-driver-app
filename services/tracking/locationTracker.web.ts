import type { StartOptions, TrackingStatus } from './locationTracker.types';
import { loadSession, removeEverything, saveSession } from './positionQueue';
import { uploadPositions } from './positionUploader';
import { applyResult, forgetLastPosition, paceOf, recordLocations } from './recorder';

/**
 * The browser version, for example for drivers with an iPhone. A browser gives a page its location only while
 * the page is on screen, so the screen is kept on, and recording starts again when the driver comes back.
 */
const AGREED = 'syncnox-tracking-agreed';
const FIRST_FIX_MS = 20_000;
const STALE_MS = 30_000; // an open page usually gets a location every second
const APPROXIMATE_METERS = 1000; // without "Precise Location" an iPhone reports several kilometers

// Pages are also rendered on the build server, which has no location.
export const canTrack = typeof navigator !== 'undefined' && 'geolocation' in navigator;

let turn = 0; // changes when recording is stopped, so a start that is still waiting gives up
let watchId: number | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let opening: { result: Promise<TrackingStatus>; finish: (status: TrackingStatus) => void } | null = null;
let screenLock: WakeLockSentinel | null = null;
let options: StartOptions | null = null;
let refused = false; // on this visit; then only the driver's own tap asks again
let allowed = false; // Safari can keep answering "prompt" after the driver allowed it
let lastFixAt = 0;
let lastRecordedAt = 0;
let lastAccuracy = 0;

/** Whether the driver agreed to share on this device. The browser may still ask on every visit. */
function agreed(value?: boolean): boolean {
  try {
    if (value === true) localStorage.setItem(AGREED, '1');
    if (value === false) localStorage.removeItem(AGREED);
    return localStorage.getItem(AGREED) === '1';
  } catch {
    return value === true;
  }
}

async function permission(): Promise<PermissionState> {
  if (allowed) return 'granted';
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state;
  } catch {
    return 'prompt'; // The browser cannot tell.
  }
}

/** Whether to explain first why the position is needed. Once per device: after that only the browser asks. */
export async function shouldExplainPermission(): Promise<boolean> {
  return !agreed() && (await permission()) === 'prompt';
}

/** Start recording, or repair it: browsers often end it without a word after the page was hidden. */
export async function startTracking(next: StartOptions): Promise<TrackingStatus> {
  const mine = turn;
  options = next;
  if (next.askPermission) {
    refused = false;
    agreed(true);
  }
  const mayAsk = next.askPermission || (agreed() && !refused) || (await permission()) === 'granted';
  const session = await loadSession();
  if (mine !== turn) return 'off';
  if (!mayAsk) {
    stopRecording();
    return 'permission_needed';
  }
  if (session?.route_id !== next.routeId) {
    forgetLastPosition();
    lastRecordedAt = 0;
  }
  await saveSession({ route_id: next.routeId, ...paceOf(next.instruction) });
  if (mine !== turn) return 'off';
  if (watchId === null || Date.now() - lastFixAt > STALE_MS) {
    const status = await watch();
    if (status !== 'tracking') return status;
  }
  const staysOn = await keepScreenOn();
  if (watchId === null) return 'off'; // The route ended meanwhile.
  if (lastAccuracy > APPROXIMATE_METERS) return 'approximate';
  return staysOn ? 'tracking' : 'screen_may_lock';
}

/** Starts listening and answers once it is known whether locations come. */
function watch(): Promise<TrackingStatus> {
  if (opening) return opening.result;
  let finish!: (status: TrackingStatus) => void;
  const result = new Promise<TrackingStatus>((resolve) => { finish = resolve; });
  opening = { result, finish };
  const giveUp = setTimeout(() => finish('location_off'), FIRST_FIX_MS + 5000); // Some browsers never answer.
  void result.then(() => {
    clearTimeout(giveUp);
    opening = null;
  });
  listen();
  if (timer) clearInterval(timer);
  const pace = paceOf(options!.instruction);
  timer = setInterval(() => {
    // A phone that stands still may report nothing, but the dispatcher should see that it is still there.
    if (isVisible() && Date.now() - lastFixAt >= pace.heartbeat_seconds * 1000) listen();
  }, pace.interval_seconds * 1000);
  document.addEventListener('visibilitychange', onVisible); // Adding it again changes nothing.
  return result;
}

/** Asks the browser for locations from the beginning; it answers with one at once if it can. */
function listen() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = navigator.geolocation.watchPosition(
    (position) => {
      allowed = true;
      lastFixAt = Date.now();
      lastAccuracy = position.coords.accuracy;
      record(position);
      opening?.finish('tracking');
    },
    (error) => {
      if (error.code === error.PERMISSION_DENIED) {
        allowed = false;
        refused = true;
        stopRecording('permission_needed');
      } else {
        opening?.finish('location_off'); // It keeps trying.
      }
    },
    { enableHighAccuracy: true, maximumAge: 0, timeout: FIRST_FIX_MS },
  );
}

function record(position: GeolocationPosition) {
  const { interval_seconds } = paceOf(options!.instruction);
  if (position.timestamp - lastRecordedAt < interval_seconds * 1000) return;
  lastRecordedAt = position.timestamp;
  void recordLocations([{ timestamp: position.timestamp, coords: position.coords }])
    .then((goOn) => { if (!goOn) stopRecording(); })
    .catch((reason) => console.warn('A position could not be recorded:', reason));
}

const isVisible = () => document.visibilityState === 'visible';

/** Back on screen. Works without signal too, when the app cannot ask the server first. */
function onVisible() {
  if (!isVisible() || watchId === null) return;
  listen();
  void keepScreenOn();
}

/** A locked phone shares nothing, and phones lock themselves within a minute or so. Returns whether it worked. */
async function keepScreenOn(): Promise<boolean> {
  if (screenLock) return true;
  if (!('wakeLock' in navigator) || !isVisible()) return false;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (watchId === null || screenLock) {
      await lock.release();
      return screenLock !== null;
    }
    screenLock = lock;
    lock.addEventListener('release', () => { if (screenLock === lock) screenLock = null; });
    return true;
  } catch {
    return false; // Refused, for example while saving battery.
  }
}

function stopRecording(status: TrackingStatus = 'off') {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  if (timer) clearInterval(timer);
  watchId = timer = null;
  if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible);
  const lock = screenLock;
  screenLock = null;
  void lock?.release().catch(() => {});
  opening?.finish(status);
}

/** The trip is over. Positions still waiting are sent now or, without signal, when the page is opened next. */
export async function stopTracking(): Promise<void> {
  turn++;
  stopRecording();
  await saveSession(null);
  forgetLastPosition();
  await uploadPositions({ evenIfPaused: true });
}

/** Signed out: nothing of this driver may be sent under the next driver's key. */
export async function forgetTracking(): Promise<void> {
  turn++;
  stopRecording();
  options = null;
  agreed(false);
  await removeEverything();
  forgetLastPosition();
}

/** Send what is waiting, for example after the signal came back. Returns whether recording goes on. */
export async function sendWaitingPositions(): Promise<boolean> {
  return applyResult(await uploadPositions({ evenIfPaused: true }));
}

/** The driver wants to try again; the browser asks if it still can. Returns whether locations come now. */
export async function switchLocationOn(): Promise<boolean> {
  if (!options) return false;
  const status = await startTracking({ ...options, askPermission: true });
  return status === 'tracking' || status === 'approximate' || status === 'screen_may_lock';
}
