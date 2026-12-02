import { useEffect, useState } from 'preact/hooks';
import script from '../google-apps-script.js?raw';
import { downloadBlob, isValidSheetsUrl, newToken, readBackupFile, restoreFromSheets, saveBackupFile, testSheets, toCSV } from '../backup';
import { useApp } from '../ctx';
import { fmtMonthShort, fyLabel, fyStartYear, today } from '../dates';
import { fyReport } from '../ledger';
import { formatINR } from '../money';
import { askNotificationPermission, notificationsSupported } from '../notify';
import { biometricAvailable, checkPin, registerBiometric, removeBiometric, setPin } from '../security';
import { storageBytes } from '../store';
import type { AppData } from '../types';
import { Field, Icon, Sheet, Toggle } from '../ui';
import { isValidPin } from '../validate';

function ago(iso?: string): string {
  if (!iso) return 'Never';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h > 1 ? 's' : ''} ago`;
  const d = Math.round(h / 24);
  return `${d} day${d > 1 ? 's' : ''} ago`;
}

export function More() {
  const { data, go, update, toast } = useApp();
  const kb = (storageBytes(data) / 1024).toFixed(1);
  async function toggleNotif() {
    if (data.settings.notificationsOn) { update((d) => ({ ...d, settings: { ...d.settings, notificationsOn: false } }), 'Notifications off'); return; }
    if (!notificationsSupported()) { toast('This phone/browser does not support notifications. Install the app to the home screen first.', true); return; }
    if (await askNotificationPermission()) update((d) => ({ ...d, settings: { ...d.settings, notificationsOn: true } }), 'Notifications on');
    else toast('Notifications are blocked. Allow them in phone settings.', true);
  }
  return (
    <div class="screen">
      <div class="top"><h1>More</h1></div>
      <div class="list">
        <button class="row-btn" onClick={() => go({ k: 'report' })}><span class="ic"><Icon name="report" size={18} /></span><div class="main">Yearly interest report<div class="s">Financial year, for your tax return</div></div><Icon name="chev" size={18} /></button>
        <button class="row-btn" onClick={() => go({ k: 'backup' })}><span class="ic"><Icon name="cloud" size={18} /></span><div class="main">Backup & daily email reminders<div class="s">Last backup: {ago([data.settings.lastBackupAt, data.settings.lastFileBackupAt].filter(Boolean).sort().pop())}</div></div><Icon name="chev" size={18} /></button>
        <button class="row-btn" onClick={() => go({ k: 'security' })}><span class="ic"><Icon name="shield" size={18} /></span><div class="main">PIN & fingerprint</div><Icon name="chev" size={18} /></button>
        <div class="row-btn"><span class="ic"><Icon name="bell" size={18} /></span><div class="main">Phone notifications<div class="s">Day before, on, and day after each due date</div></div><Toggle on={data.settings.notificationsOn} onClick={toggleNotif} /></div>
      </div>
      <div class="section">
        <div class="card" style={{ padding: 16 }}>
          <div class="small">Space used on this phone</div>
          <div style={{ fontWeight: 750, fontSize: 18, marginTop: 2 }}>{kb} KB of data · app under 100 KB</div>
          <div class="small" style={{ marginTop: 8 }}>Everything is stored only on this phone unless you back it up. Nothing is sent anywhere else.</div>
        </div>
      </div>
      <p class="small center" style={{ marginTop: 26 }}>Lending Book · version 1.0</p>
    </div>
  );
}

export function Report() {
  const { data, back } = useApp();
  const thisFY = fyStartYear(today());
  const [fy, setFy] = useState(thisFY);
  const r = fyReport(data.borrowers, data.payments, fy);
  const max = Math.max(1, ...r.months.map((m) => m.total));

  function exportCsv() {
    const rows: (string | number)[][] = [[`Interest received — ${fyLabel(fy)} (1 April ${fy} to 31 March ${fy + 1})`], [], ['Borrower', 'Mobile', ...r.months.map((m) => fmtMonthShort(m.key)), 'Total']];
    for (const row of r.rows) rows.push([row.borrower.name, row.borrower.phone, ...row.byMonth, row.total]);
    rows.push(['Total', '', ...r.months.map((m) => m.total), r.total]);
    downloadBlob(toCSV(rows), `interest-${fyLabel(fy).replace(' ', '-')}.csv`);
  }

  return (
    <div class="screen">
      <div class="top">
        <button class="iconbtn back" aria-label="Back" onClick={back}><Icon name="back" /></button>
        <h1 style={{ fontSize: 22 }}>Interest report</h1>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <button class="iconbtn" aria-label="Previous year" onClick={() => setFy(fy - 1)}><Icon name="back" size={18} /></button>
        <div style={{ flex: 1, textAlign: 'center', fontWeight: 750, fontSize: 17 }}>{fyLabel(fy)}<div class="small" style={{ fontWeight: 500 }}>1 Apr {fy} – 31 Mar {fy + 1}</div></div>
        <button class="iconbtn" aria-label="Next year" disabled={fy >= thisFY} style={{ opacity: fy >= thisFY ? 0.3 : 1 }} onClick={() => setFy(fy + 1)}><Icon name="chev" size={18} /></button>
      </div>
      <div class="hero">
        <div class="label">Interest received</div>
        <div class="big num">{formatINR(r.total)}</div>
        <div class="of">from {r.rows.length} borrower{r.rows.length === 1 ? '' : 's'} · by date received</div>
        <div class="bars">
          {r.months.map((m) => <div title={`${fmtMonthShort(m.key)}: ${formatINR(m.total)}`} class={m.total ? 'on' : ''} style={{ height: `${Math.max(4, Math.round((m.total / max) * 64))}px` }} />)}
        </div>
        <div class="row" style={{ marginTop: 6 }}><span>Apr</span><span>Mar</span></div>
      </div>

      <div class="section">
        <h2>By borrower</h2>
        {r.rows.length === 0 ? <div class="card empty">No interest received in this year.</div> : (
          <div class="list"><table class="rep">
            <tr><th>Borrower</th><th>Received</th></tr>
            {r.rows.map((row) => <tr><td>{row.borrower.name}</td><td class="num">{formatINR(row.total)}</td></tr>)}
            <tr class="tot"><td>Total</td><td class="num">{formatINR(r.total)}</td></tr>
          </table></div>
        )}
      </div>
      <div class="section">
        <h2>By month</h2>
        <div class="list"><table class="rep">
          {r.months.map((m) => <tr><td>{fmtMonthShort(m.key)}</td><td class="num" style={{ color: m.total ? 'var(--text)' : 'var(--faint)' }}>{formatINR(m.total)}</td></tr>)}
        </table></div>
      </div>
      <div class="btns"><button class="btn primary" onClick={exportCsv} disabled={!r.rows.length}><Icon name="download" /> Export to Excel</button></div>
      <p class="small" style={{ margin: '12px 4px' }}>Interest from personal loans is taxed as "Income from other sources". This report counts interest by the date you received it.</p>
    </div>
  );
}

export function Backup() {
  const { data, back, update, replaceAll, toast, open, syncNow, syncState } = useApp();
  const s = data.settings;
  const connected = !!(s.sheetsUrl && s.sheetsToken);
  const [setup, setSetup] = useState(false);
  const [token] = useState(s.sheetsToken ?? newToken());
  const [url, setUrl] = useState(s.sheetsUrl ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const confirmReplace = (d: AppData, from: string) => open({
    k: 'confirm', title: 'Replace data on this phone?', danger: true, action: 'Restore',
    body: `The backup from ${from} has ${d.borrowers.length} borrowers, ${d.payments.length} payments and ${d.petty.length} petty cash entries. Everything currently on this phone will be replaced.`,
    onYes: () => replaceAll({ ...d, settings: { ...d.settings, sheetsUrl: s.sheetsUrl ?? d.settings.sheetsUrl, sheetsToken: s.sheetsToken ?? d.settings.sheetsToken, notified: {} } }),
  });

  async function fileBackup() {
    try {
      const how = await saveBackupFile(data);
      update((d) => ({ ...d, settings: { ...d.settings, lastFileBackupAt: new Date().toISOString() } }), how === 'shared' ? 'Backup shared' : 'Backup file saved to Downloads');
    } catch { /* cancelled */ }
  }

  function fileRestore() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      const r = await readBackupFile(f);
      if (!r.ok) toast(r.error, true);
      else confirmReplace(r.value, 'the file');
    };
    input.click();
  }

  async function connect() {
    const u = url.trim();
    if (!isValidSheetsUrl(u)) { setErr('Paste the Web app URL ending in /exec'); return; }
    setBusy(true); setErr('');
    try {
      const email = await testSheets(u, token);
      update((d) => ({ ...d, settings: { ...d.settings, sheetsUrl: u, sheetsToken: token } }), `Connected · reminders go to ${email}`);
      setSetup(false);
      setTimeout(() => syncNow(), 200);
    } catch (e) {
      setErr((e as Error).message.includes('Wrong secret') ? 'Secret key in the script does not match. Paste it again.' : `Could not connect: ${(e as Error).message}`);
    }
    setBusy(false);
  }

  async function sheetsRestore() {
    setBusy(true);
    try {
      const r = await restoreFromSheets(s.sheetsUrl!, s.sheetsToken!);
      if (!r.ok) toast(r.error, true); else confirmReplace(r.value, 'Google Sheets');
    } catch (e) { toast((e as Error).message, true); }
    setBusy(false);
  }

  async function copy(text: string, what: string) {
    try { await navigator.clipboard.writeText(text); toast(`${what} copied`); } catch { toast('Copy failed — select and copy manually', true); }
  }

  return (
    <div class="screen">
      <div class="top">
        <button class="iconbtn back" aria-label="Back" onClick={back}><Icon name="back" /></button>
        <h1 style={{ fontSize: 22 }}>Backup</h1>
      </div>

      <div class="section" style={{ marginTop: 0 }}>
        <h2>Google Sheets · automatic</h2>
        <div class="card" style={{ padding: 16 }}>
          {connected ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span class="dot" style={{ background: syncState === 'error' ? 'var(--red)' : 'var(--accent)' }} />
                <b style={{ flex: 1 }}>{syncState === 'syncing' ? 'Backing up…' : syncState === 'error' ? 'Last backup failed' : 'Connected'}</b>
                <span class="small">{ago(s.lastBackupAt)}</span>
              </div>
              <p class="small" style={{ margin: '8px 0 0' }}>Backs up automatically after every change (when online). Every day around 8 AM you get an email listing who is due.</p>
              <div class="btns two">
                <button class="btn ghost" disabled={syncState === 'syncing'} onClick={() => syncNow()}><Icon name="upload" size={18} /> Back up now</button>
                <button class="btn ghost" disabled={busy} onClick={sheetsRestore}><Icon name="download" size={18} /> Restore</button>
              </div>
              <button class="small" style={{ marginTop: 14, color: 'var(--red)' }} onClick={() => update((d) => ({ ...d, settings: { ...d.settings, sheetsUrl: undefined, sheetsToken: undefined } }), 'Disconnected')}>Disconnect Google Sheets</button>
            </>
          ) : !setup ? (
            <>
              <p class="small" style={{ margin: 0 }}>Free. Your data goes to a private Google Sheet in <b>your</b> Google account, and you get a daily reminder email. One-time setup, about 10 minutes.</p>
              <div class="btns"><button class="btn primary" onClick={() => setSetup(true)}>Set up Google Sheets</button></div>
            </>
          ) : (
            <>
              <ol class="steps">
                <li>Open <b>sheets.google.com</b> on a laptop (easier) and create a blank sheet.</li>
                <li>Click <b>Extensions → Apps Script</b>. Delete what's there.</li>
                <li>Paste the script: <button class="chip upcoming" onClick={() => copy(script.replace('PASTE_TOKEN_HERE', token), 'Script')}>Copy script</button>
                  <div class="small" style={{ marginTop: 4 }}>Your secret key is already filled into the copied script.</div></li>
                <li>Select <b>setup</b> at the top, click <b>Run ▶</b> and allow access.</li>
                <li><b>Deploy → New deployment</b> → Web app. Execute as <b>Me</b>, access <b>Anyone</b>. Copy the Web app URL.</li>
                <li>Paste it below.</li>
              </ol>
              <Field label="Your secret key"><div class="code">{token}</div></Field>
              <Field label="Web app URL" error={err}>
                <input class={'input' + (err ? ' err' : '')} value={url} placeholder="https://script.google.com/macros/s/…/exec" onInput={(e) => setUrl(e.currentTarget.value)} style={{ fontSize: 14 }} />
              </Field>
              <div class="btns two">
                <button class="btn ghost" onClick={() => setSetup(false)}>Cancel</button>
                <button class="btn primary" disabled={busy} onClick={connect}>{busy ? 'Checking…' : 'Connect'}</button>
              </div>
            </>
          )}
        </div>
      </div>

      <div class="section">
        <h2>Backup file · manual</h2>
        <div class="list">
          <button class="row-btn" onClick={fileBackup}><span class="ic"><Icon name="upload" size={18} /></span><div class="main">Save backup file<div class="s">Share to Google Drive, or WhatsApp it to yourself · {ago(s.lastFileBackupAt)}</div></div></button>
          <button class="row-btn" onClick={fileRestore}><span class="ic"><Icon name="download" size={18} /></span><div class="main">Restore from file<div class="s">Use when you change phones</div></div></button>
        </div>
      </div>
      <p class="small" style={{ margin: '14px 4px' }}>Tip: clearing your browser's data or uninstalling the app erases what's on the phone. Keep at least one backup.</p>
    </div>
  );
}

export function SecurityScreen() {
  const { sec, setSec, back, toast, data, update, lockNow } = useApp();
  const [bio, setBio] = useState(false);
  const [changing, setChanging] = useState(false);
  useEffect(() => { biometricAvailable().then(setBio); }, []);
  return (
    <div class="screen">
      <div class="top">
        <button class="iconbtn back" aria-label="Back" onClick={back}><Icon name="back" /></button>
        <h1 style={{ fontSize: 22 }}>PIN & fingerprint</h1>
      </div>
      <div class="list">
        <div class="row-btn">
          <span class="ic"><Icon name="finger" size={18} /></span>
          <div class="main">Fingerprint / Face unlock<div class="s">{bio ? 'Uses your phone\'s own fingerprint or face' : 'Not available on this phone or browser'}</div></div>
          <Toggle on={!!sec.credentialId} onClick={async () => {
            if (sec.credentialId) { setSec(removeBiometric(sec)); toast('Fingerprint unlock off'); return; }
            if (!bio) { toast('Fingerprint is not available here', true); return; }
            try { setSec(await registerBiometric(sec)); toast('Fingerprint unlock on'); } catch { toast('Fingerprint setup cancelled', true); }
          }} />
        </div>
        <button class="row-btn" onClick={() => setChanging(true)}><span class="ic"><Icon name="lock" size={18} /></span><div class="main">Change PIN</div><Icon name="chev" size={18} /></button>
        <div class="row-btn">
          <span class="ic"><Icon name="shield" size={18} /></span>
          <div class="main">Auto-lock<div class="s">When you leave the app</div></div>
          <select class="input" style={{ width: 130, height: 40, fontSize: 14 }} value={String(data.settings.autoLockSeconds)} onChange={(e) => {
            const v = Number(e.currentTarget.value);
            update((d) => ({ ...d, settings: { ...d.settings, autoLockSeconds: v } }));
          }}>
            <option value="0">Immediately</option><option value="30">30 seconds</option><option value="60">1 minute</option><option value="300">5 minutes</option>
          </select>
        </div>
      </div>
      <div class="btns"><button class="btn ghost" onClick={lockNow}><Icon name="lock" size={18} /> Lock now</button></div>
      <p class="small" style={{ margin: '14px 4px' }}>The PIN keeps others out of the app if they pick up your phone. If you forget it, you can erase the app and restore from your backup.</p>
      {changing && <ChangePin onClose={() => setChanging(false)} />}
    </div>
  );
}

function ChangePin({ onClose }: { onClose: () => void }) {
  const { sec, setSec, toast } = useApp();
  const [oldPin, setOld] = useState('');
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [err, setErr] = useState('');
  const pinInput = (v: string, set: (s: string) => void, label: string) => (
    <Field label={label}>
      <input class="input num" type="password" inputMode="numeric" maxLength={4} value={v} style={{ letterSpacing: '0.5em', fontSize: 22 }}
        onInput={(e) => { const x = e.currentTarget.value.replace(/\D/g, '').slice(0, 4); set(x); e.currentTarget.value = x; }} />
    </Field>
  );
  return (
    <Sheet title="Change PIN" onClose={onClose}>
      {pinInput(oldPin, setOld, 'Current PIN')}
      {pinInput(p1, setP1, 'New PIN')}
      {pinInput(p2, setP2, 'New PIN again')}
      {err && <div class="error" style={{ marginBottom: 10 }}>{err}</div>}
      <div class="btns"><button class="btn primary" onClick={async () => {
        if (!isValidPin(p1)) return setErr('New PIN must be 4 digits');
        if (p1 !== p2) return setErr("New PINs don't match");
        const r = await checkPin(sec, oldPin);
        setSec(r.sec);
        if (!r.ok) return setErr(r.waitSeconds ? `Too many tries. Wait ${r.waitSeconds}s.` : 'Current PIN is wrong');
        setSec(await setPin(r.sec, p1));
        toast('PIN changed');
        onClose();
      }}>Change PIN</button></div>
    </Sheet>
  );
}
