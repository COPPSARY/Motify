import { describe, expect, it } from "vitest";

import type { PromotionBanner } from "./projects-api";
import { promotionSale } from "./promotion-sale";

const BANNER: PromotionBanner = {
  id: "8d9e0cb1-0b6b-4f92-a17b-7972050e9433",
  title: "បញ្ចុះតម្លៃ ៥០% សម្រាប់ ១០០ នាក់ដំបូង!",
  message: "សូមប្រើកូដ MOTIFY50 នៅពេលទូទាត់ប្រាក់។",
  plan: null,
  audience: "all",
  ctaLabel: "បញ្ចុះតម្លៃ ៥០%",
  ctaUrl: "/pricing?promo=MOTIFY50",
  startsAt: "2026-10-10T00:00:00.000Z",
  endsAt: "2026-12-31T15:15:00.000Z",
};

describe("promotionSale", () => {
  it("takes the code and percent from the API's offer", () => {
    expect(
      promotionSale({ ...BANNER, offer: { code: "MOTIFY50", percent: 50 } }),
    ).toMatchObject({ code: "MOTIFY50", percent: 50 });
  });

  it("reads Khmer digits when the API sends no offer", () => {
    expect(promotionSale(BANNER)).toMatchObject({
      code: "MOTIFY50",
      percent: 50,
    });
  });

  it("reads plain digits too", () => {
    expect(
      promotionSale({ ...BANNER, title: "55% off for Black Friday" }),
    ).toMatchObject({ percent: 55 });
  });
});
