import { MAX_AMOUNT } from './money';
import { isValidISODate } from './dates';
import type { ISODate, Rupees } from './types';

/** Either a clean value or a human-readable error — never both. */
export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = <T>(error: string): Result<T> => ({ ok: false, error });

/**
 * Parses a rupee amount typed by the user.
 * Accepts "2,00,000", "200000", "₹ 2,00,000". Rejects negatives, decimals, zero (unless allowed),
 * letters, and anything over ₹100 crore.
 */
export function parseAmount(raw: string, opts: { allowZero?: boolean; label?: string } = {}): Result<Rupees> {
  const label = opts.label ?? 'Amount';
  const s = raw.replace(/[₹,\s]/g, '');
  if (s === '') return fail(`${label} is required`);
  if (s.startsWith('-')) return fail(`${label} cannot be negative`);
  if (/[.]/.test(s)) return fail(`${label} must be in whole rupees`);
  if (!/^\d+$/.test(s)) return fail(`${label} must be a number`);
  const n = Number(s);
  if (!Number.isSafeInteger(n)) return fail(`${label} is too large`);
  if (n === 0 && !opts.allowZero) return fail(`${label} must be more than ₹0`);
  if (n > MAX_AMOUNT) return fail(`${label} cannot exceed ₹100 crore`);
  return ok(n);
}

/** Interest rate in ₹ per ₹100 per month. 0–10, up to 2 decimals. */
export function parseRate(raw: string): Result<number> {
  const s = raw.trim();
  if (s === '') return fail('Rate is required');
  if (s.startsWith('-')) return fail('Rate cannot be negative');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return fail('Rate must be a number like 2 or 1.5');
  const n = Number(s);
  if (n > 10) return fail('Rate above ₹10 per ₹100 a month looks wrong');
  return ok(n);
}

/**
 * Indian mobile numbers. Accepts "+91 98480 22338", "098480-22338", "9848022338".
 * Returns the 10 digits. Must start with 6, 7, 8 or 9.
 */
export function parsePhone(raw: string, opts: { optional?: boolean } = {}): Result<string> {
  let s = raw.replace(/[\s\-()]/g, '');
  if (s === '') return opts.optional ? ok('') : fail('Mobile number is required');
  if (s.startsWith('+91')) s = s.slice(3);
  else if (s.length === 12 && s.startsWith('91')) s = s.slice(2);
  else if (s.length === 11 && s.startsWith('0')) s = s.slice(1);
  if (!/^\d+$/.test(s)) return fail('Mobile number can contain digits only');
  if (s.length !== 10) return fail('Mobile number must have 10 digits');
  if (!/^[6-9]/.test(s)) return fail('Indian mobile numbers start with 6, 7, 8 or 9');
  return ok(s);
}

export function parseName(raw: string): Result<string> {
  const s = raw.trim().replace(/\s+/g, ' ');
  if (s === '') return fail('Name is required');
  if (s.length > 60) return fail('Name is too long (60 characters max)');
  if (/[<>]/.test(s)) return fail('Name cannot contain < or >');
  return ok(s);
}

export function parseDate(raw: string, opts: { label?: string; notAfter?: ISODate; notBefore?: ISODate } = {}): Result<ISODate> {
  const label = opts.label ?? 'Date';
  if (!raw) return fail(`${label} is required`);
  if (!isValidISODate(raw)) return fail(`${label} is not a valid date`);
  if (opts.notAfter && raw > opts.notAfter) return fail(`${label} cannot be in the future`);
  if (opts.notBefore && raw < opts.notBefore) return fail(`${label} is too early`);
  return ok(raw);
}

export function parseDueDay(raw: string): Result<number> {
  if (!/^\d{1,2}$/.test(raw.trim())) return fail('Due day must be between 1 and 31');
  const n = Number(raw);
  if (n < 1 || n > 31) return fail('Due day must be between 1 and 31');
  return ok(n);
}

export function parseNote(raw: string): Result<string> {
  const s = raw.trim();
  if (s.length > 200) return fail('Note is too long (200 characters max)');
  return ok(s);
}

export function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}
