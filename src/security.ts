import type { Security } from './types';

const KEY = 'lb.security';
const enc = new TextEncoder();

export function loadSecurity(): Security {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { failedAttempts: 0, ...JSON.parse(raw) };
  } catch { /* fall through */ }
  return { failedAttempts: 0 };
}

export function saveSecurity(s: Security): void {
  localStorage.setItem(KEY, JSON.stringify(s));
}

const b64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64 = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0)) as Uint8Array<ArrayBuffer>;
};

/** PBKDF2-SHA256, 150k rounds. The PIN itself is never stored. */
async function hashPin(pin: string, salt: Uint8Array<ArrayBuffer>): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 150_000 }, key, 256);
  return b64(bits);
}

export async function setPin(sec: Security, pin: string): Promise<Security> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const next: Security = { ...sec, pinSalt: b64(salt), pinHash: await hashPin(pin, salt), failedAttempts: 0, lockedUntil: undefined };
  saveSecurity(next);
  return next;
}

export type PinCheck = { ok: true; sec: Security } | { ok: false; sec: Security; waitSeconds?: number };

/** After 5 wrong tries, waits 30s; doubles each further wrong try (max 15 min). */
export async function checkPin(sec: Security, pin: string): Promise<PinCheck> {
  const now = Date.now();
  if (sec.lockedUntil && now < sec.lockedUntil) return { ok: false, sec, waitSeconds: Math.ceil((sec.lockedUntil - now) / 1000) };
  if (!sec.pinHash || !sec.pinSalt) return { ok: false, sec };
  const h = await hashPin(pin, unb64(sec.pinSalt));
  if (h === sec.pinHash) {
    const next = { ...sec, failedAttempts: 0, lockedUntil: undefined };
    saveSecurity(next);
    return { ok: true, sec: next };
  }
  const failed = sec.failedAttempts + 1;
  const wait = failed >= 5 ? Math.min(900, 30 * 2 ** (failed - 5)) : 0;
  const next: Security = { ...sec, failedAttempts: failed, lockedUntil: wait ? now + wait * 1000 : undefined };
  saveSecurity(next);
  return { ok: false, sec: next, waitSeconds: wait || undefined };
}

/** True if this device can do fingerprint / Face ID unlock (WebAuthn platform authenticator). */
export async function biometricAvailable(): Promise<boolean> {
  try {
    return !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    return false;
  }
}

/**
 * Registers the phone's fingerprint / Face ID with this app.
 * Everything stays on the phone: no server is involved, the key never leaves the device.
 */
export async function registerBiometric(sec: Security): Promise<Security> {
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: 'Lending Book', id: location.hostname },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'owner', displayName: 'Lending Book owner' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60_000,
      attestation: 'none',
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error('Fingerprint setup was cancelled');
  const next = { ...sec, credentialId: b64(cred.rawId) };
  saveSecurity(next);
  return next;
}

/** Asks for fingerprint / Face ID. Resolves true only if the phone verified the user. */
export async function verifyBiometric(sec: Security): Promise<boolean> {
  if (!sec.credentialId) return false;
  try {
    const res = (await navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rpId: location.hostname,
        allowCredentials: [{ type: 'public-key', id: unb64(sec.credentialId) }],
        userVerification: 'required',
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;
    if (!res) return false;
    // Flags byte (index 32 of authenticatorData): bit 2 = user verified.
    const data = new Uint8Array((res.response as AuthenticatorAssertionResponse).authenticatorData);
    return (data[32]! & 0x04) !== 0;
  } catch {
    return false;
  }
}

export function removeBiometric(sec: Security): Security {
  const next = { ...sec, credentialId: undefined };
  saveSecurity(next);
  return next;
}
