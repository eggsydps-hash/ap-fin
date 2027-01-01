export const APP_TIMEZONE = "Asia/Ho_Chi_Minh";

const isoDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Returns "today" as YYYY-MM-DD in Asia/Ho_Chi_Minh timezone.
 */
export function getTodayIsoDate(now: Date = new Date()): string {
  return isoDateFormatter.format(now);
}

/**
 * Parses a YYYY-MM-DD string into UTC midnight milliseconds for exact calendar
 * day arithmetic (immune to DST and local timezone offsets).
 */
export function parseIsoDateToUtcMs(isoDate: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    throw new Error(`Invalid ISO date: ${isoDate}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return Date.UTC(year, month - 1, day);
}

/**
 * Whole calendar days from `fromIso` to `toIso` (positive if `toIso` is later).
 */
export function diffDays(fromIso: string, toIso: string): number {
  const msPerDay = 86_400_000;
  return Math.round(
    (parseIsoDateToUtcMs(toIso) - parseIsoDateToUtcMs(fromIso)) / msPerDay,
  );
}

/**
 * Adds whole calendar days to a YYYY-MM-DD date string.
 */
export function addDays(isoDate: string, days: number): string {
  const ms = parseIsoDateToUtcMs(isoDate) + days * 86_400_000;
  const d = new Date(ms);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Returns the first and last calendar dates of the month containing `isoDate`.
 */
export function getMonthBounds(isoDate: string): {
  start: string;
  end: string;
} {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(isoDate);
  if (!match) {
    throw new Error(`Invalid ISO date: ${isoDate}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const end = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return { start, end };
}
