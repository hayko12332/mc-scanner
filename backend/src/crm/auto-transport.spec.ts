import { describe, expect, it } from 'vitest';
import { flagInput, loadInput } from './crm.input.js';
import { codPart, loadGross, type Flag, type Load } from './crm.types.js';
import { flagsFor, placeMatches } from './flags.js';
import { amountDue, invoiceData } from './invoice-send.js';
import { invoiceTotal } from './invoice.js';

// Car haulers' wishes (12-01): COD on a load, accessorials billed on their own, named charges, cars with VINs,
// the team's notes on brokers and lanes, and the factoring company's credit answer.

const load = (p: Partial<Load> = {}): Load => ({
  id: 7, date: '2026-12-01', carrierId: 1, dispatcherId: null, broker: 'Montway Auto Transport', pro: 'MW-1', origin: 'Dallas, TX', destination: 'Brooklyn, NY',
  rate: 1500, notes: '', status: 'delivered', truckId: null, loadedMiles: 1550, emptyMiles: 0, detention: 0, layover: 0, tonu: 0, other: 0, lumper: 0,
  invoicedOn: null, paidOn: null, brokerMc: '', ...p,
});
const from = { name: 'BAZARO JACKSON LOGISTICS' };

describe('COD and separate accessorial invoices', () => {
  it('counts named charges in gross and takes COD off the broker invoice', () => {
    const l = load({ charges: [{ label: 'Winch', amount: 75 }, { label: 'Storage', amount: 40 }], cod: 500 });
    expect(loadGross(l)).toBe(1615);
    const d = invoiceData(l, { from });
    expect(d.lines.map((x) => x.label)).toEqual(['Linehaul', 'Winch', 'Storage', 'Less COD collected by driver']);
    expect(invoiceTotal(d)).toBe(1115);
    expect(amountDue(l)).toBe(1115);
  });

  it('a COD load owes nothing on the invoice', () => {
    const l = load({ payMethod: 'cod' });
    expect(codPart(l)).toBe(1500);
    expect(amountDue(l)).toBe(0);
  });

  it('bills TONU / detention on their own "-A" invoice; the main invoice then bills the linehaul only', () => {
    const l = load({ tonu: 250, detention: 100 });
    const extras = invoiceData(l, { from }, new Date('2026-12-02T12:00:00Z'), 'extras');
    expect(extras.number).toBe('INV-00007-A');
    expect(extras.date).toBe('2026-12-02');
    expect(extras.lines.map((x) => x.label)).toEqual(['Detention', 'Truck order not used (TONU)']);
    expect(invoiceTotal(extras)).toBe(350);
    const main = invoiceData({ ...l, extrasInvoicedOn: '2026-12-02' }, { from });
    expect(main.lines).toEqual([{ label: 'Linehaul', amount: 1500 }]);
    expect(main.notes).toMatch(/INV-00007-A/);
  });
});

describe('Cars on a load', () => {
  it('keeps up to 12 vehicles, cleans the VIN and drops empty rows', () => {
    const l = loadInput({
      date: '2026-12-01', vehicles: [{ year: '2019 ', make: 'Toyota', model: 'Camry', vin: '4t1b11hk5ku-000001', inop: true }, { year: '', make: '', model: '', vin: '' }],
      auction: { name: 'Copart', lot: '41522871', gatePass: 'GP', freeUntil: '2026-12-05' }, payMethod: 'quickpay', cod: '$300', trip: 'T-3',
      charges: [{ label: 'Winch', amount: '75' }, { label: '', amount: 0 }],
    });
    expect(l.vehicles).toEqual([{ year: '2019', make: 'Toyota', model: 'Camry', vin: '4T1B11HK5KU000001', color: '', inop: true }]);
    expect(l.auction).toEqual({ name: 'Copart', lot: '41522871', gatePass: 'GP', freeUntil: '2026-12-05' });
    expect([l.payMethod, l.cod, l.trip]).toEqual(['quickpay', 300, 'T-3']);
    expect(l.charges).toEqual([{ label: 'Winch', amount: 75 }]);
    expect(loadInput({ date: '2026-12-01', payMethod: 'cash' }).payMethod).toBe('');
  });
});

describe('Team notes on brokers and lanes', () => {
  const flag = (p: Partial<Flag>): Flag => ({ id: 1, kind: 'broker', level: 'warn', broker: '', brokerMc: '', origin: '', destination: '', factor: '', amount: 0, note: 'x', by: 'Ann', at: '2026-12-01T00:00:00Z', ...p });

  it('matches a broker by MC, else by name without "LLC" and punctuation', () => {
    const l = load({ broker: 'Montway Auto Transport, LLC', brokerMc: '' });
    expect(flagsFor([flag({ broker: 'montway auto transport' })], l)).toHaveLength(1);
    expect(flagsFor([flag({ broker: 'Montway', brokerMc: '123' })], { ...l, brokerMc: '999' })).toHaveLength(0);
  });

  it('matches lanes by state or city, and credit answers only for the carrier’s factor', () => {
    expect(placeMatches('NY', 'Brooklyn, NY')).toBe(true);
    expect(placeMatches('ny', 'Albany, GA')).toBe(false);
    expect(placeMatches('Dallas, TX', 'Dallas, TX 75201')).toBe(true);
    const flags = [
      flag({ id: 2, kind: 'lane', level: 'block', destination: 'NY' }),
      flag({ id: 3, kind: 'credit', level: 'ok', factor: 'RTS Financial', broker: 'Montway Auto Transport', amount: 20000 }),
    ];
    expect(flagsFor(flags, load()).map((f) => f.id)).toEqual([2]);
    expect(flagsFor(flags, load(), 'rts financial').map((f) => f.id)).toEqual([2, 3]);
  });

  it('needs a note for warnings and a factor for credit answers', () => {
    expect(() => flagInput({ kind: 'broker', broker: 'TQL' }, 'Ann')).toThrow(/note/);
    expect(() => flagInput({ kind: 'credit', broker: 'TQL', level: 'ok' }, 'Ann')).toThrow(/factoring/);
    expect(flagInput({ kind: 'lane', destination: 'NY', note: 'Tolls', level: 'block' }, 'Ann')).toMatchObject({ kind: 'lane', level: 'block', destination: 'NY', by: 'Ann' });
  });
});
