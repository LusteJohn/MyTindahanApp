import { NativeTabs } from "expo-router/native-tabs";
import { StoreColors } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";

/**
 * Bottom navigation following the MySariStore prototype:
 * Home · Products · Customers · Utang · Manage · Explore
 * Cream bar, fresh-green active state, and soft neutral inactive tabs.
 */

export default function AppTabs() {
  useColorScheme();
  return (
    <NativeTabs
      backgroundColor={StoreColors.background}
      tintColor={StoreColors.primary}
      iconColor={{ default: StoreColors.muted, selected: StoreColors.primary }}
      indicatorColor={StoreColors.greenSoft}
      rippleColor={StoreColors.greenSoft}
      labelStyle={{
        default: { color: StoreColors.muted, fontSize: 11, fontWeight: "600" },
        selected: { color: StoreColors.primary, fontSize: 11, fontWeight: "700" },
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

      <NativeTabs.Trigger name="customers">
        <NativeTabs.Trigger.Label>Customers</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "person.2", selected: "person.2.fill" }}
          md="group"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="utang">
        <NativeTabs.Trigger.Label>Utang</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "creditcard", selected: "creditcard.fill" }}
          md="receipt_long"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="manage">
        <NativeTabs.Trigger.Label>Manage</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "square.grid.2x2", selected: "square.grid.2x2.fill" }}
          md="dashboard"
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