/**
 * Money and decimal formatting over the API's decimal strings (architecture §5.4).
 *
 * Rules (enforced by tests and an ESLint rule on this file):
 * - Amounts stay decimal strings end to end. They are handed to Intl.NumberFormat
 *   as strings, which formats them as exact decimals (no binary floating point).
 * - No arithmetic. The client never computes totals the API does not return;
 *   financial calculations stay in Rails.
 * - parseFloat and Number() are banned in this file.
 */
import type { FormatSettings } from "./locale";

/** A decimal string as the API sends it: optional minus, digits, optional fraction. */
export type DecimalString = string;

const DECIMAL_PATTERN = /^-?\d+(\.\d+)?$/;
const ISO_4217_PATTERN = /^[A-Z]{3}$/;

/** U+20C1, the new Saudi riyal sign. Neither brand font has it yet (typography.md). */
const SAUDI_RIYAL_SIGN = "\u20C1";

export function isDecimalString(value: unknown): value is DecimalString {
  return typeof value === "string" && DECIMAL_PATTERN.test(value);
}

export class InvalidDecimalError extends TypeError {
  override readonly name = "InvalidDecimalError";
  constructor(value: unknown) {
    super(`Expected a decimal string such as "1234.50", received ${JSON.stringify(value)}`);
  }
}

function assertDecimal(value: unknown): asserts value is DecimalString {
  if (!isDecimalString(value)) throw new InvalidDecimalError(value);
}

export interface MoneyFormatOptions {
  /** ISO 4217 code, from /me `business.currency`. */
  currency: string;
}

/**
 * Replaces U+20C1 with the written currency form that typography.md allows
 * ("SAR" / "ر.س") until a brand font carries the glyph. Exported for testing.
 */
export function withSupportedCurrencySymbol(parts: Intl.NumberFormatPart[], settings: FormatSettings): string {
  return parts
    .map((part) =>
      part.type === "currency" && part.value.includes(SAUDI_RIYAL_SIGN)
        ? part.value.replace(SAUDI_RIYAL_SIGN, settings.locale === "ar" ? "ر.س" : "SAR")
        : part.value,
    )
    .join("");
}

/** Formats an API money amount, such as "1234.50", for display. Never rounds for arithmetic. */
export function formatMoney(amount: DecimalString, options: MoneyFormatOptions, settings: FormatSettings): string {
  assertDecimal(amount);
  if (!ISO_4217_PATTERN.test(options.currency)) {
    throw new RangeError(`Expected an ISO 4217 currency code, received ${JSON.stringify(options.currency)}`);
  }
  const format = new Intl.NumberFormat(settings.locale, {
    style: "currency",
    currency: options.currency,
    numberingSystem: settings.numberingSystem,
  });
  return withSupportedCurrencySymbol(format.formatToParts(amount as Intl.StringNumericLiteral), settings);
}

export interface DecimalFormatOptions {
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
}

/** Formats a non-currency decimal string (for example hours) with grouping. */
export function formatDecimal(
  value: DecimalString,
  settings: FormatSettings,
  options: DecimalFormatOptions = {},
): string {
  assertDecimal(value);
  return new Intl.NumberFormat(settings.locale, {
    numberingSystem: settings.numberingSystem,
    ...options,
  }).format(value as Intl.StringNumericLiteral);
}
