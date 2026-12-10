import { BadRequestException } from '@nestjs/common';
import type { CarrierInput, LoadInput, TruckInput } from './crm.store.js';
import type { FlagInput } from './crm.store.js';
import { DRIVER_PAY_TYPES, FEE_TYPES, FLAG_KINDS, FLAG_LEVELS, LOAD_STATUSES, PAY_METHODS, type Auction, type Charge, type DriverPayType, type FeeType, type FlagKind, type FlagLevel, type ImportRow, type LoadStatus, type PayMethod, type Vehicle } from './crm.types.js';
import { PROSPECT_STATUSES, type ProspectInput, type ProspectPatch, type ProspectStatus } from './prospects.store.js';

const text = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const money = (v: unknown) => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/[$,\s]/g, ''));
  return Number.isFinite(n) && Math.abs(n) < 1e9 ? Math.round(n * 100) / 100 : 0;
};
/** Non-negative money amount. */
const amount = (v: unknown) => Math.max(0, money(v));
const miles = (v: unknown) => Math.min(20000, Math.max(0, Math.round(money(v))));
const id = (v: unknown) => (Number.isInteger(v) && (v as number) > 0 ? (v as number) : null);

export function isoDate(v: unknown): string | null {
  const s = text(v, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(s + 'T00:00:00Z');
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : s;
}

function loadStatus(v: unknown): LoadStatus {
  if (v === undefined || v === null || v === '') return 'booked';
  if (!(LOAD_STATUSES as readonly unknown[]).includes(v)) throw new BadRequestException(`Status must be one of: ${LOAD_STATUSES.join(', ')}`);
  return v as LoadStatus;
}

export function loadInput(b: Record<string, unknown> = {}): LoadInput {
  const date = isoDate(b.date);
  if (!date) throw new BadRequestException('Date must be YYYY-MM-DD');
  return {
    date,
    carrierId: id(b.carrierId),
    dispatcherId: id(b.dispatcherId),
    broker: text(b.broker),
    pro: text(b.pro, 60),
    origin: text(b.origin),
    destination: text(b.destination),
    rate: money(b.rate),
    notes: text(b.notes, 1000),
    status: loadStatus(b.status),
    truckId: id(b.truckId),
    loadedMiles: miles(b.loadedMiles),
    emptyMiles: miles(b.emptyMiles),
    detention: amount(b.detention),
    layover: amount(b.layover),
    tonu: amount(b.tonu),
    other: amount(b.other),
    lumper: amount(b.lumper),
    invoicedOn: isoDate(b.invoicedOn),
    paidOn: isoDate(b.paidOn),
    brokerMc: text(b.brokerMc, 20).replace(/\D/g, '').slice(0, 8),
    carrierPay: amount(b.carrierPay),
    carrierPaidOn: isoDate(b.carrierPaidOn),
    trip: text(b.trip, 40),
    payMethod: (PAY_METHODS as readonly unknown[]).includes(b.payMethod) ? (b.payMethod as PayMethod) : '',
    cod: amount(b.cod),
    charges: charges(b.charges),
    vehicles: vehicles(b.vehicles),
    auction: auction(b.auction),
    extrasInvoicedOn: isoDate(b.extrasInvoicedOn),
    driverPay: amount(b.driverPay),
  };
}

/** Named accessorials (winch, storage, dry run…): at most 12, empty ones dropped. */
export function charges(v: unknown): Charge[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 12).flatMap((c) => {
    const r = (c ?? {}) as Record<string, unknown>;
    const label = text(r.label, 60);
    const amt = amount(r.amount);
    return label || amt ? [{ label: label || 'Other', amount: amt }] : [];
  });
}

/** VINs are 17 characters without I, O or Q; older or odd ones are kept as written (upper-case). */
const vin = (v: unknown) => text(v, 24).toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Cars on a load: at most 12 (a full car hauler is 9–10). */
export function vehicles(v: unknown): Vehicle[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 12).flatMap((x) => {
    const r = (x ?? {}) as Record<string, unknown>;
    const out: Vehicle = {
      year: text(r.year, 4).replace(/\D/g, ''), make: text(r.make, 40), model: text(r.model, 60), vin: vin(r.vin), color: text(r.color, 30),
      inop: r.inop === true, ...(r.oversize === true ? { oversize: true } : {}),
    };
    return out.year || out.make || out.model || out.vin ? [out] : [];
  });
}

export function auction(v: unknown): Auction | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  const a: Auction = { name: text(r.name, 60), lot: text(r.lot, 40), gatePass: text(r.gatePass, 60), freeUntil: isoDate(r.freeUntil) };
  return a.name || a.lot || a.gatePass || a.freeUntil ? a : null;
}

/** A broker / lane warning or a credit answer from a factoring company. */
export function flagInput(b: Record<string, unknown> = {}, by: string): FlagInput {
  const kind = (FLAG_KINDS as readonly unknown[]).includes(b.kind) ? (b.kind as FlagKind) : null;
  if (!kind) throw new BadRequestException(`Kind must be one of: ${FLAG_KINDS.join(', ')}`);
  const level = (FLAG_LEVELS as readonly unknown[]).includes(b.level) ? (b.level as FlagLevel) : 'warn';
  const f: FlagInput = {
    kind, level, broker: text(b.broker), brokerMc: text(b.brokerMc, 20).replace(/\D/g, '').slice(0, 8),
    origin: text(b.origin, 80), destination: text(b.destination, 80), factor: text(b.factor, 120), amount: amount(b.amount),
    note: text(b.note, 500), by: by.slice(0, 80),
  };
  if (kind !== 'lane' && !f.broker && !f.brokerMc) throw new BadRequestException('Enter the broker’s name or MC');
  if (kind === 'lane' && !f.origin && !f.destination) throw new BadRequestException('Enter where the lane starts or ends');
  if (kind === 'credit' && !f.factor) throw new BadRequestException('Which factoring company gave this answer?');
  if (kind !== 'credit' && !f.note) throw new BadRequestException('Write a short note so the other dispatchers know why');
  return f;
}

function feeType(v: unknown): FeeType {
  return (FEE_TYPES as readonly unknown[]).includes(v) ? (v as FeeType) : 'percent';
}

function factoringEmail(v: unknown): string {
  const e = text(v, 120).toLowerCase();
  if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) throw new BadRequestException('Factoring email doesn’t look right');
  return e;
}

export function carrierInput(b: Record<string, unknown> = {}): CarrierInput {
  const name = text(b.name);
  if (!name) throw new BadRequestException('Carrier name is required');
  const type = feeType(b.feeType);
  const fee = amount(b.fee);
  if (type === 'percent' && fee > 100) throw new BadRequestException('Fee percent must be between 0 and 100');
  return {
    name, mc: text(b.mc, 20), dot: text(b.dot, 20), phone: text(b.phone, 40), email: text(b.email, 120), notes: text(b.notes, 1000),
    feeType: type, fee, factoring: text(b.factoring, 120),
    // Left out = unchanged (older screens don't send it).
    ...(b.factoringEmail === undefined ? {} : { factoringEmail: factoringEmail(b.factoringEmail) }),
    ...(b.feeBase === undefined ? {} : { feeBase: b.feeBase === 'linehaul' ? 'linehaul' as const : 'gross' as const }),
    ...(b.insuranceExpires === undefined ? {} : { insuranceExpires: isoDate(b.insuranceExpires) }),
    ...(b.factoringAuto === undefined ? {} : { factoringAuto: b.factoringAuto === true }),
  };
}

export function truckInput(b: Record<string, unknown> = {}): TruckInput {
  const unit = text(b.unit, 40);
  const driver = text(b.driver, 80);
  if (!unit && !driver) throw new BadRequestException('Enter a truck number or a driver');
  const payType = (DRIVER_PAY_TYPES as readonly unknown[]).includes(b.payType) ? (b.payType as DriverPayType) : undefined;
  const payRate = b.payRate === undefined ? undefined : amount(b.payRate);
  if (payType === 'percent' && (payRate ?? 0) > 100) throw new BadRequestException('Driver pay percent must be between 0 and 100');
  const trailerSlots = b.trailerSlots === undefined ? undefined : Math.min(20, Math.max(0, Math.round(money(b.trailerSlots))));
  return { carrierId: id(b.carrierId), unit, driver, phone: text(b.phone, 40), ...(payType === undefined ? {} : { payType }), ...(payRate === undefined ? {} : { payRate }), ...(trailerSlots === undefined ? {} : { trailerSlots }) };
}

export function dispatcherInput(b: Record<string, unknown> = {}): { name: string; percent: number } {
  const name = text(b.name, 80);
  if (!name) throw new BadRequestException('Dispatcher name is required');
  const percent = money(b.percent);
  if (percent < 0 || percent > 100) throw new BadRequestException('Percent must be between 0 and 100');
  return { name, percent };
}

export const MAX_IMPORT_ROWS = 5000;

export function importRows(b: unknown): ImportRow[] {
  const rows = Array.isArray((b as { rows?: unknown })?.rows) ? (b as { rows: Record<string, unknown>[] }).rows : null;
  if (!rows?.length) throw new BadRequestException('Nothing to import');
  if (rows.length > MAX_IMPORT_ROWS) throw new BadRequestException(`At most ${MAX_IMPORT_ROWS} rows at a time`);
  return rows.map((r, i) => {
    const date = isoDate(r.date);
    if (!date) throw new BadRequestException(`Row ${i + 1}: date must be YYYY-MM-DD`);
    return {
      date, broker: text(r.broker), pro: text(r.pro, 60), origin: text(r.origin), destination: text(r.destination),
      rate: money(r.rate), dispatcher: text(r.dispatcher, 80), carrier: text(r.carrier), loadedMiles: miles(r.loadedMiles),
    };
  });
}

/** A lead saved to the sales pipeline (from New MC leads): the MC and a name are required. */
export function prospectInput(b: Record<string, unknown> = {}): ProspectInput {
  const mc = text(String(b.mc ?? ''), 20).replace(/\D/g, '');
  const name = text(b.name, 200);
  if (!mc) throw new BadRequestException('MC number is required');
  if (!name) throw new BadRequestException('Company name is required');
  const trucks = typeof b.trucks === 'number' && Number.isFinite(b.trucks) && b.trucks >= 0 ? Math.min(Math.round(b.trucks), 100000) : null;
  return {
    mc, dot: text(String(b.dot ?? ''), 20).replace(/\D/g, ''), name, kind: b.kind === 'broker' ? 'broker' : 'carrier',
    phone: text(b.phone, 40), email: text(b.email, 120), state: text(b.state, 2).toUpperCase(), trucks,
  };
}

/** Status, notes and the call-back day of a pipeline lead; anything left out stays as it is. */
export function prospectPatch(b: Record<string, unknown> = {}): ProspectPatch {
  const out: ProspectPatch = {};
  if (b.status !== undefined) {
    if (!(PROSPECT_STATUSES as readonly unknown[]).includes(b.status)) throw new BadRequestException('Unknown status');
    out.status = b.status as ProspectStatus;
  }
  if (b.notes !== undefined) out.notes = text(b.notes, 4000);
  if (b.nextOn !== undefined) out.nextOn = b.nextOn === null || b.nextOn === '' ? null : isoDate(b.nextOn);
  return out;
}
