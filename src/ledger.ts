import { addDays, addMonths, dueDateIn, fyRange, monthKey, parseISO } from './dates';
import type { Borrower, ISODate, MonthKey, Payment, PettyEntry, Rupees, Term } from './types';

export type CycleStatus = 'paid' | 'upcoming' | 'due' | 'overdue';

export interface Cycle {
  borrowerId: string;
  key: MonthKey;
  dueDate: ISODate;
  due: Rupees;
  paid: Rupees;
  balance: Rupees;
  status: CycleStatus;
  partial: boolean;
}

/** First interest falls due in the month after the loan starts, on the borrower's due day. */
export function firstDueDate(b: Pick<Borrower, 'startDate' | 'dueDay'>): ISODate {
  const { y, m } = parseISO(b.startDate);
  const n = addMonths(y, m, 1);
  return dueDateIn(n.y, n.m, b.dueDay);
}

/** Terms in force at a date (latest term starting on or before it; the first term if none). */
export function termAt(b: Borrower, date: ISODate): Term {
  let t = b.terms[0]!;
  for (const term of b.terms) if (term.from <= date) t = term;
  return t;
}

export function currentTerm(b: Borrower, on: ISODate): Term {
  return termAt(b, on);
}

function paidByCycle(payments: Payment[], borrowerId: string): Map<MonthKey, Rupees> {
  const map = new Map<MonthKey, Rupees>();
  for (const p of payments) {
    if (p.borrowerId !== borrowerId) continue;
    map.set(p.cycle, (map.get(p.cycle) ?? 0) + p.amount);
  }
  return map;
}

/**
 * Every interest cycle from the first due date up to (and including) next month's,
 * stopping at the closing date for closed loans. Newest last.
 */
export function cyclesFor(b: Borrower, payments: Payment[], on: ISODate): Cycle[] {
  const out: Cycle[] = [];
  const paid = paidByCycle(payments, b.id);
  const first = parseISO(firstDueDate(b));
  const now = parseISO(on);
  const endIdx = now.y * 12 + now.m; // up to next month (inclusive of index math below)
  let cur = { y: first.y, m: first.m };
  // Hard stop at 600 cycles (50 years) as a guard against bad data.
  for (let i = 0; i < 600 && cur.y * 12 + (cur.m - 1) <= endIdx; i++) {
    const dueDate = dueDateIn(cur.y, cur.m, b.dueDay);
    if (b.closedOn && dueDate > b.closedOn) break;
    const prev = addMonths(cur.y, cur.m, -1);
    const periodStart = dueDateIn(prev.y, prev.m, b.dueDay);
    const due = termAt(b, periodStart < b.startDate ? b.startDate : periodStart).monthlyInterest;
    const key = monthKey(dueDate);
    const p = paid.get(key) ?? 0;
    const balance = Math.max(0, due - p);
    let status: CycleStatus;
    if (balance === 0) status = 'paid';
    else if (dueDate > on) status = 'upcoming';
    else if (dueDate === on) status = 'due';
    else status = 'overdue';
    out.push({ borrowerId: b.id, key, dueDate, due, paid: p, balance, status, partial: p > 0 && balance > 0 });
    cur = addMonths(cur.y, cur.m, 1);
  }
  return out;
}

export interface BorrowerSummary {
  cycles: Cycle[];
  /** Due today or overdue, still unpaid. */
  pending: Cycle[];
  pendingTotal: Rupees;
  next?: Cycle;
  principal: Rupees;
  monthlyInterest: Rupees;
  interestReceived: Rupees;
  state: 'overdue' | 'due' | 'soon' | 'clear' | 'closed';
}

export function summarize(b: Borrower, payments: Payment[], on: ISODate): BorrowerSummary {
  const cycles = cyclesFor(b, payments, on);
  const pending = cycles.filter((c) => c.status === 'overdue' || c.status === 'due');
  const next = cycles.find((c) => c.status === 'upcoming');
  const t = currentTerm(b, on);
  const interestReceived = payments.filter((p) => p.borrowerId === b.id).reduce((s, p) => s + p.amount, 0);
  let state: BorrowerSummary['state'] = 'clear';
  if (b.closedOn) state = 'closed';
  else if (pending.some((c) => c.status === 'overdue')) state = 'overdue';
  else if (pending.length) state = 'due';
  else if (next && next.dueDate <= addDays(on, 3)) state = 'soon';
  return {
    cycles,
    pending,
    pendingTotal: pending.reduce((s, c) => s + c.balance, 0),
    next,
    principal: b.closedOn ? 0 : t.principal,
    monthlyInterest: t.monthlyInterest,
    interestReceived,
    state,
  };
}

export interface Dashboard {
  monthKey: MonthKey;
  toCollect: Rupees;
  collected: Rupees;
  overdueCount: number;
  overdueTotal: Rupees;
  lentOut: Rupees;
  activeCount: number;
  attention: { borrower: Borrower; cycle: Cycle }[];
  pettyToGet: Rupees;
  pettyToGive: Rupees;
  pettyLate: number;
}

/** Numbers for the home screen. "This month" = cycles whose due date falls in the current month. */
export function dashboard(borrowers: Borrower[], payments: Payment[], petty: PettyEntry[], on: ISODate): Dashboard {
  const mk = monthKey(on);
  let toCollect = 0, collected = 0, overdueCount = 0, overdueTotal = 0, lentOut = 0, activeCount = 0;
  const attention: Dashboard['attention'] = [];
  const horizon = addDays(on, 7);
  for (const b of borrowers) {
    const s = summarize(b, payments, on);
    if (!b.closedOn) { lentOut += s.principal; activeCount++; }
    for (const c of s.cycles) {
      if (c.key === mk) { toCollect += c.due; collected += Math.min(c.paid, c.due); }
      if (c.status === 'overdue') { overdueCount++; overdueTotal += c.balance; }
      if (c.balance > 0 && c.dueDate <= horizon) attention.push({ borrower: b, cycle: c });
    }
  }
  attention.sort((a, b) => a.cycle.dueDate.localeCompare(b.cycle.dueDate) || a.borrower.name.localeCompare(b.borrower.name));
  const open = petty.filter((p) => !p.settledOn);
  return {
    monthKey: mk, toCollect, collected, overdueCount, overdueTotal, lentOut, activeCount, attention,
    pettyToGet: open.filter((p) => p.direction === 'gave').reduce((s, p) => s + p.amount, 0),
    pettyToGive: open.filter((p) => p.direction === 'took').reduce((s, p) => s + p.amount, 0),
    pettyLate: open.filter((p) => p.returnBy && p.returnBy < on).length,
  };
}

export interface FYReport {
  startYear: number;
  total: Rupees;
  /** 12 months, April → March. */
  months: { key: MonthKey; total: Rupees }[];
  rows: { borrower: Borrower; total: Rupees; byMonth: Rupees[] }[];
}

/** Interest actually received (by payment date) in an Indian financial year, April–March. */
export function fyReport(borrowers: Borrower[], payments: Payment[], startYear: number): FYReport {
  const { from, to } = fyRange(startYear);
  const keys: MonthKey[] = [];
  for (let i = 0; i < 12; i++) {
    const { y, m } = addMonths(startYear, 4, i);
    keys.push(`${y}-${String(m).padStart(2, '0')}`);
  }
  const idx = new Map(keys.map((k, i) => [k, i]));
  const rows = new Map<string, { total: number; byMonth: number[] }>();
  for (const p of payments) {
    if (p.date < from || p.date > to) continue;
    const i = idx.get(monthKey(p.date));
    if (i === undefined) continue;
    let r = rows.get(p.borrowerId);
    if (!r) { r = { total: 0, byMonth: new Array(12).fill(0) }; rows.set(p.borrowerId, r); }
    r.total += p.amount;
    r.byMonth[i]! += p.amount;
  }
  const outRows = borrowers
    .filter((b) => rows.has(b.id))
    .map((b) => ({ borrower: b, ...rows.get(b.id)! }))
    .sort((a, b) => b.total - a.total);
  const months = keys.map((key, i) => ({ key, total: outRows.reduce((s, r) => s + r.byMonth[i]!, 0) }));
  return { startYear, total: outRows.reduce((s, r) => s + r.total, 0), months, rows: outRows };
}

export interface Reminder {
  key: string;
  date: ISODate;
  title: string;
  body: string;
}

/**
 * Reminders for you (not the borrower): the day before, the due day, and the day after
 * if still unpaid. Petty cash: the day before and on the return date.
 */
export function reminders(borrowers: Borrower[], payments: Payment[], petty: PettyEntry[], on: ISODate, days = 45): Reminder[] {
  const out: Reminder[] = [];
  const until = addDays(on, days);
  const fmt = (n: number) => '₹' + new Intl.NumberFormat('en-IN').format(n);
  for (const b of borrowers) {
    if (b.closedOn) continue;
    for (const c of cyclesFor(b, payments, until)) {
      if (c.balance === 0) continue;
      const plan: [ISODate, string, string][] = [
        [addDays(c.dueDate, -1), 'tomorrow', 'before'],
        [c.dueDate, 'today', 'on'],
        [addDays(c.dueDate, 1), 'was due yesterday', 'after'],
      ];
      for (const [date, when, tag] of plan) {
        if (date < on || date > until) continue;
        out.push({
          key: `b:${b.id}:${c.key}:${tag}`,
          date,
          title: `${b.name} · ${fmt(c.balance)} ${when === 'was due yesterday' ? 'overdue' : 'due ' + when}`,
          body: `Interest ${fmt(c.balance)} ${when}. Open Lending Book to remind on WhatsApp.`,
        });
      }
    }
  }
  for (const p of petty) {
    if (p.settledOn || !p.returnBy) continue;
    const verb = p.direction === 'gave' ? `${p.person} returns ${fmt(p.amount)}` : `You return ${fmt(p.amount)} to ${p.person}`;
    for (const [date, when, tag] of [[addDays(p.returnBy, -1), 'tomorrow', 'before'], [p.returnBy, 'today', 'on']] as const) {
      if (date < on || date > until) continue;
      out.push({ key: `p:${p.id}:${tag}`, date, title: `Petty cash · ${verb} ${when}`, body: 'Open Lending Book for details.' });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}
