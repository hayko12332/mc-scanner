import { describe, expect, it } from 'vitest';
import { isSuppressed, withoutContacts } from './suppression.js';

describe('company opt-out suppression', () => {
  it('hides a company that opted out, by MC or USDOT, in any format', () => {
    expect(isSuppressed(1790556)).toBe(true);
    expect(isSuppressed('MC-1790556')).toBe(true);
    expect(isSuppressed(undefined, 4519648)).toBe(true);
    expect(isSuppressed(undefined, 'USDOT 4519648')).toBe(true);
    expect(isSuppressed('1790556', '4519648')).toBe(true);
  });

  it('LP & R Logistics (2026-12-15) is hidden too', () => {
    expect(isSuppressed(1234959)).toBe(true);
    expect(isSuppressed(undefined, 3618236)).toBe(true);
  });

  it('drops the contact details of an opted-out company, and only of it', () => {
    const c = { mc: 1234959, dot: '3618236', legalName: 'LP & R LOGISTICS LLC', phone: '9735550100', cellPhone: '1', fax: '2', email: 'x@y.com',
      officers: ['RICARDO RODRIGUEZ'], physicalAddress: '1 MAIN ST, PASSAIC, NJ 07055', mailingAddress: 'PO BOX 1', state: 'NJ' };
    expect(withoutContacts(c)).toEqual({ ...c, phone: '', cellPhone: '', fax: '', email: '', officers: [], physicalAddress: 'NJ', mailingAddress: '' });
    const other = { ...c, mc: 1234958, dot: '3618235' };
    expect(withoutContacts(other)).toBe(other);
  });

  it('leaves every other company visible', () => {
    expect(isSuppressed(1790557)).toBe(false);
    expect(isSuppressed(undefined, 4519649)).toBe(false);
    expect(isSuppressed('', '')).toBe(false);
    expect(isSuppressed(undefined, undefined)).toBe(false);
    expect(isSuppressed(0, 0)).toBe(false);
  });
});
