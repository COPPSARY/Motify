import type { PromotionBanner } from "./projects-api";

/** A promotion that sells a promo code: the code from `?promo=` in its CTA URL, the percent from its copy. */
export interface PromotionSale {
  readonly code: string;
  readonly percent: number;
  readonly endsAt: number;
}

export function promotionSale(
  banner: PromotionBanner | null | undefined,
): PromotionSale | null {
  if (!banner?.ctaUrl) return null;
  const offer = banner.offer ?? null;
  const code =
    offer?.code ??
    new URL(banner.ctaUrl, "https://motify.invalid").searchParams
      .get("promo")
      ?.trim()
      .toUpperCase();
  if (!code) return null;
  // Khmer digits ("៥០%") read as the same number.
  const words = `${banner.title} ${banner.message}`.replace(/[០-៩]/g, (digit) =>
    String(digit.charCodeAt(0) - 0x17e0),
  );
  const percent = offer
    ? (offer.percent ?? 0)
    : Number(/(\d{1,3})\s*%/.exec(words)?.[1] ?? 0);
  return {
    code,
    percent: Math.min(percent, 100),
    endsAt: new Date(banner.endsAt).getTime(),
  };
}
