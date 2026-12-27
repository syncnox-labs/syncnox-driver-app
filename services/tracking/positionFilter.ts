/** One recorded position, as the server takes it. */
export interface Position {
  recorded_at: string; // ISO time, UTC
  latitude: number;
  longitude: number;
  accuracy_meters: number | null;
  speed_mps: number | null;
  heading_degrees: number | null;
}

/** How often to record, decided by the server for each company. */
export interface TrackingPace {
  interval_seconds: number;
  heartbeat_seconds: number;
  min_distance_meters: number;
}

export function metersBetween(a: Position, b: Position): number {
  const rad = Math.PI / 180;
  const half =
    Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) *
      Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(half)));
}

/**
 * Decides which positions are worth sending: when the phone moved, otherwise one per heartbeat so a
 * parked driver still shows as live. The position just before a movement is kept too, because it tells
 * when the driver left.
 */
export class PositionFilter {
  private kept: Position | null = null;
  private skipped: Position | null = null;

  select(position: Position, pace: TrackingPace): Position[] {
    const last = this.kept;
    if (last) {
      const seconds = (Date.parse(position.recorded_at) - Date.parse(last.recorded_at)) / 1000;
      if (seconds <= 0) return []; // The phone reported an older position again.
      const moved = metersBetween(last, position) >= pace.min_distance_meters;
      if (!moved && seconds < pace.heartbeat_seconds) {
        this.skipped = position;
        return [];
      }
      if (moved && this.skipped) {
        const before = this.skipped;
        this.kept = position;
        this.skipped = null;
        return [before, position];
      }
    }
    this.kept = position;
    this.skipped = null;
    return [position];
  }

  reset() {
    this.kept = null;
    this.skipped = null;
  }
}
