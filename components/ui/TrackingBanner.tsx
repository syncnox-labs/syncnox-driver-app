'use no memo';
// ^ Colors here come from the live palette (C), which the React Compiler cannot see.
//   Without this line the banner would keep its old colors after a light or dark change.
import { Linking, Text, TouchableOpacity, View } from 'react-native';
import { C, TYPE } from '@/constants/theme';
import { MESSAGES } from '@/services/tracking/driverMessages';
import { switchLocationOn } from '@/services/tracking/locationTracker';
import { useTrackingStore } from '@/store/tracking.store';

const ACTIONS = {
  settings: () => { void Linking.openSettings(); },
  turn_on: () => {
    void switchLocationOn()
      .then((on) => { if (on) useTrackingStore.getState().setStatus('tracking'); })
      .catch(() => {});
  },
};

/** What the driver should know about sharing the location during a route. The route itself always works. */
export default function TrackingBanner() {
  const status = useTrackingStore((state) => state.status);
  const message = MESSAGES[status];
  if (!message) return null;
  const isSharing = status === 'tracking';
  return (
    <View
      accessibilityRole={isSharing ? 'text' : 'alert'}
      style={{ backgroundColor: isSharing ? C.greenTint : C.amberTint, borderRadius: 14, padding: 16, marginBottom: 12, gap: 8 }}
    >
      <Text style={{ ...TYPE.callout, color: C.text }}>{message.text}</Text>
      {message.action && (
        <TouchableOpacity onPress={ACTIONS[message.action.run]} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ ...TYPE.action, color: C.text }}>{message.action.label}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
