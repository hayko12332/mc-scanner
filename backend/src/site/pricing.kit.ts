// What every language of the pricing page shares: the plan shape, the numbers and the date paid plans start.
// (Kept apart from pricing.ts so the translated files can import it without an import cycle.)

/** When paid plans start; everyone who signs up before it keeps the founding price. */
export const PAID_FROM_DAY = '2027-02-01';
export const PAID_FROM = 'February 1, 2027';

/** Each truck over the Team plan's 20, per month. */
export const EXTRA_TRUCK = 10;

export interface Plan {
  id: 'free' | 'pro' | 'team' | 'broker';
  name: string;
  /** Per month, billed monthly. */
  monthly: number;
  /** Per month, billed yearly (about 20% off). */
  yearly: number;
  who: string;
  cta: string;
  features: string[];
  popular?: boolean;
}

export type Cell = string | boolean;
/** Feature table row: [feature, free, pro, team, broker]; true = included, a string = the limit. */
export type Row = [string, Cell, Cell, Cell, Cell];

/** One language's pricing copy (prices and plan ids stay as in English). */
export interface PricingCopy { plans: Plan[]; table: Row[]; faq: [string, string][] }
