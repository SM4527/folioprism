const NY_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' });
const MAX_BUSINESS_DAYS = 2;

/**
 * Weekdays after `from` up to and including `to` (YYYY-MM-DD).
 * TODO: no holiday calendar in v1; a market holiday counts as a business day.
 */
function businessDaysBetween(from: string, to: string): number {
  const end = Date.parse(`${to}T00:00:00Z`);
  let count = 0;
  for (let t = Date.parse(`${from}T00:00:00Z`) + 86_400_000; t <= end; t += 86_400_000) {
    const day = new Date(t).getUTCDay();
    if (day !== 0 && day !== 6) count++;
  }
  return count;
}

/** True when the price time is missing or more than 2 New York business days before now. */
export function isStale(asOf: string | null, now: Date): boolean {
  if (asOf === null) return true;
  return businessDaysBetween(NY_DATE.format(new Date(asOf)), NY_DATE.format(now)) > MAX_BUSINESS_DAYS;
}
