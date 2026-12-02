import { isValidISODate } from './dates';
import { MAX_AMOUNT } from './money';
import type { AppData, Borrower, Payment, PettyEntry, Settings } from './types';
import type { Result } from './validate';

const KEY = 'lb.data';

export const defaultSettings = (): Settings => ({ autoLockSeconds: 60, notificationsOn: false, notified: {} });

export const emptyData = (): AppData => ({ version: 1, borrowers: [], payments: [], petty: [], settings: defaultSettings() });

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyData();
    const r = validateAppData(JSON.parse(raw));
    if (r.ok) return r.value;
    console.error('Stored data failed validation', r.error);
    localStorage.setItem(KEY + '.corrupt.' + Date.now(), raw);
  } catch (e) {
    console.error(e);
  }
  return emptyData();
}

export function saveData(d: AppData): void {
  localStorage.setItem(KEY, JSON.stringify(d));
}

/** Ask the browser not to evict our storage under pressure (best effort). */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch { /* ignore */ }
  return false;
}

export function storageBytes(d: AppData): number {
  return new Blob([JSON.stringify(d)]).size;
}

// ---------- strict validation for restored backups ----------

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown, max = 500): v is string => typeof v === 'string' && v.length <= max;
const isAmt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= MAX_AMOUNT;
const isDate = (v: unknown): v is string => typeof v === 'string' && isValidISODate(v);
const optDate = (v: unknown) => v === undefined || isDate(v);
const optStr = (v: unknown, max = 500) => v === undefined || isStr(v, max);

function checkBorrower(v: unknown): v is Borrower {
  if (!isObj(v)) return false;
  return isStr(v.id, 64) && isStr(v.name, 60) && v.name.trim() !== '' && isStr(v.phone, 10) && /^[6-9]\d{9}$/.test(v.phone as string)
    && isDate(v.startDate) && typeof v.dueDay === 'number' && Number.isInteger(v.dueDay) && v.dueDay >= 1 && v.dueDay <= 31
    && Array.isArray(v.terms) && v.terms.length > 0
    && v.terms.every((t) => isObj(t) && isDate(t.from) && isAmt(t.principal) && isAmt(t.monthlyInterest))
    && optDate(v.closedOn) && optStr(v.note, 200) && isStr(v.createdAt, 40);
}

function checkPayment(v: unknown): v is Payment {
  if (!isObj(v)) return false;
  return isStr(v.id, 64) && isStr(v.borrowerId, 64) && typeof v.cycle === 'string' && /^\d{4}-\d{2}$/.test(v.cycle)
    && isAmt(v.amount) && (v.amount as number) > 0 && isDate(v.date)
    && (v.mode === 'cash' || v.mode === 'upi' || v.mode === 'bank') && optStr(v.note, 200);
}

function checkPetty(v: unknown): v is PettyEntry {
  if (!isObj(v)) return false;
  return isStr(v.id, 64) && isStr(v.person, 60) && v.person.trim() !== '' && (v.phone === undefined || v.phone === '' || (isStr(v.phone, 10) && /^[6-9]\d{9}$/.test(v.phone as string)))
    && (v.direction === 'gave' || v.direction === 'took') && isAmt(v.amount) && (v.amount as number) > 0
    && isDate(v.date) && optDate(v.returnBy) && optDate(v.settledOn) && optStr(v.note, 200);
}

export function validateAppData(v: unknown): Result<AppData> {
  if (!isObj(v)) return { ok: false, error: 'Not a Lending Book backup' };
  if (v.version !== 1) return { ok: false, error: 'Unsupported backup version' };
  const { borrowers, payments, petty } = v;
  if (!Array.isArray(borrowers) || !Array.isArray(payments) || !Array.isArray(petty)) return { ok: false, error: 'Backup is missing sections' };
  const badB = borrowers.findIndex((b) => !checkBorrower(b));
  if (badB >= 0) return { ok: false, error: `Borrower #${badB + 1} has invalid details` };
  const badP = payments.findIndex((p) => !checkPayment(p));
  if (badP >= 0) return { ok: false, error: `Payment #${badP + 1} has invalid details` };
  const badC = petty.findIndex((p) => !checkPetty(p));
  if (badC >= 0) return { ok: false, error: `Petty cash entry #${badC + 1} has invalid details` };
  const ids = new Set((borrowers as Borrower[]).map((b) => b.id));
  if ((payments as Payment[]).some((p) => !ids.has(p.borrowerId))) return { ok: false, error: 'A payment points to a missing borrower' };
  const s = isObj(v.settings) ? v.settings : {};
  const settings: Settings = {
    ...defaultSettings(),
    sheetsUrl: isStr(s.sheetsUrl) ? s.sheetsUrl : undefined,
    sheetsToken: isStr(s.sheetsToken, 100) ? s.sheetsToken : undefined,
    lastBackupAt: isStr(s.lastBackupAt, 40) ? s.lastBackupAt : undefined,
    lastFileBackupAt: isStr(s.lastFileBackupAt, 40) ? s.lastFileBackupAt : undefined,
    autoLockSeconds: typeof s.autoLockSeconds === 'number' && [0, 30, 60, 300].includes(s.autoLockSeconds) ? s.autoLockSeconds : 60,
    notificationsOn: s.notificationsOn === true,
    notified: isObj(s.notified) ? (s.notified as Record<string, true>) : {},
  };
  return { ok: true, value: { version: 1, borrowers: borrowers as Borrower[], payments: payments as Payment[], petty: petty as PettyEntry[], settings } };
}
