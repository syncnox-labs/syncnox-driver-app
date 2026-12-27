import type { TrackingMessage, TrackingStatus } from './locationTracker.types';

/** Told before the browser's own question. */
export const PERMISSION_REASON =
  'Syncnox records your location while a route is in progress and this page is open on your screen. ' +
  'Your dispatcher uses it to see where you are, to note arrivals and to expect delays. ' +
  'It stops when you finish the route.\n\nYour browser asks next. You can work your route without it.';

export const MESSAGES: Partial<Record<TrackingStatus, TrackingMessage>> = {
  tracking: {
    text: 'Your dispatcher can see where you are while this page is open. Your screen stays on. ' +
      'Sharing pauses when you lock the phone or use another app, so come back here after checking directions.',
  },
  screen_may_lock: {
    text: 'Your dispatcher can see where you are while this page is open and your screen is on. ' +
      'Your phone may turn the screen off by itself. To prevent that, switch off Low Power Mode and set Auto-Lock to Never during your route.',
  },
  permission_needed: {
    text: 'Your dispatcher cannot see where you are. Allow location for this website, then try again. ' +
      'On an iPhone, also check Settings > Privacy & Security > Location Services > Safari Websites.',
    action: { label: 'Try again', run: 'turn_on' },
  },
  approximate: {
    text: 'Only your approximate location is shared, so arrivals are not noted. ' +
      'On an iPhone, turn on Settings > Privacy & Security > Location Services > Safari Websites > Precise Location.',
  },
  location_off: {
    text: 'Your browser cannot find your location right now, so your dispatcher cannot see where you are. ' +
      'Check that location is switched on for this device.',
    action: { label: 'Try again', run: 'turn_on' },
  },
  unsupported: { text: 'This browser cannot share your location. Open this page in Safari or Chrome if your dispatcher needs it.' },
  failed: { text: 'Your location is not being shared. Reload this page.' },
};
