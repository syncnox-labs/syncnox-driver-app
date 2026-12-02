'use no memo';
// ^ Colors here come from the live palette (C), which the React Compiler cannot see.
//   Without this line the screen would keep its old colors after a light or dark change.
import { useScheme } from '@/hooks/useScheme';
import { C } from '@/constants/theme';
import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuthStore } from "@/store/auth.store";
import SyncnoxMark from "@/components/SyncnoxMark";

// ─── Design Tokens ────────────────────────────────────────────────────────────

// ─── Logo Mark ────────────────────────────────────────────────────────────────
function LogoMark() {
  return (
    <View
      style={{
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 28,
      }}
    >
      <SyncnoxMark size={72} />
    </View>
  );
}

// ─── Underline 12-Digit Activation Key Input ──────────────────────────────────
function UnderlineKeyInput({
  setCode,
  setError,
  onSubmit,
}: {
  setCode: (c: string) => void;
  setError: (e: string) => void;
  onSubmit: () => void;
}) {
  const [digits, setDigits] = useState("");
  const [isFocused, setIsFocused] = useState(false);

  const handleChange = (text: string) => {
    const cleaned = text.replace(/\D/g, "").slice(0, 12);
    setDigits(cleaned);
    setError("");
    setCode(cleaned);
  };

  return (
    <View className="items-center justify-center my-3 w-full">
      {/* Tap the real input directly: deferred focus cannot open the iOS web keyboard. */}
      <TextInput
        accessibilityLabel="12-digit activation key"
        value={digits}
        onChangeText={handleChange}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onSubmitEditing={onSubmit}
        keyboardType="number-pad"
        inputMode="numeric"
        autoComplete="off"
        autoCorrect={false}
        maxLength={12}
        caretHidden
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: "100%",
          zIndex: 1,
          fontSize: 16,
          color: "transparent",
          backgroundColor: "transparent",
          opacity: 0.01,
        }}
      />

      {/* Underline Groups Display (3 compact groups of 4 slots with dashes in between) */}
      <View pointerEvents="none" className="flex-row items-center justify-center gap-1.5 my-1">
        {[0, 1, 2].map((groupIdx) => (
          <React.Fragment key={groupIdx}>
            {groupIdx > 0 && (
              <Text className="text-white/40 text-base font-bold px-0.5">
                {" "}
              </Text>
            )}
            <View className="flex-row items-center gap-1">
              {[0, 1, 2, 3].map((slotIdx) => {
                const index = groupIdx * 4 + slotIdx;
                const char = digits[index];
                const isCurrent = isFocused && index === digits.length;
                const isFilled = char !== undefined;

                return (
                  <View
                    key={index}
                    className="w-[22px] h-11 items-center justify-center border-b-2"
                    style={{ borderBottomColor: isCurrent || isFilled ? C.text : C.muted }}
                  >
                    <Text className="text-[22px] font-semibold" style={{ color: C.text, fontVariant: ["tabular-nums"] }}>
                      {char || ""}
                    </Text>
                    {isCurrent && (
                      <View className="absolute h-5 w-[2px] rounded-full" style={{ backgroundColor: C.text }} />
                    )}
                  </View>
                );
              })}
            </View>
          </React.Fragment>
        ))}
      </View>

    </View>
  );
}

export default function LoginScreen() {
  useScheme();
  const { login, setCode, code } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleActivate = async () => {
    if (!code.trim()) {
      setError('Activation key is required');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await login();
      if (!res.success) {
        setError(res.error || 'That key was not accepted. Check it, or ask your dispatcher for a new one.');
      }
    } catch {
      setError('Could not reach Syncnox. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar barStyle={C.statusBar} />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <ScrollView
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', paddingHorizontal: 24, paddingVertical: 16 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* ── Main content (Centered Vertically and Horizontally) ── */}
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', width: '100%', paddingVertical: 20 }}>
              {/* Logo + headline (Center Aligned) */}
              <View style={{ alignItems: 'center', marginBottom: 28, width: '100%', maxWidth: 400 }}>
                <LogoMark />
                <Text
                  accessibilityRole="header"
                  style={{
                    fontSize: 28,
                    lineHeight: 34,
                    fontWeight: '700',
                    color: C.text,
                    letterSpacing: 0.36,
                    textAlign: 'center',
                    marginBottom: 10,
                  }}
                >
                  Enter your activation key
                </Text>
                <Text style={{ fontSize: 17, lineHeight: 22, letterSpacing: -0.41, color: C.label, textAlign: 'center' }}>
                  12 characters, from your dispatcher. You only do this once on this phone.
                </Text>
              </View>

              {/* Input & Activate Button Container */}
              <View style={{ width: '100%', maxWidth: 400 }}>
                {/* Underline 12-Digit Input with NativeWind Styling */}
                <UnderlineKeyInput setCode={setCode} setError={setError} onSubmit={handleActivate} />

                {/* Error */}
                {!!error && (
                  <Text style={{ fontSize: 15, color: C.red, marginBottom: 12, textAlign: 'center' }}>
                    {error}
                  </Text>
                )}

                {/* Activate button */}
                <TouchableOpacity
                  onPress={handleActivate}
                  disabled={loading || !code.trim()}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: loading || !code.trim() }}
                  style={{
                    height: 50,
                    borderRadius: 14,
                    marginTop: 12,
                    backgroundColor: loading || !code.trim() ? C.fill : C.text,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text
                    style={{
                      fontSize: 17,
                      lineHeight: 22,
                      fontWeight: '600',
                      color: loading || !code.trim() ? C.muted : C.onPrimary,
                      letterSpacing: -0.41,
                    }}
                  >
                    {loading ? 'Checking the key…' : 'Activate this phone'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* ── Footer (Centered) ── */}
            <View style={{ paddingBottom: 16, width: '100%', gap: 16, alignItems: 'center' }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                <Text style={{ fontSize: 13, lineHeight: 18, color: C.label, textAlign: 'center' }}>
                  No key? Ask your dispatcher to send you one.
                </Text>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
