import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';

import { AppAppearanceProvider } from '@/components/app-appearance-provider';
import { AppLanguageProvider } from '@/components/app-language-provider';
import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { useColorScheme } from '@/hooks/use-color-scheme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <AppLanguageProvider>
      <AppAppearanceProvider>
        <RootNavigation />
      </AppAppearanceProvider>
    </AppLanguageProvider>
  );
}

function RootNavigation() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <Stack screenOptions={{ headerShown: false }} />
    </ThemeProvider>
  );
}
