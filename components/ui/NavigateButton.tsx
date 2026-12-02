'use no memo';
// ^ Colors here come from the live palette (C), which the React Compiler cannot see.
//   Without this line the screen would keep its old colors after a light or dark change.
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, TouchableOpacity, type StyleProp, type ViewStyle } from 'react-native';
import { C } from '@/constants/theme';

export function NavigationIcon({ color, size = 14 }: { color?: string; size?: number }) {
  return <Ionicons name="navigate" size={size} color={color ?? C.text} accessible={false} />;
}

interface Props {
  onPress: () => void;
  label?: string;
  style?: StyleProp<ViewStyle>;
  /** primary: the one main action on the screen (white on dark, black on light). secondary: a quiet gray button. */
  variant?: 'primary' | 'secondary';
}

/** Every "take me there" action shares this button and arrow. */
export default function NavigateButton({ onPress, label = 'Navigate', style, variant = 'secondary' }: Props) {
  const primary = variant === 'primary';
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel={label}
      style={[styles.button, { backgroundColor: primary ? C.text : C.fill }, style]}>
      <NavigationIcon color={primary ? C.onPrimary : C.text} size={15} />
      <Text style={[styles.label, { color: primary ? C.onPrimary : C.text }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  label: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.41, flexShrink: 1, textAlign: 'center' },
});
