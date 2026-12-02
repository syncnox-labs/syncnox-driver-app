'use no memo';
// ^ Colors here come from the live palette (C), which the React Compiler cannot see.
//   Without this line the screen would keep its old colors after a light or dark change.
import { LinearGradient } from "expo-linear-gradient";
import { View } from "react-native";
import { C } from "@/constants/theme";

interface GradientBackgroundProps {
  children: React.ReactNode;
  className?: string;
  isBlack?: boolean;
}

/**
 * Full-screen Syncnox brand gradient wrapper.
 * Uses expo-linear-gradient; layout handled via NativeWind className.
 */
export default function GradientBackground({
  children,
  className,
  isBlack,
}: GradientBackgroundProps) {
  if (isBlack) {
    return (
      <View className={`flex-1 ${className ?? ""}`} style={{ backgroundColor: C.bg }}>{children}</View>
    );
  }

  return (
    <LinearGradient
      colors={["#0D0F0E", "#131917", "#19201E"]}
      locations={[0, 0.55, 1]}
      className={`flex-1 ${className ?? ""}`}
    >
      {children}
    </LinearGradient>
  );
}
