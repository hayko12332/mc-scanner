import { describe, expect, it } from 'vitest';
import { combine, inspDate, nameHint, ownDomain, trailerKind, websiteKind } from './trailers.js';

// Open or enclosed car hauler, from trailer VINs decoded by NHTSA vPIC (bodies as vPIC names them), names and websites.

describe('Trailer body → open / enclosed', () => {
  it('reads vPIC bodies the way car haulers mean them', () => {
    expect(trailerKind({ body: 'Auto Transporter', make: 'COTTRELL', model: '' })).toBe('open');
    expect(trailerKind({ body: 'Car Hauler Trailer', make: 'SUN COUNTRY', model: '' })).toBe('open');
    expect(trailerKind({ body: 'Car Hauler Trailer', make: 'ATC', model: '' })).toBe('enclosed');
    expect(trailerKind({ body: '', make: 'COTTRELL', model: 'Enclosed Car Hauler' })).toBe('enclosed');
    expect(trailerKind({ body: 'Box or Van Enclosed Trailer', make: 'INTECH', model: '' })).toBe('enclosed');
    expect(trailerKind({ body: 'Box or Van Enclosed Trailer', make: 'GREAT DANE', model: '' })).toBe('');
    expect(trailerKind({ body: 'Box or Van Enclosed Trailer', make: 'AMERITRAIL', model: '' })).toBe('');
    expect(trailerKind({ body: 'Flatbed or Platform Trailer', make: 'BIG TEX', model: '' })).toBe('open');
    expect(trailerKind({ body: '', make: '', model: '' }, 'KAUFMAN')).toBe('open');
    expect(trailerKind({ body: '', make: '', model: '' }, 'VINTAGE')).toBe('enclosed');
    expect(combine(['open', '', 'enclosed'])).toBe('both');
    expect(combine(['', ''])).toBe('');
    expect([inspDate('30-OCT-24'), inspDate('3-Jan-26'), inspDate('2026-11-02T00:00:00'), inspDate('?')]).toEqual(['2024-10-30', '2026-01-03', '2026-11-02', '']);
  });

  it('hints from names, emails and own domains only', () => {
    expect(nameHint({ legalName: "FREDDIE G'S ENCLOSED AUTO TRANSPORTING LLC" })).toBe('enclosed');
    expect(nameHint({ legalName: 'COPPERHEAD TRUCKING', email: '209boxtrailer@gmail.com' })).toBe('enclosed');
    expect(nameHint({ legalName: 'MIAMI PRIME TRANSPORT CORP' })).toBe('');
    expect(ownDomain('info@acme-auto.com')).toBe('acme-auto.com');
    expect(ownDomain('acme@gmail.com')).toBe('');
    expect(ownDomain('x@server.local')).toBe('');
  });

  it('trusts a website only when it names the carrier', () => {
    const c = { dot: '3456789', mc: 1234567, legalName: 'Summit Exotic Transport LLC' };
    expect(websiteKind('Fully enclosed auto transport for exotic cars. USDOT 3456789', c)).toBe('enclosed');
    expect(websiteKind('We run open car haulers and a 7-car stinger. MC-1234567', c)).toBe('open');
    expect(websiteKind('Enclosed auto transport quotes from top brokers', c)).toBe('');
  });
});
