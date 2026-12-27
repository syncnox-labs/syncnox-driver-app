import type { Position, TrackingPace } from './positionFilter';

// The browser version of positionQueue.ts, with the same functions. It keeps the positions in the browser's
// storage, so closing or reloading the page without signal loses nothing.

export interface TrackingSession extends TrackingPace {
  route_id: number;
}

interface Row extends Position {
  id: number;
  route_id: number;
}

const SESSION = 'syncnox-tracking-session';
const POSITIONS = 'syncnox-tracking-positions';
const MAX_ROWS = 5000; // about 14 hours without signal; browsers give a page about 5 MB
const MAX_AGE_MS = 24 * 3600 * 1000; // the server refuses older positions

// Used for what the browser refuses to store, for example when its storage is full.
const memory = new Map<string, string>();

function read<T>(key: string, missing: T): T {
  try {
    const value = memory.get(key) ?? localStorage.getItem(key);
    return value ? JSON.parse(value) : missing;
  } catch {
    return missing;
  }
}

function write(key: string, value: unknown) {
  const text = JSON.stringify(value);
  try {
    localStorage.setItem(key, text);
    memory.delete(key);
  } catch {
    memory.set(key, text);
  }
}

const rows = () => read<Row[]>(POSITIONS, []);

export async function loadSession(): Promise<TrackingSession | null> {
  return read<TrackingSession | null>(SESSION, null);
}

export async function saveSession(session: TrackingSession | null): Promise<void> {
  write(SESSION, session);
}

export async function addPosition(routeId: number, position: Position): Promise<void> {
  const waiting = rows();
  waiting.push({ ...position, id: Math.max(Date.now(), (waiting.at(-1)?.id ?? 0) + 1), route_id: routeId });
  write(POSITIONS, waiting.slice(-MAX_ROWS));
}

/** The oldest waiting positions, all of one route. */
export async function nextBatch(limit: number): Promise<{ routeId: number; ids: number[]; positions: Position[] } | null> {
  const waiting = rows();
  if (waiting.length === 0) return null;
  const routeId = waiting[0].route_id;
  const batch = waiting.filter((row) => row.route_id === routeId).slice(0, limit);
  return {
    routeId,
    ids: batch.map((row) => row.id),
    positions: batch.map(({ id: _id, route_id: _route, ...position }) => position),
  };
}

export async function removePositions(routeId: number, ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  const last = ids[ids.length - 1];
  write(POSITIONS, rows().filter((row) => row.route_id !== routeId || row.id < ids[0] || row.id > last));
}

export async function removeOutdated(now: number): Promise<void> {
  const waiting = rows();
  const recent = waiting.filter((row) => Date.parse(row.recorded_at) >= now - MAX_AGE_MS);
  if (recent.length < waiting.length) write(POSITIONS, recent);
}

export async function removeEverything(): Promise<void> {
  write(POSITIONS, []);
  write(SESSION, null);
}
