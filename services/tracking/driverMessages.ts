import type { TrackingMessage, TrackingStatus } from './locationTracker.types';

/** Told before the phone's own question. The browser version is in driverMessages.web.ts. */
export const PERMISSION_REASON =
  'Syncnox records your location while a route is in progress, also when the app is closed or your phone is locked. ' +
  'Your dispatcher uses it to see where you are, to note arrivals and to expect delays. ' +
  'It stops when you finish the route.\n\nYou can work your route without it.';

export const MESSAGES: Partial<Record<TrackingStatus, TrackingMessage>> = {
  permission_needed: {
    text: 'Your dispatcher cannot see where you are. Allow location for Syncnox while using the app.',
    action: { label: 'Open settings', run: 'settings' },
  },
  approximate: {
    text: 'Only your approximate location is shared, so arrivals are not noted. Turn on “Use precise location”.',
    action: { label: 'Open settings', run: 'settings' },
  },
  location_off: {
    text: 'Location is switched off on this phone, so your dispatcher cannot see where you are.',
    action: { label: 'Turn on', run: 'turn_on' },
  },
  unsupported: { text: 'This app does not share your location yet. If your dispatcher needs it, use Syncnox in your browser.' },
  failed: { text: 'Your location is not being shared. Close the app and open it again.' },
};
