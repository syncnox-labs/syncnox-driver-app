import { Button as PaperButton } from 'react-native-paper';
import { ViewStyle } from 'react-native';

interface PrimaryButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'filled' | 'outline';
  style?: ViewStyle;
}

/**
 * Syncnox CTA button — wraps React Native Paper's Button.
 * 'filled'  → contained mode (solid green bg)
 * 'outline' → outlined mode (green border, transparent bg)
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
}: PrimaryButtonProps) {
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
          borderColor: 'rgba(84,84,88,0.65)',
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
        color: variant === 'filled' ? '#000000' : '#FFFFFF',
      }}
      // The main action is white, so it is never read as a status color.
      buttonColor={variant === 'filled' ? '#FFFFFF' : 'transparent'}
      rippleColor="rgba(0,0,0,0.12)"
    >
      {label}
    </PaperButton>
  );
}
