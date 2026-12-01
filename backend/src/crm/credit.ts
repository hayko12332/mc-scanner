import type { FlagLevel } from './crm.types.js';

// Automatic broker credit checks through the carrier's own factoring company (research 2026-12-02, research_credit.md):
// - Denim: the carrier makes an API key in Denim (Settings → API Access). GET /api/v1/companies?query=<MC>&company_type=debtor
//   returns the broker's status and its credit limit (cents) and, when linked, the carrier's approval for it.
// - HaulPay: the carrier makes a token in app.haulpay.io (after HaulPay turns on integration access).
//   GET /v1/external_api/debtors/?search=<MC> returns APPROVED / PENDING / DECLINED / DO_NOT_CONTACT.
// - OTR Solutions: HaulPanel's subscription key (OTR_SUBSCRIPTION_KEY, from integrations@otrsolutions.com) plus the
//   carrier's OTR portal login → a 2-hour token; GET /CarrierTmsV3/broker-check?brokerMc= returns APPROVED / CALL OFFICE / NOT APPROVED.
// Other factors (RTS, Triumph, Apex, TAFS…) have no credit API: the dispatcher checks in the factor's portal and saves the answer.

export const CREDIT_PROVIDERS = ['denim', 'haulpay', 'otr'] as const;
export type CreditProvider = (typeof CREDIT_PROVIDERS)[number];
export const PROVIDER_NAME: Record<CreditProvider, string> = { denim: 'Denim', haulpay: 'HaulPay', otr: 'OTR Solutions' };

/** What the carrier gives HaulPanel: an API key / token (Denim, HaulPay) or its portal login (OTR). */
export type CreditSecret = { apiKey: string } | { username: string; password: string };

export interface CreditAnswer {
  level: FlagLevel | 'unknown';
  /** The factor's own words: "APPROVED", "CALL OFFICE", "active · net 30"… */
  status: string;
  /** Credit limit in dollars, when the factor gives one (Denim). */
  limit: number;
  /** The broker as the factor knows it. */
  name: string;
}

const base = (p: CreditProvider) => ({
  denim: process.env.DENIM_API_URL || 'https://app.denim.com',
  haulpay: process.env.HAULPAY_API_URL || 'https://api.haulpay.io',
  otr: process.env.OTR_API_URL || '',
})[p].replace(/\/+$/, '');

/** OTR needs HaulPanel's own subscription key on top of the carrier's login. */
export const providerReady = (p: CreditProvider) => p !== 'otr' || (!!process.env.OTR_SUBSCRIPTION_KEY && !!process.env.OTR_API_URL);

export class CreditError extends Error {
  constructor(message: string, readonly auth = false) { super(message); }
}

type Fetch = typeof fetch;
const otrTokens = new Map<string, { token: string; until: number }>();

async function getJson(f: Fetch, url: string, init: RequestInit, who: string): Promise<unknown> {
  let res: Response;
  try {
    res = await f(url, { ...init, signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new CreditError(`${who} is not answering, try again in a minute`);
  }
  if (res.status === 401 || res.status === 403) throw new CreditError(`${who} did not accept the key or login — check it on the carrier`, true);
  if (!res.ok) throw new CreditError(`${who} answered with an error (HTTP ${res.status})`);
  return res.json().catch(() => { throw new CreditError(`${who} sent an answer HaulPanel can't read`); });
}

const rows = (j: unknown): Record<string, unknown>[] => {
  if (Array.isArray(j)) return j as Record<string, unknown>[];
  const o = (j ?? {}) as Record<string, unknown>;
  for (const k of ['data', 'results', 'items', 'companies', 'debtors']) if (Array.isArray(o[k])) return o[k] as Record<string, unknown>[];
  return [];
};
const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const str = (v: unknown) => (v == null ? '' : String(v));
const digits = (v: unknown) => str(v).replace(/\D/g, '');

/** Denim: status of the broker, the shared credit limit, and this client's approval when linked. */
export function readDenim(j: unknown, mc: string): CreditAnswer | null {
  const list = rows(j);
  const hit = list.find((r) => digits(obj(r.company).mc ?? r.mc) === mc) ?? list[0];
  if (!hit) return null;
  const company = obj(hit.company), debtor = obj(hit.debtor), rel = obj(hit.client_debtor_relationship);
  const cs = str(company.status ?? hit.status).toLowerCase(), rs = str(rel.status).toLowerCase();
  const limit = Math.round(Number(debtor.credit_limit ?? 0)) / 100;
  const terms = Number(debtor.net_terms ?? 0);
  const level: CreditAnswer['level'] = rs === 'rejected' || cs === 'declined' ? 'block'
    : rs === 'approved' || (cs === 'active' && !rs) ? 'ok' : cs || rs ? 'warn' : 'unknown';
  return {
    level, limit: Number.isFinite(limit) ? limit : 0, name: str(company.name ?? company.company_name ?? hit.name),
    status: [rs ? `your approval: ${rs}` : '', cs, terms ? `net ${terms}` : ''].filter(Boolean).join(' · '),
  };
}

/** HaulPay: APPROVED / PENDING / DECLINED / DO_NOT_CONTACT. */
export function readHaulPay(j: unknown, mc: string): CreditAnswer | null {
  const list = rows(j);
  const hit = list.find((r) => digits(r.mc) === mc) ?? list[0];
  if (!hit) return null;
  const s = str(hit.status).toUpperCase();
  return { level: s === 'APPROVED' ? 'ok' : s === 'DECLINED' || s === 'DO_NOT_CONTACT' ? 'block' : s ? 'warn' : 'unknown', status: s.replace(/_/g, ' '), limit: 0, name: str(hit.company_name) };
}

/** OTR: APPROVED / CALL OFFICE / NOT APPROVED. */
export function readOtr(j: unknown): CreditAnswer {
  const o = obj(j);
  const s = str(o.message ?? o.status ?? o.result).toUpperCase().trim();
  return { level: s === 'APPROVED' ? 'ok' : s === 'NOT APPROVED' ? 'block' : s ? 'warn' : 'unknown', status: s, limit: 0, name: str(o.brokerName ?? o.name) };
}

/** Asks the carrier's factor about one broker (by MC). Null when the factor doesn't know the broker. */
export async function checkCredit(p: CreditProvider, secret: CreditSecret, mc: string, f: Fetch = fetch): Promise<CreditAnswer | null> {
  const who = PROVIDER_NAME[p];
  const m = mc.replace(/\D/g, '');
  if (!m) throw new CreditError('Add the broker’s MC to check its credit');
  if (p === 'denim') {
    if (!('apiKey' in secret)) throw new CreditError('Denim needs the API key', true);
    const j = await getJson(f, `${base(p)}/api/v1/companies?${new URLSearchParams({ query: m, company_type: 'debtor', sort: 'best_match' })}`,
      { headers: { 'x-api-key': secret.apiKey, Accept: 'application/json' } }, who);
    return readDenim(j, m);
  }
  if (p === 'haulpay') {
    if (!('apiKey' in secret)) throw new CreditError('HaulPay needs the API token', true);
    const j = await getJson(f, `${base(p)}/v1/external_api/debtors/?${new URLSearchParams({ search: m })}`,
      { headers: { Authorization: `Bearer ${secret.apiKey}`, Accept: 'application/json' } }, who);
    return readHaulPay(j, m);
  }
  if (!providerReady('otr')) throw new CreditError('OTR Solutions checks start once OTR gives HaulPanel its integration key');
  if (!('username' in secret)) throw new CreditError('OTR needs the carrier’s OTR portal login', true);
  const sub = { 'Ocp-Apim-Subscription-Key': process.env.OTR_SUBSCRIPTION_KEY!, Accept: 'application/json' };
  const cacheKey = secret.username.toLowerCase();
  let tok = otrTokens.get(cacheKey);
  if (!tok || tok.until < Date.now()) {
    const t = obj(await getJson(f, `${base(p)}/CarrierTmsV3/auth/token`, {
      method: 'POST', headers: { ...sub, 'Content-Type': 'application/json' }, body: JSON.stringify({ username: secret.username, password: secret.password }),
    }, who));
    const token = str(t.access_token ?? t.accessToken ?? t.token);
    if (!token) throw new CreditError('OTR did not accept the login — check it on the carrier', true);
    tok = { token, until: Date.now() + 110 * 60_000 };
    otrTokens.set(cacheKey, tok);
  }
  return readOtr(await getJson(f, `${base(p)}/CarrierTmsV3/broker-check?${new URLSearchParams({ brokerMc: m })}`,
    { headers: { ...sub, Authorization: `Bearer ${tok.token}` } }, who));
}

/** Which provider a factoring company name means ("OTR Solutions" → otr), for suggesting the connection. */
export function providerFor(factoring: string): CreditProvider | null {
  const f = factoring.toLowerCase();
  return /denim/.test(f) ? 'denim' : /haul\s*pay/.test(f) ? 'haulpay' : /\botr\b|otr solutions/.test(f) ? 'otr' : null;
}
