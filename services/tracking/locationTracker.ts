import { Platform } from 'react-native';
import { isRunningInExpoGo } from 'expo';
import * as Location from 'expo-location';
import { LOCATION_TASK } from './locationTask';
import type { StartOptions, TrackingStatus } from './locationTracker.types';
import { loadSession, removeEverything, saveSession } from './positionQueue';
import { uploadPositions } from './positionUploader';
import { applyResult, forgetLastPosition, paceOf } from './recorder';

/**
 * The only file that knows which library records the position. To change the library, keep these functions.
 * iPhones need their own review and permission texts, so the first release tracks on Android only.
 * Expo Go cannot record in the background on Android, so trying this out needs a development build.
 */
export const canTrack = Platform.OS === 'android' && !isRunningInExpoGo();

/** Whether the driver can still be asked, so the app can explain first why it needs the position. */
export async function shouldExplainPermission(): Promise<boolean> {
  const permission = await Location.getForegroundPermissionsAsync();
  return !permission.granted && permission.canAskAgain;
}

/**
 * Start recording, or continue after the app was closed. Call only while the app is on screen: Android
 * refuses otherwise. Starting again is harmless and repairs a recording that the phone had stopped.
 */
export async function startTracking({ routeId, instruction, askPermission }: StartOptions): Promise<TrackingStatus> {
  let permission = await Location.getForegroundPermissionsAsync();
  if (!permission.granted && askPermission && permission.canAskAgain) {
    permission = await Location.requestForegroundPermissionsAsync();
  }
  if (!permission.granted) {
    await stopRecording();
    return 'permission_needed';
  }
  const pace = paceOf(instruction);
  if ((await loadSession())?.route_id !== routeId) forgetLastPosition();
  await saveSession({ route_id: routeId, ...pace });
  await Location.startLocationUpdatesAsync(LOCATION_TASK, {
    accuracy: Location.Accuracy.High,
    timeInterval: pace.interval_seconds * 1000,
    distanceInterval: 0, // A distance would silence a parked phone. positionFilter.ts thins out instead.
    foregroundService: {
      notificationTitle: 'Route in progress',
      notificationBody: 'Your position is shared with your dispatcher until you finish this route.',
      notificationColor: '#30D158',
      killServiceOnDestroy: false,
    },
  });
  if (!(await Location.hasServicesEnabledAsync())) return 'location_off';
  return permission.android?.accuracy === 'coarse' ? 'approximate' : 'tracking';
}

async function stopRecording() {
  if (!canTrack) return; // Nothing was started, and Expo Go fails when asked.
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  }
}

/** The trip is over. Positions still waiting are sent now or, without signal, when the app is opened next. */
export async function stopTracking(): Promise<void> {
  await stopRecording();
  await saveSession(null);
  forgetLastPosition();
  await uploadPositions({ evenIfPaused: true });
}

/** Signed out: nothing of this driver may be sent under the next driver's key. */
export async function forgetTracking(): Promise<void> {
  await stopRecording();
  await removeEverything();
  forgetLastPosition();
}

/** Send what is waiting, for example after the signal came back. Returns whether recording goes on. */
export async function sendWaitingPositions(): Promise<boolean> {
  return applyResult(await uploadPositions({ evenIfPaused: true }));
}

/** Asks Android to switch location on. Returns whether it is on now. */
export async function switchLocationOn(): Promise<boolean> {
  try {
    await Location.enableNetworkProviderAsync();
  } catch {
    // The driver declined.
  }
  return Location.hasServicesEnabledAsync();
}
