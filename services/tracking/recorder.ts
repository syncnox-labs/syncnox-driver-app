import type { LocationObject } from 'expo-location';
import { PositionFilter, Position } from './positionFilter';
import { addPosition, loadSession, saveSession } from './positionQueue';
import { TrackingInstruction, uploadPositions, UploadResult } from './positionUploader';

const filter = new PositionFilter();
let order: Promise<unknown> = Promise.resolve();

const known = (value: number | null | undefined) =>
  value != null && Number.isFinite(value) && value >= 0 ? value : null;

export function toPosition({ coords, timestamp }: LocationObject): Position {
  return {
    recorded_at: new Date(timestamp).toISOString(),
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracy_meters: known(coords.accuracy),
    speed_mps: known(coords.speed),
    heading_degrees: known(coords.heading),
  };
}

/** Handles new locations one call after another. Returns false when recording should stop. */
export function recordLocations(locations: LocationObject[]): Promise<boolean> {
  const result = order.then(() => record(locations));
  order = result.catch(() => {});
  return result;
}

async function record(locations: LocationObject[]): Promise<boolean> {
  const session = await loadSession();
  if (!session) return false; // Left over from an ended trip.
  for (const location of [...locations].sort((a, b) => a.timestamp - b.timestamp)) {
    for (const position of filter.select(toPosition(location), session)) {
      await addPosition(session.route_id, position);
    }
  }
  return applyResult(await uploadPositions());
}

/** Follows the server's answer. An answer about an earlier route says nothing about the current one. */
export async function applyResult(result: UploadResult): Promise<boolean> {
  if (!result) return true;
  if (result.kind === 'signed_out') {
    await saveSession(null);
    return false;
  }
  const session = await loadSession();
  if (!session || session.route_id !== result.routeId) return session !== null;
  if (!result.instruction.track) {
    await saveSession(null);
    return false;
  }
  const next = { ...session, ...paceOf(result.instruction) };
  if (JSON.stringify(next) !== JSON.stringify(session)) await saveSession(next);
  return true;
}

const DEFAULT_PACE = { interval_seconds: 10, heartbeat_seconds: 60, min_distance_meters: 25 };

export function paceOf(instruction: TrackingInstruction) {
  return {
    interval_seconds: instruction.interval_seconds ?? DEFAULT_PACE.interval_seconds,
    heartbeat_seconds: instruction.heartbeat_seconds ?? DEFAULT_PACE.heartbeat_seconds,
    min_distance_meters: instruction.min_distance_meters ?? DEFAULT_PACE.min_distance_meters,
  };
}

export function forgetLastPosition() {
  filter.reset();
}
