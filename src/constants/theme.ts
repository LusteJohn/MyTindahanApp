/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform, StyleSheet } from 'react-native';

export type ColorScheme = 'light' | 'dark';

const lightColors = {
  text: '#183A32',
  background: '#FFF9F0',
  backgroundElement: '#FFFFFF',
  backgroundSelected: '#DDF2E8',
  textSecondary: '#71827A',
};

const darkColors = {
  text: '#E7F1EB',
  background: '#101A16',
  backgroundElement: '#1E2B25',
  backgroundSelected: '#274237',
  textSecondary: '#A6B6AD',
};

export const Colors = {
  light: lightColors,
  dark: darkColors,
} as const;

const lightStoreColors = {
  primary: '#168F70',
  header: '#E5F5EF',
  pale: '#EAF6F0',
  background: '#FFF9F0',
  surface: '#FFFFFF',
  ink: '#183A32',
  muted: '#71827A',
  line: '#E9EDE5',
  greenSoft: '#E3F4EC',
  amber: '#AE740F',
  amberSoft: '#FFF2D6',
  red: '#C94C43',
  redSoft: '#FCEBE7',
};

const darkStoreColors = {
  primary: '#55C79F',
  header: '#1A2C24',
  pale: '#22382E',
  background: '#101A16',
  surface: '#1E2B25',
  ink: '#E7F1EB',
  muted: '#A6B6AD',
  line: '#34473D',
  greenSoft: '#254438',
  amber: '#F0BA55',
  amberSoft: '#44351C',
  red: '#F0786C',
  redSoft: '#482825',
};

let activeTheme: ColorScheme = 'light';
const activeThemeListeners = new Set<() => void>();

export function getActiveTheme(): ColorScheme {
  return activeTheme;
}

export function setActiveTheme(scheme: ColorScheme) {
  if (activeTheme === scheme) return;
  activeTheme = scheme;
  activeThemeListeners.forEach((listener) => listener());
}

export function subscribeToTheme(listener: () => void) {
  activeThemeListeners.add(listener);
  return () => activeThemeListeners.delete(listener);
}

export const StoreColors = new Proxy(lightStoreColors, {
  get(_target, property: keyof typeof lightStoreColors) {
    return (activeTheme === 'dark' ? darkStoreColors : lightStoreColors)[
      property
    ];
  },
});

const DARK_COLOR_REPLACEMENTS: Record<string, string> = {
  '#FFF9F0': darkStoreColors.background,
  '#FFFFFF': darkStoreColors.surface,
  '#183A32': darkStoreColors.ink,
  '#71827A': darkStoreColors.muted,
  '#E5F5EF': darkStoreColors.header,
  '#EAF6F0': darkStoreColors.pale,
  '#E9EDE5': darkStoreColors.line,
  '#E3F4EC': darkStoreColors.greenSoft,
  '#DDF2E8': darkColors.backgroundSelected,
  '#F0EEE6': '#293630',
  '#D7E8DE': darkStoreColors.line,
  '#C9DFD3': darkStoreColors.line,
  '#EDF5EA': '#263A2D',
  '#FFF6DB': darkStoreColors.amberSoft,
  '#FFF2D6': darkStoreColors.amberSoft,
  '#FCEBE7': darkStoreColors.redSoft,
  '#F3C7C1': '#70413C',
  '#AE740F': darkStoreColors.amber,
  '#C94C43': darkStoreColors.red,
  '#168F70': darkStoreColors.primary,
  '#315548': '#0A100D',
  '#284A3F': '#0A100D',
  '#A79FBA': '#89968E',
  '#8A6D00': darkStoreColors.amber,
  '#E6EFEA': '#2B3D34',
};

function adaptStyleForDark<T>(value: T, property?: string): T {
  if (typeof value === 'string') {
    if (property === 'color' && value.toUpperCase() === '#FFFFFF') {
      return value;
    }
    return (DARK_COLOR_REPLACEMENTS[value.toUpperCase()] ?? value) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => adaptStyleForDark(item, property)) as T;
  }
  if (value && typeof value === 'object') {
    const adapted: Record<string, unknown> = {};
    for (const [key, nestedValue] of Object.entries(value)) {
      adapted[key] = adaptStyleForDark(nestedValue, key);
    }
    return adapted as T;
  }
  return value;
}

export function createAdaptiveStyles<
  const T extends Parameters<typeof StyleSheet.create>[0],
>(styles: T): T {
  const registered = StyleSheet.create(styles);
  let cachedStyles: T | null = null;
  return new Proxy(registered, {
    get(target, property) {
      if (activeTheme === 'light') return Reflect.get(target, property);
      cachedStyles ??= adaptStyleForDark(target);
      return Reflect.get(cachedStyles, property);
    },
  }) as T;
}

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
