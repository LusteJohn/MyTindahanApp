import { useEffect, useState } from "react";
import { ActivityIndicator } from "react-native";
import { LocalizedImage as Image } from "@/components/localized-controls";
import { Redirect } from "expo-router";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { createAdaptiveStyles, StoreColors } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { initializeBackend } from "@backend/seed";

/**
 * App entry screen.
 *
 * On mobile this initializes the on-device SQLite database if it does not
 * exist yet, then redirects to the home dashboard.
 */
export default function Index() {
  useColorScheme();
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        await initializeBackend();
        if (!cancelled) setStatus("ready");
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
          setStatus("error");
        }
      }
    }

    init();

    return () => {
      cancelled = true;
    };
  }, []);

  if (status === "loading") {
    return (
      <ThemedView style={styles.center}>
        <Image
          source={require("@/assets/images/app_icon.png")}
          accessibilityLabel="MyTindahan logo"
          resizeMode="contain"
          style={styles.logo}
        />
        <ActivityIndicator color={StoreColors.primary} />
        <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
          Preparing your store...
        </ThemedText>
      </ThemedView>
    );
  }

  if (status === "error") {
    return (
      <ThemedView style={styles.center}>
        <ThemedText type="smallBold">Failed to start the app</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {error}
        </ThemedText>
      </ThemedView>
    );
  }

  return <Redirect href="/home" />;
}

const styles = createAdaptiveStyles({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24,
  },
  logo: {
    width: 144,
    height: 144,
    marginBottom: 8,
    borderRadius: 24,
  },
  hint: {
    marginTop: 4,
  },
});
