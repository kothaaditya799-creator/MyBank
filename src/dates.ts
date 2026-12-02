import type { ISODate, MonthKey } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

export function toISO(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function today(): ISODate {
  return toISO(new Date());
}

export function parseISO(s: ISODate): { y: number; m: number; d: number } {
  const [y, m, d] = s.split('-').map(Number);
  return { y: y!, m: m!, d: d! };
}

/** True only for real calendar dates in "YYYY-MM-DD" form (rejects 2026-02-30). */
export function isValidISODate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const { y, m, d } = parseISO(s);
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1) return false;
  return d <= daysInMonth(y, m);
}

export function daysInMonth(y: number, m: number): number {
  return new Date(y, m, 0).getDate();
}

/** Due date in a given month, clipped to the last day (due day 31 → 30 Apr, 28/29 Feb). */
export function dueDateIn(y: number, m: number, dueDay: number): ISODate {
  return `${y}-${pad(m)}-${pad(Math.min(dueDay, daysInMonth(y, m)))}`;
}

export function monthKey(s: ISODate): MonthKey {
  return s.slice(0, 7);
}

export function addMonths(y: number, m: number, n: number): { y: number; m: number } {
  const idx = y * 12 + (m - 1) + n;
  return { y: Math.floor(idx / 12), m: (idx % 12) + 1 };
}

export function addDays(s: ISODate, n: number): ISODate {
  const { y, m, d } = parseISO(s);
  return toISO(new Date(y, m - 1, d + n));
}

/** Whole days from a to b (b − a). Uses UTC to avoid daylight-saving shifts. */
export function diffDays(a: ISODate, b: ISODate): number {
  const A = parseISO(a);
  const B = parseISO(b);
  return Math.round((Date.UTC(B.y, B.m - 1, B.d) - Date.UTC(A.y, A.m - 1, A.d)) / 86_400_000);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function fmtDate(s: ISODate): string {
  const { y, m, d } = parseISO(s);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export function fmtDateShort(s: ISODate): string {
  const { m, d } = parseISO(s);
  return `${d} ${MONTHS[m - 1]}`;
}

export function fmtMonth(k: MonthKey): string {
  const [y, m] = k.split('-').map(Number);
  return `${MONTHS_LONG[m! - 1]} ${y}`;
}

export function fmtMonthShort(k: MonthKey): string {
  const [y, m] = k.split('-').map(Number);
  return `${MONTHS[m! - 1]} ${String(y).slice(2)}`;
}

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]!);
}

/** Indian financial year label for a date: 2026-12-02 → 2026 (meaning FY 2026-27). */
export function fyStartYear(s: ISODate): number {
  const { y, m } = parseISO(s);
  return m >= 4 ? y : y - 1;
}

export function fyLabel(startYear: number): string {
  return `FY ${startYear}-${String(startYear + 1).slice(2)}`;
}

export function fyRange(startYear: number): { from: ISODate; to: ISODate } {
  return { from: `${startYear}-04-01`, to: `${startYear + 1}-03-31` };
}
