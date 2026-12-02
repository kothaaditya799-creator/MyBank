import { useState } from 'preact/hooks';
import { useApp } from '../ctx';
import { diffDays, fmtDate, fmtDateShort, today } from '../dates';
import { newId } from '../ledger';
import { pettyMessage } from '../messages';
import { formatINR } from '../money';
import type { PettyDirection, PettyEntry } from '../types';
import { AmountInput, Avatar, Field, Icon, PhoneInput, Seg, Sheet, WhatsAppIcon } from '../ui';
import { parseAmount, parseDate, parseName, parseNote, parsePhone } from '../validate';

export function PettyList() {
  const { data, open } = useApp();
  const [view, setView] = useState<'gave' | 'took' | 'settled'>('gave');
  const on = today();
  const open_ = data.petty.filter((p) => !p.settledOn);
  const get = open_.filter((p) => p.direction === 'gave').reduce((s, p) => s + p.amount, 0);
  const owe = open_.filter((p) => p.direction === 'took').reduce((s, p) => s + p.amount, 0);
  const rows = data.petty
    .filter((p) => (view === 'settled' ? !!p.settledOn : !p.settledOn && p.direction === view))
    .sort((a, b) => (view === 'settled' ? b.settledOn!.localeCompare(a.settledOn!) : (a.returnBy ?? '9999').localeCompare(b.returnBy ?? '9999') || b.date.localeCompare(a.date)));

  return (
    <div class="screen">
      <div class="top">
        <h1>Petty cash</h1>
        <button class="iconbtn" aria-label="Add entry" style={{ color: 'var(--accent)' }} onClick={() => open({ k: 'pettyForm', direction: view === 'took' ? 'took' : 'gave' })}><Icon name="plus" /></button>
      </div>
      <div class="stats" style={{ marginTop: 0, marginBottom: 14 }}>
        <div class="stat green"><div class="k">You'll get back</div><div class="v num">{formatINR(get)}</div></div>
        <div class="stat amber"><div class="k">You have to return</div><div class="v num">{formatINR(owe)}</div></div>
      </div>
      <Seg value={view} onChange={setView} options={[['gave', 'I gave'], ['took', 'I took'], ['settled', 'Settled']]} />
      <div style={{ height: 14 }} />
      {rows.length === 0 ? (
        <div class="card empty">
          <div class="em">{view === 'settled' ? '📒' : '💸'}</div>
          <b>{view === 'gave' ? 'Nobody owes you' : view === 'took' ? "You don't owe anyone" : 'Nothing settled yet'}</b>
          {view !== 'settled' && 'Short-term money swaps with friends go here.'}
        </div>
      ) : (
        <div class="list">
          {rows.map((p) => {
            const late = !p.settledOn && p.returnBy && p.returnBy < on;
            const days = p.returnBy ? diffDays(on, p.returnBy) : null;
            return (
              <div class="item" onClick={() => open({ k: 'pettyForm', id: p.id })}>
                <Avatar name={p.person} />
                <div class="main">
                  <div class="t">{p.person}</div>
                  <div class="s">
                    {p.settledOn ? `${p.direction === 'gave' ? 'Got back' : 'Returned'} ${fmtDateShort(p.settledOn)}`
                      : p.returnBy ? <span class={'chip ' + (late ? 'overdue' : days === 0 ? 'due' : 'upcoming')}>{late ? `${-days!}d late` : days === 0 ? 'Today' : `By ${fmtDateShort(p.returnBy)}`}</span>
                      : `Since ${fmtDateShort(p.date)}`}
                    {p.note ? ` · ${p.note}` : ''}
                  </div>
                </div>
                <div class="r"><div class="amt num" style={{ color: p.settledOn ? 'var(--muted)' : p.direction === 'gave' ? 'var(--accent)' : 'var(--amber)' }}>{p.direction === 'gave' ? '+' : '−'}{formatINR(p.amount)}</div></div>
                {!p.settledOn && (
                  <>
                    {p.phone && p.direction === 'gave' && (
                      <button class="wa" aria-label="WhatsApp" onClick={(e) => { e.stopPropagation(); open({ k: 'wa', phone: p.phone!, title: `Remind ${p.person}`, text: pettyMessage(p, on) }); }}><WhatsAppIcon size={18} /></button>
                    )}
                    <button class="wa" style={{ background: 'rgba(62,224,161,0.12)', color: 'var(--accent)' }} aria-label="Mark settled" onClick={(e) => { e.stopPropagation(); open({ k: 'pettySettle', id: p.id }); }}><Icon name="check" size={19} /></button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function PettyForm({ id, direction }: { id?: string; direction?: PettyDirection }) {
  const { data, update, close, open } = useApp();
  const ex = id ? data.petty.find((p) => p.id === id) : undefined;
  const on = today();
  const [dir, setDir] = useState<PettyDirection>(ex?.direction ?? direction ?? 'gave');
  const [person, setPerson] = useState(ex?.person ?? '');
  const [phone, setPhone] = useState(ex?.phone ?? '');
  const [amount, setAmount] = useState(ex ? String(ex.amount) : '');
  const [date, setDate] = useState(ex?.date ?? on);
  const [returnBy, setReturnBy] = useState(ex?.returnBy ?? '');
  const [note, setNote] = useState(ex?.note ?? '');
  const [err, setErr] = useState<Record<string, string>>({});

  // Suggest people already used before.
  const known = Array.from(new Map([...data.petty.map((p) => [p.person, p.phone]), ...data.borrowers.map((b) => [b.name, b.phone])] as [string, string | undefined][]).entries());

  function quick(days: number) {
    const base = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : on;
    const d = new Date(base + 'T00:00:00');
    d.setDate(d.getDate() + days);
    setReturnBy(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  }

  function save() {
    const e: Record<string, string> = {};
    const n = parseName(person); if (!n.ok) e.person = n.error;
    const ph = parsePhone(phone, { optional: true }); if (!ph.ok) e.phone = ph.error;
    const a = parseAmount(amount); if (!a.ok) e.amount = a.error;
    const d = parseDate(date, { notAfter: on }); if (!d.ok) e.date = d.error;
    let rb: string | undefined;
    if (returnBy) { const r = parseDate(returnBy, { label: 'Return date' }); if (!r.ok) e.returnBy = r.error; else if (d.ok && r.value < d.value) e.returnBy = 'Return date is before the given date'; else rb = r.value; }
    const nt = parseNote(note); if (!nt.ok) e.note = nt.error;
    setErr(e);
    if (!n.ok || !ph.ok || !a.ok || !d.ok || !nt.ok || Object.keys(e).length) return;
    const entry: PettyEntry = { id: ex?.id ?? newId(), person: n.value, phone: ph.value || undefined, direction: dir, amount: a.value, date: d.value, returnBy: rb, settledOn: ex?.settledOn, note: nt.value || undefined };
    update((x) => ({ ...x, petty: ex ? x.petty.map((p) => (p.id === ex.id ? entry : p)) : [...x.petty, entry] }), ex ? 'Saved' : 'Added');
    close();
  }

  return (
    <Sheet title={ex ? 'Petty cash entry' : 'New petty cash'} onClose={close}>
      <Field label="Direction">
        <Seg value={dir} onChange={setDir} cls="green red" options={[['gave', '↗ I gave'], ['took', '↙ I took']]} />
      </Field>
      <Field label={dir === 'gave' ? 'Given to' : 'Taken from'} error={err.person}>
        <input class={'input' + (err.person ? ' err' : '')} list="people" value={person} maxLength={60} placeholder="Friend's name" autoCapitalize="words"
          onInput={(e) => { const v = e.currentTarget.value; setPerson(v); const k = known.find(([nm]) => nm === v); if (k?.[1] && !phone) setPhone(k[1]); }} />
        <datalist id="people">{known.map(([nm]) => <option value={nm} />)}</datalist>
      </Field>
      <Field label="WhatsApp number (optional)" error={err.phone} hint="Needed only for WhatsApp reminders">
        <PhoneInput value={phone} onInput={setPhone} error={!!err.phone} />
      </Field>
      <Field label="Amount" error={err.amount}>
        <AmountInput value={amount} onInput={setAmount} error={!!err.amount} placeholder="5,000" />
      </Field>
      <div class="grid2">
        <Field label="Date" error={err.date}>
          <input class="input" type="date" value={date} max={on} onInput={(e) => setDate(e.currentTarget.value)} />
        </Field>
        <Field label="Return by (optional)" error={err.returnBy}>
          <input class="input" type="date" value={returnBy} min={date} onInput={(e) => setReturnBy(e.currentTarget.value)} />
        </Field>
      </div>
      <div style={{ display: 'flex', gap: 8, margin: '-4px 0 14px' }}>
        {[[2, '2 days'], [3, '3 days'], [7, '1 week']].map(([n, l]) => <button class="chip muted" style={{ padding: '7px 12px', fontSize: 13 }} onClick={() => quick(n as number)}>{l}</button>)}
        {returnBy && <button class="chip muted" style={{ padding: '7px 12px', fontSize: 13 }} onClick={() => setReturnBy('')}>Clear</button>}
      </div>
      <Field label="Note (optional)" error={err.note}>
        <input class="input" value={note} maxLength={200} placeholder="e.g. For petrol" onInput={(e) => setNote(e.currentTarget.value)} />
      </Field>
      <div class="btns"><button class="btn primary" onClick={save}>{ex ? 'Save' : 'Add entry'}</button></div>
      {ex && (
        <div class="btns two" style={{ marginTop: 10 }}>
          {ex.settledOn
            ? <button class="btn ghost" onClick={() => { update((x) => ({ ...x, petty: x.petty.map((p) => (p.id === ex.id ? { ...p, settledOn: undefined } : p)) }), 'Marked unsettled'); close(); }}>Unsettle</button>
            : <button class="btn ghost" onClick={() => { close(); setTimeout(() => open({ k: 'pettySettle', id: ex.id }), 60); }}>Mark settled</button>}
          <button class="btn danger" onClick={() => { close(); setTimeout(() => open({ k: 'confirm', title: 'Delete this entry?', body: `${formatINR(ex.amount)} ${ex.direction === 'gave' ? 'given to' : 'taken from'} ${ex.person} on ${fmtDate(ex.date)}.`, action: 'Delete', danger: true, onYes: () => update((x) => ({ ...x, petty: x.petty.filter((p) => p.id !== ex.id) }), 'Deleted') }), 60); }}>Delete</button>
        </div>
      )}
    </Sheet>
  );
}

export function PettySettle({ id }: { id: string }) {
  const { data, update, close } = useApp();
  const p = data.petty.find((x) => x.id === id)!;
  const on = today();
  const [date, setDate] = useState(on);
  const [err, setErr] = useState('');
  return (
    <Sheet title="Mark settled" lead={`${p.direction === 'gave' ? `${p.person} returned` : `You returned`} ${formatINR(p.amount)}`} onClose={close}>
      <Field label="Settled on" error={err}>
        <input class="input" type="date" value={date} min={p.date} max={on} onInput={(e) => setDate(e.currentTarget.value)} />
      </Field>
      <div class="btns"><button class="btn primary" onClick={() => {
        const d = parseDate(date, { notAfter: on, notBefore: p.date });
        if (!d.ok) { setErr(d.error); return; }
        update((x) => ({ ...x, petty: x.petty.map((e) => (e.id === id ? { ...e, settledOn: d.value } : e)) }), 'Settled ✓');
        close();
      }}><Icon name="check" /> Settled</button></div>
    </Sheet>
  );
}
