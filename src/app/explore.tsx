import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { StoreHeader } from '@/components/store-header';
import { MaxContentWidth, StoreColors } from '@/constants/theme';

const SHORTCUTS = [
  {
    icon: '🥬',
    title: 'Products & stock',
    subtitle: 'Keep shelves fresh and inventory up to date.',
    route: '/products',
  },
  {
    icon: '🧑‍🤝‍🧑',
    title: 'Customers & credit',
    subtitle: 'Look after your regulars and track balances.',
    route: '/customers',
  },
  {
    icon: '📦',
    title: 'Suppliers & orders',
    subtitle: 'Manage suppliers and incoming stock.',
    route: '/manage',
  },
  {
    icon: '🧾',
    title: 'Sales & staff',
    subtitle: 'Review sales and manage your store team.',
    route: '/manage',
  },
] as const;

export default function ExploreScreen() {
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
                <ThemedText style={styles.icon}>{item.icon}</ThemedText>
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
        <View style={styles.bottomSpace} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: StoreColors.background },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    marginTop: -20,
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
    backgroundColor: '#DDF2E8',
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
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    borderRadius: 15,
    backgroundColor: StoreColors.pale,
  },
  icon: { fontSize: 23 },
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
  bottomSpace: { height: 90 },
});
