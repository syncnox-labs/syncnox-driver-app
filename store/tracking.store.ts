import { create } from 'zustand';
import type { TrackingStatus } from '@/services/tracking/locationTracker.types';

interface TrackingState {
  status: TrackingStatus;
  setStatus: (status: TrackingStatus) => void;
}

/** What the driver is told about live tracking. Recording itself does not depend on it. */
export const useTrackingStore = create<TrackingState>((set) => ({
  status: 'off',
  setStatus: (status) => set({ status }),
}));
