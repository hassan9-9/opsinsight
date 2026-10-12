/**
 * Pure functions for the demo dataset. No database and no clock reads, so the same seed always
 * produces the same sales and inventory. The seed script in run.ts only assigns ids and inserts.
 */

export const DEMO_RANDOM_SEED = 20260106;
export const DEMO_DATASET_NAME = "Demo Restaurant Group";
export const SALES_INSERT_BATCH_SIZE = 5_000;
export const PROMOTION_MULTIPLIER = 3;
export const LOW_STOCK_PRODUCT_COUNT = 6;
export const LOW_STOCK_STORE_INDEX = 0;

/** Inclusive UTC range: calendar year 2025. Fixed so a re-seed does not shift with "today". */
export const DEMO_FROM = new Date(Date.UTC(2025, 0, 1));
export const DEMO_TO = new Date(Date.UTC(2025, 11, 31));

export type TrendKind = "flat" | "declining" | "growing";

const WEEKDAY_FACTORS = [1.35, 0.72, 0.8, 0.86, 0.94, 1.28, 1.42] as const;

export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Order-independent mix so one row does not depend on how many rows were generated before it. */
export function hash32(seed: number, a: number, b: number, c: number): number {
  let x = seed | 0;
  x = Math.imul(x ^ a, 0x9e3779b1);
  x = Math.imul(x ^ b, 0x85ebca6b);
  x = Math.imul(x ^ c, 0xc2b2ae35);
  x ^= x >>> 16;
  return x >>> 0;
}

export function jitter(seed: number, a: number, b: number, c: number): number {
  const rng = createRng(hash32(seed, a, b, c));
  return 0.95 + rng() * 0.1;
}

/** Sunday is the busiest; Tuesday is the quietest. Index matches Date.getUTCDay(). */
export function weekdayFactor(date: Date): number {
  return WEEKDAY_FACTORS[date.getUTCDay()] ?? 1;
}

/**
 * 1.28 in the category's peak month, falling to 0.80 six months away.
 * month and peakMonth are 1-12.
 */
export function seasonalFactor(month: number, peakMonth: number): number {
  const distance = Math.min(Math.abs(month - peakMonth), 12 - Math.abs(month - peakMonth));
  return 1.28 - distance * 0.08;
}

/**
 * Declining products stay flat for three quarters, then fall to 0.30 by year end.
 * Growing products rise steadily from 0.65 to 1.55. Flat products stay at 1.
 */
export function trendFactor(trend: TrendKind, dayIndex: number, dayCount: number): number {
  const t = dayCount <= 1 ? 1 : dayIndex / (dayCount - 1);
  if (trend === "flat") return 1;
  if (trend === "growing") return 0.65 + 0.9 * t;
  if (t < 0.75) return 1;
  const quarterProgress = (t - 0.75) / 0.25;
  return 1 - 0.7 * quarterProgress;
}

/** About one product-day in 21 is a quantity spike. The rest return 1. */
export function promotionMultiplier(dayIndex: number, productIndex: number): number {
  const bucket = hash32(DEMO_RANDOM_SEED, dayIndex, productIndex, 7) % 21;
  return bucket === 0 ? PROMOTION_MULTIPLIER : 1;
}

/** Two, three, or four checks for a store/product/day. The mix targets ~3 lines on average. */
export function checkCount(dayIndex: number, storeIndex: number, productIndex: number): number {
  const bucket = hash32(DEMO_RANDOM_SEED, dayIndex, storeIndex, productIndex) % 100;
  if (bucket < 25) return 2;
  if (bucket < 80) return 3;
  return 4;
}

export function eachUtcDay(from: Date, to: Date): Date[] {
  const days: Date[] = [];
  for (let time = from.getTime(); time <= to.getTime(); time += 86_400_000) {
    days.push(new Date(time));
  }
  return days;
}

export function eachMonday(from: Date, to: Date): Date[] {
  return eachUtcDay(from, to).filter((day) => day.getUTCDay() === 1);
}

export function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function toDecimal(value: number): string {
  return value.toFixed(4);
}

export function batch<T>(items: readonly T[], size: number): T[][] {
  if (!Number.isInteger(size) || size < 1) {
    throw new Error("batch size must be a positive integer");
  }
  const batches: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    batches.push(items.slice(index, index + size));
  }
  return batches;
}

export function inventoryQuantity(input: {
  productIndex: number;
  storeIndex: number;
  weekIndex: number;
  weekCount: number;
}): { onHandQty: string; reorderLevel: string; belowReorder: boolean } {
  const reorder = 20 + (input.productIndex % 6) * 4;
  const latest = input.weekIndex === input.weekCount - 1;
  const flagged =
    latest &&
    input.storeIndex === LOW_STOCK_STORE_INDEX &&
    input.productIndex < LOW_STOCK_PRODUCT_COUNT;
  const onHand = flagged ? reorder * 0.4 : reorder * (1.6 + (input.productIndex % 3) * 0.15);
  return {
    onHandQty: toDecimal(onHand),
    reorderLevel: toDecimal(reorder),
    belowReorder: onHand < reorder,
  };
}
