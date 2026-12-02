import { today } from './dates';
import { cyclesFor, reminders, summarize } from './ledger';
import { validateAppData } from './store';
import type { AppData } from './types';
import type { Result } from './validate';

/** What gets backed up: everything except per-device notification bookkeeping. */
function exportable(d: AppData): AppData {
  return { ...d, settings: { ...d.settings, notified: {} } };
}

export function backupFileName(): string {
  return `lending-book-backup-${today()}.json`;
}

/**
 * Saves a backup file. On phones that support it, opens the share sheet
 * (pick Google Drive, WhatsApp to yourself, etc.); otherwise downloads it.
 */
export async function saveBackupFile(d: AppData): Promise<'shared' | 'downloaded'> {
  const json = JSON.stringify(exportable(d), null, 1);
  const file = new File([json], backupFileName(), { type: 'application/json' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Lending Book backup' });
      return 'shared';
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') throw e;
    }
  }
  downloadBlob(file, file.name);
  return 'downloaded';
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function readBackupFile(file: File): Promise<Result<AppData>> {
  if (file.size > 20_000_000) return { ok: false, error: 'File is too large to be a backup' };
  try {
    return validateAppData(JSON.parse(await file.text()));
  } catch {
    return { ok: false, error: 'This file is not a valid backup' };
  }
}

export function isValidSheetsUrl(url: string): boolean {
  return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url.trim());
}

/** Readable tables for the Google Sheet (Borrowers, Payments, Petty Cash). */
function tables(d: AppData): Record<string, (string | number)[][]> {
  const on = today();
  const byId = new Map(d.borrowers.map((b) => [b.id, b]));
  const borrowers: (string | number)[][] = [['Name', 'Mobile', 'Lent on', 'Principal', 'Monthly interest', 'Due day', 'Pending interest', 'Interest received (all time)', 'Status']];
  for (const b of d.borrowers) {
    const s = summarize(b, d.payments, on);
    borrowers.push([b.name, "'" + b.phone, b.startDate, s.principal, s.monthlyInterest, b.dueDay, s.pendingTotal, s.interestReceived, b.closedOn ? `Closed ${b.closedOn}` : 'Active']);
  }
  const payments: (string | number)[][] = [['Date received', 'Borrower', 'For month', 'Amount', 'Mode', 'Note']];
  for (const p of [...d.payments].sort((a, b) => a.date.localeCompare(b.date))) {
    payments.push([p.date, byId.get(p.borrowerId)?.name ?? '?', p.cycle, p.amount, p.mode.toUpperCase(), p.note ?? '']);
  }
  const petty: (string | number)[][] = [['Date', 'Person', 'Direction', 'Amount', 'Return by', 'Settled on', 'Note']];
  for (const p of d.petty) {
    petty.push([p.date, p.person, p.direction === 'gave' ? 'I gave' : 'I took', p.amount, p.returnBy ?? '', p.settledOn ?? '', p.note ?? '']);
  }
  const schedule: (string | number)[][] = [['Borrower', 'Month', 'Due date', 'Interest', 'Paid', 'Balance', 'Status']];
  for (const b of d.borrowers) {
    for (const c of cyclesFor(b, d.payments, on)) schedule.push([b.name, c.key, c.dueDate, c.due, c.paid, c.balance, c.status]);
  }
  return { Borrowers: borrowers, Payments: payments, 'Petty Cash': petty, 'Interest Schedule': schedule };
}

async function post(url: string, body: unknown): Promise<Record<string, unknown>> {
  // text/plain avoids a CORS preflight, which Apps Script cannot answer.
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' });
  if (!res.ok) throw new Error(`Google returned ${res.status}`);
  const out = (await res.json()) as Record<string, unknown>;
  if (out.ok !== true) throw new Error(String(out.error ?? 'Backup failed'));
  return out;
}

export async function testSheets(url: string, token: string): Promise<string> {
  const out = await post(url, { token, action: 'test' });
  return String(out.email ?? '');
}

export async function syncToSheets(d: AppData): Promise<string> {
  const { sheetsUrl, sheetsToken } = d.settings;
  if (!sheetsUrl || !sheetsToken) throw new Error('Google Sheets is not set up');
  const out = await post(sheetsUrl, {
    token: sheetsToken,
    action: 'backup',
    data: exportable(d),
    reminders: reminders(d.borrowers, d.payments, d.petty, today()).map(({ date, title, body }) => ({ date, title, body })),
    tables: tables(d),
  });
  return String(out.at ?? new Date().toISOString());
}

export async function restoreFromSheets(url: string, token: string): Promise<Result<AppData>> {
  const out = await post(url, { token, action: 'restore' });
  if (!out.data) return { ok: false, error: 'No backup found in that Sheet yet' };
  return validateAppData(out.data);
}

export function newToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(18));
  return Array.from(b, (x) => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join('');
}

/** Excel-friendly CSV (UTF-8 with BOM so ₹ and names show correctly). */
export function toCSV(rows: (string | number)[][]): Blob {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return new Blob(['﻿' + rows.map((r) => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
}
