import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { AppData, Security } from './types';

export type View =
  | { k: 'home' }
  | { k: 'borrowers' }
  | { k: 'borrower'; id: string }
  | { k: 'petty' }
  | { k: 'more' }
  | { k: 'report' }
  | { k: 'backup' }
  | { k: 'security' };

export type Modal =
  | { k: 'borrowerForm'; id?: string }
  | { k: 'pay'; borrowerId: string; cycle?: string }
  | { k: 'terms'; id: string }
  | { k: 'close'; id: string }
  | { k: 'wa'; phone: string; text: string; title: string }
  | { k: 'pettyForm'; id?: string; direction?: 'gave' | 'took' }
  | { k: 'pettySettle'; id: string }
  | { k: 'addChoice' }
  | { k: 'confirm'; title: string; body: string; action: string; danger?: boolean; onYes: () => void };

export interface Ctx {
  data: AppData;
  sec: Security;
  setSec: (s: Security) => void;
  /** Apply a change and save it to the phone immediately. */
  update: (fn: (d: AppData) => AppData, msg?: string) => void;
  replaceAll: (d: AppData) => void;
  toast: (msg: string, bad?: boolean) => void;
  go: (v: View) => void;
  tab: (v: View) => void;
  back: () => void;
  open: (m: Modal) => void;
  close: () => void;
  lockNow: () => void;
  syncNow: () => Promise<void>;
  syncState: 'idle' | 'syncing' | 'error';
}

export const AppCtx = createContext<Ctx>(null as unknown as Ctx);
export const useApp = () => useContext(AppCtx);
