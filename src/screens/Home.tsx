import { useApp } from '../ctx';
import { diffDays, fmtMonth, today } from '../dates';
import { dashboard, summarize } from '../ledger';
import { interestMessage } from '../messages';
import { formatCompact, formatINR } from '../money';
import { Avatar, Icon, WhatsAppIcon } from '../ui';

export function whenText(dueDate: string, on: string): string {
  const d = diffDays(on, dueDate);
  if (d === 0) return 'Due today';
  if (d === 1) return 'Due tomorrow';
  if (d > 1) return `Due in ${d} days`;
  if (d === -1) return 'Overdue by 1 day';
  return `Overdue by ${-d} days`;
}

export function Home() {
  const { data, go, open, tab } = useApp();
  const on = today();
  const d = dashboard(data.borrowers, data.payments, data.petty, on);
  const pct = d.toCollect ? Math.min(100, Math.round((d.collected / d.toCollect) * 100)) : 0;
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const last = [data.settings.lastBackupAt, data.settings.lastFileBackupAt].filter(Boolean).sort().pop();
  const needsBackup = (data.borrowers.length || data.petty.length) && (!last || Date.now() - Date.parse(last!) > 7 * 86_400_000);

  // One row per borrower: group their pending/near cycles together.
  const groups = new Map<string, typeof d.attention>();
  for (const a of d.attention) groups.set(a.borrower.id, [...(groups.get(a.borrower.id) ?? []), a]);

  return (
    <div class="screen">
      <div class="top">
        <div style={{ flex: 1 }}>
          <div class="sub">{greet}</div>
          <h1>Lending Book</h1>
        </div>
        <button class="iconbtn" aria-label="Lock" onClick={() => go({ k: 'security' })}><Icon name="lock" size={20} /></button>
      </div>

      {needsBackup ? (
        <button class="banner" onClick={() => go({ k: 'backup' })}>
          <Icon name="cloud" size={20} />
          <span style={{ flex: 1 }}>{last ? 'No backup in the last 7 days.' : 'Your data is only on this phone.'} Tap to back up.</span>
          <Icon name="chev" size={18} />
        </button>
      ) : null}

      <div class="hero">
        <div class="label">{fmtMonth(d.monthKey)} interest</div>
        <div class="big num">{formatINR(d.collected)}</div>
        <div class="of">collected of <b class="num">{formatINR(d.toCollect)}</b></div>
        <div class="bar"><i style={{ width: pct + '%' }} /></div>
        <div class="row"><span>{pct}% collected</span><span class="num">{formatINR(Math.max(0, d.toCollect - d.collected))} to go</span></div>
      </div>

      <div class="stats">
        <button class={'stat ' + (d.overdueCount ? 'red' : 'green')} style={{ textAlign: 'left' }} onClick={() => tab({ k: 'borrowers' })}>
          <div class="k">Overdue</div>
          <div class="v num">{d.overdueCount ? formatCompact(d.overdueTotal) : 'All clear'}</div>
          <div class="small">{d.overdueCount ? `${d.overdueCount} month${d.overdueCount > 1 ? 's' : ''} pending` : 'Nothing pending'}</div>
        </button>
        <button class="stat" style={{ textAlign: 'left' }} onClick={() => tab({ k: 'borrowers' })}>
          <div class="k">Money lent out</div>
          <div class="v num">{formatCompact(d.lentOut)}</div>
          <div class="small">{d.activeCount} active borrower{d.activeCount === 1 ? '' : 's'}</div>
        </button>
        <button class="stat green" style={{ textAlign: 'left' }} onClick={() => tab({ k: 'petty' })}>
          <div class="k">Petty · you'll get</div>
          <div class="v num">{formatCompact(d.pettyToGet)}</div>
          <div class="small">{d.pettyLate ? <span style={{ color: 'var(--red)' }}>{d.pettyLate} past return date</span> : 'From friends'}</div>
        </button>
        <button class="stat amber" style={{ textAlign: 'left' }} onClick={() => tab({ k: 'petty' })}>
          <div class="k">Petty · you owe</div>
          <div class="v num">{formatCompact(d.pettyToGive)}</div>
          <div class="small">To friends</div>
        </button>
      </div>

      <div class="section">
        <h2>Needs attention <span class="small" style={{ textTransform: 'none', letterSpacing: 0 }}>next 7 days</span></h2>
        {groups.size === 0 ? (
          <div class="card empty">
            <div class="em">{data.borrowers.length ? '🎉' : '👋'}</div>
            <b>{data.borrowers.length ? "You're all caught up" : 'Add your first borrower'}</b>
            {data.borrowers.length ? 'No interest is due or overdue this week.' : 'Tap + below to start tracking.'}
          </div>
        ) : (
          <div class="list">
            {[...groups.values()].map((items) => {
              const b = items[0]!.borrower;
              const s = summarize(b, data.payments, on);
              const total = items.reduce((t, a) => t + a.cycle.balance, 0);
              const worst = items[0]!.cycle;
              const status = worst.status === 'upcoming' ? 'upcoming' : worst.status;
              return (
                <div class="item" onClick={() => go({ k: 'borrower', id: b.id })}>
                  <Avatar name={b.name} />
                  <div class="main">
                    <div class="t">{b.name}</div>
                    <div class="s">
                      <span class={'chip ' + status}>{items.length > 1 ? `${items.length} months pending` : whenText(worst.dueDate, on)}</span>
                    </div>
                  </div>
                  <div class="r">
                    <div class="amt num">{formatINR(total)}</div>
                  </div>
                  <button class="wa" aria-label={`WhatsApp ${b.name}`} onClick={(e) => {
                    e.stopPropagation();
                    const pending = items.filter((a) => a.cycle.status !== 'upcoming').map((a) => a.cycle);
                    open({ k: 'wa', phone: b.phone, title: `Remind ${b.name}`, text: interestMessage(b, s.principal, pending, pending.length ? undefined : worst) });
                  }}><WhatsAppIcon /></button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
