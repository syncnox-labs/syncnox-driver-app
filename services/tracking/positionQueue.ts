import * as SQLite from 'expo-sqlite';
import type { Position, TrackingPace } from './positionFilter';

/** What is being tracked. Saved, because Android can restart the app in the background with an empty memory. */
export interface TrackingSession extends TrackingPace {
  route_id: number;
}

const MAX_ROWS = 20000; // more than a day of driving without any signal
const MAX_AGE_MS = 24 * 3600 * 1000; // the server refuses older positions

let opened: Promise<SQLite.SQLiteDatabase> | null = null;

function database() {
  opened ??= (async () => {
    const db = await SQLite.openDatabaseAsync('tracking.db');
    await db.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS position (
        id INTEGER PRIMARY KEY AUTOINCREMENT, route_id INTEGER NOT NULL, recorded_at TEXT NOT NULL,
        latitude REAL NOT NULL, longitude REAL NOT NULL, accuracy_meters REAL, speed_mps REAL, heading_degrees REAL);
      CREATE TABLE IF NOT EXISTS session (id INTEGER PRIMARY KEY CHECK (id = 1), value TEXT NOT NULL);
    `);
    return db;
  })();
  // A failed open is tried again next time instead of being remembered.
  opened.catch(() => { opened = null; });
  return opened;
}

export async function loadSession(): Promise<TrackingSession | null> {
  const row = await (await database()).getFirstAsync<{ value: string }>('SELECT value FROM session WHERE id = 1');
  return row ? JSON.parse(row.value) : null;
}

export async function saveSession(session: TrackingSession | null): Promise<void> {
  const db = await database();
  if (session) await db.runAsync('INSERT OR REPLACE INTO session (id, value) VALUES (1, ?)', JSON.stringify(session));
  else await db.runAsync('DELETE FROM session');
}

export async function addPosition(routeId: number, position: Position): Promise<void> {
  await (await database()).runAsync(
    `INSERT INTO position (route_id, recorded_at, latitude, longitude, accuracy_meters, speed_mps, heading_degrees)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    routeId, position.recorded_at, position.latitude, position.longitude, position.accuracy_meters,
    position.speed_mps, position.heading_degrees);
}

/** The oldest waiting positions, all of one route. */
export async function nextBatch(limit: number): Promise<{ routeId: number; ids: number[]; positions: Position[] } | null> {
  const rows = await (await database()).getAllAsync<Position & { id: number; route_id: number }>(
    `SELECT * FROM position WHERE route_id = (SELECT route_id FROM position ORDER BY id LIMIT 1) ORDER BY id LIMIT ?`, limit);
  if (rows.length === 0) return null;
  return {
    routeId: rows[0].route_id,
    ids: rows.map((row) => row.id),
    positions: rows.map(({ id: _id, route_id: _route, ...position }) => position),
  };
}

export async function removePositions(routeId: number, ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  await (await database()).runAsync(
    'DELETE FROM position WHERE route_id = ? AND id BETWEEN ? AND ?', routeId, ids[0], ids[ids.length - 1]);
}

/** Keeps a phone that is offline for days from filling up. */
export async function removeOutdated(now: number): Promise<void> {
  const db = await database();
  await db.runAsync('DELETE FROM position WHERE recorded_at < ?', new Date(now - MAX_AGE_MS).toISOString());
  await db.runAsync('DELETE FROM position WHERE id <= (SELECT MAX(id) FROM position) - ?', MAX_ROWS);
}

export async function removeEverything(): Promise<void> {
  const db = await database();
  await db.execAsync('DELETE FROM position; DELETE FROM session;');
}
