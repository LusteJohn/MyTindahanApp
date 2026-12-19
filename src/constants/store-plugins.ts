import Storage from "expo-sqlite/kv-store";

export type StorePluginId =
  | "restock-planner"
  | "profit-expenses"
  | "customer-loyalty"
  | "utang-follow-up";

const PLUGIN_ENABLED_KEYS: Record<StorePluginId, string> = {
  "restock-planner": "store.plugin.low-stock-watch.enabled",
  "profit-expenses": "store.plugin.profit-expenses.enabled",
  "customer-loyalty": "store.plugin.customer-loyalty.enabled",
  "utang-follow-up": "store.plugin.utang-follow-up.enabled",
};

export async function getStorePluginEnabled(
  plugin: StorePluginId,
): Promise<boolean> {
  return (
    (await Storage.getItemAsync(PLUGIN_ENABLED_KEYS[plugin])) === "true"
  );
}

export async function setStorePluginEnabled(
  plugin: StorePluginId,
  enabled: boolean,
): Promise<void> {
  await Storage.setItemAsync(PLUGIN_ENABLED_KEYS[plugin], String(enabled));
}

export async function getRestockPlannerEnabled(): Promise<boolean> {
  return getStorePluginEnabled("restock-planner");
}

export async function setRestockPlannerEnabled(
  enabled: boolean,
): Promise<void> {
  return setStorePluginEnabled("restock-planner", enabled);
}
