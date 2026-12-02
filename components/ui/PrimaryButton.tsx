'use no memo';
// ^ Colors here come from the live palette (C), which the React Compiler cannot see.
//   Without this line the screen would keep its old colors after a light or dark change.
import { C } from '@/constants/theme';
import { Button as PaperButton } from 'react-native-paper';
import { ViewStyle } from 'react-native';

interface PrimaryButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'filled' | 'outline';
  style?: ViewStyle;
  /** onPhoto: always a white button with black text, for screens that are dark in both looks. */
  tone?: 'auto' | 'onPhoto';
}

/**
 * Syncnox CTA button — wraps React Native Paper's Button.
 * 'filled'  → solid neutral button
 * 'outline' → hairline border, transparent
 *
 * Paper handles accessibility, ripple, loading, and disabled states.
 */
export default function PrimaryButton({
  label,
  onPress,
  disabled = false,
  loading = false,
  variant = 'filled',
  style,
  tone = 'auto',
}: PrimaryButtonProps) {
  const fill = tone === 'onPhoto' ? '#FFFFFF' : C.text;
  const ink = tone === 'onPhoto' ? '#000000' : C.onPrimary;
  return (
    <PaperButton
      mode={variant === 'filled' ? 'contained' : 'outlined'}
      onPress={onPress}
      disabled={disabled || loading}
      loading={loading}
      style={[
        {
          borderRadius: 14,
          height: 50,
          justifyContent: 'center',
        },
        variant === 'outline' && {
          borderColor: C.sep,
          borderWidth: 0.5,
        },
        style,
      ]}
      contentStyle={{ height: 50 }}
      labelStyle={{
        fontSize: 17,
        lineHeight: 22,
        fontWeight: '600',
        letterSpacing: -0.41,
        color: variant === 'filled' ? ink : fill,
      }}
      // The main action is the strongest neutral, so it is never read as a status color.
      buttonColor={variant === 'filled' ? fill : 'transparent'}
      rippleColor="rgba(0,0,0,0.12)"
    >
      {label}
    </PaperButton>
  );
}
