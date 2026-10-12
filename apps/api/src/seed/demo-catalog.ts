import {
  DEMO_RANDOM_SEED,
  type TrendKind,
  checkCount,
  jitter,
  promotionMultiplier,
  seasonalFactor,
  trendFactor,
  weekdayFactor,
} from "./demo-patterns";

export const DEMO_STORES = [
  { externalId: "store-downtown", name: "Downtown Flagship", factor: 1.15 },
  { externalId: "store-harbor", name: "Harbor Mall", factor: 1 },
  { externalId: "store-airport", name: "Airport Kiosk", factor: 0.65 },
  { externalId: "store-campus", name: "University Campus", factor: 0.9 },
] as const;

const DECLINING = new Set(["Pepperoni Pizza", "Iced Latte", "Chocolate Cake"]);
const GROWING = new Set(["Cold Brew", "Matcha Latte", "Avocado Toast"]);

type CategorySpec = {
  name: string;
  peakMonth: number;
  price: number;
  costRatio: number;
  demand: number;
  names: readonly string[];
};

const CATEGORIES: readonly CategorySpec[] = [
  {
    name: "Hot Drinks",
    peakMonth: 1,
    price: 4.5,
    costRatio: 0.22,
    demand: 26,
    names: [
      "Espresso",
      "Americano",
      "Cappuccino",
      "Latte",
      "Flat White",
      "Mocha",
      "Hot Chocolate",
      "Chai Latte",
      "Black Tea",
      "Matcha Latte",
      "Macchiato",
      "Cortado",
    ],
  },
  {
    name: "Cold Drinks",
    peakMonth: 7,
    price: 5.25,
    costRatio: 0.24,
    demand: 24,
    names: [
      "Iced Latte",
      "Iced Americano",
      "Cold Brew",
      "Iced Tea",
      "Lemonade",
      "Orange Juice",
      "Sparkling Water",
      "Cola",
      "Iced Mocha",
      "Berry Smoothie",
      "Vanilla Milkshake",
      "Arnold Palmer",
    ],
  },
  {
    name: "Bakery",
    peakMonth: 11,
    price: 4.75,
    costRatio: 0.32,
    demand: 14,
    names: [
      "Butter Croissant",
      "Almond Croissant",
      "Pain au Chocolat",
      "Blueberry Muffin",
      "Banana Bread",
      "Cinnamon Roll",
      "Plain Bagel",
      "Sourdough Slice",
      "Chocolate Chip Cookie",
      "Walnut Brownie",
      "Raisin Scone",
      "Soft Pretzel",
    ],
  },
  {
    name: "Mains",
    peakMonth: 6,
    price: 16.5,
    costRatio: 0.38,
    demand: 11,
    names: [
      "Margherita Pizza",
      "Pepperoni Pizza",
      "Grilled Chicken Plate",
      "Beef Burger",
      "Veggie Burger",
      "Caesar Salad",
      "Club Sandwich",
      "Pasta Alfredo",
      "Fish and Chips",
      "Steak Frites",
      "Chicken Wrap",
      "Mushroom Risotto",
    ],
  },
  {
    name: "Sides",
    peakMonth: 6,
    price: 5.5,
    costRatio: 0.3,
    demand: 16,
    names: [
      "French Fries",
      "Sweet Potato Fries",
      "Side Salad",
      "Onion Rings",
      "Soup of the Day",
      "Garlic Bread",
      "Coleslaw",
      "Hummus Plate",
      "Mozzarella Sticks",
      "Fruit Cup",
      "Mac and Cheese",
    ],
  },
  {
    name: "Desserts",
    peakMonth: 12,
    price: 7.25,
    costRatio: 0.28,
    demand: 8,
    names: [
      "Cheesecake",
      "Tiramisu",
      "Apple Pie",
      "Ice Cream Scoop",
      "Chocolate Cake",
      "Panna Cotta",
      "Creme Brulee",
      "Baklava",
      "Affogato",
      "Cookie Dough Bite",
      "Fruit Tart",
    ],
  },
  {
    name: "Breakfast",
    peakMonth: 3,
    price: 11.5,
    costRatio: 0.34,
    demand: 10,
    names: [
      "Eggs Benedict",
      "Avocado Toast",
      "Pancake Stack",
      "Ham Omelette",
      "Breakfast Burrito",
      "Granola Bowl",
      "French Toast",
      "Oatmeal",
      "Breakfast Sandwich",
      "Yogurt Parfait",
    ],
  },
  {
    name: "Retail",
    peakMonth: 7,
    price: 3.25,
    costRatio: 0.55,
    demand: 9,
    names: [
      "Bottled Water",
      "Potato Chips",
      "Chocolate Bar",
      "Granola Bar",
      "Chewing Gum",
      "Sparkling Can",
      "Packaged Cookie",
      "Mixed Nuts",
      "Trail Mix",
      "Coffee Beans Bag",
    ],
  },
];

export type DemoCategory = {
  name: string;
  peakMonth: number;
};

export type DemoProduct = {
  externalId: string;
  name: string;
  categoryName: string;
  unitPrice: string;
  unitCost: string;
  trend: TrendKind;
  baseDemand: number;
  peakMonth: number;
};

function money(value: number): string {
  return value.toFixed(4);
}

function trendFor(name: string): TrendKind {
  if (DECLINING.has(name)) return "declining";
  if (GROWING.has(name)) return "growing";
  return "flat";
}

export const DEMO_CATEGORIES: readonly DemoCategory[] = CATEGORIES.map((category) => ({
  name: category.name,
  peakMonth: category.peakMonth,
}));

export const DEMO_PRODUCTS: readonly DemoProduct[] = CATEGORIES.flatMap((category) =>
  category.names.map((name, index) => ({
    name,
    categoryName: category.name,
    unitPrice: money(category.price + index * 0.35),
    unitCost: money((category.price + index * 0.35) * category.costRatio),
    trend: trendFor(name),
    baseDemand: category.demand,
    peakMonth: category.peakMonth,
  })),
).map((product, index) => ({
  ...product,
  externalId: `sku-${String(index + 1).padStart(3, "0")}`,
}));

export function storeFactor(storeIndex: number): number {
  return DEMO_STORES[storeIndex]?.factor ?? 1;
}

/** Daily quantity for one store and product, before it is split across checks. */
export function dayQuantity(input: {
  day: Date;
  dayIndex: number;
  dayCount: number;
  storeIndex: number;
  productIndex: number;
}): number {
  const product = DEMO_PRODUCTS[input.productIndex];
  if (!product) return 0;
  const month = input.day.getUTCMonth() + 1;
  return (
    product.baseDemand *
    storeFactor(input.storeIndex) *
    weekdayFactor(input.day) *
    seasonalFactor(month, product.peakMonth) *
    trendFactor(product.trend, input.dayIndex, input.dayCount) *
    promotionMultiplier(input.dayIndex, input.productIndex) *
    jitter(DEMO_RANDOM_SEED, input.dayIndex, input.storeIndex, input.productIndex)
  );
}

export function countSalesLines(
  dayCount: number,
  storeCount: number,
  productCount: number,
): number {
  let total = 0;
  for (let dayIndex = 0; dayIndex < dayCount; dayIndex += 1) {
    for (let storeIndex = 0; storeIndex < storeCount; storeIndex += 1) {
      for (let productIndex = 0; productIndex < productCount; productIndex += 1) {
        total += checkCount(dayIndex, storeIndex, productIndex);
      }
    }
  }
  return total;
}

export type PlannedLine = {
  quantity: string;
  netAmount: string;
  grossAmount: string;
  checkRef: string;
};

/** Split one store/product/day into check-level lines. Net equals gross: promotions change quantity. */
export function planLinesForCombo(input: {
  day: Date;
  dayIndex: number;
  dayCount: number;
  storeIndex: number;
  productIndex: number;
  storeExternalId: string;
  productExternalId: string;
}): PlannedLine[] {
  const product = DEMO_PRODUCTS[input.productIndex];
  if (!product) return [];
  const checks = checkCount(input.dayIndex, input.storeIndex, input.productIndex);
  const perCheck = dayQuantity(input) / checks;
  const unitPrice = Number(product.unitPrice);
  const date = input.day.toISOString().slice(0, 10);
  return Array.from({ length: checks }, (_, lineIndex) => {
    const quantity = perCheck.toFixed(4);
    const amount = (perCheck * unitPrice).toFixed(4);
    return {
      quantity,
      netAmount: amount,
      grossAmount: amount,
      checkRef: `CHK-${date}-${input.storeExternalId}-${input.productExternalId}-${lineIndex + 1}`,
    };
  });
}
