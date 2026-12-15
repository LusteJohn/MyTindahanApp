import Storage from "expo-sqlite/kv-store";
import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Appearance } from "react-native";

import {
  getActiveTheme,
  setActiveTheme,
  type ColorScheme,
} from "@/constants/theme";

type AppAppearanceContextValue = {
  colorScheme: ColorScheme;
  setColorScheme: (scheme: ColorScheme) => Promise<void>;
  error: string | null;
};

export const AppAppearanceContext =
  createContext<AppAppearanceContextValue | null>(null);

const APPEARANCE_KEY = "app.appearance";

export function AppAppearanceProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [colorScheme, setColorSchemeState] = useState<ColorScheme>(
    getActiveTheme(),
  );
  const [error, setError] = useState<string | null>(null);
  const userChangedAppearance = useRef(false);

  useEffect(() => {
    let active = true;

    async function loadAppearance() {
      try {
        const saved = await Storage.getItemAsync(APPEARANCE_KEY);
        if (
          !active ||
          userChangedAppearance.current ||
          (saved !== "light" && saved !== "dark")
        ) {
          return;
        }
        setActiveTheme(saved);
        setColorSchemeState(saved);
        Appearance.setColorScheme(saved);
      } catch (caught) {
        if (active) {
          setError(
            `Could not load the saved appearance: ${
              caught instanceof Error ? caught.message : String(caught)
            }`,
          );
        }
      }
    }

    void loadAppearance();
    return () => {
      active = false;
    };
  }, []);

  const setColorScheme = useCallback(async (scheme: ColorScheme) => {
    userChangedAppearance.current = true;
    setError(null);
    try {
      await Storage.setItemAsync(APPEARANCE_KEY, scheme);
      setActiveTheme(scheme);
      Appearance.setColorScheme(scheme);
      setColorSchemeState(scheme);
    } catch (caught) {
      const message =
        caught instanceof Error ? caught.message : String(caught);
      setError(message);
    }
  }, []);

  const value = useMemo(
    () => ({ colorScheme, setColorScheme, error }),
    [colorScheme, setColorScheme, error],
  );

  return (
    <AppAppearanceContext.Provider value={value}>
      {children}
    </AppAppearanceContext.Provider>
  );
}
