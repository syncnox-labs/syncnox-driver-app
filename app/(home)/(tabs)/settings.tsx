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
import SyncnoxMark from "@/components/SyncnoxMark";
import { useAuthStore } from "@/store/auth.store";
import { useRouteStore } from "@/store/route.store";
import { navigationLabels, usePreferencesStore } from "@/store/preferences.store";

// ------------------------------------------------------------------ //
// Settings Section & Row Helpers
// ------------------------------------------------------------------ //

function SectionHeader({ title }: { title: string }) {
  return (
    <Text
      className="text-[12px] font-bold tracking-widest px-5 mt-6 mb-2 uppercase"
      style={{ color: "rgba(229,236,233,0.3)" }}
    >
      {title}
    </Text>
  );
}

interface SettingRowProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  onPress?: () => void;
  rightElement?: React.ReactNode;
  isDestructive?: boolean;
}

function SettingRow({
  icon,
  label,
  value,
  onPress,
  rightElement,
  isDestructive = false,
}: SettingRowProps) {
  const content = (
    <View
      className="flex-row items-center justify-between py-4 px-5 border-b border-white/[0.05]"
      style={{ backgroundColor: "#131A16" }}
    >
      <View className="flex-row items-center gap-3.5">
        <Ionicons
          name={icon}
          size={18}
          color={isDestructive ? "#F2726E" : "#5EC299"}
        />
        <Text
          className="text-[15px] font-medium"
          style={{
            color: isDestructive ? "#F2726E" : "#F2F5F3",
          }}
        >
          {label}
        </Text>
      </View>

      <View className="flex-row items-center gap-2">
        {value && (
          <Text className="text-xs text-text-muted font-semibold">{value}</Text>
        )}
        {rightElement}
        {onPress && !rightElement && (
          <Ionicons name="chevron-forward" size={16} color="#5EC299" />
        )}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7}>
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
  const { logout, driverName, driverId } = useAuthStore();
  const { distanceUnit, setDistanceUnit } = useRouteStore();
  const { navigationApp, setNavigationApp } = usePreferencesStore();
  const [useCircleMarkers, setUseCircleMarkers] = useState(false);

  const handleLogout = () => {
    const message = "Are you sure you want to log out? You will need your activation code to log in again.";
    Alert.alert(
      "Log Out",
      message,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Log Out",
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

  return (
    <GradientBackground isBlack>
      <StatusBar barStyle="light-content" />
      <SafeAreaView className="flex-1" edges={["top"]}>
        {/* Header */}
        <View className="flex-row items-center justify-between px-5 pt-2 pb-3 border-b border-white/[0.05]">
          <View className="flex-row items-center gap-2">
            <SyncnoxMark size={24} />
            <Text className="text-text-primary text-xl font-extrabold tracking-tight">
              Settings
            </Text>
          </View>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 40 }}
        >
          {/* Driver Profile Card */}
          <View
            className="mx-5 mt-4 p-5 rounded-2xl flex-row items-center gap-4 border"
            style={{
              backgroundColor: "#131A16",
              borderColor: "rgba(94,194,153, 0.15)",
              shadowColor: "#04120B",
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.3,
              shadowRadius: 8,
              elevation: 4,
            }}
          >
            {/* Avatar / Initials */}
            <View
              className="w-14 h-14 rounded-full items-center justify-center border-2"
              style={{
                backgroundColor: "rgba(94,194,153, 0.08)",
                borderColor: "rgba(94,194,153, 0.4)",
              }}
            >
              <Text className="text-xl font-bold tracking-wider" style={{ color: "#5EC299" }}>
                {driverName ? driverName.split(' ').map(n => n[0]).join('').toUpperCase() : "D"}
              </Text>
            </View>

            {/* Driver Details */}
            <View className="flex-1 justify-center">
              <Text className="text-white text-base font-bold tracking-tight">
                {driverName || "Driver"}
              </Text>
              
              <View className="flex-row items-center gap-2 mt-1.5">
                {/* Driver ID badge */}
                {driverId && (
                  <Text
                    className="text-[12px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-md"
                    style={{
                      color: "rgba(229, 236, 233, 0.5)",
                      backgroundColor: "rgba(255, 255, 255, 0.05)",
                    }}
                  >
                    ID: {String(driverId).padStart(4, '0')}
                  </Text>
                )}
              </View>
            </View>
          </View>

          {/* MAP section */}
          {/* <SectionHeader title="Map" />
          <SettingRow
            icon="disc-outline"
            label="Use circle markers"
            rightElement={
              <Switch
                value={useCircleMarkers}
                onValueChange={setUseCircleMarkers}
                trackColor={{ false: "#131A16", true: "rgba(94,194,153,0.3)" }}
                thumbColor={useCircleMarkers ? "#5EC299" : "#9ca3af"}
                ios_backgroundColor="#131A16"
              />
            }
          /> */}

          {/* PREFERENCES section */}
          <SectionHeader title="Preferences" />
          <SettingRow
            icon="notifications-outline"
            label="Route reminders"
            value="30 min before start"
            onPress={Platform.OS === 'web' ? undefined : () => { void Linking.openSettings(); }}
          />
          <SettingRow
            icon="speedometer-outline"
            label="Distance unit"
            value={distanceUnit === "km" ? "Kilometers (km)" : "Miles (mi)"}
            onPress={handleDistanceUnitSelect}
          />

          {/* NAVIGATION section */}
          <SectionHeader title="Navigation" />
          <SettingRow
            icon="navigate-outline"
            label="Default navigation"
            value={navigationLabels[navigationApp]}
            onPress={handleNavigationSelect}
          />

          {/* APPLICATION section */}
          <SectionHeader title="Application" />
          <SettingRow
            icon="information-circle-outline"
            label="About Syncnox"
            value={`v${Constants.expoConfig?.version ?? "1.0.0"}`}
          />
          {/* <SettingRow
            icon="pulse-outline"
            label="Application diagnostics"
            onPress={triggerDiagnostics}
          /> */}

          {/* ACCOUNT section */}
          <SectionHeader title="Account" />
          <SettingRow
            icon="log-out-outline"
            label="Log out"
            onPress={handleLogout}
            isDestructive={true}
          />
          {/* <SettingRow
            icon="trash-outline"
            label="Delete account"
            onPress={handleDeleteAccount}
            isDestructive={true}
          /> */}
        </ScrollView>
      </SafeAreaView>
    </GradientBackground>
  );
}
