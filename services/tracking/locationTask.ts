import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { recordLocations } from './recorder';

export const LOCATION_TASK = 'syncnox-route-location';

// Defined when the app loads, because Android can start the app in the background only to run this.
TaskManager.defineTask<{ locations?: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  try {
    if (!(await recordLocations(data.locations))) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  } catch (reason) {
    console.warn('A position could not be recorded:', reason);
  }
});
