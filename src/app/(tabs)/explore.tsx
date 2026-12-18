import { router } from 'expo-router';
import { Image, Pressable, ScrollView, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { StoreHeader } from '@/components/store-header';
import {
  createAdaptiveStyles,
  MaxContentWidth,
  StoreColors,
} from '@/constants/theme';
import { useAppAppearance } from '@/hooks/use-app-appearance';
import { useAppLanguage } from '@/components/app-language-provider';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';

const SHORTCUTS = [
  {
    image: require('@/assets/images/product_stock.png'),
    title: 'Products & stock',
    subtitle: 'Keep shelves fresh and inventory up to date.',
    route: '/products',
  },
  {
    image: require('@/assets/images/customer_credit.png'),
    title: 'Customers & credit',
    subtitle: 'Look after your regulars and track balances.',
    route: '/customers',
  },
  {
    image: require('@/assets/images/supplies_order.png'),
    title: 'Suppliers & orders',
    subtitle: 'Manage suppliers and incoming stock.',
    route: '/manage',
  },
  {
    image: require('@/assets/images/sale_&_staff.png'),
    title: 'Sales & staff',
    subtitle: 'Review sales and manage your store team.',
    route: '/manage',
  },
  {
    image: require('@/assets/images/sale_&_staff.png'),
    title: 'Customer purchases',
    subtitle: 'Review products and totals purchased by each customer.',
    route: '/customer-purchases',
  },
] as const;

export default function ExploreScreen() {
  const { colorScheme, setColorScheme, error: appearanceError } = useAppAppearance();
  const {
    language,
    setLanguage,
    error: languageError,
  } = useAppLanguage();
  const theme = useTheme();
  useColorScheme();

  return (
    <View style={styles.container}>
      <StoreHeader
        title="Explore your store"
        subtitle="Everything you need, just a tap away."
        eyebrow="MyTindahan · QUICK GUIDE"
      />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <View style={styles.heroCopy}>
            <ThemedText type="smallBold" style={styles.heroKicker}>
              YOUR NEIGHBORHOOD STORE
            </ThemedText>
            <ThemedText type="subtitle" style={styles.heroTitle}>
              Small shop,{'\n'}big heart.
            </ThemedText>
            <ThemedText type="small" style={styles.heroText}>
              A little care goes a long way. Use these shortcuts to keep your
              day running smoothly.
            </ThemedText>
          </View>
          <ThemedText style={styles.heroArt}>🧺</ThemedText>
        </View>

        <ThemedText type="smallBold" style={styles.sectionTitle}>
          Your store toolkit
        </ThemedText>
        <View style={styles.grid}>
          {SHORTCUTS.map((item) => (
            <Pressable
              key={item.title}
              onPress={() => router.push(item.route)}
              style={({ pressed }) => [
                styles.shortcut,
                pressed && styles.pressed,
              ]}>
              <View style={styles.iconBox}>
                <Image
                  source={item.image}
                  style={styles.icon}
                  resizeMode="contain"
                  accessibilityIgnoresInvertColors
                />
              </View>
              <ThemedText type="smallBold" style={styles.shortcutTitle}>
                {item.title}
              </ThemedText>
              <ThemedText type="small" style={styles.shortcutSubtitle}>
                {item.subtitle}
              </ThemedText>
              <ThemedText type="smallBold" style={styles.shortcutLink}>
                Open <ThemedText style={styles.arrow}>›</ThemedText>
              </ThemedText>
            </Pressable>
          ))}
        </View>

        <View style={styles.tipCard}>
          <ThemedText style={styles.tipIcon}>🌱</ThemedText>
          <View style={styles.tipCopy}>
            <ThemedText type="smallBold" style={styles.tipTitle}>
              A fresh start, every day
            </ThemedText>
            <ThemedText type="small" style={styles.tipText}>
              Check low stock, record deliveries, and keep customer balances
              current to stay ready for your neighbors.
            </ThemedText>
          </View>
        </View>
        <View style={styles.appearanceCard}>
          <View style={styles.appearanceCopy}>
            <ThemedText type="smallBold" style={styles.appearanceTitle}>
              App appearance
            </ThemedText>
            <ThemedText type="small" style={styles.appearanceDescription}>
              Choose the colors that feel comfortable in your store.
            </ThemedText>
          </View>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={
              language === 'tl' ? 'Hitsura ng app' : 'App appearance'
            }>
            <View style={styles.appearanceOptions}>
              {(['light', 'dark'] as const).map((scheme) => {
                const selected = colorScheme === scheme;
                return (
                  <Pressable
                    key={scheme}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => void setColorScheme(scheme)}
                    style={[
                      styles.appearanceOption,
                      selected && {
                        backgroundColor: theme.backgroundSelected,
                        borderColor: StoreColors.primary,
                      },
                    ]}>
                    <ThemedText
                      type="smallBold"
                      style={{
                        color: selected ? StoreColors.primary : theme.text,
                      }}>
                      {scheme === 'light' ? '☀  Light' : '☾  Dark'}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          </View>
          {appearanceError ? (
            <ThemedText type="small" style={styles.appearanceError}>
              Appearance setting error: {appearanceError}
            </ThemedText>
          ) : null}
        </View>
        <View style={styles.appearanceCard}>
          <View style={styles.appearanceCopy}>
            <ThemedText type="smallBold" style={styles.appearanceTitle}>
              App language
            </ThemedText>
            <ThemedText type="small" style={styles.appearanceDescription}>
              Choose the language used throughout the app.
            </ThemedText>
          </View>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={language === 'tl' ? 'Wika ng App' : 'App language'}>
            <View style={styles.appearanceOptions}>
              {(['en', 'tl'] as const).map((option) => {
                const selected = language === option;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => void setLanguage(option)}
                    style={[
                      styles.appearanceOption,
                      selected && {
                        backgroundColor: theme.backgroundSelected,
                        borderColor: StoreColors.primary,
                      },
                    ]}>
                    <ThemedText
                      type="smallBold"
                      style={{
                        color: selected ? StoreColors.primary : theme.text,
                      }}>
                      {option === 'en' ? 'English' : 'Tagalog'}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          </View>
          {languageError ? (
            <ThemedText type="small" style={styles.appearanceError}>
              Language setting error: {languageError}
            </ThemedText>
          ) : null}
        </View>
        <View style={styles.bottomSpace} />
      </ScrollView>
    </View>
  );
}

const styles = createAdaptiveStyles({
  container: { flex: 1, backgroundColor: StoreColors.background },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingBottom: 24,
  },
  hero: {
    minHeight: 178,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    padding: 18,
    borderRadius: 22,
    backgroundColor: StoreColors.pale,
    borderWidth: 1,
    borderColor: StoreColors.outline,
    shadowColor: StoreColors.shadow,
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  heroCopy: { flex: 1, gap: 7 },
  heroKicker: { color: StoreColors.primary, fontSize: 9, letterSpacing: 1 },
  heroTitle: { color: StoreColors.ink, fontSize: 25, lineHeight: 29, fontWeight: '800' },
  heroText: { maxWidth: 250, color: StoreColors.muted, fontSize: 12 },
  heroArt: { fontSize: 55, marginLeft: 4 },
  sectionTitle: {
    color: StoreColors.ink,
    fontSize: 17,
    marginTop: 22,
    marginBottom: 12,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  shortcut: {
    flexBasis: '47%',
    flexGrow: 1,
    minWidth: 145,
    minHeight: 194,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  pressed: { opacity: 0.78 },
  iconBox: {
    width: 82,
    height: 82,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    borderRadius: 16,
    backgroundColor: StoreColors.pale,
    overflow: 'hidden',
  },
  icon: { width: '100%', height: '100%' },
  shortcutTitle: { color: StoreColors.ink, fontSize: 13 },
  shortcutSubtitle: { flex: 1, color: StoreColors.muted, fontSize: 11 },
  shortcutLink: { marginTop: 10, color: StoreColors.primary, fontSize: 12 },
  arrow: { color: StoreColors.primary, fontSize: 18 },
  tipCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginTop: 18,
    padding: 16,
    borderRadius: 18,
    backgroundColor: StoreColors.surface,
    borderWidth: 1,
    borderColor: StoreColors.line,
  },
  tipIcon: { fontSize: 24 },
  tipCopy: { flex: 1, gap: 4 },
  tipTitle: { color: StoreColors.ink },
  tipText: { color: StoreColors.muted, fontSize: 12 },
  appearanceCard: {
    gap: 14,
    marginTop: 16,
    padding: 16,
    borderRadius: 18,
    backgroundColor: StoreColors.surface,
    borderWidth: 1,
    borderColor: StoreColors.line,
  },
  appearanceCopy: { gap: 4 },
  appearanceTitle: { color: StoreColors.ink },
  appearanceDescription: { color: StoreColors.muted, fontSize: 12 },
  appearanceOptions: { flexDirection: 'row', gap: 10 },
  appearanceOption: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 11,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.background,
  },
  appearanceError: { color: StoreColors.red },
  bottomSpace: { height: 90 },
});
