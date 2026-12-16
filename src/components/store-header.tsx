import { View } from 'react-native';
import { LocalizedImage as Image } from '@/components/localized-controls';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import {
  createAdaptiveStyles,
  MaxContentWidth,
  StoreColors,
} from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export function StoreHeader({
  title,
  subtitle,
  count,
  compact = true,
  eyebrow = 'MyTindahan · YOUR LOCAL STORE',
}: {
  title: string;
  subtitle: string;
  count?: number;
  compact?: boolean;
  eyebrow?: string;
}) {
  useColorScheme();
  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={[styles.header, compact && styles.compactHeader]}>
        <Image
          source={require('@/assets/images/app_icon.png')}
          accessibilityLabel="MyTindahan logo"
          resizeMode="contain"
          style={[styles.logo, compact && styles.compactLogo]}
        />
        <View style={[styles.copy, compact && styles.compactCopy]}>
          <ThemedText type="smallBold" style={styles.eyebrow}>
            {eyebrow}
          </ThemedText>
          <ThemedText
            type="subtitle"
            style={[styles.title, compact && styles.compactTitle]}>
            {title}
          </ThemedText>
          <ThemedText type="small" style={styles.subtitle}>
            {subtitle}
          </ThemedText>
        </View>
        {count !== undefined ? (
          <View style={styles.badge}>
            <ThemedText type="smallBold" style={styles.count}>
              {count}
            </ThemedText>
            <ThemedText type="small" style={styles.countLabel}>
              items
            </ThemedText>
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = createAdaptiveStyles({
  safe: { backgroundColor: StoreColors.header },
  header: {
    width: '100%',
    maxWidth: MaxContentWidth,
    minHeight: 128,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 34,
    backgroundColor: StoreColors.header,
    borderBottomWidth: 1,
    borderBottomColor: StoreColors.line,
  },
  compactHeader: {
    minHeight: 76,
    paddingTop: 2,
    paddingBottom: 8,
  },
  logo: {
    width: 52,
    height: 52,
    borderRadius: 14,
  },
  compactLogo: {
    width: 38,
    height: 38,
    borderRadius: 12,
  },
  copy: { flex: 1, gap: 4 },
  eyebrow: { color: StoreColors.primary, fontSize: 10, letterSpacing: 1.1 },
  title: { color: StoreColors.ink, fontSize: 23, lineHeight: 28, fontWeight: '800' },
  subtitle: { color: StoreColors.muted, fontSize: 12 },
  compactCopy: { gap: 2 },
  compactTitle: { fontSize: 20, lineHeight: 24 },
  badge: {
    width: 58,
    height: 58,
    borderRadius: 20,
    backgroundColor: StoreColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: StoreColors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  count: { color: StoreColors.primary, fontSize: 17, fontWeight: '800' },
  countLabel: { color: StoreColors.muted, fontSize: 10 },
});
