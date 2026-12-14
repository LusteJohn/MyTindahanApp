import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { router } from "expo-router";

import { ThemedText } from "@/components/themed-text";
import { MaxContentWidth, StoreColors } from "@/constants/theme";
import { StoreHeader } from "@/components/store-header";
import { routes } from "@backend/routes";

/**
 * Login screen for the sari-sari store app.
 *
 * Authenticates against the on-device `users` table through the backend
 * routes (`routes.users.authenticate`). On the first launch the database
 * is created and a default owner account is seeded by `index.tsx`:
 *
 *   username: owner
 *   password: owner123
 *
 * UI follows the fresh mint-and-cream grocery style used throughout the app.
 */

const BRAND_PURPLE = StoreColors.primary;
const BRAND_LAVENDER = StoreColors.pale;
const SURFACE = StoreColors.background;
const INK = StoreColors.ink;
const MUTED = StoreColors.muted;
const SHEET_RADIUS = 28;

export default function LoginScreen() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    setError(null);
    setLoading(true);
    try {
      const result = await routes.users.authenticate({ username, password });
      if (result.ok) {
        // Navigate to the home dashboard after a successful login.
        router.replace("/home");
      } else {
        setError(result.error);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <StoreHeader
        title="Welcome back"
        subtitle="Sign in to keep your store running smoothly."
        eyebrow="MyTindahan · STORE OWNER LOGIN"
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.sheetWrap}>
        <View style={styles.sheet}>
          <View style={styles.logoBadge}>
            <ThemedText style={styles.logoText}>🏪</ThemedText>
          </View>

          <ThemedText type="small" style={styles.label}>
            Username
          </ThemedText>
          <TextInput
            style={styles.input}
            value={username}
            onChangeText={setUsername}
            placeholder="owner"
            placeholderTextColor={MUTED}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!loading}
          />

          <ThemedText type="small" style={styles.label}>
            Password
          </ThemedText>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            placeholderTextColor={MUTED}
            secureTextEntry
            editable={!loading}
            onSubmitEditing={handleLogin}
            returnKeyType="go"
          />

          {error ? (
            <ThemedText type="small" style={styles.errorText}>
              {error}
            </ThemedText>
          ) : null}

          <Pressable
            onPress={handleLogin}
            disabled={loading}
            style={({ pressed }) => [
              styles.button,
              pressed && styles.pressed,
            ]}>
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <ThemedText type="smallBold" style={styles.buttonText}>
                Log in
              </ThemedText>
            )}
          </Pressable>

          <ThemedText type="small" style={styles.hint}>
            Default owner: <ThemedText type="code">owner</ThemedText> /{" "}
            <ThemedText type="code">owner123</ThemedText>
          </ThemedText>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: SURFACE },
  sheetWrap: { flex: 1 },
  sheet: {
    flex: 1,
    marginTop: -30,
    backgroundColor: SURFACE,
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
    paddingHorizontal: 24,
    paddingTop: 28,
    maxWidth: MaxContentWidth,
    width: "100%",
    alignSelf: "center",
  },
  logoBadge: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: BRAND_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  logoText: { fontSize: 32 },

  label: { color: INK, marginTop: 12, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
    color: INK,
  },
  errorText: { color: StoreColors.red, marginTop: 12 },
  button: {
    marginTop: 24,
    paddingVertical: 16,
    borderRadius: 14,
    backgroundColor: BRAND_PURPLE,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: BRAND_PURPLE,
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 5,
  },
  buttonText: { color: "#FFFFFF", fontSize: 16 },
  pressed: { opacity: 0.7 },
  hint: { color: MUTED, marginTop: 18, textAlign: "center" },
});