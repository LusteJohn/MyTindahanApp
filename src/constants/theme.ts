/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform, StyleSheet } from 'react-native';

export type ColorScheme = 'light' | 'dark';

const lightColors = {
  text: '#4A332B',
  background: '#FFF8EF',
  backgroundElement: '#FFFCF6',
  backgroundSelected: '#FFF0C9',
  textSecondary: '#8C776C',
};

const darkColors = {
  text: '#F4E9DE',
  background: '#171310',
  backgroundElement: '#241C17',
  backgroundSelected: '#49371F',
  textSecondary: '#B6A194',
};

export const Colors = {
  light: lightColors,
  dark: darkColors,
} as const;

const lightStoreColors = {
  primary: '#76503D',
  header: '#FFF0D8',
  pale: '#FAEBCD',
  background: '#FFF8EF',
  surface: '#FFFCF6',
  ink: '#4A332B',
  muted: '#8C776C',
  line: '#D3BBAA',
  outline: '#8B6854',
  shadow: '#684B3B',
  greenSoft: '#DDEDE3',
  gold: '#F2C34D',
  goldSoft: '#FFF0C9',
  lavenderSoft: '#EEE3F2',
  pinkSoft: '#F8E1DF',
  amber: '#9A6420',
  amberSoft: '#FFF0C9',
  red: '#B94D47',
  redSoft: '#F8E2DE',
};

const darkStoreColors = {
  primary: '#96613B',
  header: '#2E241E',
  pale: '#3D3027',
  background: '#171310',
  surface: '#241C17',
  ink: '#F4E9DE',
  muted: '#B6A194',
  line: '#554034',
  outline: '#A17B5E',
  shadow: '#0D0907',
  greenSoft: '#2C3B32',
  gold: '#F1C65A',
  goldSoft: '#49371F',
  lavenderSoft: '#382D3E',
  pinkSoft: '#432A29',
  amber: '#E2B05B',
  amberSoft: '#49371F',
  red: '#E48B7C',
  redSoft: '#442825',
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
  '#FFF8EF': darkStoreColors.background,
  '#FFF9F0': darkStoreColors.background,
  '#FFFFFF': darkStoreColors.surface,
  '#FFFCF6': darkStoreColors.surface,
  '#4A332B': darkStoreColors.ink,
  '#8C776C': darkStoreColors.muted,
  '#76503D': darkStoreColors.primary,
  '#8B6854': darkStoreColors.outline,
  '#D3BBAA': darkStoreColors.line,
  '#684B3B': darkStoreColors.shadow,
  '#FFF0D8': darkStoreColors.header,
  '#FAEBCD': darkStoreColors.pale,
  '#DDEDE3': darkStoreColors.greenSoft,
  '#F2C34D': darkStoreColors.gold,
  '#FFF0C9': darkStoreColors.goldSoft,
  '#EEE3F2': darkStoreColors.lavenderSoft,
  '#F8E1DF': darkStoreColors.pinkSoft,
  '#9A6420': darkStoreColors.amber,
  '#B94D47': darkStoreColors.red,
  '#F8E2DE': darkStoreColors.redSoft,
  '#183A32': darkStoreColors.ink,
  '#71827A': darkStoreColors.muted,
  '#E5F5EF': darkStoreColors.header,
  '#EAF6F0': darkStoreColors.pale,
  '#E9EDE5': darkStoreColors.line,
  '#E3F4EC': darkStoreColors.greenSoft,
  '#DDF2E8': darkStoreColors.greenSoft,
  '#F0EEE6': '#352A22',
  '#D7E8DE': darkStoreColors.line,
  '#C9DFD3': darkStoreColors.line,
  '#EDF5EA': darkStoreColors.greenSoft,
  '#FFF6DB': darkStoreColors.amberSoft,
  '#FFF2D6': darkStoreColors.amberSoft,
  '#FCEBE7': darkStoreColors.redSoft,
  '#F3C7C1': '#74423D',
  '#AE740F': darkStoreColors.amber,
  '#C94C43': darkStoreColors.red,
  '#168F70': '#62B996',
  '#315548': darkStoreColors.shadow,
  '#284A3F': darkStoreColors.shadow,
  '#A79FBA': '#A08DA9',
  '#8A6D00': darkStoreColors.amber,
  '#E6EFEA': darkStoreColors.line,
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
