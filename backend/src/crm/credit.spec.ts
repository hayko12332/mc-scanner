import { afterEach, describe, expect, it } from 'vitest';
import { checkCredit, CreditError, providerFor, readDenim, readHaulPay, readOtr } from './credit.js';

// Broker credit through the carrier's own factor: Denim (status + limit), HaulPay (status), OTR (status).

const fakeFetch = (routes: Record<string, (init: RequestInit) => [number, unknown]>) => {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    const key = Object.keys(routes).find((k) => url.includes(k));
    const [status, body] = key ? routes[key](init) : [404, {}];
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
  return { f, calls };
};

afterEach(() => { delete process.env.OTR_API_URL; delete process.env.OTR_SUBSCRIPTION_KEY; });

describe('Reading the factors’ answers', () => {
  it('Denim: the carrier’s approval wins, the limit comes in cents', () => {
    const a = readDenim({ data: [{ company: { name: 'TQL', mc: '411443', status: 'active' }, debtor: { credit_limit: 2500000, net_terms: 30 }, client_debtor_relationship: { status: 'approved' } }] }, '411443');
    expect(a).toEqual({ level: 'ok', limit: 25000, name: 'TQL', status: 'your approval: approved · active · net 30' });
    expect(readDenim({ data: [{ company: { status: 'declined' } }] }, '1')?.level).toBe('block');
    expect(readDenim({ data: [{ company: { status: 'under_review' } }] }, '1')?.level).toBe('warn');
    expect(readDenim({ data: [] }, '1')).toBeNull();
  });
  it('HaulPay and OTR statuses', () => {
    expect(readHaulPay([{ mc: '411443', company_name: 'TQL', status: 'DO_NOT_CONTACT' }], '411443')).toMatchObject({ level: 'block', status: 'DO NOT CONTACT' });
    expect(readHaulPay({ results: [{ mc: '1', status: 'APPROVED' }] }, '1')?.level).toBe('ok');
    expect(readOtr({ message: 'CALL OFFICE' }).level).toBe('warn');
    expect(readOtr({ message: 'NOT APPROVED' }).level).toBe('block');
  });
  it('knows which factor names have a connection', () => {
    expect([providerFor('OTR Solutions'), providerFor('Denim'), providerFor('HaulPay Inc'), providerFor('RTS Financial')]).toEqual(['otr', 'denim', 'haulpay', null]);
  });
});

describe('Asking the factor', () => {
  it('Denim: x-api-key and the MC as an exact query', async () => {
    const { f, calls } = fakeFetch({ '/api/v1/companies': () => [200, { data: [{ company: { mc: '411443', status: 'active' }, debtor: { credit_limit: 100000 } }] }] });
    const a = await checkCredit('denim', { apiKey: 'k1' }, 'MC-411443', f);
    expect(a).toMatchObject({ level: 'ok', limit: 1000 });
    expect(calls[0].url).toContain('query=411443');
    expect((calls[0].init.headers as Record<string, string>)['x-api-key']).toBe('k1');
  });
  it('a refused key is reported as a login problem', async () => {
    const { f } = fakeFetch({ '/debtors/': () => [401, {}] });
    await expect(checkCredit('haulpay', { apiKey: 'bad' }, '411443', f)).rejects.toMatchObject({ auth: true });
  });
  it('OTR: waits for HaulPanel’s key, then logs in once and asks broker-check', async () => {
    await expect(checkCredit('otr', { username: 'u', password: 'p' }, '411443')).rejects.toBeInstanceOf(CreditError);
    process.env.OTR_API_URL = 'https://otr.example'; process.env.OTR_SUBSCRIPTION_KEY = 'sub';
    const { f, calls } = fakeFetch({ '/auth/token': () => [200, { access_token: 't1' }], '/broker-check': () => [200, { message: 'APPROVED' }] });
    expect((await checkCredit('otr', { username: 'u', password: 'p' }, '411443', f))?.level).toBe('ok');
    expect((await checkCredit('otr', { username: 'u', password: 'p' }, '411443', f))?.level).toBe('ok');
    expect(calls.filter((c) => c.url.includes('/auth/token'))).toHaveLength(1);
    expect((calls[1].init.headers as Record<string, string>)).toMatchObject({ Authorization: 'Bearer t1', 'Ocp-Apim-Subscription-Key': 'sub' });
  });
});
