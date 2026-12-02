import React, { useEffect, useState } from "react";
import { View, Text, Animated, StatusBar, Image, ImageSourcePropType, StyleSheet } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import PrimaryButton from "@/components/ui/PrimaryButton";
import SyncnoxMark from "@/components/SyncnoxMark";
import { BG, G_DEEP, LABEL, TEXT } from "@/constants/theme";

/**
 * The photo behind the welcome screen: a white Sprinter van at sunset.
 * Source: Unsplash (unsplash.com/photos/p_ILi6tlMwM), free to use under the Unsplash License.
 * Cropped, and the other company's lettering on the van was removed.
 * Set to null to fall back to the brand gradient.
 */
const HERO: ImageSourcePropType | null = require("../assets/images/welcome-hero.jpg");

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
      colors={["rgba(0,0,0,0.45)", "rgba(0,0,0,0)", "rgba(0,0,0,0.15)", "rgba(0,0,0,0.8)", BG]}
      locations={[0, 0.22, 0.5, 0.72, 0.9]}
      style={StyleSheet.absoluteFill}
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <StatusBar barStyle="light-content" />

      {/* Hero: the photo, or the brand gradient until a photo is approved */}
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: "74%", overflow: "hidden" }}>
        {HERO ? (
          <>
            <Image
              source={HERO}
              resizeMode="cover"
              accessibilityIgnoresInvertColors
              accessibilityLabel="A passenger van parked at sunset"
              style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%" }}
            />
            {fadeToPage}
          </>
        ) : (
          <LinearGradient colors={["#103B27", G_DEEP, BG]} locations={[0, 0.45, 1]} style={{ flex: 1 }} />
        )}
      </View>

      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={{ flex: 1, width: "100%", maxWidth: 480, alignSelf: "center", paddingHorizontal: 24 }}>
          {/* Brand, small and quiet at the top */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 12 }}>
            <SyncnoxMark size={28} />
            <Text style={{ color: TEXT, fontSize: 17, lineHeight: 22, fontWeight: "600", letterSpacing: -0.41 }}>Syncnox Driver</Text>
          </View>

          <View style={{ flex: 1 }} />

          <Animated.View style={{ opacity: fade, transform: [{ translateY: rise }] }}>
            <Text
              accessibilityRole="header"
              style={{ color: TEXT, fontSize: 40, lineHeight: 44, fontWeight: "700", letterSpacing: -0.4, marginBottom: 12 }}
            >
              Know your day{"\n"}before you drive.
            </Text>
            <Text style={{ color: "rgba(235,235,245,0.72)", fontSize: 17, lineHeight: 24, letterSpacing: -0.41, marginBottom: 32 }}>
              See the routes your dispatcher shares with you, open navigation to each stop, and record every pickup and
              drop-off.
            </Text>

            <PrimaryButton tone="onPhoto" label="I have an activation key" onPress={() => router.push("/login")} style={{ width: "100%" }} />
            <Text style={{ fontSize: 13, lineHeight: 18, color: LABEL, textAlign: "center", marginTop: 14, marginBottom: 8 }}>
              Your dispatcher gives you the key.
            </Text>
          </Animated.View>
        </View>
      </SafeAreaView>
    </View>
  );
}
