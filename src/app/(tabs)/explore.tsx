import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { StoreHeader } from '@/components/store-header';
import { translateText, useAppLanguage } from '@/components/app-language-provider';
import {
  createAdaptiveStyles,
  MaxContentWidth,
  StoreColors,
} from '@/constants/theme';
import {
  getStorePluginEnabled,
  setStorePluginEnabled,
  type StorePluginId,
} from '@/constants/store-plugins';
import { useAppAppearance } from '@/hooks/use-app-appearance';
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

const PLUGINS = [
  {
    id: 'restock-planner',
    title: 'Restock planner',
    description:
      'Review suggested order quantities and create supplier orders from the Products page.',
    host: 'Products page',
    route: '/products',
  },
  {
    id: 'profit-expenses',
    title: 'Profit & expenses',
    description:
      'Record operating expenses and compare sales, product costs, gross profit, and net profit.',
    host: 'Home page',
    route: '/home',
  },
  {
    id: 'customer-loyalty',
    title: 'Customer loyalty insights',
    description:
      'Spot frequent buyers, review purchase totals, and find customers for a friendly follow-up.',
    host: 'Customers page',
    route: '/customers',
  },
  {
    id: 'utang-follow-up',
    title: 'Utang follow-up',
    description:
      'See overdue and upcoming payments, with quick call and message actions.',
    host: 'Utang page',
    route: '/utang',
  },
] as const;

const PLUGIN_IDS: StorePluginId[] = [
  'restock-planner',
  'profit-expenses',
  'customer-loyalty',
  'utang-follow-up',
];

const EMPTY_PLUGIN_SETTINGS: Record<StorePluginId, boolean> = {
  'restock-planner': false,
  'profit-expenses': false,
  'customer-loyalty': false,
  'utang-follow-up': false,
};

async function readPluginSettings(): Promise<Record<StorePluginId, boolean>> {
  const [
    restockPlanner,
    profitExpenses,
    customerLoyalty,
    utangFollowUp,
  ] = await Promise.all(PLUGIN_IDS.map((id) => getStorePluginEnabled(id)));
  return {
    'restock-planner': restockPlanner,
    'profit-expenses': profitExpenses,
    'customer-loyalty': customerLoyalty,
    'utang-follow-up': utangFollowUp,
  };
}

export default function ExploreScreen() {
  const { colorScheme, setColorScheme, error: appearanceError } = useAppAppearance();
  const {
    language,
    setLanguage,
    error: languageError,
  } = useAppLanguage();
  const theme = useTheme();
  useColorScheme();
  const [pluginEnabled, setPluginEnabled] =
    useState<Record<StorePluginId, boolean>>(EMPTY_PLUGIN_SETTINGS);
  const [pluginSettingsLoading, setPluginSettingsLoading] = useState(true);
  const [pluginSettingsSaving, setPluginSettingsSaving] =
    useState<StorePluginId | null>(null);
  const [pluginSettingsError, setPluginSettingsError] = useState<string | null>(
    null,
  );

  async function loadPluginSettings() {
    setPluginSettingsLoading(true);
    setPluginSettingsError(null);
    try {
      setPluginEnabled(await readPluginSettings());
    } catch (error) {
      setPluginSettingsError(error instanceof Error ? error.message : String(error));
    } finally {
      setPluginSettingsLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    readPluginSettings()
      .then((settings) => {
        if (active) setPluginEnabled(settings);
      })
      .catch((error: unknown) => {
        if (active) {
          setPluginSettingsError(
            error instanceof Error ? error.message : String(error),
          );
        }
      })
      .finally(() => {
        if (active) setPluginSettingsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function togglePlugin(id: StorePluginId) {
    const nextEnabled = !pluginEnabled[id];
    setPluginSettingsSaving(id);
    setPluginSettingsError(null);
    try {
      await setStorePluginEnabled(id, nextEnabled);
      setPluginEnabled((current) => ({ ...current, [id]: nextEnabled }));
    } catch (error) {
      setPluginSettingsError(error instanceof Error ? error.message : String(error));
    } finally {
      setPluginSettingsSaving(null);
    }
  }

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
          Plugins
        </ThemedText>
        {PLUGINS.map((plugin) => (
          <PluginCard
            key={plugin.id}
            plugin={plugin}
            enabled={pluginEnabled[plugin.id]}
            loading={pluginSettingsLoading}
            saving={pluginSettingsSaving !== null}
            savingThis={pluginSettingsSaving === plugin.id}
            error={pluginSettingsError}
            onToggle={() => void togglePlugin(plugin.id)}
          />
        ))}
        {pluginSettingsError ? (
          <View style={styles.pluginErrorWrap}>
            <ThemedText type="small" style={styles.pluginError}>
              {translateText(
                'Plugin settings could not be loaded or saved:',
                language,
              )}{' '}
              {pluginSettingsError}
            </ThemedText>
            <Pressable
              accessibilityRole="button"
              onPress={() => void loadPluginSettings()}
              style={styles.pluginRetry}>
              <ThemedText type="smallBold" style={styles.pluginRetryText}>
                Retry
              </ThemedText>
            </Pressable>
          </View>
        ) : null}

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

type PluginDefinition = (typeof PLUGINS)[number];

function PluginCard({
  plugin,
  enabled,
  loading,
  saving,
  savingThis,
  error,
  onToggle,
}: {
  plugin: PluginDefinition;
  enabled: boolean;
  loading: boolean;
  saving: boolean;
  savingThis: boolean;
  error: string | null;
  onToggle: () => void;
}) {
  const disabled = loading || saving || error !== null;
  return (
    <View style={styles.pluginCard}>
      <View style={styles.pluginHeader}>
        <View style={styles.pluginCopy}>
          <ThemedText type="smallBold" style={styles.pluginTitle}>
            {plugin.title}
          </ThemedText>
          <ThemedText type="small" style={styles.pluginDescription}>
            {plugin.description}
          </ThemedText>
        </View>
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel={plugin.title}
          accessibilityState={{ checked: enabled, disabled }}
          disabled={disabled}
          onPress={onToggle}
          style={({ pressed }) => [
            styles.pluginToggle,
            enabled && styles.pluginToggleEnabled,
            pressed && styles.pressed,
          ]}>
          <ThemedText
            type="smallBold"
            style={[
              styles.pluginToggleText,
              enabled && styles.pluginToggleTextEnabled,
            ]}>
            {loading ? 'Loading…' : savingThis ? 'Saving…' : enabled ? 'Enabled' : 'Disabled'}
          </ThemedText>
        </Pressable>
      </View>
      <View style={styles.pluginFooter}>
        <ThemedText type="small" style={styles.pluginHost}>
          {plugin.host}
        </ThemedText>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(plugin.route)}
          style={styles.pluginRetry}>
          <ThemedText type="smallBold" style={styles.pluginRetryText}>
            Open
          </ThemedText>
        </Pressable>
      </View>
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
  pluginCard: {
    gap: 12,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  pluginHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pluginCopy: { flex: 1, gap: 5 },
  pluginTitle: { color: StoreColors.ink },
  pluginDescription: { color: StoreColors.muted, fontSize: 12 },
  pluginToggle: {
    minWidth: 84,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.background,
  },
  pluginToggleEnabled: {
    borderColor: StoreColors.primary,
    backgroundColor: StoreColors.greenSoft,
  },
  pluginToggleText: { color: StoreColors.muted },
  pluginToggleTextEnabled: { color: StoreColors.primary },
  pluginFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: StoreColors.line,
    paddingTop: 8,
  },
  pluginHost: { color: StoreColors.muted },
  pluginRetry: {
    minWidth: 56,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  pluginRetryText: { color: StoreColors.primary },
  pluginError: { color: StoreColors.red },
  pluginErrorWrap: { gap: 4, paddingHorizontal: 2 },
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
