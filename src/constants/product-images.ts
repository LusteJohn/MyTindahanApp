import type { ImageSourcePropType } from "react-native";

export type ProductCatalogImage = {
  id: string;
  name: string;
  category: string;
  source: ImageSourcePropType;
};

export const PRODUCT_IMAGE_CATEGORIES = [
  "All",
  "Canned Goods",
  "Coffee",
  "Cooking Basics",
  "Juice",
  "Milk & Chocolate Drinks",
  "Noodles",
] as const;

export const PRODUCT_CATEGORY_ICONS: Record<
  (typeof PRODUCT_IMAGE_CATEGORIES)[number],
  ImageSourcePropType
> = {
  All: require("../../assets/images/category-icons/product.webp"),
  "Canned Goods": require("../../assets/images/category-icons/canned_goods.webp"),
  Coffee: require("../../assets/images/category-icons/coffee.webp"),
  "Cooking Basics": require("../../assets/images/category-icons/condiments.webp"),
  Juice: require("../../assets/images/category-icons/drinks.webp"),
  "Milk & Chocolate Drinks": require("../../assets/images/category-icons/drinks.webp"),
  Noodles: require("../../assets/images/category-icons/noodles.webp"),
};

export const PRODUCT_CATALOG_IMAGES: ProductCatalogImage[] = [
  { id: "catalog:canned_goods/555_tuna_adobo.jpg", name: "555 Tuna Adobo", category: "Canned Goods", source: require("../../assets/images/product_images/canned_goods/555_tuna_adobo.jpg") },
  { id: "catalog:canned_goods/555_tuna_afritada.jpg", name: "555 Tuna Afritada", category: "Canned Goods", source: require("../../assets/images/product_images/canned_goods/555_tuna_afritada.jpg") },
  { id: "catalog:canned_goods/555_tuna_caldereta.jpg", name: "555 Tuna Caldereta", category: "Canned Goods", source: require("../../assets/images/product_images/canned_goods/555_tuna_caldereta.jpg") },
  { id: "catalog:canned_goods/555_tuna_flakes_&_oil.jpeg", name: "555 Tuna Flakes & Oil", category: "Canned Goods", source: require("../../assets/images/product_images/canned_goods/555_tuna_flakes_and_oil.jpeg") },
  { id: "catalog:canned_goods/555_tuna_mechado.jpg", name: "555 Tuna Mechado", category: "Canned Goods", source: require("../../assets/images/product_images/canned_goods/555_tuna_mechado.jpg") },
  { id: "catalog:canned_goods/argentina_beef_loaf.jpeg", name: "Argentina Beef Loaf", category: "Canned Goods", source: require("../../assets/images/product_images/canned_goods/argentina_beef_loaf.jpeg") },
  { id: "catalog:canned_goods/argentina_corn_beef.jpeg", name: "Argentina Corn Beef", category: "Canned Goods", source: require("../../assets/images/product_images/canned_goods/argentina_corn_beef.jpeg") },
  { id: "catalog:canned_goods/argentina_meat_loaf.jpeg", name: "Argentina Meat Loaf", category: "Canned Goods", source: require("../../assets/images/product_images/canned_goods/argentina_meat_loaf.jpeg") },
  { id: "catalog:canned_goods/frescatuna-afritada-hero-img.png", name: "Frescatuna Afritada", category: "Canned Goods", source: require("../../assets/images/product_images/canned_goods/frescatuna-afritada-hero-img.png") },
  { id: "catalog:canned_goods/frescatuna-caldereta-hero-img.png", name: "Frescatuna Caldereta", category: "Canned Goods", source: require("../../assets/images/product_images/canned_goods/frescatuna-caldereta-hero-img.png") },
  { id: "catalog:canned_goods/frescatuna-mechado-hero-img.png", name: "Frescatuna Mechado", category: "Canned Goods", source: require("../../assets/images/product_images/canned_goods/frescatuna-mechado-hero-img.png") },
  { id: "catalog:canned_goods/lucky_7_corn_beef.png", name: "Lucky 7 Corn Beef", category: "Canned Goods", source: require("../../assets/images/product_images/canned_goods/lucky_7_corn_beef.png") },
  { id: "catalog:canned_goods/lucky_7_corn_beef_small.jpeg", name: "Lucky 7 Corn Beef Small", category: "Canned Goods", source: require("../../assets/images/product_images/canned_goods/lucky_7_corn_beef_small.jpeg") },
  { id: "catalog:canned_goods/swan_sardines_green.webp", name: "Swan Sardines Green", category: "Canned Goods", source: require("../../assets/images/product_images/canned_goods/swan_sardines_green.webp") },
  { id: "catalog:canned_goods/swan_sardines_red.webp", name: "Swan Sardines Red", category: "Canned Goods", source: require("../../assets/images/product_images/canned_goods/swan_sardines_red.webp") },
  { id: "catalog:Coffee/coffeemate_small.webp", name: "Coffeemate Small", category: "Coffee", source: require("../../assets/images/product_images/Coffee/coffeemate_small.webp") },
  { id: "catalog:Coffee/kopiko_back_single.jpeg", name: "Kopiko Back Single", category: "Coffee", source: require("../../assets/images/product_images/Coffee/kopiko_back_single.jpeg") },
  { id: "catalog:Coffee/kopiko_blanca_single.jpeg", name: "Kopiko Blanca Single", category: "Coffee", source: require("../../assets/images/product_images/Coffee/kopiko_blanca_single.jpeg") },
  { id: "catalog:Coffee/kopiko_blanca_twin_pack.jpeg", name: "Kopiko Blanca Twin Pack", category: "Coffee", source: require("../../assets/images/product_images/Coffee/kopiko_blanca_twin_pack.jpeg") },
  { id: "catalog:Coffee/kopiko_brown_single.jpeg", name: "Kopiko Brown Single", category: "Coffee", source: require("../../assets/images/product_images/Coffee/kopiko_brown_single.jpeg") },
  { id: "catalog:Coffee/kopiko_brown_twin_pack.jpeg", name: "Kopiko Brown Twin Pack", category: "Coffee", source: require("../../assets/images/product_images/Coffee/kopiko_brown_twin_pack.jpeg") },
  { id: "catalog:Coffee/nescafe_classic.webp", name: "Nescafe Classic", category: "Coffee", source: require("../../assets/images/product_images/Coffee/nescafe_classic.webp") },
  { id: "catalog:Coffee/nescafe_single_creamy_white.webp", name: "Nescafe Single Creamy White", category: "Coffee", source: require("../../assets/images/product_images/Coffee/nescafe_single_creamy_white.webp") },
  { id: "catalog:Coffee/nescafe_single_pack_org.webp", name: "Nescafe Single Pack Org", category: "Coffee", source: require("../../assets/images/product_images/Coffee/nescafe_single_pack_org.webp") },
  { id: "catalog:Coffee/nescafe_stick.webp", name: "Nescafe Stick", category: "Coffee", source: require("../../assets/images/product_images/Coffee/nescafe_stick.webp") },
  { id: "catalog:Coffee/nescafe_twin_pack_creamy_latte.webp", name: "Nescafe Twin Pack Creamy Latte", category: "Coffee", source: require("../../assets/images/product_images/Coffee/nescafe_twin_pack_creamy_latte.webp") },
  { id: "catalog:Coffee/nescafe_twin_pack_creamy_white.webp", name: "Nescafe Twin Pack Creamy White", category: "Coffee", source: require("../../assets/images/product_images/Coffee/nescafe_twin_pack_creamy_white.webp") },
  { id: "catalog:Coffee/nescafe_twin_pack_org.webp", name: "Nescafe Twin Pack Org", category: "Coffee", source: require("../../assets/images/product_images/Coffee/nescafe_twin_pack_org.webp") },
  { id: "catalog:Cooking Basics/coco_mama.jpg", name: "Coco Mama", category: "Cooking Basics", source: require("../../assets/images/product_images/Cooking Basics/coco_mama.jpg") },
  { id: "catalog:juice/nestea_apple.jpeg", name: "Nestea Apple", category: "Juice", source: require("../../assets/images/product_images/juice/nestea_apple.jpeg") },
  { id: "catalog:juice/nestea_lemon.webp", name: "Nestea Lemon", category: "Juice", source: require("../../assets/images/product_images/juice/nestea_lemon.webp") },
  { id: "catalog:juice/Tang_dalandan.webp", name: "Tang Dalandan", category: "Juice", source: require("../../assets/images/product_images/juice/Tang_dalandan.webp") },
  { id: "catalog:juice/Tang_orange.jpeg", name: "Tang Orange", category: "Juice", source: require("../../assets/images/product_images/juice/Tang_orange.jpeg") },
  { id: "catalog:juice/Tang_pineapple.jpeg", name: "Tang Pineapple", category: "Juice", source: require("../../assets/images/product_images/juice/Tang_pineapple.jpeg") },
  { id: "catalog:Milk & chocolate drinks/bearbrand.jpeg", name: "Bearbrand", category: "Milk & Chocolate Drinks", source: require("../../assets/images/product_images/Milk & chocolate drinks/bearbrand.jpeg") },
  { id: "catalog:Milk & chocolate drinks/birch_tree.jpeg", name: "Birch Tree", category: "Milk & Chocolate Drinks", source: require("../../assets/images/product_images/Milk & chocolate drinks/birch_tree.jpeg") },
  { id: "catalog:noodles/lucky_me_gocup-bulalo.webp", name: "Lucky Me Gocup Bulalo", category: "Noodles", source: require("../../assets/images/product_images/noodles/lucky_me_gocup-bulalo.webp") },
  { id: "catalog:noodles/lucky_me_go_cup-batchoy.png", name: "Lucky Me Go Cup Batchoy", category: "Noodles", source: require("../../assets/images/product_images/noodles/lucky_me_go_cup-batchoy.png") },
  { id: "catalog:noodles/lucky_me_go_spicy_cup-bulalo.webp", name: "Lucky Me Go Spicy Cup Bulalo", category: "Noodles", source: require("../../assets/images/product_images/noodles/lucky_me_go_spicy_cup-bulalo.webp") },
  { id: "catalog:noodles/lucky_me_instant_noodles_beef.webp", name: "Lucky Me Instant Noodles Beef", category: "Noodles", source: require("../../assets/images/product_images/noodles/lucky_me_instant_noodles_beef.webp") },
  { id: "catalog:noodles/lucky_me_instant_noodles_beef_spicy.webp", name: "Lucky Me Instant Noodles Beef Spicy", category: "Noodles", source: require("../../assets/images/product_images/noodles/lucky_me_instant_noodles_beef_spicy.webp") },
  { id: "catalog:noodles/lucky_me_instant_noodles_chicken.webp", name: "Lucky Me Instant Noodles Chicken", category: "Noodles", source: require("../../assets/images/product_images/noodles/lucky_me_instant_noodles_chicken.webp") },
  { id: "catalog:noodles/lucky_me_instant_noodles_jjamppong.png", name: "Lucky Me Instant Noodles Jjamppong", category: "Noodles", source: require("../../assets/images/product_images/noodles/lucky_me_instant_noodles_jjamppong.png") },
  { id: "catalog:noodles/lucky_me_pc_chilimansi.webp", name: "Lucky Me PC Chilimansi", category: "Noodles", source: require("../../assets/images/product_images/noodles/lucky_me_pc_chilimansi.webp") },
  { id: "catalog:noodles/lucky_me_pc_extra_hot_chili.webp", name: "Lucky Me PC Extra Hot Chili", category: "Noodles", source: require("../../assets/images/product_images/noodles/lucky_me_pc_extra_hot_chili.webp") },
  { id: "catalog:noodles/lucky_me_pc_kalamansi.webp", name: "Lucky Me PC Kalamansi", category: "Noodles", source: require("../../assets/images/product_images/noodles/lucky_me_pc_kalamansi.webp") },
  { id: "catalog:noodles/lucky_me_pc_org.webp", name: "Lucky Me PC Org", category: "Noodles", source: require("../../assets/images/product_images/noodles/lucky_me_pc_org.webp") },
  { id: "catalog:noodles/lucky_me_pc_sweet_&_spicy.webp", name: "Lucky Me PC Sweet & Spicy", category: "Noodles", source: require("../../assets/images/product_images/noodles/lucky_me_pc_sweet_and_spicy.webp") },
];

const productImageSources = new Map<string, ImageSourcePropType>(
  PRODUCT_CATALOG_IMAGES.map(({ id, source }) => [id, source]),
);

export function resolveProductImageSource(
  imageUri: string | null,
): ImageSourcePropType | undefined {
  if (!imageUri) return undefined;
  return productImageSources.get(imageUri) ?? { uri: imageUri };
}
