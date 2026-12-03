import {
  addDays as addDaysToDate,
  differenceInSeconds,
  endOfDay as endOfDate,
  format,
  intlFormatDistance,
  parse,
  startOfDay as startOfDate,
} from "date-fns";

const ISO_DATE = "yyyy-MM-dd";

/** Parse a `YYYY-MM-DD` string as a local date (not UTC). */
function parseIsoDate(isoDate: string): Date {
  return parse(isoDate, ISO_DATE, new Date());
}

/** "Mar 3, 2027". */
export function formatDate(ms: number): string {
  return format(ms, "PP");
}

/** `YYYY-MM-DD` for a date `days` from today, for <input type="date">. */
export function isoDateFromToday(days: number): string {
  return format(addDaysToDate(new Date(), days), ISO_DATE);
}

/** Start of the given local day (00:00) as epoch ms. */
export function startOfDay(isoDate: string): number {
  return startOfDate(parseIsoDate(isoDate)).getTime();
}

/** End of the given local day (23:59:59.999) as epoch ms. */
export function endOfDay(isoDate: string): number {
  return endOfDate(parseIsoDate(isoDate)).getTime();
}

/** `YYYY-MM-DD` for `days` after the given `YYYY-MM-DD` date. */
export function addDays(isoDate: string, days: number): string {
  return format(addDaysToDate(parseIsoDate(isoDate), days), ISO_DATE);
}

/** "Mar 3, 2027 – Mar 10, 2027". */
export function formatDateRange(startMs: number, endMs: number): string {
  return `${formatDate(startMs)} – ${formatDate(endMs)}`;
}

/**
 * "just now", "5 minutes ago", "yesterday", "3 days ago"… relative to `now`,
 * in the visitor's language; older than 30 days shows the date.
 */
export function formatRelative(ms: number, now: number = Date.now()): string {
  const seconds = Math.abs(differenceInSeconds(ms, now));
  if (seconds < 60) return "just now";
  if (seconds >= 30 * 86400) return formatDate(ms);
  // Pick the unit from elapsed time ourselves: left to itself, intlFormatDistance
  // calls 1 hour ago "yesterday" just after midnight, and switches to weeks after 7 days.
  const unit = seconds < 3600 ? "minute" : seconds < 86400 ? "hour" : "day";
  return intlFormatDistance(ms, now, { unit });
}

/** Full local date and time, for tooltips: "Mar 3, 2027, 2:05 PM". */
export function formatDateTime(ms: number): string {
  return format(ms, "PPp");
}
