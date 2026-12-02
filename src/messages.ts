import { fmtDate, fmtDateShort, fmtMonth } from './dates';
import type { Cycle } from './ledger';
import { formatINR } from './money';
import type { Borrower, ISODate, PettyEntry, Rupees } from './types';

const firstName = (name: string) => name.split(' ')[0] ?? name;

/**
 * Friendly English reminder for interest.
 * `pending` = unpaid cycles that are due/overdue; if empty, uses the next upcoming cycle.
 */
export function interestMessage(b: Borrower, principal: Rupees, pending: Cycle[], next: Cycle | undefined): string {
  const hi = `Hi ${firstName(b.name)} 😊`;
  const on = `on ${formatINR(principal)}`;
  if (pending.length === 0 && next) {
    return `${hi}\n\nJust a friendly heads-up — the monthly interest of ${formatINR(next.balance)} ${on} is due on ${fmtDate(next.dueDate)}.\n\nPlease pay whenever convenient. Thank you! 🙏`;
  }
  if (pending.length === 1) {
    const c = pending[0]!;
    const late = c.status === 'overdue' ? ` (was due on ${fmtDateShort(c.dueDate)})` : ' and it is due today';
    const part = c.partial ? ` balance of ${formatINR(c.balance)}` : ` of ${formatINR(c.balance)}`;
    return `${hi}\n\nHope you're doing well! Just a gentle reminder that the interest${part} for ${fmtMonth(c.key)} ${on} is pending${late}.\n\nPlease pay at your earliest convenience. Thank you! 🙏`;
  }
  const lines = pending.map((c) => `• ${fmtMonth(c.key)} – ${formatINR(c.balance)}`).join('\n');
  const total = pending.reduce((s, c) => s + c.balance, 0);
  return `${hi}\n\nHope you're doing well! Just a gentle reminder that the interest ${on} is pending for:\n${lines}\n\nTotal: ${formatINR(total)}\n\nPlease pay at your earliest convenience. Thank you! 🙏`;
}

export function pettyMessage(p: PettyEntry, on: ISODate): string {
  const hi = `Hi ${firstName(p.person)} 😊`;
  if (p.direction === 'took') {
    return `${hi}\n\nThanks again for the ${formatINR(p.amount)} on ${fmtDateShort(p.date)}. I'll return it ${p.returnBy ? 'by ' + fmtDateShort(p.returnBy) : 'soon'}. 🙏`;
  }
  const when = p.returnBy ? (p.returnBy < on ? ` (we'd said ${fmtDateShort(p.returnBy)})` : ` by ${fmtDateShort(p.returnBy)}`) : '';
  return `${hi}\n\nJust a quick reminder about the ${formatINR(p.amount)} from ${fmtDateShort(p.date)}. Please return it when you can${when}. Thanks! 🙏`;
}

export function receiptMessage(name: string, amount: Rupees, forMonth: string, date: ISODate): string {
  return `Hi ${firstName(name)} 😊\n\nReceived ${formatINR(amount)} towards interest for ${fmtMonth(forMonth)} on ${fmtDate(date)}. Thank you! 🙏`;
}

/** wa.me deep link. Opens WhatsApp (app or web) with the chat and message pre-filled. */
export function whatsappUrl(phone10: string, text: string): string {
  return `https://wa.me/91${phone10}?text=${encodeURIComponent(text)}`;
}
