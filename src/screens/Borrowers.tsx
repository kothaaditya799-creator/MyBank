import { useMemo, useState } from 'preact/hooks';
import { useApp } from '../ctx';
import { fmtDate, fmtDateShort, fmtMonth, ordinal, parseISO, today } from '../dates';
import { currentTerm, firstDueDate, newId, summarize } from '../ledger';
import { interestMessage, receiptMessage } from '../messages';
import { formatINR, interestFromRate, rateFromInterest } from '../money';
import type { Borrower, PaymentMode, Term } from '../types';
import { AmountInput, Avatar, Field, Icon, PhoneInput, Seg, Sheet, WhatsAppIcon } from '../ui';
import { parseAmount, parseDate, parseDueDay, parseName, parseNote, parsePhone, parseRate } from '../validate';
import { whenText } from './Home';

const STATE_LABEL = { overdue: 'Overdue', due: 'Due today', soon: 'Due soon', clear: 'Up to date', closed: 'Closed' } as const;
const STATE_CHIP = { overdue: 'overdue', due: 'due', soon: 'upcoming', clear: 'paid', closed: 'closed' } as const;

export function BorrowersList() {
  const { data, go, open } = useApp();
  const [q, setQ] = useState('');
  const [show, setShow] = useState<'active' | 'closed'>('active');
  const on = today();
  const rows = useMemo(() => {
    const order = { overdue: 0, due: 1, soon: 2, clear: 3, closed: 4 };
    return data.borrowers
      .filter((b) => (show === 'active' ? !b.closedOn : !!b.closedOn))
      .filter((b) => !q || b.name.toLowerCase().includes(q.toLowerCase()) || b.phone.includes(q))
      .map((b) => ({ b, s: summarize(b, data.payments, on) }))
      .sort((x, y) => order[x.s.state] - order[y.s.state] || x.b.name.localeCompare(y.b.name));
  }, [data, q, show, on]);

  return (
    <div class="screen">
      <div class="top">
        <h1>Borrowers</h1>
        <button class="iconbtn" aria-label="Add borrower" onClick={() => open({ k: 'borrowerForm' })} style={{ color: 'var(--accent)' }}><Icon name="plus" /></button>
      </div>
      {data.borrowers.length > 4 && (
        <input class="input" placeholder="Search name or number" value={q} onInput={(e) => setQ(e.currentTarget.value)} style={{ marginBottom: 12 }} />
      )}
      <Seg value={show} onChange={setShow} options={[['active', 'Active'], ['closed', 'Closed']]} />
      <div style={{ height: 14 }} />
      {rows.length === 0 ? (
        <div class="card empty">
          <div class="em">🤝</div>
          <b>{show === 'active' ? (q ? 'No match' : 'No borrowers yet') : 'No closed loans'}</b>
          {show === 'active' && !q ? 'Add the people you have lent money to.' : ''}
          {show === 'active' && !q && <div class="btns"><button class="btn primary" onClick={() => open({ k: 'borrowerForm' })}><Icon name="plus" /> Add borrower</button></div>}
        </div>
      ) : (
        <div class="list">
          {rows.map(({ b, s }) => (
            <button class="item" onClick={() => go({ k: 'borrower', id: b.id })}>
              <Avatar name={b.name} />
              <div class="main">
                <div class="t">{b.name}</div>
                <div class="s num">{formatINR(s.principal || b.terms[b.terms.length - 1]!.principal)} · {formatINR(s.monthlyInterest)}/mo · {ordinal(b.dueDay)}</div>
              </div>
              <div class="r">
                <span class={'chip ' + STATE_CHIP[s.state]}>{STATE_LABEL[s.state]}</span>
                {s.pendingTotal > 0 && <div class="num" style={{ color: 'var(--red)', fontWeight: 700, fontSize: 14, marginTop: 4 }}>{formatINR(s.pendingTotal)}</div>}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function BorrowerDetail({ id }: { id: string }) {
  const { data, back, open, update } = useApp();
  const b = data.borrowers.find((x) => x.id === id);
  const [showAll, setShowAll] = useState(false);
  if (!b) return <div class="screen"><div class="top"><button class="iconbtn back" onClick={back}><Icon name="back" /></button></div><div class="empty">Borrower not found</div></div>;
  const on = today();
  const s = summarize(b, data.payments, on);
  const cycles = [...s.cycles].reverse();
  const visible = showAll ? cycles : cycles.slice(0, 6);
  const payments = data.payments.filter((p) => p.borrowerId === b.id).sort((x, y) => y.date.localeCompare(x.date));
  const t = currentTerm(b, on);

  const remind = () => open({ k: 'wa', phone: b.phone, title: `Remind ${b.name}`, text: interestMessage(b, s.principal, s.pending, s.next) });

  return (
    <div class="screen">
      <div class="top">
        <button class="iconbtn back" aria-label="Back" onClick={back}><Icon name="back" /></button>
        <div style={{ flex: 1 }} />
        <button class="iconbtn" aria-label="Edit" onClick={() => open({ k: 'borrowerForm', id: b.id })}><Icon name="edit" size={19} /></button>
      </div>
      <div class="dhead">
        <Avatar name={b.name} big />
        <h2>{b.name}</h2>
        <div class="s num">+91 {b.phone.slice(0, 5)} {b.phone.slice(5)}</div>
        <div style={{ marginTop: 8 }}><span class={'chip ' + STATE_CHIP[s.state]}>{STATE_LABEL[s.state]}</span></div>
      </div>

      <div class="actions">
        <button class="act-wa" onClick={remind}><span><WhatsAppIcon size={22} /></span>Remind</button>
        <button onClick={() => open({ k: 'pay', borrowerId: b.id })} disabled={!!b.closedOn && !s.pending.length}><span style={{ color: 'var(--accent)' }}><Icon name="check" /></span>Mark paid</button>
        <a href={`tel:+91${b.phone}`}><span><Icon name="phone" size={20} /></span>Call</a>
        <button onClick={() => open({ k: 'terms', id: b.id })} disabled={!!b.closedOn}><span><Icon name="swap" size={20} /></span>Principal</button>
      </div>

      {s.pendingTotal > 0 && (
        <div class="pendingbox">
          <div style={{ flex: 1 }}>
            <div class="small">Pending interest · {s.pending.length} month{s.pending.length > 1 ? 's' : ''}</div>
            <div class="v num">{formatINR(s.pendingTotal)}</div>
          </div>
          <button class="btn primary" style={{ width: 'auto', padding: '0 18px', height: 44 }} onClick={() => open({ k: 'pay', borrowerId: b.id })}>Mark paid</button>
        </div>
      )}

      <div class="section">
        <div class="kv">
          <div><div class="k">Principal</div><div class="v num">{formatINR(b.closedOn ? t.principal : s.principal)}</div></div>
          <div><div class="k">Monthly interest</div><div class="v num">{formatINR(t.monthlyInterest)}</div></div>
          <div><div class="k">Rate</div><div class="v num">₹{rateFromInterest(t.principal, t.monthlyInterest)} <span class="small">per ₹100</span></div></div>
          <div><div class="k">Due every month</div><div class="v">{ordinal(b.dueDay)}</div>{b.dueDay > 28 && <div class="small">Last day in shorter months</div>}</div>
          <div><div class="k">Lent on</div><div class="v" style={{ fontSize: 16 }}>{fmtDate(b.startDate)}</div></div>
          <div><div class="k">Interest received</div><div class="v num" style={{ color: 'var(--accent)' }}>{formatINR(s.interestReceived)}</div></div>
        </div>
        {b.note && <p class="small" style={{ margin: '10px 4px 0' }}>📝 {b.note}</p>}
        {b.closedOn && <p class="small" style={{ margin: '10px 4px 0' }}>🔒 Loan closed on {fmtDate(b.closedOn)}</p>}
      </div>

      <div class="section">
        <h2>Monthly interest</h2>
        {cycles.length === 0 ? (
          <div class="card empty">First interest is due on <b style={{ display: 'inline' }}>{fmtDate(firstDueDate(b))}</b></div>
        ) : (
          <div class="list">
            {visible.map((c) => (
              <button class="item" onClick={() => c.balance > 0 && open({ k: 'pay', borrowerId: b.id, cycle: c.key })}>
                <div class="main">
                  <div class="t">{fmtMonth(c.key)}</div>
                  <div class="s">{c.status === 'paid' ? `Due ${fmtDateShort(c.dueDate)}` : whenText(c.dueDate, on)}{c.partial ? ` · ${formatINR(c.paid)} received` : ''}</div>
                </div>
                <div class="r">
                  <div class="amt num">{formatINR(c.status === 'paid' ? c.due : c.balance)}</div>
                  <span class={'chip ' + (c.partial ? 'due' : c.status)}>{c.status === 'paid' ? '✓ Paid' : c.partial ? 'Part paid' : c.status === 'due' ? 'Due today' : c.status === 'overdue' ? 'Overdue' : 'Upcoming'}</span>
                </div>
              </button>
            ))}
            {cycles.length > 6 && <button class="item" style={{ justifyContent: 'center', color: 'var(--accent)', fontWeight: 650 }} onClick={() => setShowAll(!showAll)}>{showAll ? 'Show less' : `Show all ${cycles.length} months`}</button>}
          </div>
        )}
      </div>

      {payments.length > 0 && (
        <div class="section">
          <h2>Payments received</h2>
          <div class="list">
            {payments.map((p) => (
              <div class="item">
                <div class="main">
                  <div class="t num">{formatINR(p.amount)} <span class="chip muted">{p.mode.toUpperCase()}</span></div>
                  <div class="s">{fmtDate(p.date)} · for {fmtMonth(p.cycle)}{p.note ? ` · ${p.note}` : ''}</div>
                </div>
                <button class="wa" aria-label="Send receipt" onClick={() => open({ k: 'wa', phone: b.phone, title: 'Send receipt', text: receiptMessage(b.name, p.amount, p.cycle, p.date) })}><WhatsAppIcon size={18} /></button>
                <button class="iconbtn" aria-label="Delete payment" style={{ width: 40, height: 40, color: 'var(--faint)' }} onClick={() => open({
                  k: 'confirm', title: 'Delete this payment?', body: `${formatINR(p.amount)} received on ${fmtDate(p.date)} for ${fmtMonth(p.cycle)}. That month will show as unpaid again.`, action: 'Delete payment', danger: true,
                  onYes: () => update((d) => ({ ...d, payments: d.payments.filter((x) => x.id !== p.id) }), 'Payment deleted'),
                })}><Icon name="trash" size={18} /></button>
              </div>
            ))}
          </div>
        </div>
      )}

      {b.terms.length > 1 && (
        <div class="section">
          <h2>Principal history</h2>
          <div class="list">
            {[...b.terms].reverse().map((tm, i, arr) => {
              const prev = arr[i + 1];
              const diff = prev ? tm.principal - prev.principal : 0;
              return (
                <div class="item">
                  <div class="main">
                    <div class="t num">{formatINR(tm.principal)} · {formatINR(tm.monthlyInterest)}/mo</div>
                    <div class="s">From {fmtDate(tm.from)}{prev ? (diff < 0 ? ` · ${formatINR(-diff)} repaid` : diff > 0 ? ` · ${formatINR(diff)} more lent` : ' · interest changed') : ' · first loan'}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div class="section">
        <div class="list">
          {b.closedOn ? (
            <button class="row-btn" onClick={() => update((d) => ({ ...d, borrowers: d.borrowers.map((x) => (x.id === b.id ? { ...x, closedOn: undefined } : x)) }), 'Loan reopened')}>
              <span class="ic"><Icon name="undo" size={18} /></span><div class="main">Reopen loan</div>
            </button>
          ) : (
            <button class="row-btn" onClick={() => open({ k: 'close', id: b.id })}>
              <span class="ic"><Icon name="lock" size={18} /></span>
              <div class="main">Close loan<div class="s">Principal fully returned</div></div>
            </button>
          )}
          <button class="row-btn" onClick={() => open({
            k: 'confirm', title: `Delete ${b.name}?`, body: 'This removes the borrower and all their payment records from this phone. This cannot be undone.', action: 'Delete forever', danger: true,
            onYes: () => { update((d) => ({ ...d, borrowers: d.borrowers.filter((x) => x.id !== b.id), payments: d.payments.filter((p) => p.borrowerId !== b.id) }), 'Borrower deleted'); back(); },
          })}>
            <span class="ic red"><Icon name="trash" size={18} /></span><div class="main" style={{ color: 'var(--red)' }}>Delete borrower</div>
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- forms

export function BorrowerForm({ id }: { id?: string }) {
  const { data, update, close, go } = useApp();
  const existing = id ? data.borrowers.find((b) => b.id === id) : undefined;
  const singleTerm = !existing || existing.terms.length === 1;
  const t0 = existing?.terms[0];
  const [name, setName] = useState(existing?.name ?? '');
  const [phone, setPhone] = useState(existing?.phone ?? '');
  const [amount, setAmount] = useState(t0 ? String(t0.principal) : '');
  const [mode, setMode] = useState<'rate' | 'fixed'>('rate');
  const [rate, setRate] = useState(t0 ? String(rateFromInterest(t0.principal, t0.monthlyInterest)) : '2');
  const [fixed, setFixed] = useState(t0 ? String(t0.monthlyInterest) : '');
  const [start, setStart] = useState(existing?.startDate ?? today());
  const [dueDay, setDueDay] = useState(existing ? String(existing.dueDay) : '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState(false);

  const autoDueDay = start && /^\d{4}-\d{2}-\d{2}$/.test(start) ? String(parseISO(start).d) : '';
  const effDueDay = dueDay || autoDueDay;
  const amt = parseAmount(amount, { label: 'Amount lent' });
  const interest = mode === 'rate'
    ? (() => { const r = parseRate(rate); return amt.ok && r.ok ? interestFromRate(amt.value, r.value) : null; })()
    : (() => { const f = parseAmount(fixed, { allowZero: true, label: 'Monthly interest' }); return f.ok ? f.value : null; })();
  const preview = amt.ok && interest !== null && effDueDay && /^\d{4}-\d{2}-\d{2}$/.test(start)
    ? { interest, first: firstDueDate({ startDate: start, dueDay: Math.min(31, Math.max(1, Number(effDueDay))) }) }
    : null;

  function save() {
    setTouched(true);
    const e: Record<string, string> = {};
    const n = parseName(name); if (!n.ok) e.name = n.error;
    const p = parsePhone(phone); if (!p.ok) e.phone = p.error;
    const dupe = p.ok && data.borrowers.find((b) => b.phone === p.value && b.id !== id && !b.closedOn);
    if (dupe) e.phone = `${dupe.name} already has this number`;
    const s = parseDate(start, { label: 'Lent on', notAfter: today() }); if (!s.ok) e.start = s.error;
    const dd = parseDueDay(effDueDay); if (!dd.ok) e.dueDay = dd.error;
    const nt = parseNote(note); if (!nt.ok) e.note = nt.error;
    let monthly = 0;
    if (singleTerm) {
      if (!amt.ok) e.amount = amt.error;
      if (mode === 'rate') { const r = parseRate(rate); if (!r.ok) e.rate = r.error; else if (amt.ok) monthly = interestFromRate(amt.value, r.value); }
      else { const f = parseAmount(fixed, { allowZero: true, label: 'Monthly interest' }); if (!f.ok) e.fixed = f.error; else monthly = f.value; }
      if (amt.ok && monthly > amt.value) e[mode === 'rate' ? 'rate' : 'fixed'] = 'Monthly interest cannot be more than the amount lent';
    }
    if (existing && s.ok && data.payments.some((x) => x.borrowerId === existing.id && x.date < s.value)) e.start = 'There are payments before this date';
    setErrs(e);
    if (Object.keys(e).length || !n.ok || !p.ok || !s.ok || !dd.ok || !nt.ok) return;

    if (existing) {
      update((d) => ({
        ...d,
        borrowers: d.borrowers.map((b) => {
          if (b.id !== existing.id) return b;
          const terms: Term[] = singleTerm && amt.ok ? [{ from: s.value, principal: amt.value, monthlyInterest: monthly }] : b.terms.map((t, i) => (i === 0 ? { ...t, from: s.value } : t));
          return { ...b, name: n.value, phone: p.value, startDate: s.value, dueDay: dd.value, note: nt.value || undefined, terms };
        }),
      }), 'Saved');
      close();
    } else if (amt.ok) {
      const b: Borrower = { id: newId(), name: n.value, phone: p.value, startDate: s.value, dueDay: dd.value, terms: [{ from: s.value, principal: amt.value, monthlyInterest: monthly }], note: nt.value || undefined, createdAt: new Date().toISOString() };
      update((d) => ({ ...d, borrowers: [...d.borrowers, b] }), `${b.name} added`);
      close();
      setTimeout(() => go({ k: 'borrower', id: b.id }), 60);
    }
  }

  const E = (k: string) => (touched ? errs[k] : undefined);

  return (
    <Sheet title={existing ? 'Edit borrower' : 'New borrower'} lead={existing ? undefined : 'Who did you lend money to?'} onClose={close}>
      <Field label="Name" error={E('name')}>
        <input class={'input' + (E('name') ? ' err' : '')} value={name} maxLength={60} placeholder="Ravi Kumar" autoCapitalize="words" onInput={(e) => setName(e.currentTarget.value)} />
      </Field>
      <Field label="WhatsApp number" error={E('phone')}>
        <PhoneInput value={phone} onInput={setPhone} error={!!E('phone')} />
      </Field>
      {singleTerm ? (
        <>
          <Field label="Amount lent" error={E('amount')}>
            <AmountInput value={amount} onInput={setAmount} error={!!E('amount')} placeholder="2,00,000" />
          </Field>
          <Field label="Interest">
            <Seg value={mode} onChange={setMode} cls="green" options={[['rate', '₹ per ₹100'], ['fixed', 'Fixed ₹ per month']]} />
          </Field>
          {mode === 'rate' ? (
            <Field label="Rate (₹ per ₹100 per month)" error={E('rate')} hint="2 means ₹2 on every ₹100 each month (24% a year)">
              <input class={'input num' + (E('rate') ? ' err' : '')} inputMode="decimal" value={rate} maxLength={5} placeholder="2" onInput={(e) => { const v = e.currentTarget.value.replace(/[^\d.]/g, ''); setRate(v); e.currentTarget.value = v; }} />
            </Field>
          ) : (
            <Field label="Interest every month" error={E('fixed')}>
              <AmountInput value={fixed} onInput={setFixed} error={!!E('fixed')} placeholder="4,000" />
            </Field>
          )}
        </>
      ) : (
        <p class="small" style={{ margin: '0 4px 14px' }}>To change the principal or interest, use the <b>Principal</b> button on the borrower's page.</p>
      )}
      <div class="grid2">
        <Field label="Lent on" error={E('start')}>
          <input class={'input' + (E('start') ? ' err' : '')} type="date" value={start} max={today()} onInput={(e) => setStart(e.currentTarget.value)} />
        </Field>
        <Field label="Due day each month" error={E('dueDay')}>
          <select class={'input num' + (E('dueDay') ? ' err' : '')} value={effDueDay} onChange={(e) => setDueDay(e.currentTarget.value)}>
            {Array.from({ length: 31 }, (_, i) => String(i + 1)).map((d) => <option value={d}>{ordinal(Number(d))}</option>)}
          </select>
        </Field>
      </div>
      {Number(effDueDay) > 28 && (
        <div class="calc" style={{ background: 'rgba(106,168,255,0.08)', borderColor: 'rgba(106,168,255,0.35)', color: '#cfe0ff' }}>
          {shortMonthNote(Number(effDueDay))}
        </div>
      )}
      {singleTerm && preview && (
        <div class="calc">
          <b class="num">{formatINR(preview.interest)}</b> every month on the {ordinal(Number(effDueDay))}. First interest due on <b>{fmtDate(preview.first)}</b>.
        </div>
      )}
      <Field label="Note (optional)" error={E('note')}>
        <input class="input" value={note} maxLength={200} placeholder="e.g. Given in cash, promissory note signed" onInput={(e) => setNote(e.currentTarget.value)} />
      </Field>
      <div class="btns"><button class="btn primary" onClick={save}>{existing ? 'Save changes' : 'Add borrower'}</button></div>
    </Sheet>
  );
}

export function PaySheet({ borrowerId, cycle }: { borrowerId: string; cycle?: string }) {
  const { data, update, close, open } = useApp();
  const b = data.borrowers.find((x) => x.id === borrowerId)!;
  const on = today();
  const s = summarize(b, data.payments, on);
  const unpaid = s.cycles.filter((c) => c.balance > 0);
  const initial = unpaid.find((c) => c.key === cycle) ?? unpaid[0];
  const [key, setKey] = useState(initial?.key ?? '');
  const sel = unpaid.find((c) => c.key === key);
  const [amount, setAmount] = useState(sel ? String(sel.balance) : '');
  const [date, setDate] = useState(on);
  const [mode, setMode] = useState<PaymentMode>('upi');
  const [note, setNote] = useState('');
  const [err, setErr] = useState<Record<string, string>>({});

  if (!unpaid.length) {
    return <Sheet title="All paid up" lead={`${b.name} has no unpaid interest right now.`} onClose={close}><div class="btns"><button class="btn ghost" onClick={close}>OK</button></div></Sheet>;
  }

  function save(all = false) {
    const e: Record<string, string> = {};
    const d = parseDate(date, { label: 'Date received', notAfter: on, notBefore: b.startDate }); if (!d.ok) e.date = d.error;
    const nt = parseNote(note); if (!nt.ok) e.note = nt.error;
    if (all) {
      setErr(e);
      if (!d.ok || !nt.ok) return;
      const pend = s.pending;
      update((x) => ({ ...x, payments: [...x.payments, ...pend.map((c) => ({ id: newId(), borrowerId: b.id, cycle: c.key, amount: c.balance, date: d.value, mode, note: nt.value || undefined }))] }), `${pend.length} months marked paid`);
      close();
      return;
    }
    const a = parseAmount(amount);
    if (!a.ok) e.amount = a.error;
    else if (sel && a.value > sel.balance) e.amount = `Balance for this month is ${formatINR(sel.balance)}. For more, mark the next month separately.`;
    setErr(e);
    if (!a.ok || !d.ok || !nt.ok || !sel || e.amount) return;
    update((x) => ({ ...x, payments: [...x.payments, { id: newId(), borrowerId: b.id, cycle: sel.key, amount: a.value, date: d.value, mode, note: nt.value || undefined }] }),
      a.value === sel.balance ? `${fmtMonth(sel.key)} marked paid ✓` : `${formatINR(a.value)} part payment saved`);
    close();
    setTimeout(() => open({ k: 'confirm', title: 'Send a receipt?', body: `Let ${b.name} know you received ${formatINR(a.value)} on WhatsApp.`, action: 'Send on WhatsApp',
      onYes: () => setTimeout(() => open({ k: 'wa', phone: b.phone, title: 'Send receipt', text: receiptMessage(b.name, a.value, sel.key, d.value) }), 60) }), 80);
  }

  return (
    <Sheet title="Mark interest paid" lead={b.name} onClose={close}>
      <Field label="For month">
        <select class="input" value={key} onChange={(e) => { const k = e.currentTarget.value; setKey(k); const c = unpaid.find((x) => x.key === k); if (c) setAmount(String(c.balance)); }}>
          {unpaid.map((c) => <option value={c.key}>{fmtMonth(c.key)} — {formatINR(c.balance)}{c.status === 'overdue' ? ' (overdue)' : c.status === 'upcoming' ? ' (upcoming)' : ''}</option>)}
        </select>
      </Field>
      <Field label="Amount received" error={err.amount} hint={sel?.partial ? `${formatINR(sel.paid)} already received for this month` : undefined}>
        <AmountInput value={amount} onInput={setAmount} error={!!err.amount} />
      </Field>
      <div class="grid2">
        <Field label="Received on" error={err.date}>
          <input class={'input' + (err.date ? ' err' : '')} type="date" value={date} max={on} min={b.startDate} onInput={(e) => setDate(e.currentTarget.value)} />
        </Field>
        <Field label="Note" error={err.note}>
          <input class="input" value={note} maxLength={200} placeholder="Optional" onInput={(e) => setNote(e.currentTarget.value)} />
        </Field>
      </div>
      <Field label="Paid by">
        <Seg value={mode} onChange={setMode} cls="green" options={[['upi', 'UPI'], ['cash', 'Cash'], ['bank', 'Bank']]} />
      </Field>
      <div class="btns">
        <button class="btn primary" onClick={() => save()}><Icon name="check" /> Save payment</button>
        {s.pending.length > 1 && <button class="btn ghost" onClick={() => save(true)}>Mark all {s.pending.length} pending months paid ({formatINR(s.pendingTotal)})</button>}
      </div>
    </Sheet>
  );
}

export function TermsSheet({ id }: { id: string }) {
  const { data, update, close } = useApp();
  const b = data.borrowers.find((x) => x.id === id)!;
  const on = today();
  const cur = currentTerm(b, on);
  const [kind, setKind] = useState<'repaid' | 'more' | 'rate'>('repaid');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(on);
  const [interest, setInterest] = useState('');
  const [err, setErr] = useState<Record<string, string>>({});

  const a = parseAmount(amount);
  const newPrincipal = kind === 'rate' ? cur.principal : a.ok ? (kind === 'repaid' ? cur.principal - a.value : cur.principal + a.value) : null;
  const suggested = newPrincipal !== null && newPrincipal > 0 ? Math.round((cur.monthlyInterest * newPrincipal) / cur.principal) : 0;

  function save() {
    const e: Record<string, string> = {};
    if (kind !== 'rate' && !a.ok) e.amount = a.error;
    if (kind === 'repaid' && a.ok && a.value >= cur.principal) e.amount = `That clears the full ${formatINR(cur.principal)}. Use "Close loan" instead.`;
    const d = parseDate(date, { notAfter: on, notBefore: b.terms[b.terms.length - 1]!.from }); if (!d.ok) e.date = d.error;
    const i = parseAmount(interest || String(suggested), { allowZero: true, label: 'New monthly interest' });
    if (!i.ok) e.interest = i.error;
    else if (newPrincipal !== null && i.value > newPrincipal) e.interest = 'Interest cannot exceed the principal';
    setErr(e);
    if (Object.keys(e).length || !d.ok || !i.ok || newPrincipal === null) return;
    const term: Term = { from: d.value, principal: newPrincipal, monthlyInterest: i.value };
    update((x) => ({ ...x, borrowers: x.borrowers.map((y) => (y.id === b.id ? { ...y, terms: [...y.terms.filter((t) => t.from !== d.value), term].sort((p, q) => p.from.localeCompare(q.from)) } : y)) }), 'Principal updated');
    close();
  }

  return (
    <Sheet title="Change principal" lead={`Now ${formatINR(cur.principal)} at ${formatINR(cur.monthlyInterest)}/month`} onClose={close}>
      <Field label="What happened?">
        <Seg value={kind} onChange={(k) => { setKind(k); setInterest(''); }} cls="green" options={[['repaid', 'Part returned'], ['more', 'Lent more'], ['rate', 'New interest']]} />
      </Field>
      {kind !== 'rate' && (
        <Field label={kind === 'repaid' ? 'Amount returned to you' : 'Extra amount lent'} error={err.amount}>
          <AmountInput value={amount} onInput={setAmount} error={!!err.amount} />
        </Field>
      )}
      <div class="grid2">
        <Field label="On date" error={err.date}>
          <input class="input" type="date" value={date} max={on} onInput={(e) => setDate(e.currentTarget.value)} />
        </Field>
        <Field label="New interest / month" error={err.interest}>
          <AmountInput value={interest} onInput={setInterest} placeholder={suggested ? new Intl.NumberFormat('en-IN').format(suggested) : '0'} error={!!err.interest} />
        </Field>
      </div>
      {newPrincipal !== null && newPrincipal > 0 && (
        <div class="calc">New principal <b class="num">{formatINR(newPrincipal)}</b> · interest <b class="num">{formatINR(Number(interest || suggested))}</b>/month from the next due date.</div>
      )}
      <div class="btns"><button class="btn primary" onClick={save}>Save</button></div>
    </Sheet>
  );
}

export function CloseSheet({ id }: { id: string }) {
  const { data, update, close } = useApp();
  const b = data.borrowers.find((x) => x.id === id)!;
  const on = today();
  const s = summarize(b, data.payments, on);
  const [date, setDate] = useState(on);
  const [err, setErr] = useState('');
  function save() {
    const d = parseDate(date, { notAfter: on, notBefore: b.startDate });
    if (!d.ok) { setErr(d.error); return; }
    update((x) => ({ ...x, borrowers: x.borrowers.map((y) => (y.id === b.id ? { ...y, closedOn: d.value } : y)) }), 'Loan closed');
    close();
  }
  return (
    <Sheet title="Close loan" lead={`${b.name} returned the full ${formatINR(s.principal)}`} onClose={close}>
      {s.pendingTotal > 0 && <div class="banner" style={{ background: 'rgba(255,107,107,0.1)', borderColor: 'rgba(255,107,107,0.3)', color: '#ffc9c9' }}><Icon name="info" size={20} />{formatINR(s.pendingTotal)} interest is still pending. It stays on record after closing.</div>}
      <Field label="Principal returned on" error={err}>
        <input class="input" type="date" value={date} max={on} onInput={(e) => setDate(e.currentTarget.value)} />
      </Field>
      <p class="small" style={{ margin: '0 4px' }}>No new interest months are created after this date. You can reopen it later.</p>
      <div class="btns"><button class="btn primary" onClick={save}>Close loan</button></div>
    </Sheet>
  );
}

/** Plain-language rule for due days that some months don't have. */
export function shortMonthNote(day: number): string {
  if (day === 31) return 'Months with 30 days are due on the 30th. February is due on the 28th (29th in a leap year).';
  if (day === 30) return 'February is due on the 28th (29th in a leap year). Every other month is due on the 30th.';
  return 'February is due on the 28th, except in leap years when it is due on the 29th.';
}
