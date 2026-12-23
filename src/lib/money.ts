import { market } from "@/config/brand";

/** ₹2 crore: the largest amount that fits a 32-bit integer of paise with headroom. */
export const MAX_PRICE_MINOR = 2_000_000_000;
export const MIN_PRICE_MINOR = 100;

export function formatMoney(minor: number, currency: string = market.currency): string {
  return new Intl.NumberFormat(market.locale, {
    style: "currency",
    currency,
    minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(minor / 100);
}

/** ₹1.2L / ₹3.4Cr style, for charts and tiles. */
export function formatMoneyCompact(minor: number, currency: string = market.currency): string {
  return new Intl.NumberFormat(market.locale, { style: "currency", currency, notation: "compact", maximumFractionDigits: 1 }).format(minor / 100);
}

export const toMinor = (major: number) => Math.round(major * 100);
export const toMajor = (minor: number) => minor / 100;

/** Splits a charge into the platform fee and the seller's share. Rounds in the seller's favour. */
export function splitFee(totalMinor: number, feeBps: number) {
  const feeMinor = Math.floor((totalMinor * feeBps) / 10_000);
  return { feeMinor, sellerShareMinor: totalMinor - feeMinor };
}
