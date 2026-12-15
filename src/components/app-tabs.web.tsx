import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
  TabListProps,
} from 'expo-router/ui';
import { Pressable, View } from 'react-native';

import {
  createAdaptiveStyles,
  MaxContentWidth,
  Spacing,
  StoreColors,
} from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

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

  return (
    <Pressable
      {...pressableProps}
      style={({ pressed }) => [
        styles.tabButton,
        isFocused && styles.tabButtonSelected,
        pressed && styles.pressed,
      ]}>
      <ThemedText
        type="small"
        style={{ color: isFocused ? StoreColors.primary : StoreColors.muted }}>
        {children}
      </ThemedText>
    </Pressable>
  );
}

export function CustomTabList(props: TabListProps) {
  return (
    <View {...props} style={styles.tabListContainer}>
      <ThemedView type="backgroundElement" style={styles.innerContainer}>
        <ThemedText type="smallBold" style={styles.brandText}>MyTindahan</ThemedText>

        {props.children}
      </ThemedView>
    </View>
  );
}

const styles = createAdaptiveStyles({
  tabListContainer: {
    position: 'absolute',
    width: '100%',
    padding: Spacing.three,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  innerContainer: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 28,
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 1,
    gap: Spacing.two,
    maxWidth: MaxContentWidth,
    backgroundColor: StoreColors.surface,
    borderWidth: 1,
    borderColor: StoreColors.outline,
    shadowColor: StoreColors.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  brandText: {
    marginRight: 'auto',
    color: StoreColors.primary,
  },
  pressed: {
    opacity: 0.7,
  },
  tabButton: {
    minHeight: 40,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.two,
    borderRadius: 20,
  },
  tabButtonSelected: { backgroundColor: StoreColors.goldSoft },
});
