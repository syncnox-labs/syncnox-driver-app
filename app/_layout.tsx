import "../global.css";
import { Stack } from "expo-router";
import { useEffect } from "react";
import { useAuthStore } from "@/store/auth.store";
import { useRouteReminders } from "@/hooks/useRouteReminders";
import { View, StatusBar, LogBox } from "react-native";

/** True in a browser. Checked without Platform so the layout also loads in the test harness. */
const IS_WEB = typeof document !== "undefined";
import AlertHost from "@/components/ui/AlertHost";

import { ActivityIndicator, PaperProvider, MD3DarkTheme } from "react-native-paper";

LogBox.ignoreAllLogs();

export const unstable_settings = { initialRouteName: 'index' };

// Syncnox brand theme for React Native Paper
const syncnoxTheme = {
  ...MD3DarkTheme,
  colors: {
    ...MD3DarkTheme.colors,
    primary: "#5EC299",
    secondary: "#131A16",
    background: "#0A0E0C",
    surface: "#131A16",
    onPrimary: "#04120B",
    onBackground: "#F2F5F3",
    onSurface: "#F2F5F3",
    error: "#F2726E",
  },
};

/**
 * Root layout — imports global.css (NativeWind), wraps with PaperProvider,
 * restores the saved session before mounting mutually exclusive guest / signed-in routes.
 */
export default function RootLayout() {
  useRouteReminders();
  const { activationCode, isLoading, checkStoredCode } = useAuthStore();

  useEffect(() => {
    checkStoredCode();
  }, [checkStoredCode]);

  if (isLoading) {
    return (
      <PaperProvider theme={syncnoxTheme}>
        <View className="flex-1 bg-bg-deep items-center justify-center">
          <ActivityIndicator color="#5EC299" size="large" />
        </View>
      </PaperProvider>
    );
  }

  return (
    <PaperProvider theme={syncnoxTheme}>
      <AlertHost />
      <StatusBar barStyle="light-content" />
      {/* In a browser the app is a phone-width column, centered, instead of stretching across a laptop. */}
      <View style={{ flex: 1, backgroundColor: "#050706", alignItems: "center" }}>
      <View style={{ flex: 1, width: "100%", maxWidth: IS_WEB ? 480 : undefined, backgroundColor: "#0A0E0C" }}>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "slide_from_right",
          contentStyle: { backgroundColor: "#0A0E0C" },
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
