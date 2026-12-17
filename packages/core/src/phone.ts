/**
 * Phone number entry for sign-in and onboarding. PRESENTATION ONLY.
 *
 * Work Pulse decides whether a typed number matches an account (`PhoneNumber`
 * in Work Pulse; `docs/api/authentication.md`: "phone is matched as
 * normalized"). The pinned contract documents `login` only as "Email or phone
 * number" and does not list the accepted formats (CG-009). So the client does
 * as little as possible:
 *
 * - A number the user typed in international form ("+…" or "00…") is sent as
 *   typed (digits and the "+" only). The country selector does not apply.
 * - Otherwise the selected country's dialling code is added and one national
 *   trunk "0" is dropped: Egypt + "010 1234 5678" → "+201012345678".
 *
 * Arabic-Indic and Persian digits are converted to ASCII so the "0" and "00"
 * checks above work; Work Pulse accepts either. Nothing here decides whether a
 * number is valid or belongs to anyone.
 */

export interface CountryDialCode {
  /** ISO 3166-1 alpha-2, for Intl.DisplayNames (localised country names). */
  region: string;
  /** Country calling code, digits only. */
  dial: string;
}

/**
 * Egypt first: Work Pulse's format rules are written for Egyptian mobiles and
 * its businesses are in Egypt and the Gulf (brand discovery). The order of the
 * rest follows the Gulf, then the Levant. Calling codes are ITU E.164 facts.
 */
export const DIAL_CODES: readonly CountryDialCode[] = [
  { region: "EG", dial: "20" },
  { region: "SA", dial: "966" },
  { region: "AE", dial: "971" },
  { region: "KW", dial: "965" },
  { region: "QA", dial: "974" },
  { region: "BH", dial: "973" },
  { region: "OM", dial: "968" },
  { region: "JO", dial: "962" },
];

export const DEFAULT_DIAL_REGION = "EG";

const EASTERN_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

/** Arabic-Indic and Persian digits to ASCII; everything else unchanged. */
export function toAsciiDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, (digit) => {
    const eastern = EASTERN_DIGITS.indexOf(digit);
    return String(eastern >= 0 ? eastern : PERSIAN_DIGITS.indexOf(digit));
  });
}

export function findDialCode(region: string): CountryDialCode | undefined {
  return DIAL_CODES.find((entry) => entry.region === region);
}

/** Whether the typed number is already international ("+…" or "00…"). */
export function isInternationalInput(typed: string): boolean {
  const compact = toAsciiDigits(typed).replace(/[\s\-().]/g, "");
  return compact.startsWith("+") || compact.startsWith("00");
}

/**
 * The `login` value to send for a typed phone number. Returns null when no
 * digits were typed. A shape check only: Rails decides the rest.
 */
export function composePhoneLogin(region: string, typed: string): string | null {
  const ascii = toAsciiDigits(typed.trim());
  const digits = ascii.replace(/\D/g, "");
  if (digits.length === 0) return null;
  const compact = ascii.replace(/[\s\-().]/g, "");
  if (compact.startsWith("+")) return `+${digits}`;
  if (compact.startsWith("00")) return `+${digits.slice(2)}`;
  const country = findDialCode(region) ?? findDialCode(DEFAULT_DIAL_REGION);
  const national = digits.startsWith("0") ? digits.slice(1) : digits;
  return `+${country?.dial ?? ""}${national}`;
}

/** At least this many digits before "Continue" accepts a number (the shortest national numbers in DIAL_CODES). */
export const MIN_PHONE_DIGITS = 7;

/** A shape check for the Continue button: enough digits to be a phone number at all. */
export function hasEnoughPhoneDigits(typed: string): boolean {
  return toAsciiDigits(typed).replace(/\D/g, "").length >= MIN_PHONE_DIGITS;
}

/** A shape check for an email address: something@something. Rails decides the rest. */
export function looksLikeEmail(typed: string): boolean {
  return /^[^\s@]+@[^\s@]+$/.test(typed.trim());
}
