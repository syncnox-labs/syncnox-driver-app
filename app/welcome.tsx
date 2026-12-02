import React, { useEffect, useState } from "react";
import { View, Text, Animated, StatusBar, ImageBackground, ImageSourcePropType, StyleSheet } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import PrimaryButton from "@/components/ui/PrimaryButton";
import SyncnoxMark from "@/components/SyncnoxMark";
import { BG, G_DEEP, LABEL, TEXT } from "@/constants/theme";

/**
 * The photo behind the welcome screen. Null until an approved, licensed photo is added at
 * assets/images/welcome-hero.jpg; the screen then falls back to the brand gradient.
 */
const HERO: ImageSourcePropType | null = null;

/**
 * Welcome: one photo, one sentence, one action.
 * The photo fills the top of the screen and fades into the page, so the text below is always readable.
 */
export default function WelcomeScreen() {
  const [fade] = useState(() => new Animated.Value(0));
  const [rise] = useState(() => new Animated.Value(16));

  useEffect(() => {
    const animation = Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 450, useNativeDriver: true }),
      Animated.timing(rise, { toValue: 0, duration: 450, useNativeDriver: true }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [fade, rise]);

  const fadeToPage = (
    <LinearGradient
      colors={["rgba(10,14,12,0.35)", "rgba(10,14,12,0)", "rgba(10,14,12,0.72)", BG]}
      locations={[0, 0.28, 0.72, 1]}
      style={StyleSheet.absoluteFill}
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <StatusBar barStyle="light-content" />

      {/* Hero: the photo, or the brand gradient until a photo is approved */}
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: "68%" }}>
        {HERO ? (
          <ImageBackground source={HERO} resizeMode="cover" style={{ flex: 1 }} accessibilityIgnoresInvertColors>
            {fadeToPage}
          </ImageBackground>
        ) : (
          <LinearGradient colors={[G_DEEP, "#0E1F17", BG]} locations={[0, 0.5, 1]} style={{ flex: 1 }} />
        )}
      </View>

      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={{ flex: 1, width: "100%", maxWidth: 480, alignSelf: "center", paddingHorizontal: 24 }}>
          {/* Brand, small and quiet at the top */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 12 }}>
            <SyncnoxMark size={30} />
            <Text style={{ color: TEXT, fontSize: 18, fontWeight: "700", letterSpacing: -0.3 }}>Syncnox</Text>
          </View>

          <View style={{ flex: 1 }} />

          <Animated.View style={{ opacity: fade, transform: [{ translateY: rise }] }}>
            <Text style={{ color: LABEL, fontSize: 13, fontWeight: "700", letterSpacing: 2, marginBottom: 10 }}>
              DRIVER
            </Text>
            <Text
              accessibilityRole="header"
              style={{ color: TEXT, fontSize: 38, lineHeight: 42, fontWeight: "800", letterSpacing: -1.2, marginBottom: 14 }}
            >
              Know your day{"\n"}before you drive.
            </Text>
            <Text style={{ color: LABEL, fontSize: 17, lineHeight: 25, marginBottom: 28 }}>
              See the routes your dispatcher shares with you, open navigation to each stop, and record every pickup and
              drop-off.
            </Text>

            <PrimaryButton label="I have an activation key" onPress={() => router.push("/login")} style={{ width: "100%" }} />
            <Text style={{ fontSize: 15, color: LABEL, textAlign: "center", marginTop: 14, marginBottom: 8 }}>
              Your dispatcher gives you the key.
            </Text>
          </Animated.View>
        </View>
      </SafeAreaView>
    </View>
  );
}
