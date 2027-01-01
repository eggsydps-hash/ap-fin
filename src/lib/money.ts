import type { Currency } from "@/db/schema";

export const CURRENCY_DECIMALS: Record<Currency, number> = {
  USD: 2,
  VND: 0,
};

/**
 * Converts a minor-unit integer amount to VND integer minor units using the
 * saved fxRateToVnd on the record (VND per 1 USD, or 1 for VND).
 * Uses integer math only: USD cents * fxRateToVnd / 100, rounded half away from zero.
 */
export function toVndMinorUnits(
  amountMinor: number,
  currency: Currency,
  fxRateToVnd: number,
): number {
  if (!Number.isInteger(amountMinor)) {
    throw new Error("Money amount must be an integer in minor units.");
  }
  if (!Number.isInteger(fxRateToVnd) || fxRateToVnd <= 0) {
    throw new Error("fxRateToVnd must be a positive integer.");
  }
  if (currency === "VND") return amountMinor;

  // Avoid floats: integer division with half-up rounding on magnitude.
  const scaled = amountMinor * fxRateToVnd;
  const sign = scaled < 0 ? -1 : 1;
  const absScaled = Math.abs(scaled);
  const rounded = Math.floor((absScaled + 50) / 100);
  return sign * rounded;
}

/**
 * Formats an integer minor-unit amount for display with tabular numerals.
 * Never performs floating-point arithmetic on money storage values.
 */
export function formatMoney(
  amountMinor: number,
  currency: Currency,
  options: { compact?: boolean } = {},
): string {
  const safeMinor = Math.trunc(amountMinor);
  const isNegative = safeMinor < 0;
  const absMinor = Math.abs(safeMinor);

  if (currency === "VND") {
    const formatted = absMinor.toLocaleString("en-US");
    return `${isNegative ? "-" : ""}${formatted} ₫`;
  }

  const dollars = Math.floor(absMinor / 100);
  const cents = absMinor % 100;
  const dollarsFormatted = dollars.toLocaleString("en-US");
  if (options.compact && cents === 0) {
    return `${isNegative ? "-" : ""}$${dollarsFormatted}`;
  }
  const centsFormatted = String(cents).padStart(2, "0");
  return `${isNegative ? "-" : ""}$${dollarsFormatted}.${centsFormatted}`;
}

/**
 * Parses a decimal/formatted currency string into integer minor units without
 * using floating-point multiplication (handles "$1,250.50", "1.500.000", "40đ").
 * Returns null if the input is not a valid finite amount.
 */
export function parseMoneyToMinorUnits(
  raw: string,
  currency: Currency,
): number | null {
  const cleaned = raw
    .trim()
    .replaceAll("$", "")
    .replaceAll("₫", "")
    .replaceAll("đ", "")
    .replaceAll("Đ", "")
    .replaceAll("USD", "")
    .replaceAll("VND", "")
    .replaceAll(/\s+/g, "");

  if (!cleaned) return null;

  const isNegative = cleaned.startsWith("-");
  const unsigned = isNegative ? cleaned.slice(1) : cleaned;
  if (!/^\d[\d.,]*$/.test(unsigned)) return null;

  if (currency === "VND") {
    // Strip thousands separators (dots or commas). Reject fractional dong.
    const digitsOnly = unsigned.replaceAll(/[.,]/g, "");
    if (!/^\d+$/.test(digitsOnly)) return null;
    const value = Number(digitsOnly);
    if (!Number.isSafeInteger(value)) return null;
    return isNegative ? -value : value;
  }

  // USD: determine decimal separator.
  // If both "." and "," appear, the rightmost one is the decimal separator.
  const lastDot = unsigned.lastIndexOf(".");
  const lastComma = unsigned.lastIndexOf(",");
  let intPart = unsigned;
  let fracPart = "";

  if (lastDot !== -1 && lastComma !== -1) {
    const decIndex = Math.max(lastDot, lastComma);
    intPart = unsigned.slice(0, decIndex).replaceAll(/[.,]/g, "");
    fracPart = unsigned.slice(decIndex + 1);
  } else if (lastDot !== -1 || lastComma !== -1) {
    const sepIndex = Math.max(lastDot, lastComma);
    const sep = unsigned[sepIndex] ?? ".";
    const occurrences = unsigned.split(sep).length - 1;
    const after = unsigned.slice(sepIndex + 1);
    if (occurrences === 1 && after.length <= 2) {
      intPart = unsigned.slice(0, sepIndex);
      fracPart = after;
    } else if (occurrences >= 1 && after.length === 3) {
      intPart = unsigned.replaceAll(sep, "");
      fracPart = "";
    } else {
      return null;
    }
  }

  if (!/^\d+$/.test(intPart) || (fracPart && !/^\d{1,2}$/.test(fracPart))) {
    return null;
  }

  const cents = Number(fracPart.padEnd(2, "0"));
  const dollars = Number(intPart);
  const total = dollars * 100 + cents;
  if (!Number.isSafeInteger(total)) return null;
  return isNegative ? -total : total;
}
