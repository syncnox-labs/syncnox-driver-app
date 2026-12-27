import type { TrackingInstruction } from './positionUploader';

/** Why the phone does or does not send its position. */
export type TrackingStatus =
  | 'off' // no route in progress, or the company does not use live tracking
  | 'tracking'
  | 'screen_may_lock' // tracking in a browser that does not keep the screen on
  | 'approximate' // tracking, but the driver allowed only an approximate position
  | 'permission_needed'
  | 'location_off' // the phone's location switch is off, or a browser gets no location
  | 'unsupported' // this device cannot track: for now the iPhone app, and browsers without location
  | 'failed';

/** What the driver reads for a status, and what the button below it does. */
export type TrackingMessage = { text: string; action?: { label: string; run: 'settings' | 'turn_on' } };

export type StartOptions = { routeId: number; instruction: TrackingInstruction; askPermission: boolean };
