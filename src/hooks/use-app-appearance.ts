import { useContext } from "react";

import { AppAppearanceContext } from "@/components/app-appearance-provider";
import type { ColorScheme } from "@/constants/theme";

export function useAppAppearance() {
  const appearance = useContext(AppAppearanceContext);
  if (!appearance) {
    throw new Error(
      "useAppAppearance must be used within AppAppearanceProvider",
    );
  }
  return appearance;
}

export function useAppColorScheme(): ColorScheme {
  return useAppAppearance().colorScheme;
}
