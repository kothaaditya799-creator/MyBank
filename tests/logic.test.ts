import { describe, expect, it } from 'vitest';
import { parseAmount, parsePhone, parseRate, parseName, parseDate, parseDueDay } from '../src/validate';
import { cyclesFor, summarize, dashboard, fyReport, reminders, firstDueDate } from '../src/ledger';
import { interestMessage, pettyMessage, whatsappUrl } from '../src/messages';
import { formatINR, formatCompact, interestFromRate } from '../src/money';
import { dueDateIn, isValidISODate } from '../src/dates';
import { validateAppData, emptyData } from '../src/store';
import type { Borrower, Payment, PettyEntry } from '../src/types';

const B = (over: Partial<Borrower> = {}): Borrower => ({
  id: 'b1', name: 'Ravi Kumar', phone: '9848022338', startDate: '2026-08-25', dueDay: 25,
  terms: [{ from: '2026-08-25', principal: 200000, monthlyInterest: 4000 }], createdAt: '2026-08-25T00:00:00Z', ...over,
});

describe('validation', () => {
  it('amounts', () => {
    expect(parseAmount('2,00,000')).toEqual({ ok: true, value: 200000 });
    expect(parseAmount('₹ 5000')).toEqual({ ok: true, value: 5000 });
    expect(parseAmount('-500').ok).toBe(false);
    expect(parseAmount('0').ok).toBe(false);
    expect(parseAmount('12.5').ok).toBe(false);
    expect(parseAmount('12abc').ok).toBe(false);
    expect(parseAmount('').ok).toBe(false);
    expect(parseAmount('99999999999').ok).toBe(false);
    expect(parseAmount('1e5').ok).toBe(false);
  });
  it('phones', () => {
    expect(parsePhone('+91 98480 22338')).toEqual({ ok: true, value: '9848022338' });
    expect(parsePhone('09848022338')).toEqual({ ok: true, value: '9848022338' });
    expect(parsePhone('919848022338')).toEqual({ ok: true, value: '9848022338' });
    expect(parsePhone('12345').ok).toBe(false);
    expect(parsePhone('5848022338').ok).toBe(false);
    expect(parsePhone('98480abc38').ok).toBe(false);
    expect(parsePhone('', { optional: true })).toEqual({ ok: true, value: '' });
  });
  it('rates, names, dates, due day', () => {
    expect(parseRate('2')).toEqual({ ok: true, value: 2 });
    expect(parseRate('1.5')).toEqual({ ok: true, value: 1.5 });
    expect(parseRate('-2').ok).toBe(false);
    expect(parseRate('25').ok).toBe(false);
    expect(parseName('  ravi   kumar ')).toEqual({ ok: true, value: 'ravi kumar' });
    expect(parseName('   ').ok).toBe(false);
    expect(parseDate('2026-02-30').ok).toBe(false);
    expect(parseDate('2027-01-01', { notAfter: '2026-12-02' }).ok).toBe(false);
    expect(parseDueDay('0').ok).toBe(false);
    expect(parseDueDay('32').ok).toBe(false);
    expect(isValidISODate('2028-02-29')).toBe(true);
    expect(isValidISODate('2027-02-29')).toBe(false);
  });
});

describe('money', () => {
  it('formats Indian style', () => {
    expect(formatINR(200000)).toBe('₹2,00,000');
    expect(formatINR(12345678)).toBe('₹1,23,45,678');
    expect(formatCompact(250000)).toBe('₹2.5L');
    expect(interestFromRate(200000, 2)).toBe(4000);
    expect(interestFromRate(150000, 1.5)).toBe(2250);
  });
});

describe('cycles', () => {
  it('monthly from month after start, clipped month ends', () => {
    expect(dueDateIn(2027, 2, 31)).toBe('2027-02-28');
    expect(dueDateIn(2028, 2, 30)).toBe('2028-02-29');
    expect(firstDueDate({ startDate: '2026-01-31', dueDay: 31 })).toBe('2026-02-28');
    const cs = cyclesFor(B(), [], '2026-12-02');
    expect(cs.map((c) => c.dueDate)).toEqual(['2026-09-25', '2026-10-25', '2026-11-25', '2026-12-25', '2027-01-25']);
    expect(cs.map((c) => c.status)).toEqual(['overdue', 'overdue', 'overdue', 'upcoming', 'upcoming']);
  });
  it('payments, partial, due today', () => {
    const pays: Payment[] = [
      { id: 'p1', borrowerId: 'b1', cycle: '2026-09', amount: 4000, date: '2026-09-25', mode: 'upi' },
      { id: 'p2', borrowerId: 'b1', cycle: '2026-10', amount: 1500, date: '2026-10-26', mode: 'cash' },
    ];
    const s = summarize(B(), pays, '2026-11-25');
    expect(s.cycles[0]!.status).toBe('paid');
    expect(s.cycles[1]!).toMatchObject({ status: 'overdue', partial: true, balance: 2500 });
    expect(s.cycles[2]!.status).toBe('due');
    expect(s.pendingTotal).toBe(6500);
    expect(s.state).toBe('overdue');
    expect(s.interestReceived).toBe(5500);
  });
  it('overpayment never makes balance negative', () => {
    const pays: Payment[] = [{ id: 'p', borrowerId: 'b1', cycle: '2026-09', amount: 9000, date: '2026-09-25', mode: 'upi' }];
    expect(cyclesFor(B(), pays, '2026-10-01')[0]!.balance).toBe(0);
  });
  it('part repayment changes interest from next period', () => {
    const b = B({ terms: [{ from: '2026-08-25', principal: 200000, monthlyInterest: 4000 }, { from: '2026-10-25', principal: 100000, monthlyInterest: 2000 }] });
    const cs = cyclesFor(b, [], '2026-12-02');
    expect(cs.map((c) => c.due)).toEqual([4000, 4000, 2000, 2000, 2000]);
    expect(summarize(b, [], '2026-12-02').principal).toBe(100000);
  });
  it('closed loans stop generating cycles', () => {
    const cs = cyclesFor(B({ closedOn: '2026-10-30' }), [], '2026-12-02');
    expect(cs.map((c) => c.key)).toEqual(['2026-09', '2026-10']);
  });
  it('a loan started this month has only upcoming cycles', () => {
    const cs = cyclesFor(B({ startDate: '2026-12-01', dueDay: 1 }), [], '2026-12-02');
    expect(cs.map((c) => c.dueDate)).toEqual(['2027-01-01']);
  });
});

describe('dashboard, report, reminders', () => {
  const pays: Payment[] = [
    { id: 'p1', borrowerId: 'b1', cycle: '2026-09', amount: 4000, date: '2026-09-25', mode: 'upi' },
    { id: 'p2', borrowerId: 'b1', cycle: '2026-03', amount: 999, date: '2026-03-31', mode: 'upi' },
  ];
  const petty: PettyEntry[] = [
    { id: 'x', person: 'Sai', direction: 'gave', amount: 5000, date: '2026-11-28', returnBy: '2026-12-01' },
    { id: 'y', person: 'Kiran', direction: 'took', amount: 2000, date: '2026-11-29' },
    { id: 'z', person: 'Old', direction: 'gave', amount: 100, date: '2026-01-01', settledOn: '2026-01-05' },
  ];
  it('dashboard', () => {
    const d = dashboard([B()], pays, petty, '2026-12-02');
    expect(d).toMatchObject({ toCollect: 4000, collected: 0, overdueCount: 2, overdueTotal: 8000, lentOut: 200000, pettyToGet: 5000, pettyToGive: 2000, pettyLate: 1 });
    expect(d.attention.length).toBe(2);
  });
  it('FY report uses payment date and April–March', () => {
    const r = fyReport([B()], pays, 2026);
    expect(r.total).toBe(4000);
    expect(r.months[5]).toEqual({ key: '2026-09', total: 4000 });
    expect(fyReport([B()], pays, 2025).total).toBe(999);
  });
  it('reminders day before, on and after', () => {
    const r = reminders([B()], [], [], '2026-12-23', 5).map((x) => x.date);
    expect(r).toEqual(['2026-12-24', '2026-12-25', '2026-12-26']);
  });
});

describe('messages', () => {
  it('single, multiple, upcoming, petty', () => {
    const b = B();
    const s = summarize(b, [], '2026-12-02');
    const multi = interestMessage(b, s.principal, s.pending, s.next);
    expect(multi).toContain('Hi Ravi');
    expect(multi).toContain('Total: ₹12,000');
    const one = interestMessage(b, s.principal, s.pending.slice(0, 1), s.next);
    expect(one).toContain('₹4,000 for September 2026');
    const up = interestMessage(b, s.principal, [], s.next);
    expect(up).toContain('due on 25 Dec 2026');
    expect(pettyMessage({ id: 'x', person: 'Sai T', direction: 'gave', amount: 5000, date: '2026-11-28', returnBy: '2026-12-01' }, '2026-12-02')).toContain("we'd said 1 Dec");
    expect(whatsappUrl('9848022338', 'Hi & bye')).toBe('https://wa.me/919848022338?text=Hi%20%26%20bye');
  });
});

describe('backup validation', () => {
  it('accepts good data, rejects tampered data', () => {
    const d = { ...emptyData(), borrowers: [B()] };
    expect(validateAppData(JSON.parse(JSON.stringify(d))).ok).toBe(true);
    expect(validateAppData({ ...d, borrowers: [{ ...B(), terms: [{ from: '2026-08-25', principal: -5, monthlyInterest: 0 }] }] }).ok).toBe(false);
    expect(validateAppData({ ...d, payments: [{ id: 'p', borrowerId: 'ghost', cycle: '2026-09', amount: 1, date: '2026-09-01', mode: 'upi' }] }).ok).toBe(false);
    expect(validateAppData({ hello: 1 }).ok).toBe(false);
  });
});

import { shortMonthNote } from '../src/screens/Borrowers';
describe('due day edge cases', () => {
  it('every due day 1–31 produces a real date in every month', () => {
    for (let day = 1; day <= 31; day++) for (const y of [2026, 2027, 2028]) for (let m = 1; m <= 12; m++) expect(isValidISODate(dueDateIn(y, m, day))).toBe(true);
  });
  it('clips correctly', () => {
    expect(dueDateIn(2027, 4, 31)).toBe('2027-04-30');
    expect(dueDateIn(2027, 2, 29)).toBe('2027-02-28');
    expect(dueDateIn(2028, 2, 31)).toBe('2028-02-29');
    expect(dueDateIn(2027, 3, 31)).toBe('2027-03-31');
    const cs = cyclesFor(B({ startDate: '2027-01-31', dueDay: 31 }), [], '2027-06-01');
    expect(cs.map((c) => c.dueDate)).toEqual(['2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30', '2027-07-31']);
    expect(shortMonthNote(30)).toContain('29th in a leap year');
  });
});
