import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';

const P: Record<string, string> = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm13 10v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  swap: 'M7 16V4M7 4 3 8m4-4 4 4M17 8v12m0 0 4-4m-4 4-4-4',
  more: 'M4 6h16M4 12h16M4 18h10',
  plus: 'M12 5v14M5 12h14',
  back: 'M15 18l-6-6 6-6',
  chev: 'M9 18l6-6-6-6',
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  check: 'M20 6 9 17l-5-5',
  report: 'M3 3v18h18M7 15l4-4 3 3 6-6',
  cloud: 'M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4.3 12.6 3.5 3.5 0 0 0 6 19z',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
  finger: 'M12 11c0 3.5-1 6.5-2.5 9M8.5 6.6A6 6 0 0 1 18 11c0 1.6-.1 3.2-.4 4.7M6 9.2A6 6 0 0 0 6 11c0 2.2-.4 4.3-1.2 6.2M15 11a3 3 0 0 0-6 0c0 2.6-.6 5-1.7 7.2M14 21c.6-1.5 1-3.1 1.2-4.8',
  trash: 'M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14',
  download: 'M12 3v12m0 0 5-5m-5 5-5-5M4 21h16',
  upload: 'M12 21V9m0 0 5 5m-5-5-5 5M4 3h16',
  rupee: 'M6 4h12M6 9h12M14 20 7 13h2a4 4 0 0 0 0-9',
  close: 'M18 6 6 18M6 6l12 12',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  info: 'M12 16v-4m0-4h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z',
  undo: 'M3 7v6h6M3 13a9 9 0 1 0 3-7',
};

export function Icon({ name, size = 22, stroke = 2 }: { name: keyof typeof P | string; size?: number; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={stroke} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={P[name] ?? ''} />
    </svg>
  );
}

export function WhatsAppIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.5 14.4c-.3-.1-1.8-.9-2-1-.3-.1-.5-.1-.7.1-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1-.3-.1-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.4-.5c.2-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4-.1-.1-.3-.2-.6-.3zM12 21.8c-1.8 0-3.5-.5-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4A9.8 9.8 0 1 1 12 21.8zm8.4-18.3A11.8 11.8 0 0 0 1.7 17.7L0 24l6.4-1.7A11.8 11.8 0 0 0 23.8 12a11.7 11.7 0 0 0-3.4-8.5z" />
    </svg>
  );
}

const COLORS = ['#3ee0a1', '#6aa8ff', '#ffc561', '#ff8fab', '#b49cff', '#5ee7f2', '#ffa36b', '#a3e635'];
export function Avatar({ name, big }: { name: string; big?: boolean }) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const initials = name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
  return <div class="avatar" style={{ background: COLORS[h % COLORS.length], ...(big ? {} : {}) }}>{initials}</div>;
}

export function Sheet({ title, lead, onClose, children }: { title: string; lead?: string; onClose: () => void; children: ComponentChildren }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <>
      <div class="overlay" onClick={onClose} />
      <div class="sheet" role="dialog" aria-label={title}>
        <div class="grab" />
        <h3>{title}</h3>
        {lead ? <p class="lead">{lead}</p> : <div style={{ height: 14 }} />}
        {children}
      </div>
    </>
  );
}

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: ComponentChildren; children: ComponentChildren }) {
  return (
    <div class="field">
      <label>{label}</label>
      {children}
      {error ? <div class="error">{error}</div> : hint ? <div class="hint">{hint}</div> : null}
    </div>
  );
}

const group = (digits: string) => (digits ? new Intl.NumberFormat('en-IN').format(Number(digits)) : '');

/** Rupee input: digits only, Indian grouping as you type, never negative or decimal. */
export function AmountInput({ value, onInput, error, placeholder, autoFocus }: { value: string; onInput: (v: string) => void; error?: boolean; placeholder?: string; autoFocus?: boolean }) {
  return (
    <div class="prefix">
      <span>₹</span>
      <input
        class={'input num' + (error ? ' err' : '')}
        inputMode="numeric"
        autoComplete="off"
        placeholder={placeholder ?? '0'}
        value={group(value)}
        autoFocus={autoFocus}
        maxLength={14}
        onInput={(e) => {
          const el = e.currentTarget;
          const digits = el.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 10);
          onInput(digits);
          el.value = group(digits);
        }}
      />
    </div>
  );
}

export function PhoneInput({ value, onInput, error }: { value: string; onInput: (v: string) => void; error?: boolean }) {
  return (
    <div class="prefix p91">
      <span>+91</span>
      <input
        class={'input num' + (error ? ' err' : '')}
        type="tel"
        inputMode="tel"
        autoComplete="off"
        placeholder="98480 22338"
        value={value}
        maxLength={16}
        onInput={(e) => {
          const el = e.currentTarget;
          const clean = el.value.replace(/[^\d+\s-]/g, '');
          onInput(clean);
          el.value = clean;
        }}
      />
    </div>
  );
}

export function Seg<T extends string>({ value, options, onChange, cls }: { value: T; options: [T, string][]; onChange: (v: T) => void; cls?: string }) {
  return (
    <div class={'seg ' + (cls ?? '')}>
      {options.map(([v, l]) => (
        <button type="button" class={(v === value ? 'on ' : '') + v} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}

export function Toggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  return <button type="button" class={'toggle' + (on ? ' on' : '')} onClick={onClick} aria-pressed={on} />;
}

