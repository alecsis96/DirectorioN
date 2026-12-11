/** Return a Date whose local getters match the current wall clock in Yajalón. */
export function getYajalonNow(now = new Date()): Date {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Mexico_City',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const weekday = ({ Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 } as Record<string, number>)[values.weekday] ?? 0;
  const hour = Number(values.hour);
  const minute = Number(values.minute);
  // Jan 4, 2026 is Sunday. Only weekday and wall-clock minutes are consumed.
  return new Date(2026, 0, 4 + weekday, hour, minute);
}
