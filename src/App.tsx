import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { syncToSheets } from './backup';
import { AppCtx, useApp, type Ctx, type Modal, type View } from './ctx';
import { fireDueNotifications } from './notify';
import { BorrowerDetail, BorrowerForm, BorrowersList, CloseSheet, PaySheet, TermsSheet } from './screens/Borrowers';
import { Home } from './screens/Home';
import { Lock } from './screens/Lock';
import { Backup, More, Report, SecurityScreen } from './screens/More';
import { PettyForm, PettyList, PettySettle } from './screens/Petty';
import { loadSecurity, saveSecurity } from './security';
import { emptyData, loadData, requestPersistence, saveData } from './store';
import type { AppData, Security } from './types';
import { Icon, Sheet, WhatsAppIcon } from './ui';
import { whatsappUrl } from './messages';

const TABS = ['home', 'borrowers', 'petty', 'more'] as const;

export function App() {
  const [data, setData] = useState<AppData>(loadData);
  const [sec, setSecState] = useState<Security>(loadSecurity);
  const [locked, setLocked] = useState(true);
  const [stack, setStack] = useState<View[]>([{ k: 'home' }]);
  const [modal, setModal] = useState<Modal | null>(null);
  const [toastMsg, setToast] = useState<{ m: string; bad?: boolean } | null>(null);
  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'error'>('idle');
  const [forgot, setForgot] = useState(false);
  const dirty = useRef(0);
  const dataRef = useRef(data);
  dataRef.current = data;
  const modalRef = useRef(modal);
  modalRef.current = modal;
  const hiddenAt = useRef<number | null>(null);

  const toast = useCallback((m: string, bad?: boolean) => {
    setToast({ m, bad });
    setTimeout(() => setToast((t) => (t?.m === m ? null : t)), bad ? 3800 : 2200);
  }, []);

  const commit = (next: AppData) => {
    try { saveData(next); } catch { toast('Phone storage is full — could not save!', true); return; }
    setData(next);
  };

  const update: Ctx['update'] = (fn, msg) => {
    const next = fn(dataRef.current);
    dataRef.current = next;
    commit(next);
    dirty.current++;
    if (msg) toast(msg);
  };

  // ---------- navigation with the phone's back button ----------
  const push = () => history.pushState({ lb: true }, '');
  useEffect(() => {
    history.replaceState({ lb: 'root' }, '');
    const onPop = () => {
      if (modalRef.current) { setModal(null); return; }
      setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const go = (v: View) => { setStack((s) => [...s, v]); push(); window.scrollTo(0, 0); };
  const tab = (v: View) => { setStack([v]); window.scrollTo(0, 0); };
  const back = () => history.back();
  const open = (m: Modal) => { setModal(m); push(); };
  const close = () => { if (modalRef.current) history.back(); };

  // ---------- lock / unlock ----------
  const lockNow = () => { setModal(null); setLocked(true); };
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) { hiddenAt.current = Date.now(); return; }
      const away = hiddenAt.current ? (Date.now() - hiddenAt.current) / 1000 : 0;
      hiddenAt.current = null;
      if (sec.pinHash && away >= dataRef.current.settings.autoLockSeconds && away > 1) lockNow();
      else if (!locked) notify();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  });

  const notify = async () => {
    const shown = await fireDueNotifications(dataRef.current).catch(() => []);
    if (shown.length) {
      const next = { ...dataRef.current, settings: { ...dataRef.current.settings, notified: { ...dataRef.current.settings.notified, ...Object.fromEntries(shown.map((k) => [k, true as const])) } } };
      commit(next);
    }
  };

  const unlock = () => {
    setLocked(false);
    requestPersistence();
    setTimeout(notify, 500);
  };

  // ---------- automatic Google Sheets backup ----------
  const syncNow = async () => {
    const d = dataRef.current;
    if (!d.settings.sheetsUrl) return;
    setSyncState('syncing');
    try {
      const at = await syncToSheets(d);
      commit({ ...dataRef.current, settings: { ...dataRef.current.settings, lastBackupAt: at } });
      setSyncState('idle');
    } catch (e) {
      setSyncState('error');
      if (navigator.onLine) console.warn('Backup failed', e);
    }
  };
  useEffect(() => {
    if (!dirty.current || !data.settings.sheetsUrl || !navigator.onLine) return;
    const t = setTimeout(syncNow, 3000);
    return () => clearTimeout(t);
  }, [data.borrowers, data.payments, data.petty]);
  useEffect(() => {
    const onOnline = () => { if (dirty.current) syncNow(); };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);

  const setSec = (s: Security) => { saveSecurity(s); setSecState(s); };

  const replaceAll = (d: AppData) => {
    dataRef.current = d;
    commit(d);
    dirty.current++;
    setStack([{ k: 'home' }]);
    toast('Restored ✓');
  };

  const ctx: Ctx = { data, sec, setSec, update, replaceAll, toast, go, tab, back, open, close, lockNow, syncNow, syncState };

  if (locked) {
    return (
      <AppCtx.Provider value={ctx}>
        <Lock sec={sec} onSec={setSec} onUnlock={unlock} onForgot={() => setForgot(true)} />
        {forgot && (
          <Sheet title="Forgot your PIN?" lead="For your safety the PIN cannot be recovered. You can erase this app's data and set a new PIN, then restore from your backup (file or Google Sheets)." onClose={() => setForgot(false)}>
            <div class="btns">
              <button class="btn danger" onClick={() => {
                const keep = dataRef.current.settings;
                const fresh = { ...emptyData(), settings: { ...emptyData().settings, sheetsUrl: keep.sheetsUrl, sheetsToken: keep.sheetsToken } };
                commit(fresh);
                const s: Security = { failedAttempts: 0 };
                localStorage.removeItem('lb.security');
                setSecState(s);
                setForgot(false);
                toast('Erased. Create a new PIN, then restore from More → Backup.');
              }}>Erase data on this phone</button>
              <button class="btn ghost" onClick={() => setForgot(false)}>Cancel</button>
            </div>
          </Sheet>
        )}
        {toastMsg && <div class={'toast' + (toastMsg.bad ? ' bad' : '')}>{toastMsg.m}</div>}
      </AppCtx.Provider>
    );
  }

  const view = stack[stack.length - 1]!;
  const root = stack[0]!.k;

  return (
    <AppCtx.Provider value={ctx}>
      <div class="shell" key={stack.length + view.k}>
        {view.k === 'home' && <Home />}
        {view.k === 'borrowers' && <BorrowersList />}
        {view.k === 'borrower' && <BorrowerDetail id={view.id} />}
        {view.k === 'petty' && <PettyList />}
        {view.k === 'more' && <More />}
        {view.k === 'report' && <Report />}
        {view.k === 'backup' && <Backup />}
        {view.k === 'security' && <SecurityScreen />}
      </div>

      <nav class="nav">
        {TABS.slice(0, 2).map((t) => <NavBtn t={t} on={root === t} onClick={() => tab({ k: t } as View)} />)}
        <button class="fab" aria-label="Add" onClick={() => open({ k: 'addChoice' })}><Icon name="plus" size={26} stroke={2.6} /></button>
        {TABS.slice(2).map((t) => <NavBtn t={t} on={root === t} onClick={() => tab({ k: t } as View)} />)}
      </nav>

      {modal && <ModalView m={modal} />}
      {toastMsg && <div class={'toast' + (toastMsg.bad ? ' bad' : '')}>{toastMsg.m}</div>}
    </AppCtx.Provider>
  );
}

const NAV: Record<(typeof TABS)[number], [string, string]> = { home: ['home', 'Home'], borrowers: ['users', 'Borrowers'], petty: ['swap', 'Petty cash'], more: ['more', 'More'] };
function NavBtn({ t, on, onClick }: { t: (typeof TABS)[number]; on: boolean; onClick: () => void }) {
  return <button class={on ? 'on' : ''} onClick={onClick}><Icon name={NAV[t][0]} size={22} />{NAV[t][1]}</button>;
}

function ModalView({ m }: { m: Modal }) {
  const { close, open } = useApp();
  switch (m.k) {
    case 'borrowerForm': return <BorrowerForm id={m.id} />;
    case 'pay': return <PaySheet borrowerId={m.borrowerId} cycle={m.cycle} />;
    case 'terms': return <TermsSheet id={m.id} />;
    case 'close': return <CloseSheet id={m.id} />;
    case 'pettyForm': return <PettyForm id={m.id} direction={m.direction} />;
    case 'pettySettle': return <PettySettle id={m.id} />;
    case 'wa': return <WaSheet phone={m.phone} text={m.text} title={m.title} />;
    case 'addChoice': return (
      <Sheet title="Add" onClose={close}>
        <div class="list">
          <button class="row-btn" onClick={() => { close(); setTimeout(() => open({ k: 'borrowerForm' }), 60); }}><span class="ic"><Icon name="users" size={18} /></span><div class="main">New borrower<div class="s">Money lent on monthly interest</div></div></button>
          <button class="row-btn" onClick={() => { close(); setTimeout(() => open({ k: 'pettyForm', direction: 'gave' }), 60); }}><span class="ic"><Icon name="swap" size={18} /></span><div class="main">I gave petty cash<div class="s">Friend will return it</div></div></button>
          <button class="row-btn" onClick={() => { close(); setTimeout(() => open({ k: 'pettyForm', direction: 'took' }), 60); }}><span class="ic" style={{ color: 'var(--amber)' }}><Icon name="swap" size={18} /></span><div class="main">I took petty cash<div class="s">You will return it</div></div></button>
        </div>
      </Sheet>
    );
    case 'confirm': return (
      <Sheet title={m.title} lead={m.body} onClose={close}>
        <div class="btns two">
          <button class="btn ghost" onClick={close}>Cancel</button>
          <button class={'btn ' + (m.danger ? 'danger' : 'primary')} onClick={() => { close(); setTimeout(m.onYes, 60); }}>{m.action}</button>
        </div>
      </Sheet>
    );
  }
}

function WaSheet({ phone, text, title }: { phone: string; text: string; title: string }) {
  const { close } = useApp();
  const [msg, setMsg] = useState(text);
  return (
    <Sheet title={title} lead={`+91 ${phone.slice(0, 5)} ${phone.slice(5)} · edit the message if you like`} onClose={close}>
      <textarea class="input" value={msg} maxLength={1500} onInput={(e) => setMsg(e.currentTarget.value)} />
      <div class="btns">
        <a class="btn wa-btn" style={{ textDecoration: 'none' }} href={whatsappUrl(phone, msg.trim())} target="_blank" rel="noopener noreferrer" onClick={() => setTimeout(close, 300)}>
          <WhatsAppIcon size={22} /> Open WhatsApp
        </a>
      </div>
      <p class="small center" style={{ marginTop: 10 }}>WhatsApp opens with this message ready. You press send.</p>
    </Sheet>
  );
}

