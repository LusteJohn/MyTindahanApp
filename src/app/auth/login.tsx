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
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";

import { ThemedText } from "@/components/themed-text";
import { MaxContentWidth } from "@/constants/theme";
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
 * UI follows the same MySariStore design language as products.tsx:
 * dark purple header, rounded white sheet, lavender accents.
 */

const BRAND_PURPLE = "#4B1FA8";
const BRAND_DARK = "#24145F";
const BRAND_LAVENDER = "#F1ECFA";
const SURFACE = "#FFFFFF";
const INK = "#1E1637";
const MUTED = "#7B7590";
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
      {/* Dark purple header area */}
      <SafeAreaView edges={["top"]} style={styles.headerSafe}>
        <View style={styles.header}>
          <ThemedText style={styles.brandSmall}>MyTindahan</ThemedText>
          <ThemedText type="subtitle" style={styles.headerTitle}>
            Sari-Sari Store
          </ThemedText>
          <ThemedText style={styles.headerSubtitle}>
            Sign in to manage your store
          </ThemedText>
        </View>
      </SafeAreaView>

      {/* Rounded white sheet */}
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
            placeholderTextColor="#8B849A"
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
            placeholderTextColor="#8B849A"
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
  headerSafe: { backgroundColor: BRAND_DARK },
  header: {
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 54,
    backgroundColor: BRAND_DARK,
    gap: 4,
  },
  brandSmall: { color: "rgba(255,255,255,0.7)", fontSize: 13, fontWeight: "600" },
  headerTitle: { color: "#FFFFFF", fontSize: 30, fontWeight: "800" },
  headerSubtitle: { color: "rgba(255,255,255,0.75)", fontSize: 14 },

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
    borderColor: "#E4DCEE",
    backgroundColor: "#FBFAFE",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
    color: INK,
  },
  errorText: { color: "#c0392b", marginTop: 12 },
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