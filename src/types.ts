/** A calendar date in local time, always "YYYY-MM-DD". */
export type ISODate = string;
/** A calendar month, always "YYYY-MM". */
export type MonthKey = string;
/** Whole rupees. Always a non-negative safe integer. */
export type Rupees = number;

export type PaymentMode = 'cash' | 'upi' | 'bank';

/**
 * Loan terms that apply from a date onwards.
 * A new term is added when principal is part-repaid, topped up, or the interest changes.
 */
export interface Term {
  from: ISODate;
  principal: Rupees;
  monthlyInterest: Rupees;
}

export interface Borrower {
  id: string;
  name: string;
  /** 10-digit Indian mobile number, digits only (no +91). */
  phone: string;
  /** Date the money was first lent. */
  startDate: ISODate;
  /** Day of month interest falls due (1–31; clipped to month end in short months). */
  dueDay: number;
  /** Sorted by `from`, oldest first. Never empty. */
  terms: Term[];
  closedOn?: ISODate;
  note?: string;
  createdAt: string;
}

export interface Payment {
  id: string;
  borrowerId: string;
  /** Which month's interest this pays (month of the due date). */
  cycle: MonthKey;
  amount: Rupees;
  date: ISODate;
  mode: PaymentMode;
  note?: string;
}

/** 'gave' = you gave money and will get it back; 'took' = you took money and must return it. */
export type PettyDirection = 'gave' | 'took';

export interface PettyEntry {
  id: string;
  person: string;
  phone?: string;
  direction: PettyDirection;
  amount: Rupees;
  date: ISODate;
  returnBy?: ISODate;
  settledOn?: ISODate;
  note?: string;
}

export interface Settings {
  sheetsUrl?: string;
  sheetsToken?: string;
  lastBackupAt?: string;
  lastFileBackupAt?: string;
  autoLockSeconds: number;
  notificationsOn: boolean;
  /** Notification keys already shown, so each reminder fires once. */
  notified: Record<string, true>;
}

export interface AppData {
  version: 1;
  borrowers: Borrower[];
  payments: Payment[];
  petty: PettyEntry[];
  settings: Settings;
}

export interface Security {
  pinHash?: string;
  pinSalt?: string;
  /** Base64url credential id of the registered fingerprint / Face ID key. */
  credentialId?: string;
  failedAttempts: number;
  lockedUntil?: number;
}
