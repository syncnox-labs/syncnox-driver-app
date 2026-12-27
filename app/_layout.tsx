'use no memo';
// ^ Colors here come from the live palette (C), which the React Compiler cannot see.
//   Without this line the screen would keep its old colors after a light or dark change.
import "../global.css";
import { Stack } from "expo-router";
import { useEffect } from "react";
import { useAuthStore } from "@/store/auth.store";
import { useRouteReminders } from "@/hooks/useRouteReminders";
import { useRouteTracking } from "@/hooks/useRouteTracking";
import { View, StatusBar, LogBox } from "react-native";

/** True in a browser. Checked without Platform so the layout also loads in the test harness. */
const IS_WEB = typeof document !== "undefined";
import AlertHost from "@/components/ui/AlertHost";

import { ActivityIndicator, PaperProvider, MD3DarkTheme, MD3LightTheme } from "react-native-paper";
import { C } from "@/constants/theme";
import { useScheme } from "@/hooks/useScheme";

LogBox.ignoreAllLogs();

export const unstable_settings = { initialRouteName: 'index' };

// React Native Paper theme, built from the same palette as every screen.
function paperTheme(scheme: "light" | "dark") {
  const base = scheme === "dark" ? MD3DarkTheme : MD3LightTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: C.text,
      secondary: C.card,
      background: C.bg,
      surface: C.card,
      onPrimary: C.onPrimary,
      onBackground: C.text,
      onSurface: C.text,
      error: C.red,
    },
  };
}

/**
 * Root layout — imports global.css (NativeWind), wraps with PaperProvider,
 * restores the saved session before mounting mutually exclusive guest / signed-in routes.
 */
export default function RootLayout() {
  useRouteReminders();
  useRouteTracking();
  const scheme = useScheme();
  const syncnoxTheme = paperTheme(scheme);

  // The browser's own dialogs and page background follow the look too.
  useEffect(() => {
    if (IS_WEB) {
      document.documentElement.dataset.theme = scheme;
      document.body.style.backgroundColor = C.bg;
    }
  }, [scheme]);
  const { activationCode, isLoading, checkStoredCode } = useAuthStore();

  useEffect(() => {
    checkStoredCode();
  }, [checkStoredCode]);

  if (isLoading) {
    return (
      <PaperProvider theme={syncnoxTheme}>
        <View className="flex-1 items-center justify-center" style={{ backgroundColor: C.bg }}>
          <ActivityIndicator color={C.label} size="large" />
        </View>
      </PaperProvider>
    );
  }

  return (
    <PaperProvider theme={syncnoxTheme}>
      <AlertHost />
      <StatusBar barStyle={C.statusBar} />
      {/* In a browser the app is a phone-width column, centered, instead of stretching across a laptop. */}
      <View style={{ flex: 1, backgroundColor: C.bg, alignItems: "center" }}>
      <View style={{ flex: 1, width: "100%", maxWidth: IS_WEB ? 480 : undefined, backgroundColor: C.bg }}>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "slide_from_right",
          contentStyle: { backgroundColor: C.bg },
        }}
      >
        <Stack.Screen name="index" options={{ animation: "fade" }} />
        <Stack.Protected guard={!activationCode}>
          <Stack.Screen name="welcome" options={{ animation: "fade" }} />
          <Stack.Screen name="login" options={{ animation: "slide_from_right" }} />
        </Stack.Protected>
        <Stack.Protected guard={!!activationCode}>
          <Stack.Screen name="(home)" options={{ animation: "fade" }} />
        </Stack.Protected>
      </Stack>
      </View>
      </View>
    </PaperProvider>
  );
}
