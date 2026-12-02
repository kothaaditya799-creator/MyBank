import type { Rupees } from './types';

/** Upper limit for any single amount: ₹100 crore. Stops typos like an extra six zeros. */
export const MAX_AMOUNT: Rupees = 1_000_000_000;

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** ₹2,00,000 style formatting (Indian digit grouping). */
export function formatINR(value: Rupees): string {
  return '₹' + inr.format(Math.round(value));
}

/** Compact form for tight spaces: ₹2.5L, ₹1.2Cr, ₹45K. */
export function formatCompact(value: Rupees): string {
  const v = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (v >= 1e7) return `${sign}₹${trim(v / 1e7)}Cr`;
  if (v >= 1e5) return `${sign}₹${trim(v / 1e5)}L`;
  if (v >= 1e3) return `${sign}₹${trim(v / 1e3)}K`;
  return sign + formatINR(v);
}

function trim(n: number): string {
  return n.toFixed(n >= 100 ? 0 : n >= 10 ? 1 : 2).replace(/\.?0+$/, '');
}

/**
 * Monthly interest for a principal at "₹X per ₹100 per month".
 * Rounded to the nearest rupee.
 */
export function interestFromRate(principal: Rupees, ratePer100: number): Rupees {
  return Math.round((principal * ratePer100) / 100);
}

/** Inverse of interestFromRate, rounded to 2 decimals for display. */
export function rateFromInterest(principal: Rupees, monthlyInterest: Rupees): number {
  if (principal <= 0) return 0;
  return Math.round((monthlyInterest / principal) * 100 * 100) / 100;
}
