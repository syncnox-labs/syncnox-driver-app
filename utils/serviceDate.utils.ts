/**
 * A route's service date ("2026-12-30") is a calendar day, not a moment in time.
 * `new Date("2026-12-30")` reads it as midnight UTC, which is the evening before in the Americas,
 * so build the label from the year, month and day as sent. It is the same on every phone.
 */
export function formatServiceDate(value?: string | null): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  if (!match) return null;
  const day = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return day.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

/** Whether a service date falls in the month (0-11, as in Date) of that year. */
export function isServiceDateInMonth(value: string | null | undefined, year: number, monthIndex: number): boolean {
  return value?.slice(0, 7) === `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}
