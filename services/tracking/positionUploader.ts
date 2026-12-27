import { apiClient } from '@/config/apiClient';
import { nextBatch, removeOutdated, removePositions } from './positionQueue';
import type { TrackingPace } from './positionFilter';

/** The server's answer: whether this phone should keep recording, and how often. */
export interface TrackingInstruction extends Partial<TrackingPace> {
  track: boolean;
  reason?: string | null;
  route_id?: number | null;
}

export type UploadResult =
  | { kind: 'sent'; routeId: number; instruction: TrackingInstruction }
  | { kind: 'signed_out' }
  | null; // nothing to send, or try again later

const BATCH = 200;
const MAX_BATCHES = 10;
const FIRST_PAUSE_MS = 10_000;
const LONGEST_PAUSE_MS = 5 * 60_000;

let running: Promise<UploadResult> | null = null;
let failures = 0;
let pausedUntil = 0;

/** Sends what is waiting. Never throws: what was not sent stays queued and goes out with a later position. */
export function uploadPositions({ evenIfPaused = false } = {}): Promise<UploadResult> {
  if (running) return running;
  if (!evenIfPaused && Date.now() < pausedUntil) return Promise.resolve(null);
  running = upload().catch(() => null).finally(() => { running = null; });
  return running;
}

async function upload(): Promise<UploadResult> {
  let result: UploadResult = null;
  await removeOutdated(Date.now());
  for (let round = 0; round < MAX_BATCHES; round++) {
    const batch = await nextBatch(BATCH);
    if (!batch) break;
    try {
      const { data } = await apiClient.post<TrackingInstruction>('/driver/positions', {
        route_id: batch.routeId, positions: batch.positions,
      });
      await removePositions(batch.routeId, batch.ids);
      failures = 0;
      pausedUntil = 0;
      result = { kind: 'sent', routeId: batch.routeId, instruction: data };
    } catch (error) {
      const response = (error as { response?: { status: number; data?: { detail?: unknown } } }).response;
      const status = response?.status;
      if (status === 401 || (status === 404 && /activation code/i.test(String(response?.data?.detail ?? '')))) {
        return { kind: 'signed_out' };
      }
      if (status === 400 || status === 413 || status === 422) {
        // These positions can never be accepted. Keeping them would block everything after them.
        await removePositions(batch.routeId, batch.ids);
        continue;
      }
      pausedUntil = Date.now() + Math.min(LONGEST_PAUSE_MS, FIRST_PAUSE_MS * 2 ** failures);
      failures += 1;
      break;
    }
  }
  return result;
}
