import {
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import {
  translateText,
  useAppLanguage,
} from "@/components/app-language-provider";
import { createAdaptiveStyles, StoreColors } from "@/constants/theme";

type StoreSkeletonVariant = "dashboard" | "list" | "product-grid" | "records";

const BLOCK = "#E6EFEA";

function SkeletonBlock({
  style,
}: {
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.block, style]} />;
}

function ProductGridSkeleton() {
  return (
    <>
      <SkeletonBlock style={styles.heading} />
      <View style={styles.productGrid}>
        {Array.from({ length: 6 }, (_, index) => (
          <View key={index} style={styles.productCard}>
            <SkeletonBlock style={styles.productPhoto} />
            <View style={styles.productInfo}>
              <SkeletonBlock style={styles.lineWide} />
              <SkeletonBlock style={styles.lineMedium} />
              <SkeletonBlock style={styles.lineShort} />
            </View>
            <SkeletonBlock style={styles.productButton} />
          </View>
        ))}
      </View>
    </>
  );
}

function ListSkeleton() {
  return (
    <View>
      {Array.from({ length: 6 }, (_, index) => (
        <View key={index} style={styles.listRow}>
          <SkeletonBlock style={styles.avatar} />
          <View style={styles.listCopy}>
            <SkeletonBlock style={styles.lineWide} />
            <SkeletonBlock style={styles.lineMedium} />
          </View>
          <SkeletonBlock style={styles.trailing} />
        </View>
      ))}
    </View>
  );
}

function DashboardSkeleton() {
  return (
    <>
      <SkeletonBlock style={styles.dashboardHero} />
      <View style={styles.dashboardGrid}>
        {Array.from({ length: 4 }, (_, index) => (
          <View key={index} style={styles.statCard}>
            <SkeletonBlock style={styles.statLabel} />
            <SkeletonBlock style={styles.statValue} />
          </View>
        ))}
      </View>
      <SkeletonBlock style={styles.dashboardHeading} />
      <View style={styles.actionGrid}>
        {Array.from({ length: 3 }, (_, index) => (
          <SkeletonBlock key={index} style={styles.actionCard} />
        ))}
      </View>
      <SkeletonBlock style={styles.dashboardHeading} />
      <ListSkeleton />
    </>
  );
}

function RecordsSkeleton() {
  return (
    <View>
      {Array.from({ length: 5 }, (_, index) => (
        <View key={index} style={styles.recordCard}>
          <View style={styles.listCopy}>
            <SkeletonBlock style={styles.lineWide} />
            <SkeletonBlock style={styles.lineMedium} />
          </View>
          <SkeletonBlock style={styles.trailing} />
        </View>
      ))}
    </View>
  );
}

export function StoreSkeleton({
  variant,
}: {
  variant: StoreSkeletonVariant;
}) {
  const { language } = useAppLanguage();
  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      accessibilityRole="progressbar"
      accessibilityLabel={translateText("Loading content", language)}
    >
      {variant === "product-grid" ? <ProductGridSkeleton /> : null}
      {variant === "list" ? <ListSkeleton /> : null}
      {variant === "dashboard" ? <DashboardSkeleton /> : null}
      {variant === "records" ? <RecordsSkeleton /> : null}
    </ScrollView>
  );
}

export function StoreSkeletonOverlay({
  variant,
}: {
  variant: StoreSkeletonVariant;
}) {
  return (
    <View style={styles.overlay}>
      <StoreSkeleton variant={variant} />
    </View>
  );
}

const styles = createAdaptiveStyles({
  container: { flex: 1, width: "100%" },
  content: {
    flexGrow: 1,
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 24,
  },
  block: {
    borderRadius: 8,
    backgroundColor: BLOCK,
  },
  heading: {
    width: "42%",
    height: 17,
    marginHorizontal: 4,
    marginBottom: 14,
  },
  productGrid: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
  },
  productCard: {
    width: "48%",
    overflow: "hidden",
    borderRadius: 19,
    borderWidth: 1,
    borderColor: StoreColors.line,
    backgroundColor: StoreColors.surface,
  },
  productPhoto: {
    width: "100%",
    aspectRatio: 1.18,
    borderRadius: 0,
  },
  productInfo: { padding: 11, gap: 8 },
  lineWide: { width: "82%", height: 11 },
  lineMedium: { width: "58%", height: 10 },
  lineShort: { width: "40%", height: 10 },
  productButton: {
    height: 36,
    marginHorizontal: 11,
    marginBottom: 11,
    borderRadius: 12,
  },
  listRow: {
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: StoreColors.line,
  },
  avatar: { width: 52, height: 52, borderRadius: 16 },
  listCopy: { flex: 1, gap: 9 },
  trailing: { width: 46, height: 12, borderRadius: 6 },
  dashboardHero: {
    width: "100%",
    height: 150,
    marginBottom: 14,
    borderRadius: 22,
  },
  dashboardGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
  },
  statCard: {
    width: "48%",
    height: 78,
    justifyContent: "space-between",
    padding: 13,
    borderWidth: 1,
    borderColor: StoreColors.line,
    borderRadius: 18,
    backgroundColor: StoreColors.surface,
  },
  statLabel: { width: "58%", height: 9 },
  statValue: { width: "38%", height: 18 },
  dashboardHeading: {
    width: "36%",
    height: 16,
    marginTop: 22,
    marginBottom: 12,
  },
  actionGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 9,
  },
  actionCard: { flex: 1, height: 82, borderRadius: 16 },
  recordCard: {
    minHeight: 78,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: StoreColors.line,
    borderRadius: 16,
    backgroundColor: StoreColors.surface,
  },
  overlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 1,
    backgroundColor: StoreColors.background,
  },
});
