import { useEffect } from 'react';
import { AppState } from 'react-native';
import '@/services/tracking/locationTask';
import { apiClient } from '@/config/apiClient';
import {
  canTrack, forgetTracking, sendWaitingPositions, shouldExplainPermission, startTracking, stopTracking,
} from '@/services/tracking/locationTracker';
import { PERMISSION_REASON } from '@/services/tracking/driverMessages';
import type { TrackingInstruction } from '@/services/tracking/positionUploader';
import { useAuthStore } from '@/store/auth.store';
import { useRouteStore } from '@/store/route.store';
import { useTrackingStore } from '@/store/tracking.store';
import { Alert } from '@/utils/alert';

const CHECK_EVERY_MS = 60_000;

/** Tells the driver what is shared and when, before the phone's own question. */
function explainPermission(): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      'Share your location on this route?',
      PERMISSION_REASON,
      [
        { text: 'Not now', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Continue', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/** Records the position while a route is in progress. A problem here never stops the driver from working. */
export function useRouteTracking() {
  const activationCode = useAuthStore((state) => state.activationCode);
  const driverId = useAuthStore((state) => state.driverId);
  const isLoading = useAuthStore((state) => state.isLoading);

  useEffect(() => {
    if (isLoading) return;
    const { setStatus } = useTrackingStore.getState();
    if (!activationCode) {
      setStatus('off');
      void forgetTracking().catch((error) => console.warn('Live tracking could not be cleared:', error));
      return;
    }
    let active = true;
    let busy = false;
    let again = false;
    let askedForRoute: number | null = null;

    const follow = async () => {
      const routes = useRouteStore.getState();
      // Not loaded yet, or the last refresh failed: keep recording as it is.
      if (routes.routesOwnerId !== driverId || routes.error) return;
      const routeId = routes.allRoutes.find((route) => route.assignment_status === 'in_progress')?.route_id;
      if (routeId === undefined) {
        await stopTracking();
        setStatus('off');
        return;
      }
      if (AppState.currentState !== 'active') return; // Android starts recording only from the screen.
      const { data } = await apiClient.get<TrackingInstruction>('/driver/tracking');
      if (!active) return;
      if (!data.track || data.route_id !== routeId) {
        // Another route id means this phone's list is older than the server's. The next refresh settles it.
        if (!data.track) {
          await stopTracking();
          setStatus('off');
        }
        return;
      }
      if (!canTrack) {
        setStatus('unsupported');
        return;
      }
      let askPermission = false;
      if (askedForRoute !== routeId && (await shouldExplainPermission())) {
        askedForRoute = routeId; // Once per route, not each time the app is opened.
        askPermission = await explainPermission();
        if (!active) return;
      }
      setStatus(await startTracking({ routeId, instruction: data, askPermission }));
      await sendWaitingPositions();
    };

    /** One at a time; a change meanwhile runs it once more. */
    const run = async () => {
      if (busy) {
        again = true;
        return;
      }
      busy = true;
      try {
        do {
          again = false;
          await follow();
        } while (again && active);
      } catch (error) {
        // Without signal the running recording goes on and the next check tries again.
        const noConnection = !!(error as { isAxiosError?: boolean } | null)?.isAxiosError;
        if (!noConnection && active) setStatus('failed');
        console.warn('Live tracking could not be updated:', noConnection ? 'no answer from the server' : error);
      } finally {
        busy = false;
      }
    };

    const inProgress = (routes: { route_id: number; assignment_status: string }[]) =>
      routes.find((route) => route.assignment_status === 'in_progress')?.route_id;
    const unsubscribe = useRouteStore.subscribe((state, previous) => {
      if (state.routesOwnerId !== previous.routesOwnerId || inProgress(state.allRoutes) !== inProgress(previous.allRoutes)) {
        void run();
      }
    });
    const appState = AppState.addEventListener('change', (state) => { if (state === 'active') void run(); });
    const timer = setInterval(() => { if (AppState.currentState === 'active') void run(); }, CHECK_EVERY_MS);
    void run();

    return () => {
      active = false;
      unsubscribe();
      appState.remove();
      clearInterval(timer);
    };
  }, [activationCode, driverId, isLoading]);
}
