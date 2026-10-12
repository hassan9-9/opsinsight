import { describe, expect, it } from "vitest";

import {
  DEMO_CATEGORIES,
  DEMO_PRODUCTS,
  DEMO_STORES,
  countSalesLines,
  dayQuantity,
  planLinesForCombo,
} from "./demo-catalog";
import {
  DEMO_FROM,
  DEMO_TO,
  LOW_STOCK_PRODUCT_COUNT,
  PROMOTION_MULTIPLIER,
  SALES_INSERT_BATCH_SIZE,
  batch,
  checkCount,
  createRng,
  eachMonday,
  eachUtcDay,
  inventoryQuantity,
  promotionMultiplier,
  seasonalFactor,
  trendFactor,
  weekdayFactor,
} from "./demo-patterns";

const DAY_COUNT = eachUtcDay(DEMO_FROM, DEMO_TO).length;

describe("demo pattern functions", () => {
  it("repeats the same sequence for a fixed seed", () => {
    const first = createRng(20260106);
    const second = createRng(20260106);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
    expect(createRng(1)()).not.toBe(createRng(2)());
  });

  it("makes Saturday busier than Tuesday", () => {
    const tuesday = new Date(Date.UTC(2025, 0, 7));
    const saturday = new Date(Date.UTC(2025, 0, 11));
    expect(tuesday.getUTCDay()).toBe(2);
    expect(saturday.getUTCDay()).toBe(6);
    expect(weekdayFactor(saturday)).toBeGreaterThan(weekdayFactor(tuesday));
  });

  it("peaks a category in its own month and softens the opposite season", () => {
    expect(seasonalFactor(7, 7)).toBeGreaterThan(seasonalFactor(1, 7));
    expect(seasonalFactor(1, 1)).toBeGreaterThan(seasonalFactor(7, 1));
  });

  it("holds declining products flat, then drops them in the last quarter", () => {
    const early = trendFactor("declining", 0, DAY_COUNT);
    const beforeDrop = trendFactor("declining", Math.floor(DAY_COUNT * 0.7), DAY_COUNT);
    const last = trendFactor("declining", DAY_COUNT - 1, DAY_COUNT);
    expect(early).toBe(1);
    expect(beforeDrop).toBe(1);
    expect(last).toBeLessThan(0.35);
  });

  it("grows the growing products across the year", () => {
    const first = trendFactor("growing", 0, DAY_COUNT);
    const last = trendFactor("growing", DAY_COUNT - 1, DAY_COUNT);
    expect(last).toBeGreaterThan(first);
    expect(trendFactor("flat", 200, DAY_COUNT)).toBe(1);
  });

  it("spikes quantity on occasional promotions and stays at 1 otherwise", () => {
    const values = Array.from({ length: 21 }, (_, dayIndex) => promotionMultiplier(dayIndex, 3));
    expect(values.filter((value) => value === PROMOTION_MULTIPLIER).length).toBeGreaterThan(0);
    expect(values.filter((value) => value === 1).length).toBeGreaterThan(0);
    expect(promotionMultiplier(4, 3)).toBe(promotionMultiplier(4, 3));
  });

  it("splits a day into two to four checks", () => {
    const counts = new Set(
      [0, 1, 2, 3, 4].flatMap((day) => [0, 1, 2].map((store) => checkCount(day, store, 0))),
    );
    for (const count of counts) {
      expect(count).toBeGreaterThanOrEqual(2);
      expect(count).toBeLessThanOrEqual(4);
    }
  });

  it("batches with a remainder and rejects a non-positive size", () => {
    expect(batch([1, 2, 3, 4, 5], SALES_INSERT_BATCH_SIZE)).toEqual([[1, 2, 3, 4, 5]]);
    expect(batch([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(batch([], 100)).toEqual([]);
    expect(() => batch([1], 0)).toThrow(/positive integer/);
  });

  it("covers 2025 and one snapshot per Monday", () => {
    expect(eachUtcDay(DEMO_FROM, DEMO_TO)).toHaveLength(365);
    const mondays = eachMonday(DEMO_FROM, DEMO_TO);
    expect(mondays.length).toBe(52);
    expect(mondays.every((day) => day.getUTCDay() === 1)).toBe(true);
  });
});

describe("demo catalog shape", () => {
  it("has 4 stores, 8 categories, and about 90 products with a few trends", () => {
    expect(DEMO_STORES).toHaveLength(4);
    expect(DEMO_CATEGORIES).toHaveLength(8);
    expect(DEMO_PRODUCTS.length).toBeGreaterThanOrEqual(80);
    expect(DEMO_PRODUCTS.length).toBeLessThanOrEqual(100);
    expect(DEMO_PRODUCTS.filter((product) => product.trend === "declining")).toHaveLength(3);
    expect(DEMO_PRODUCTS.filter((product) => product.trend === "growing")).toHaveLength(3);
  });

  it("sells less of a declining product at year end than in January", () => {
    const productIndex = DEMO_PRODUCTS.findIndex((product) => product.trend === "declining");
    const earlyDay = DEMO_FROM;
    const lateDay = DEMO_TO;
    const early =
      dayQuantity({
        day: earlyDay,
        dayIndex: 0,
        dayCount: DAY_COUNT,
        storeIndex: 0,
        productIndex,
      }) /
      promotionMultiplier(0, productIndex) /
      weekdayFactor(earlyDay);
    const late =
      dayQuantity({
        day: lateDay,
        dayIndex: DAY_COUNT - 1,
        dayCount: DAY_COUNT,
        storeIndex: 0,
        productIndex,
      }) /
      promotionMultiplier(DAY_COUNT - 1, productIndex) /
      weekdayFactor(lateDay);
    expect(late).toBeLessThan(early * 0.5);
  });

  it("plans one line per check and keeps net equal to gross", () => {
    const product = DEMO_PRODUCTS[0];
    const store = DEMO_STORES[0];
    if (!product || !store) throw new Error("catalog is empty");
    const lines = planLinesForCombo({
      day: DEMO_FROM,
      dayIndex: 0,
      dayCount: DAY_COUNT,
      storeIndex: 0,
      productIndex: 0,
      storeExternalId: store.externalId,
      productExternalId: product.externalId,
    });
    expect(lines).toHaveLength(checkCount(0, 0, 0));
    for (const line of lines) {
      expect(Number(line.quantity)).toBeGreaterThan(0);
      expect(line.netAmount).toBe(line.grossAmount);
      expect(line.checkRef).toContain(product.externalId);
    }
  });

  it("targets 300k to 500k sales lines", () => {
    const total = countSalesLines(DAY_COUNT, DEMO_STORES.length, DEMO_PRODUCTS.length);
    expect(total).toBeGreaterThanOrEqual(300_000);
    expect(total).toBeLessThanOrEqual(500_000);
  });

  it("puts a handful of products below reorder only on the latest snapshot", () => {
    const weekCount = eachMonday(DEMO_FROM, DEMO_TO).length;
    let latestLow = 0;
    let earlierLow = 0;
    for (let storeIndex = 0; storeIndex < DEMO_STORES.length; storeIndex += 1) {
      for (let productIndex = 0; productIndex < DEMO_PRODUCTS.length; productIndex += 1) {
        if (
          inventoryQuantity({
            productIndex,
            storeIndex,
            weekIndex: weekCount - 1,
            weekCount,
          }).belowReorder
        ) {
          latestLow += 1;
        }
        if (inventoryQuantity({ productIndex, storeIndex, weekIndex: 0, weekCount }).belowReorder) {
          earlierLow += 1;
        }
      }
    }
    expect(latestLow).toBe(LOW_STOCK_PRODUCT_COUNT);
    expect(earlierLow).toBe(0);
  });
});
