import { NativeTabs } from "expo-router/native-tabs";

/**
 * Bottom navigation following the MySariStore prototype:
 * Home · Products · Explore
 * White bar, purple active icon + label, muted gray for inactive tabs.
 */

const BRAND_PURPLE = "#4B1FA8";
const BRAND_LAVENDER = "#F1ECFA";
const MUTED = "#8B849A";

export default function AppTabs() {
  return (
    <NativeTabs
      backgroundColor="#FFFFFF"
      tintColor={BRAND_PURPLE}
      iconColor={{ default: MUTED, selected: BRAND_PURPLE }}
      indicatorColor={BRAND_LAVENDER}
      rippleColor={BRAND_LAVENDER}
      labelStyle={{
        default: { color: MUTED, fontSize: 11, fontWeight: "600" },
        selected: { color: BRAND_PURPLE, fontSize: 11, fontWeight: "700" },
      }}
    >
      <NativeTabs.Trigger name="home">
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "house", selected: "house.fill" }}
          md="home"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="products">
        <NativeTabs.Trigger.Label>Products</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "shippingbox", selected: "shippingbox.fill" }}
          md="inventory_2"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="explore">
        <NativeTabs.Trigger.Label>Explore</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "safari", selected: "safari.fill" }}
          md="explore"
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}