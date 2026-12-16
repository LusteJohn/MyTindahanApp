import { NativeTabs } from "expo-router/native-tabs";
import { Colors, StoreColors } from "@/constants/theme";
import { translateText, useAppLanguage } from "@/components/app-language-provider";
import { useColorScheme } from "@/hooks/use-color-scheme";

/** Warm, rounded navigation for the MyTindahan storefront. */

export default function AppTabs() {
  const colorScheme = useColorScheme();
  const { language } = useAppLanguage();
  return (
    <NativeTabs
      backgroundColor={Colors[colorScheme].background}
      tintColor={StoreColors.primary}
      iconColor={{ default: StoreColors.muted, selected: StoreColors.primary }}
      indicatorColor={StoreColors.goldSoft}
      rippleColor={StoreColors.pale}
      labelVisibilityMode="labeled"
      backBehavior="history"
      labelStyle={{
        default: { color: StoreColors.muted, fontSize: 11, fontWeight: "600" },
        selected: { color: StoreColors.ink, fontSize: 11, fontWeight: "700" },
      }}
    >
      <NativeTabs.Trigger name="home">
        <NativeTabs.Trigger.Label>{translateText("Home", language)}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "house", selected: "house.fill" }}
          md="home"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="products">
        <NativeTabs.Trigger.Label>{translateText("Products", language)}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "shippingbox", selected: "shippingbox.fill" }}
          md="inventory_2"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="customers">
        <NativeTabs.Trigger.Label>{translateText("Customers", language)}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "person.2", selected: "person.2.fill" }}
          md="group"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="utang">
        <NativeTabs.Trigger.Label>{translateText("Utang", language)}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "creditcard", selected: "creditcard.fill" }}
          md="receipt_long"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="manage">
        <NativeTabs.Trigger.Label>{translateText("Manage", language)}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "square.grid.2x2", selected: "square.grid.2x2.fill" }}
          md="dashboard"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="explore">
        <NativeTabs.Trigger.Label>{translateText("Explore", language)}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "safari", selected: "safari.fill" }}
          md="explore"
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}