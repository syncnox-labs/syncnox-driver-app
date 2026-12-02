'use no memo';
// ^ Colors here come from the live palette (C), which the React Compiler cannot see.
//   Without this line the screen would keep its old colors after a light or dark change.
import { useScheme } from '@/hooks/useScheme';
import { C } from '@/constants/theme';
import { Alert } from '@/utils/alert';
import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Switch,
  ScrollView,
  StatusBar,
  Platform,
  Linking,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import GradientBackground from "@/components/ui/GradientBackground";
import { useAuthStore } from "@/store/auth.store";
import { useRouteStore } from "@/store/route.store";
import { appearanceLabels, navigationLabels, usePreferencesStore } from "@/store/preferences.store";

// ------------------------------------------------------------------ //
// Grouped list, drawn the way iOS Settings draws one
// ------------------------------------------------------------------ //


function Group({ title, footer, children }: { title?: string; footer?: string; children: React.ReactNode }) {
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={{ marginHorizontal: 20, marginTop: title ? 28 : 20 }}>
      {!!title && (
        <Text style={{ color: C.label, fontSize: 13, lineHeight: 18, paddingHorizontal: 16, marginBottom: 7 }}>
          {title.toUpperCase()}
        </Text>
      )}
      <View style={{ backgroundColor: C.card, borderRadius: 16, overflow: "hidden" }}>
        {rows.map((row, i) => (
          <View key={i}>
            {row}
            {i < rows.length - 1 && <View style={{ height: 0.5, backgroundColor: C.sep, marginLeft: 16 }} />}
          </View>
        ))}
      </View>
      {!!footer && (
        <Text style={{ color: C.label, fontSize: 13, lineHeight: 18, paddingHorizontal: 16, marginTop: 7 }}>{footer}</Text>
      )}
    </View>
  );
}

interface SettingRowProps {
  label: string;
  value?: string;
  onPress?: () => void;
  isDestructive?: boolean;
}

function SettingRow({ label, value, onPress, isDestructive = false }: SettingRowProps) {
  const content = (
    <View style={{ minHeight: 48, paddingHorizontal: 16, paddingVertical: 11, flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Text
        style={{
          flex: isDestructive ? 1 : undefined,
          textAlign: isDestructive ? "center" : "left",
          fontSize: 17,
          lineHeight: 22,
          letterSpacing: -0.41,
          color: isDestructive ? C.red : C.text,
        }}
      >
        {label}
      </Text>
      {!isDestructive && (
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 6 }}>
          {!!value && (
            <Text style={{ fontSize: 17, lineHeight: 22, letterSpacing: -0.41, color: C.label, flexShrink: 1, textAlign: "right" }} numberOfLines={1}>
              {value}
            </Text>
          )}
          {!!onPress && <Ionicons name="chevron-forward" size={17} color={C.muted} />}
        </View>
      )}
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.6} accessibilityRole="button">
        {content}
      </TouchableOpacity>
    );
  }
  return content;
}

// ------------------------------------------------------------------ //
// Main Settings Screen
// ------------------------------------------------------------------ //

export default function SettingsTabScreen() {
  useScheme();
  const { logout, driverName, driverId } = useAuthStore();
  const { distanceUnit, setDistanceUnit } = useRouteStore();
  const { navigationApp, setNavigationApp, appearance, setAppearance } = usePreferencesStore();
  const [useCircleMarkers, setUseCircleMarkers] = useState(false);

  const handleLogout = () => {
    const message = "You will need your activation key to sign in again.";
    Alert.alert(
      "Sign out?",
      message,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Sign out",
          style: "destructive",
          onPress: () => logout(),
        },
      ],
    );
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      "Delete Account",
      "This action cannot be undone. To delete your driver account, please contact your logistics coordinator or fleet dispatcher.",
      [{ text: "OK" }],
    );
  };

  const triggerDiagnostics = () => {
    Alert.alert(
      "Diagnostics",
      "Network connection: OK\nWebSocket sync: Active\nLocation services: Enabled\nApp version: v1.0.4",
      [{ text: "Close" }],
    );
  };

  const handleDistanceUnitSelect = () => {
    Alert.alert(
      "Distance Unit",
      "Choose your preferred distance unit:",
      [
        {
          text: "Miles (mi)",
          onPress: () => setDistanceUnit("miles"),
        },
        {
          text: "Kilometers (km)",
          onPress: () => setDistanceUnit("km"),
        },
        { text: "Cancel", style: "cancel" },
      ],
      { cancelable: true }
    );
  };

  const handleAppearanceSelect = () => {
    Alert.alert(
      "Appearance",
      "Automatic follows this phone: light by day and dark at night, if the phone is set that way.",
      [
        { text: "Automatic", onPress: () => setAppearance("auto") },
        { text: "Light", onPress: () => setAppearance("light") },
        { text: "Dark", onPress: () => setAppearance("dark") },
        { text: "Cancel", style: "cancel" },
      ],
      { cancelable: true },
    );
  };

  const handleNavigationSelect = () => {
    Alert.alert(
      "Default Navigation",
      "Choose your preferred navigation application:",
      [
        { text: "Google Maps", onPress: () => setNavigationApp('google') },
        { text: "Waze", onPress: () => setNavigationApp('waze') },
        ...(Platform.OS === 'android' ? [] : [
          { text: "Apple Maps", onPress: () => setNavigationApp('apple') },
        ]),
        { text: "Cancel", style: "cancel" },
      ],
      { cancelable: true },
    );
  };

  const initials = driverName
    ? driverName.split(" ").filter(Boolean).slice(0, 2).map((n) => n[0]).join("").toUpperCase()
    : "D";

  return (
    <GradientBackground isBlack>
      <StatusBar barStyle={C.statusBar} />
      <SafeAreaView className="flex-1" edges={["top"]}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
          <Text style={{ color: C.text, fontSize: 34, lineHeight: 41, fontWeight: "700", letterSpacing: 0.37, paddingHorizontal: 20, paddingTop: 12 }}>
            Settings
          </Text>

          {/* Who is signed in */}
          <Group>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 14 }}>
              <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.surface2, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ color: C.text, fontSize: 22, fontWeight: "600" }}>{initials}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: C.text, fontSize: 20, lineHeight: 25, fontWeight: "600", letterSpacing: 0.38 }} numberOfLines={1}>
                  {driverName || "Driver"}
                </Text>
                {!!driverId && (
                  <Text style={{ color: C.label, fontSize: 15, lineHeight: 20, fontVariant: ["tabular-nums"] }}>
                    Driver ID {String(driverId).padStart(4, "0")}
                  </Text>
                )}
              </View>
            </View>
          </Group>

          <Group title="Driving">
            <SettingRow
              label="Navigation app"
              value={navigationLabels[navigationApp]}
              onPress={handleNavigationSelect}
            />
            <SettingRow
              label="Distance"
              value={distanceUnit === "km" ? "Kilometers" : "Miles"}
              onPress={handleDistanceUnitSelect}
            />
          </Group>

          <Group title="Display">
            <SettingRow label="Appearance" value={appearanceLabels[appearance]} onPress={handleAppearanceSelect} />
          </Group>

          <Group title="Reminders" footer={Platform.OS === "web" ? undefined : "Opens this phone's settings, where notifications are turned on or off."}>
            <SettingRow
              label="Route reminder"
              value="30 min before start"
              onPress={Platform.OS === "web" ? undefined : () => { void Linking.openSettings(); }}
            />
          </Group>

          <Group title="About">
            <SettingRow label="Version" value={Constants.expoConfig?.version ?? "1.0.0"} />
          </Group>

          <Group footer="You will need your activation key to sign in again.">
            <SettingRow label="Sign out" onPress={handleLogout} isDestructive />
          </Group>
        </ScrollView>
      </SafeAreaView>
    </GradientBackground>
  );
}
