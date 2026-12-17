import type { CalendarSystem, NumberingSystem } from "@3asb/core";

/**
 * PROVISIONAL. The numeral system and calendar are Deferred until the launch
 * market is chosen (FD-17). Until then the app uses Latin digits, as brand
 * decision T1 recommends for product UI (typography.md), and the Gregorian
 * calendar. This is the one place to change when FD-17 is decided.
 */
export const PROVISIONAL_NUMBERING_SYSTEM: NumberingSystem = "latn";
export const PROVISIONAL_CALENDAR: CalendarSystem = "gregory";
