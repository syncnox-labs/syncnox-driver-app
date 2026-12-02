import { useColorScheme } from 'react-native';
import { usePreferencesStore } from '@/store/preferences.store';
import { Scheme, setScheme } from '@/constants/theme';

/**
 * Decides light or dark and switches the palette before the screen draws.
 * Automatic follows the phone; the driver can pin Light or Dark in Settings.
 * Every screen calls this once, so it redraws the moment the look changes.
 */
export function useScheme(): Scheme {
  const appearance = usePreferencesStore((s) => s.appearance);
  const system = useColorScheme();
  const scheme: Scheme = appearance === 'auto' ? (system === 'light' ? 'light' : 'dark') : appearance;
  setScheme(scheme);
  return scheme;
}
