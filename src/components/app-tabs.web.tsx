import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
  TabListProps,
} from 'expo-router/ui';
import { Pressable, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import {
  createAdaptiveStyles,
  Spacing,
  StoreColors,
} from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

const TAB_SYMBOLS = {
  Home: { ios: 'house.fill', android: 'home', web: 'home' },
  Products: { ios: 'shippingbox.fill', android: 'inventory_2', web: 'inventory_2' },
  Customers: { ios: 'person.2.fill', android: 'group', web: 'group' },
  Utang: { ios: 'creditcard.fill', android: 'receipt_long', web: 'receipt_long' },
  Manage: { ios: 'square.grid.2x2.fill', android: 'dashboard', web: 'dashboard' },
  Explore: { ios: 'safari.fill', android: 'explore', web: 'explore' },
} as const;

export default function AppTabs() {
  useColorScheme();
  return (
    <Tabs>
      <TabSlot style={{ height: '100%' }} />
      <TabList asChild>
        <CustomTabList>
          <TabTrigger name="home" href="/home" asChild>
            <TabButton>Home</TabButton>
          </TabTrigger>
          <TabTrigger name="products" href="/products" asChild>
            <TabButton>Products</TabButton>
          </TabTrigger>
          <TabTrigger name="customers" href="/customers" asChild>
            <TabButton>Customers</TabButton>
          </TabTrigger>
          <TabTrigger name="utang" href="/utang" asChild>
            <TabButton>Utang</TabButton>
          </TabTrigger>
          <TabTrigger name="manage" href="/manage" asChild>
            <TabButton>Manage</TabButton>
          </TabTrigger>
          <TabTrigger name="explore" href="/explore" asChild>
            <TabButton>Explore</TabButton>
          </TabTrigger>
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

export function TabButton({ children, isFocused, ...props }: TabTriggerSlotProps) {
  useColorScheme();
  const { ref, ...pressableProps } = props;
  void ref;
  const iconName = TAB_SYMBOLS[String(children) as keyof typeof TAB_SYMBOLS];
  const color = isFocused ? StoreColors.primary : StoreColors.muted;

  return (
    <Pressable
      {...pressableProps}
      style={({ pressed }) => [
        styles.tabButton,
        isFocused && styles.tabButtonSelected,
        pressed && styles.pressed,
      ]}>
      <SymbolView name={iconName} size={20} tintColor={color} />
      <ThemedText
        type="small"
        numberOfLines={1}
        style={{
          color,
          fontSize: 10,
          fontWeight: isFocused ? '700' : '600',
        }}>
        {children}
      </ThemedText>
    </Pressable>
  );
}

export function CustomTabList(props: TabListProps) {
  return (
    <View {...props} style={styles.tabListContainer}>
      <ThemedView type="backgroundElement" style={styles.innerContainer}>
        {props.children}
      </ThemedView>
    </View>
  );
}

const styles = createAdaptiveStyles({
  tabListContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    alignItems: 'center',
  },
  innerContainer: {
    width: '100%',
    maxWidth: 600,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.two,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.one,
    backgroundColor: StoreColors.surface,
    borderWidth: 1,
    borderColor: StoreColors.outline,
    shadowColor: StoreColors.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  pressed: {
    opacity: 0.7,
  },
  tabButton: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: Spacing.one,
    paddingHorizontal: 2,
    borderRadius: 16,
  },
  tabButtonSelected: { backgroundColor: StoreColors.goldSoft },
});
