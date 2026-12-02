import { useEffect, useState } from 'preact/hooks';
import { biometricAvailable, checkPin, registerBiometric, setPin, verifyBiometric } from '../security';
import type { Security } from '../types';
import { Icon } from '../ui';

type Stage = 'unlock' | 'create' | 'confirm' | 'bio';

export function Lock({ sec, onSec, onUnlock, onForgot }: { sec: Security; onSec: (s: Security) => void; onUnlock: () => void; onForgot: () => void }) {
  const hasPin = !!sec.pinHash;
  const [stage, setStage] = useState<Stage>(hasPin ? 'unlock' : 'create');
  const [pin, setPinVal] = useState('');
  const [first, setFirst] = useState('');
  const [msg, setMsg] = useState('');
  const [shake, setShake] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bioOk, setBioOk] = useState(false);

  useEffect(() => { biometricAvailable().then(setBioOk); }, []);

  // Offer fingerprint straight away when it's set up.
  useEffect(() => {
    if (stage === 'unlock' && sec.credentialId) tryBio();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function tryBio() {
    if (await verifyBiometric(sec)) onUnlock();
  }

  const bad = (m: string) => {
    setMsg(m);
    setShake(true);
    setTimeout(() => { setShake(false); setPinVal(''); }, 420);
  };

  async function complete(p: string) {
    if (stage === 'create') { setFirst(p); setPinVal(''); setStage('confirm'); setMsg(''); return; }
    if (stage === 'confirm') {
      if (p !== first) { setStage('create'); setFirst(''); bad("PINs didn't match. Try again."); return; }
      setBusy(true);
      onSec(await setPin(sec, p));
      setBusy(false);
      if (bioOk) setStage('bio'); else onUnlock();
      return;
    }
    setBusy(true);
    const r = await checkPin(sec, p);
    setBusy(false);
    onSec(r.sec);
    if (r.ok) onUnlock();
    else if (r.waitSeconds) bad(`Too many tries. Wait ${r.waitSeconds}s.`);
    else {
      const left = 5 - r.sec.failedAttempts;
      bad(left > 0 && left <= 2 ? `Wrong PIN · ${left} ${left === 1 ? 'try' : 'tries'} left` : 'Wrong PIN');
    }
  }

  function press(d: string) {
    if (busy || pin.length >= 4) return;
    const p = pin + d;
    setPinVal(p);
    setMsg('');
    if (p.length === 4) setTimeout(() => complete(p), 120);
  }

  if (stage === 'bio') {
    return (
      <div class="lock screen">
        <div class="logo"><Icon name="finger" size={38} /></div>
        <h1>Use fingerprint?</h1>
        <p>Unlock with your fingerprint or face. Your PIN still works as a backup.</p>
        <div class="btns" style={{ width: '100%', maxWidth: 340 }}>
          <button class="btn primary" onClick={async () => {
            try { onSec(await registerBiometric(sec)); } catch { /* user cancelled */ }
            onUnlock();
          }}>Turn on fingerprint</button>
          <button class="btn ghost" onClick={onUnlock}>Not now</button>
        </div>
      </div>
    );
  }

  const title = stage === 'create' ? 'Create your PIN' : stage === 'confirm' ? 'Confirm your PIN' : 'Lending Book';
  const sub = stage === 'create' ? 'Pick 4 digits you will remember' : stage === 'confirm' ? 'Enter the same 4 digits again' : 'Enter your PIN';

  return (
    <div class="lock screen">
      <div class="logo"><Icon name="rupee" size={36} stroke={2.4} /></div>
      <h1>{title}</h1>
      <p>{sub}</p>
      <div class={'pins' + (shake ? ' shake' : '')}>{[0, 1, 2, 3].map((i) => <i class={i < pin.length ? 'on' : ''} />)}</div>
      <div class="warn">{msg}</div>
      <div class="pad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <button onClick={() => press(d)}>{d}</button>)}
        {stage === 'unlock' && sec.credentialId ? (
          <button class="plain" aria-label="Use fingerprint" onClick={tryBio} style={{ color: 'var(--accent)' }}><Icon name="finger" size={30} /></button>
        ) : <span />}
        <button onClick={() => press('0')}>0</button>
        <button class="plain" aria-label="Delete" onClick={() => setPinVal(pin.slice(0, -1))}><Icon name="back" size={28} /></button>
      </div>
      {stage === 'unlock' && (
        <button class="small" style={{ marginTop: 28 }} onClick={onForgot}>Forgot PIN?</button>
      )}
    </div>
  );
}
