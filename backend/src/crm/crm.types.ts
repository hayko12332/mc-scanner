import type { CompanyCheck } from './company-check.js';
import type { CrmFile, Position } from './crm.store.js';
import type { EldView } from './integrations/integrations.store.js';

/** Dispatcher CRM: a workspace (one per user for now) with its dispatchers, carriers and loads. */

export interface CrmUser {
  id: number;
  email: string;
  name: string;
  picture: string;
}

export interface Dispatcher {
  id: number;
  name: string;
  /** Share of the load rate the dispatcher earns, in percent (e.g. 5 = 5%). */
  percent: number;
}

/** How a dispatch service charges a carrier: a percent of each load's gross, or a flat amount per week. */
export const FEE_TYPES = ['percent', 'flat'] as const;
export type FeeType = (typeof FEE_TYPES)[number];

export interface CrmCarrier {
  id: number;
  name: string;
  mc: string;
  dot: string;
  phone: string;
  email: string;
  notes: string;
  feeType: FeeType;
  /** Percent (e.g. 8 = 8% of gross) or dollars per week, depending on feeType. */
  fee: number;
  /** Factoring company the carrier uses, if any. */
  factoring: string;
  /** Where that factoring company takes invoice packets (empty = not set). */
  factoringEmail?: string;
  /** What a percent fee is taken from: the whole gross (default) or the linehaul rate only (no TONU, detention, winch…). */
  feeBase?: FeeBase;
  /** YYYY-MM-DD the carrier's insurance (COI) expires; the owner is emailed 30, 7 and 1 day before. */
  insuranceExpires?: string | null;
  /** Send the invoice packet to the factoring company by itself as soon as a signed POD is on the load. */
  factoringAuto?: boolean;
}

export const FEE_BASES = ['gross', 'linehaul'] as const;
export type FeeBase = (typeof FEE_BASES)[number];

/** A truck (and its driver) of a carrier. */
export interface Truck {
  id: number;
  carrierId: number | null;
  /** Unit / truck number. */
  unit: string;
  driver: string;
  phone: string;
  /** How the driver is paid: percent of gross, per loaded mile, per mile incl. empty, or a flat amount per load. '' = not set. */
  payType?: DriverPayType;
  /** Percent, dollars per mile or dollars per load, depending on payType. */
  payRate?: number;
  /** How many cars the truck's trailer holds (3, 4, 7… ); 0 = not set. Used to warn when a trip overbooks it. */
  trailerSlots?: number;
}
export const DRIVER_PAY_TYPES = ['', 'percent', 'mile', 'allmile', 'flat'] as const;
export type DriverPayType = (typeof DRIVER_PAY_TYPES)[number];

/** Where a load is: booked → in transit → delivered → invoiced → paid. */
export const LOAD_STATUSES = ['booked', 'in_transit', 'delivered', 'invoiced', 'paid'] as const;
export type LoadStatus = (typeof LOAD_STATUSES)[number];

export interface Load {
  id: number;
  /** YYYY-MM-DD */
  date: string;
  carrierId: number | null;
  dispatcherId: number | null;
  broker: string;
  /** PRO / load number. */
  pro: string;
  origin: string;
  destination: string;
  /** Linehaul rate from the rate confirmation. */
  rate: number;
  notes: string;
  status: LoadStatus;
  truckId: number | null;
  loadedMiles: number;
  /** Deadhead: empty miles to the pickup. */
  emptyMiles: number;
  // Accessorials added to the rate. Lumper is a reimbursement and is not part of gross.
  detention: number;
  layover: number;
  tonu: number;
  other: number;
  lumper: number;
  /** YYYY-MM-DD the broker was invoiced; payment terms count from here. */
  invoicedOn: string | null;
  /** YYYY-MM-DD the broker paid. */
  paidOn: string | null;
  /** The broker's MC number (digits), for the FMCSA check. */
  brokerMc: string;
  /** Brokerage boards: what the carrier is paid for this load (margin = gross − carrier pay). 0 = not set. */
  carrierPay?: number;
  /** Brokerage boards: YYYY-MM-DD the carrier was paid. */
  carrierPaidOn?: string | null;
  /** Loads hauled together on one truck run (e.g. 3–4 cars from different brokers): same trip name = one trip sheet. */
  trip?: string;
  /** How the broker pays: '' = the carrier's usual way (factoring if it has a factor, else direct). */
  payMethod?: PayMethod;
  /** Part of the gross the driver collects at pickup or delivery (cash / check); all of it when payMethod is 'cod'. */
  cod?: number;
  /** More accessorials, each with its own name (winch, storage, dry run, gate fee…); part of gross. */
  charges?: Charge[];
  /** Cars on this load (auto transport). */
  vehicles?: Vehicle[];
  /** Auction pickup (Copart, IAAI, Manheim…): lot, gate pass and the last day of free storage. */
  auction?: Auction | null;
  /** YYYY-MM-DD the accessorials were billed on their own invoice ("-A"); the main invoice then bills the rest. */
  extrasInvoicedOn?: string | null;
  /** What the driver earns on this load, typed by hand; 0 = counted from the truck's driver pay. */
  driverPay?: number;
}

export const PAY_METHODS = ['', 'factoring', 'quickpay', 'direct', 'cod'] as const;
export type PayMethod = (typeof PAY_METHODS)[number];
export interface Charge { label: string; amount: number }
export interface Vehicle { year: string; make: string; model: string; vin: string; color: string; inop: boolean; /** Oversized (SUV / dually / 2-axle): takes two car slots on the trailer. */ oversize?: boolean }
export interface Auction { name: string; lot: string; gatePass: string; freeUntil: string | null }

/** Trailer slots a set of cars takes: one each, two for an oversized one. */
export const vehicleSlots = (vs?: Vehicle[]) => (vs ?? []).reduce((n, v) => n + (v.oversize ? 2 : 1), 0);

/** Sum of the named accessorials. */
export const chargesTotal = (l: Pick<Load, 'charges'>) => (l.charges ?? []).reduce((s, c) => s + c.amount, 0);
/** Gross of a load: rate + every accessorial except lumper (a reimbursement). */
export const loadGross = (l: Load) => l.rate + l.detention + l.layover + l.tonu + l.other + chargesTotal(l);
/** What the driver collects at pickup / delivery (COD), at most the gross. */
export const codPart = (l: Load) => (l.payMethod === 'cod' ? loadGross(l) + l.lumper : Math.min(Math.max(0, l.cod ?? 0), loadGross(l) + l.lumper));

/**
 * A warning every dispatcher of the board sees: about a broker (by MC or name) or a lane (origin / destination as
 * "ST" or "City, ST"). 'block' = don't book; 'warn' = be careful. Credit = what the carrier's factoring company said
 * about this broker (approved / declined, with a limit).
 */
export const FLAG_KINDS = ['broker', 'lane', 'credit'] as const;
export type FlagKind = (typeof FLAG_KINDS)[number];
export const FLAG_LEVELS = ['ok', 'warn', 'block'] as const;
export type FlagLevel = (typeof FLAG_LEVELS)[number];
export interface Flag {
  id: number; kind: FlagKind; level: FlagLevel
  broker: string; brokerMc: string; origin: string; destination: string
  /** Credit flags: the factoring company asked, and the limit it gave (0 = none given). */
  factor: string; amount: number
  note: string; by: string; at: string
}

/**
 * Who uses the workspace, asked at sign-up. A dispatch service books loads from brokers for its carriers (the broker
 * pays, the carrier owes a dispatch fee). A broker books loads from customers (shippers) and pays carriers: on its
 * board the load's `broker` field is the customer, and carrierPay / margin count.
 */
export type CompanyType = 'dispatch' | 'carrier' | 'broker' | '';
export const isBrokerage = (c: { type?: string } | null | undefined) => c?.type === 'broker';
export interface CompanyInput { name: string; type: CompanyType | string; mc: string; dot: string; phone: string; fleetSize: string }

export interface CrmState {
  user: CrmUser;
  company: CompanyInput;
  dispatchers: Dispatcher[];
  carriers: CrmCarrier[];
  trucks: Truck[];
  loads: Load[];
  /** Latest FMCSA checks of the workspace's carriers and brokers (see company-check.ts). */
  checks: CompanyCheck[];
  /** Documents of loads (without their contents). */
  files: CrmFile[];
  /** Invoices emailed to brokers. */
  invoices: { loadId: number; number: string; sentTo: string; sentAt: string; remind: boolean; reminders: number }[];
  /** Billing email last used per broker (lower-case broker name → email). */
  brokerEmails: Record<string, string>;
  /** Trucks whose driver connected the Telegram bot. */
  drivers: { truckId: number; name: string }[];
  /** Last known position of each truck (from the driver's Telegram location). */
  positions: Position[];
  /** Vehicles from a connected ELD (Samsara / Motive): location and the driver's hours left. */
  eld?: EldView[];
  /** Broker and lane warnings, and broker credit answers, shared by the whole board. */
  flags?: Flag[];
  /** Carriers connected to their factoring company for automatic broker credit checks (no secrets). */
  factorLinks?: { carrierId: number; provider: string; status: string; error: string; checkedAt: string | null }[];
}

/** A row pasted from a spreadsheet; dispatcher and carrier are names that are matched or created. */
export interface ImportRow {
  date: string;
  broker: string;
  pro: string;
  origin: string;
  destination: string;
  rate: number;
  dispatcher: string;
  carrier: string;
  loadedMiles: number;
}
