import type Anthropic from '@anthropic-ai/sdk';
import { randomUUID } from 'node:crypto';
import { api, friendly, modelParams } from './ai.js';
import type { CompanyCheck } from './company-check.js';
import { forInvoice, type CarrierInput, type LoadInput } from './crm.store.js';
import type { CompanyInput, CrmCarrier, CrmState, Load, LoadStatus } from './crm.types.js';
import { codPart, LOAD_STATUSES, loadGross, PAY_METHODS, type PayMethod } from './crm.types.js';
import { flagLine, flagsFor } from './flags.js';
import { auction as parseAuction, charges as parseCharges, vehicles as parseVehicles } from './crm.input.js';
import { rankTrucks, type TruckSpot } from './inbox/match.js';
import { PlacesService } from './places.js';
import { PROSPECT_STATUSES, type Prospect, type ProspectInput, type ProspectPatch, type ProspectStatus } from './prospects.store.js';
import type { Carrier } from '../fmcsa/fmcsa.types.js';
import { carrierFee, feeBaseOf, mondayOf, weekLoads } from './dispatch-invoice.js';

// The AI is the board's main screen: it works the board with tools (loads, totals, FMCSA checks, miles), shows
// results as cards, and does the work itself. Board changes (new load, status, money, new carrier) run right away
// and can be undone; emails to brokers (invoices) wait for the user's OK. Every step is streamed to the screen as it
// happens (`emit`). The conversation is kept on the server, with the model's own blocks passed back unchanged.

type Msg = Anthropic.Beta.BetaMessageParam;
type ToolResult = Anthropic.Beta.BetaToolResultBlockParam;

export type Card =
  | { type: 'loads'; title: string; ids: number[] }
  | { type: 'table'; title: string; columns: string[]; rows: (string | number)[][] }
  | { type: 'kpis'; items: { label: string; value: string; sub?: string }[] }
  | { type: 'bars'; title: string; rows: { label: string; value: number; text: string }[] }
  | { type: 'check'; check: CompanyCheck }
  | { type: 'route'; from: string; to: string; miles: number; hours: number }
  | { type: 'link'; label: string; url: string }
  | { type: 'note'; text: string };

/** One thing the assistant did, for the live plan above its answer. Old chats stored plain strings. */
export interface Step { label: string; detail?: string; ms?: number; state: 'done' | 'error' | 'waiting' }

/**
 * One message in the chat. An assistant message covers a whole request: the steps it took, its answer, the cards it
 * showed, the changes it made (`actions`, undoable) and the ones waiting for an OK (`pending`).
 */
export interface DisplayItem { role: 'user' | 'assistant'; text?: string; file?: string; cards?: Card[]; pending?: string[]; actions?: string[]; steps?: (string | Step)[]; stopped?: boolean }

type Undo = { kind: 'delete_load'; id: number } | { kind: 'restore_load'; id: number; before: LoadInput } | { kind: 'archive_carrier'; id: number }
  | { kind: 'delete_file'; id: number } | { kind: 'archive_truck'; id: number } | { kind: 'archive_dispatcher'; id: number }
  | { kind: 'restore_company'; before: CompanyInput } | { kind: 'restore_customer_email'; name: string; email: string | null }
  | { kind: 'remove_prospects'; ids: number[] } | { kind: 'restore_carrier'; id: number; before: CarrierInput }
  | { kind: 'restore_prospect'; id: number; before: Pick<Prospect, 'status' | 'notes' | 'nextOn' | 'carrierId'>; archiveCarrier?: number };
export interface PendingAction {
  id: string; tool: string; input: Record<string, unknown>; summary: string;
  status: 'pending' | 'done' | 'declined' | 'failed' | 'undone'; result?: string;
  /** How to take a change back (actions the assistant ran by itself). */
  undo?: Undo;
  /** What an email will look like, for the OK card. */
  preview?: { to: string; subject: string; lines: string[] };
}

export interface Thread {
  id: string;
  /** The first question, shown in the chat history. */
  title?: string;
  createdAt?: string;
  messages: Msg[];
  display: DisplayItem[];
  /** Actions waiting for the user's OK (emails). */
  pending: PendingAction[];
  /** Changes the assistant made by itself; each can be undone. */
  actions?: PendingAction[];
  /** Results of tools from the turn of the pending actions (or a stopped turn), sent back with the next message. */
  readResults: ToolResult[];
  /** Things the model should know at the next message ("the user undid …"). */
  notes?: string[];
  /** A file sent in this chat (e.g. a rate con), attached to the load the assistant creates from it. */
  file?: { name: string; mime: string; data: string } | null;
  /** The board summary last sent in this chat (a new one is appended only when it changed). */
  board?: string;
}

export const newThread = (): Thread => ({ id: randomUUID(), createdAt: new Date().toISOString(), messages: [], display: [], pending: [], actions: [], readResults: [], file: null });

/** What the screen gets while the assistant works. */
export type AgentEvent =
  | { type: 'thinking' }
  | { type: 'step'; id: string; label: string; state: 'running' | Step['state']; detail?: string; ms?: number }
  | { type: 'text'; delta: string }
  | { type: 'card'; card: Card }
  | { type: 'action'; action: ActionView };
export type Emit = (e: AgentEvent) => void;
export type ActionView = Pick<PendingAction, 'id' | 'tool' | 'summary' | 'status' | 'preview'> & { undoable: boolean };
export const actionView = (a: PendingAction): ActionView => ({ id: a.id, tool: a.tool, summary: a.summary, status: a.status, preview: a.preview, undoable: a.status === 'done' && !!a.undo });
const noEmit: Emit = () => undefined;

/** What the assistant is doing right now, for the running step. */
function runningLabel(name: string, i: Record<string, unknown>): string {
  if (name === 'find_loads') return 'Searching your loads';
  if (name === 'summarize') return `Totaling ${i.group_by && i.group_by !== 'none' ? `by ${String(i.group_by)}` : 'the period'}`;
  if (name === 'get_load') return `Opening load #${String(i.id)}`;
  if (name === 'check_company') return `Checking MC ${String(i.mc)} with FMCSA`;
  if (name === 'lookup_company') return `Looking up “${String(i.query)}” in FMCSA`;
  if (name === 'route_miles') return `Routing ${String(i.from)} → ${String(i.to)}`;
  if (name === 'tracking_link') return 'Making a tracking link';
  if (name === 'fleet_status') return 'Checking where the trucks are';
  if (name === 'match_trucks') return i.load_id ? `Matching trucks to load #${String(i.load_id)}` : 'Matching trucks to loads';
  if (name === 'create_load') return 'Adding the load';
  if (name === 'update_load') return `Updating load #${String(i.id)}`;
  if (name === 'add_carrier') return `Adding carrier ${String(i.name ?? '')}`;
  if (name === 'add_truck') return `Adding truck ${i.unit ? `#${String(i.unit)}` : String(i.driver ?? '')}`;
  if (name === 'add_dispatcher') return `Adding ${String(i.name ?? '')}`;
  if (name === 'update_company') return 'Saving your company details';
  if (name === 'save_customer_email') return `Saving ${String(i.name ?? '')}’s billing email`;
  if (name === 'attach_document') return `Attaching the ${String(i.kind ?? 'document').toUpperCase()} to load #${String(i.load_id)}`;
  if (name === 'send_invoice') return 'Preparing the invoice email';
  if (name === 'send_to_factoring') return 'Preparing the factoring packet';
  if (name === 'email_broker') return `Writing to ${String(i.to ?? 'the broker')}`;
  if (name === 'dispatch_fees') return 'Totaling what your carriers owe you';
  if (name === 'send_dispatch_invoice') return `Preparing ${String(i.carrier ?? 'the carrier')}’s dispatch fee invoice`;
  if (name === 'update_carrier') return `Updating ${String(i.carrier ?? 'the carrier')}`;
  if (name === 'pipeline') return 'Opening your sales pipeline';
  if (name === 'new_mc_leads') return `Getting new MC leads${i.state ? ` in ${String(i.state)}` : ''}`;
  if (name === 'add_to_pipeline') return 'Adding to your pipeline';
  if (name === 'update_pipeline') return `Updating ${String(i.name ?? (i.mc ? `MC ${String(i.mc)}` : 'the lead'))}`;
  if (name === 'sign_carrier') return `Signing ${String(i.name ?? (i.mc ? `MC ${String(i.mc)}` : 'the carrier'))}`;
  return name.replace(/_/g, ' ');
}

/** What the assistant did, in a few words, and what it found, for the plan above its answer. */
function stepDone(name: string, i: Record<string, unknown>, data: unknown): { label: string; detail?: string } {
  const d = (data ?? {}) as Record<string, unknown>;
  if (d.error) return { label: runningLabel(name, i), detail: String(d.error).slice(0, 140) };
  if (name === 'find_loads') return { label: 'Searched your loads', detail: `${d.count ?? 0} found${d.gross ? ` · ${usd(Number(d.gross))}` : ''}${d.rpm ? ` · $${Number(d.rpm).toFixed(2)}/mi` : ''}` };
  if (name === 'summarize') return { label: `Totaled ${i.group_by && i.group_by !== 'none' ? `by ${String(i.group_by)}` : 'the period'}`, detail: String(d.period ?? '') };
  if (name === 'get_load') return { label: `Opened load #${String(i.id)}`, detail: [d.broker, d.origin && `${String(d.origin)} → ${String(d.destination)}`].filter(Boolean).join(' · ') };
  if (name === 'check_company') return { label: `Checked MC ${String(i.mc)} with FMCSA`, detail: String((d as { summary?: string }).summary ?? '') };
  if (name === 'lookup_company') return { label: `Looked up “${String(i.query)}” in FMCSA`, detail: `${(d.results as unknown[] | undefined)?.length ?? 0} found` };
  if (name === 'route_miles') return { label: `Routed ${String(i.from)} → ${String(i.to)}`, detail: d.miles ? `${Number(d.miles).toLocaleString('en-US')} mi · ~${Math.round(Number(d.hours))} h` : undefined };
  if (name === 'tracking_link') return { label: 'Made a tracking link' };
  if (name === 'match_trucks') return { label: 'Matched trucks', detail: Array.isArray(d.loads) ? `${d.loads.length} ${d.loads.length === 1 ? 'load' : 'loads'}` : undefined };
  if (name === 'fleet_status') return { label: 'Checked the fleet', detail: Array.isArray(d.trucks) ? `${d.trucks.length} ${d.trucks.length === 1 ? 'truck' : 'trucks'}` : undefined };
  if (name === 'create_load') return { label: 'Added the load', detail: str(i.broker) && `${str(i.broker)} · ${str(i.origin)} → ${str(i.destination)}` };
  if (name === 'update_load') return { label: `Updated load #${String(i.id)}`, detail: Object.keys(i).filter((k) => k !== 'id').map((k) => k.replace(/_/g, ' ')).join(', ') };
  if (name === 'add_carrier') return { label: `Added carrier ${str(i.name)}` };
  if (name === 'add_truck') return { label: `Added truck ${str(i.unit) ? `#${str(i.unit)}` : ''}`.trim(), detail: [str(i.driver), str(i.carrier)].filter(Boolean).join(' · ') || undefined };
  if (name === 'add_dispatcher') return { label: `Added ${str(i.name)}`, detail: num(i.percent) ? `${num(i.percent)}%` : undefined };
  if (name === 'update_company') return { label: 'Saved your company details', detail: [str(i.name), str(i.mc) && `MC ${str(i.mc)}`, str(i.dot) && `DOT ${str(i.dot)}`].filter(Boolean).join(' · ') || undefined };
  if (name === 'save_customer_email') return { label: `Saved ${str(i.name)}’s billing email`, detail: str(i.email) };
  if (name === 'attach_document') return { label: `Attached the ${String(i.kind ?? 'document').toUpperCase()} to load #${String(i.load_id)}` };
  if (name === 'send_invoice') return { label: 'Sent the invoice', detail: d.to ? `to ${String(d.to)}` : undefined };
  if (name === 'send_to_factoring') return { label: `Sent to ${String(d.factor ?? 'factoring')}`, detail: d.to ? String(d.to) : undefined };
  if (name === 'email_broker') return { label: `Emailed ${String(d.to ?? i.to ?? 'the broker')}` };
  if (name === 'dispatch_fees') return { label: 'Totaled dispatch fees', detail: d.total != null ? `${usdc(Number(d.total))} · week of ${String(d.week ?? '')}` : undefined };
  if (name === 'send_dispatch_invoice') return { label: `Sent the dispatch fee invoice`, detail: d.to ? `${usdc(Number(d.amount ?? 0))} to ${String(d.to)}` : undefined };
  if (name === 'update_carrier') return { label: `Updated ${String((d.updated as { name?: string } | undefined)?.name ?? 'the carrier')}`, detail: Array.isArray(d.changed) ? (d.changed as string[]).join(', ') : undefined };
  if (name === 'pipeline') return { label: 'Opened your sales pipeline', detail: `${Number(d.count ?? 0)} shown` };
  if (name === 'new_mc_leads') return { label: 'Got new MC leads', detail: `${Number(d.count ?? 0)} found` };
  if (name === 'add_to_pipeline') return { label: 'Added to your pipeline', detail: Array.isArray(d.added) ? `${d.added.length}` : undefined };
  if (name === 'update_pipeline') return { label: `Updated ${String((d.updated as { name?: string } | undefined)?.name ?? 'the lead')}` };
  if (name === 'sign_carrier') return { label: `Signed ${String((d.signed as { name?: string } | undefined)?.name ?? 'the carrier')}` };
  return { label: name.replace(/_/g, ' ') };
}

/** What the assistant may use: the board as this person sees it and the board's own actions. */
export interface AgentCtx {
  state(): Promise<Omit<CrmState, 'user'> & { company: { name: string } }>;
  check(mc: string, role: 'broker' | 'carrier'): Promise<CompanyCheck | null>;
  lookup(query: string): Promise<Record<string, unknown>[]>;
  lane(from: string, to: string): Promise<{ miles: number; hours: number } | null>;
  createLoad(l: LoadInput): Promise<Load>;
  updateLoad(id: number, l: LoadInput): Promise<Load | null>;
  sendInvoice(loadId: number, to: string, attach: number[]): Promise<{ number: string }>;
  /** The invoice packet to the load's carrier's factoring company (its saved email unless `to` is given). */
  sendFactoring(loadId: number, attach: number[], to?: string): Promise<{ number: string; to: string; factor: string }>;
  /** An email to a broker, written by the assistant; signed with the user's name and company, replies go to the user. */
  emailBroker(to: string, subject: string, body: string): Promise<{ to: string }>;
  addCarrier(c: CarrierInput): Promise<CrmCarrier>;
  /** Saves a carrier's details (fee, email…); the owner only. */
  updateCarrier?(id: number, c: CarrierInput): Promise<CrmCarrier | null>;
  /** Emails the week's dispatch fee invoice to the carrier (its saved email unless `to` is given); the owner only. */
  sendDispatchInvoice?(carrierId: number, week: string, to?: string): Promise<{ number: string; to: string; amount: number; loads: number; week: string }>;
  trackingLink(loadId: number): Promise<string>;
  attachFile(loadId: number, name: string, mime: string, data: Buffer, kind?: 'ratecon' | 'bol' | 'pod' | 'other'): Promise<{ id: number }>;
  /** For Undo. */
  deleteLoad(id: number): Promise<void>;
  deleteFile(id: number): Promise<void>;
  archiveCarrier(id: number): Promise<void>;
  // Setting up the board (owner only; optional so a board without them still works).
  addTruck?(t: { unit: string; driver: string; phone: string; carrierId: number | null }): Promise<{ id: number; unit: string; driver: string }>;
  addDispatcher?(name: string, percent: number): Promise<{ id: number; name: string; percent: number }>;
  /** Saves the company details given (the rest stay); returns what was there before, for Undo. */
  setCompany?(patch: Partial<CompanyInput>): Promise<{ before: CompanyInput; after: CompanyInput }>;
  /** The billing email invoices for this broker / customer go to; returns the one before, for Undo. */
  saveCustomerEmail?(name: string, email: string | null): Promise<{ before: string | null }>;
  archiveTruck?(id: number): Promise<void>;
  archiveDispatcher?(id: number): Promise<void>;
  /** Services the owner connected through their own MCP server (Motive, Stripe, Zapier…), with fresh tokens. */
  mcp?(): Promise<McpServer[]>;
  /** The sales pipeline: carriers saved from New MC leads, worked call by call until they sign. */
  pipeline?: {
    list(): Promise<Prospect[]>;
    add(p: ProspectInput): Promise<Prospect>;
    update(id: number, patch: ProspectPatch): Promise<Prospect | null>;
    remove(id: number): Promise<void>;
    restore(id: number, before: Pick<Prospect, 'status' | 'notes' | 'nextOn' | 'carrierId'>): Promise<void>;
    /** Signed: becomes a carrier on the board (`created` false when one with that MC was there). */
    sign(id: number): Promise<{ prospect: Prospect; carrierId: number; created: boolean; before: Prospect }>;
  };
  /** Carriers granted authority in the last `days` days (1–7), from FMCSA. */
  newLeads?(days: number): Promise<Carrier[]>;
}
export interface McpServer { name: string; url: string; token: string; label: string }

/** Board changes the assistant makes by itself (each can be undone). */
const AUTO_TOOLS = new Set(['create_load', 'update_load', 'add_carrier', 'update_carrier', 'attach_document', 'add_truck', 'add_dispatcher', 'update_company', 'save_customer_email', 'add_to_pipeline', 'update_pipeline', 'sign_carrier']);
/** Actions that leave the board (emails) and wait for the user's OK. */
const CONFIRM_TOOLS = new Set(['send_invoice', 'send_to_factoring', 'email_broker', 'send_dispatch_invoice']);
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const gross = (l: Load) => loadGross(l);
const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
/** Dollars and cents, for what someone owes. */
const usdc = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const lc = (s: unknown) => String(s ?? '').trim().toLowerCase();
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v.replace(/[$,\s]/g, ''))) ? Number(v.replace(/[$,\s]/g, '')) : undefined);
const isDate = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'object' as const, properties, required, additionalProperties: false });
const S = { type: 'string' }, N = { type: 'number' }, D = { type: 'string', description: 'YYYY-MM-DD' };
const STATUS = { type: 'string', enum: [...LOAD_STATUSES] };

/** Payment, trip and auto-transport fields of a load (create_load / update_load). */
const AUTO_FIELDS = {
  pay_method: { type: 'string', enum: PAY_METHODS.filter(Boolean), description: 'How the broker pays: factoring, quickpay, direct, or cod (the whole load is paid to the driver at pickup/delivery). Leave out when the rate con doesn’t say.' },
  cod: { type: 'number', description: 'Part of the pay the driver collects at pickup or delivery (cash / certified check / Zelle), when the rest is paid later. 0 if none.' },
  driver_pay: { type: 'number', description: 'What the driver earns on this load, only when the user gives it (else it is counted from the truck’s driver pay).' },
  trip: { type: 'string', description: 'Trip name to group loads hauled together on one truck run (several cars from different brokers), e.g. "T-12". Use the same name as the other loads of that run.' },
  charges: {
    type: 'array', description: 'Accessorials with their own name besides detention / layover / TONU / lumper: winch, storage, dry run, gate fee, inop fee…',
    items: { type: 'object', properties: { label: S, amount: N }, required: ['label', 'amount'], additionalProperties: false },
  },
  vehicles: {
    type: 'array', description: 'Auto transport: every vehicle on the order, as printed. Replaces the list when given.',
    items: {
      type: 'object', additionalProperties: false, required: ['year', 'make', 'model', 'vin', 'inop'],
      properties: { year: S, make: S, model: S, vin: { type: 'string', description: '17-character VIN as printed, or empty' }, color: S, inop: { type: 'boolean', description: 'true if the vehicle is inoperable / does not run / needs a winch' } },
    },
  },
  auction: {
    type: 'object', description: 'Auction or yard pickup (Copart, IAAI, Manheim, ADESA…), if any.', additionalProperties: false,
    properties: { name: S, lot: { type: 'string', description: 'Lot / stock number' }, gatePass: { type: 'string', description: 'Gate pass / release / PIN code' }, freeUntil: { type: 'string', description: 'YYYY-MM-DD: last day of free storage before fees start' } },
  },
};

const TOOL_DEFS: Anthropic.Beta.BetaTool[] = [
  {
    name: 'find_loads',
    description: 'Find loads on the board by any mix of filters and get totals (count, gross, miles, RPM). The matching loads are shown to the user as a clickable card, so summarize instead of listing every row. Names match partially, case-insensitive.',
    input_schema: obj({
      statuses: { type: 'array', items: STATUS, description: 'booked, in_transit, delivered, invoiced, paid' }, from: D, to: D,
      broker: S, carrier: S, truck: { type: 'string', description: 'Unit number or driver name' }, dispatcher: S, lane: { type: 'string', description: 'City or state in origin or destination' },
      text: { type: 'string', description: 'Free text in load #, notes, broker, places' },
      unpaid: { type: 'boolean', description: 'Invoiced and not paid yet' }, overdue: { type: 'boolean', description: 'Invoiced more than 30 days ago and not paid' },
      not_invoiced: { type: 'boolean', description: 'Delivered but no invoice yet' }, limit: N,
    }),
  },
  {
    name: 'summarize',
    description: 'Totals for a period, optionally grouped: gross, loads, loaded and empty miles, RPM, deadhead %, dispatcher pay. Use for "how much did we make", "top brokers", "per dispatcher", "per week" questions, and whenever the user wants a chart or graph. Shown to the user as a table card, totals tiles and — when grouped — a bar chart.',
    input_schema: obj({ from: D, to: D, group_by: { type: 'string', enum: ['none', 'dispatcher', 'carrier', 'broker', 'truck', 'lane', 'week', 'status'] } }, ['group_by']),
  },
  {
    name: 'get_load',
    description: 'Everything about one load: money, miles, carrier, truck, dispatcher, dates, documents attached, invoice sent or not, broker check.',
    input_schema: obj({ id: N }, ['id']),
  },
  {
    name: 'check_company',
    description: 'FMCSA check of a broker or a carrier by MC: authority, bond / insurance, age, revocations, safety rating. Shown as a card.',
    input_schema: obj({ mc: S, role: { type: 'string', enum: ['broker', 'carrier'] } }, ['mc', 'role']),
  },
  {
    name: 'lookup_company',
    description: 'Look up any company in FMCSA records by MC, USDOT, email or phone: name, status, address, fleet, authority.',
    input_schema: obj({ query: S }, ['query']),
  },
  {
    name: 'route_miles',
    description: 'Draws the driving route between two places ("City, ST") on a map card, with miles and hours. Use it whenever the user wants to see a map, a route or a lane — for a load, use its origin and destination.',
    input_schema: obj({ from: S, to: S }, ['from', 'to']),
  },
  {
    name: 'fleet_status',
    description: 'Where each truck is right now and its driver’s hours of service left (drive, shift, 70-hour cycle, time to the 30-min break), from the connected ELD (Samsara/Motive) or the driver’s Telegram location; plus the load each truck is on. Use for “where is truck 101”, “who can take a load from Dallas tomorrow”, “who is running out of hours”. Shown as a table card.',
    input_schema: obj({ truck: { type: 'string', description: 'Unit number or driver name; empty = all trucks' } }),
  },
  {
    name: 'match_trucks',
    description: 'Which truck fits a load best. For every truck: empty miles to the pickup (estimate) from where it is now (ELD or driver’s Telegram), from where its current load delivers, or — with no live location — from its last delivery; when it is free; driver’s hours left. Give load_id, or leave it out for every booked load without a truck. Shown as a table card. To put the truck on the load, call update_load with truck.',
    input_schema: obj({ load_id: N }),
  },
  {
    name: 'tracking_link',
    description: 'The broker tracking link of a load (a page for the broker with the truck on the lane, no money). Only when the user asks for a link to share; to show a map here, use route_miles.',
    input_schema: obj({ load_id: N }, ['load_id']),
  },
  {
    name: 'create_load',
    description: 'Add a new load. The user confirms it with a button before it is saved. Use names for carrier, truck (unit) and dispatcher as they are on the board. If a file was sent in this chat, it is attached to the new load as the rate con.',
    input_schema: obj({
      date: D, broker: S, broker_mc: S, load_number: S, origin: { type: 'string', description: 'City, ST' }, destination: { type: 'string', description: 'City, ST' },
      rate: N, loaded_miles: N, empty_miles: N, carrier: S, truck: S, dispatcher: S, status: STATUS, notes: S,
      carrier_pay: { type: 'number', description: 'Brokerage boards only: what the carrier is paid' },
      ...AUTO_FIELDS,
    }, ['date', 'broker', 'origin', 'destination', 'rate']),
  },
  {
    name: 'update_load',
    description: 'Change a load: status, money, miles, carrier / truck / dispatcher, dates, notes. Setting status invoiced or paid fills the invoice / payment date with today unless given. The user confirms it with a button first.',
    input_schema: obj({
      id: N, status: STATUS, rate: N, detention: N, layover: N, tonu: N, other: N, lumper: N, loaded_miles: N, empty_miles: N,
      carrier: S, truck: S, dispatcher: S, broker: S, broker_mc: S, load_number: S, origin: S, destination: S, date: D, invoiced_on: D, paid_on: D, notes: S,
      carrier_pay: { type: 'number', description: 'Brokerage boards only: what the carrier is paid' }, carrier_paid_on: { type: 'string', description: 'Brokerage boards only: YYYY-MM-DD the carrier was paid' },
      ...AUTO_FIELDS,
    }, ['id']),
  },
  {
    name: 'attach_document',
    description: 'Attach the file sent in this chat (a BOL, POD, rate con or other document) to an existing load. Find the load first (load # / reference numbers on the document, else lane and dates). For a POD signed by the receiver, also set the load delivered with update_load if it is still booked or in transit.',
    input_schema: obj({ load_id: N, kind: { type: 'string', enum: ['bol', 'pod', 'ratecon', 'other'] } }, ['load_id', 'kind']),
  },
  {
    name: 'send_invoice',
    description: 'Email the invoice of a load to the broker as one PDF with the load documents (rate con, BOL, POD). If no email is given, the broker email used before is taken. The user confirms it first.',
    input_schema: obj({ load_id: N, to: { type: 'string', description: 'Broker billing email (optional)' }, attach_documents: { type: 'boolean' } }, ['load_id']),
  },
  {
    name: 'send_to_factoring',
    description: 'Send the invoice packet of a load to its carrier’s factoring company: one PDF with the invoice (remit to the factor) and the load documents (rate con, BOL, POD), to the factor’s email saved on the carrier. Use when the carrier factors (carrier has a factoring company) instead of send_invoice. The user confirms it first. If the carrier has no factoring email yet, pass `to` from the user.',
    input_schema: obj({ load_id: N, to: { type: 'string', description: 'Factoring company email for invoices (only if not saved yet)' }, attach_documents: { type: 'boolean' } }, ['load_id']),
  },
  {
    name: 'email_broker',
    description: 'Email a broker from the user’s company — e.g. about a load the user found on a load board (they paste the posting or send a screenshot): ask if it’s still available and the rate, offer the truck (where and when it’s empty, equipment), or counter a rate. One call per broker; call it several times for several postings. Write a short, professional plain-text body (2–6 sentences, no signature — the user’s name, company, MC and phone are added). Include the load reference (origin → destination, pickup date, posting/reference #) so the broker knows which load. The user sees each email and sends it.',
    input_schema: obj({
      to: { type: 'string', description: 'Broker email from the posting' }, subject: { type: 'string', description: 'e.g. "Load Dallas, TX → Atlanta, GA 11/24 — truck available"' },
      body: { type: 'string', description: 'The message, without greeting signature' },
    }, ['to', 'subject', 'body']),
  },
  {
    name: 'add_carrier',
    description: 'Add a carrier to the board. The user confirms it first.',
    input_schema: obj({ name: S, mc: S, dot: S, phone: S, email: S, fee_percent: N, fee_weekly: N, factoring: S }, ['name']),
  },
  {
    name: 'update_carrier',
    description: 'Change a carrier already on the board: its dispatch fee (what the carrier pays this dispatch service: fee_percent of the gross — or of the linehaul only with fee_base "linehaul" — or a flat fee_weekly), email, phone, factoring company and its email. Give only what changes. Runs right away; the user can undo it.',
    input_schema: obj({
      carrier: { type: 'string', description: 'Carrier name or MC as on the board' }, fee_percent: N, fee_weekly: N,
      fee_base: { type: 'string', enum: ['gross', 'linehaul'] }, email: S, phone: S, factoring: S, factoring_email: S,
    }, ['carrier']),
  },
  {
    name: 'dispatch_fees',
    description: 'What each carrier owes this dispatch service for one week (Monday–Sunday): loads, gross, its fee and the fee due, and which carriers have no fee set. Same numbers as the Statements page. Use for "how much do my carriers owe me", "my commissions this week", before sending dispatch fee invoices.',
    input_schema: obj({ week: { type: 'string', description: 'Any day of the week, YYYY-MM-DD (default: last week, the one that just ended)' } }),
  },
  {
    name: 'send_dispatch_invoice',
    description: 'Email a carrier its weekly DISPATCH FEE INVOICE: a PDF from this dispatch service billing the carrier its fee (percent of gross or flat weekly) for the week’s loads, with the loads listed. This is how a dispatch service charges its carriers — "invoice my carrier", "charge my commission", "my fee invoice". Not for brokers (that is send_invoice). Needs the carrier’s fee set (update_carrier) and its email (saved on the carrier, or `to`). One call per carrier. The user confirms it first.',
    input_schema: obj({
      carrier: { type: 'string', description: 'Carrier name or MC as on the board' },
      week: { type: 'string', description: 'Any day of the week to bill, YYYY-MM-DD (default: last week)' },
      to: { type: 'string', description: 'Carrier email, only if not saved on the carrier' },
    }, ['carrier']),
  },
  {
    name: 'add_truck',
    description: 'Add a truck and its driver to the board (dispatch services: the trucks of the carriers they dispatch). Give the unit number and/or the driver; carrier is the carrier’s name as on the board (add the carrier first if it is new).',
    input_schema: obj({ unit: { type: 'string', description: 'Truck / unit number' }, driver: S, driver_phone: S, carrier: S }),
  },
  {
    name: 'add_dispatcher',
    description: 'Add a dispatcher (dispatch services) or an agent (brokerages) to the board, with their percent of the load gross they are paid (0 if not known).',
    input_schema: obj({ name: S, percent: N }, ['name']),
  },
  {
    name: 'update_company',
    description: 'Save the user’s own company details: legal name, MC, USDOT, phone, what it is (dispatch service, freight broker or carrier) and fleet size. Only the fields given change. Look the company up in FMCSA first (lookup_company) when the user gives an MC or DOT.',
    input_schema: obj({ name: S, mc: S, dot: S, phone: S, type: { type: 'string', enum: ['dispatch', 'broker', 'carrier'] }, fleet_size: { type: 'string', description: 'e.g. "5" or "10-20"' } }),
  },
  {
    name: 'pipeline',
    description: 'The user’s sales pipeline: carriers they saved from New MC leads to sign as dispatch clients, with status (new, called, interested, agreement, signed, lost), next call-back day, notes, phone and email. Filter: due = call-backs due today or overdue; open = everyone not signed or lost. Shown as a table card.',
    input_schema: obj({ filter: { type: 'string', enum: ['due', 'open', 'all', ...PROSPECT_STATUSES] }, text: { type: 'string', description: 'Part of a name, MC, phone or note' } }),
  },
  {
    name: 'new_mc_leads',
    description: 'Carriers that just got their FMCSA operating authority (New MC leads) in the last 1–7 days — dispatch services call them to win new clients. Filter by state, fleet size, cargo, email. Shown as a table card; each says if it is already in the pipeline. To save them, call add_to_pipeline.',
    input_schema: obj({
      days: { type: 'number', description: '1–7, default 1 (newest)' }, state: { type: 'string', description: 'Two-letter state, e.g. TX' },
      min_trucks: N, cargo: { type: 'string', description: 'Part of an FMCSA cargo type: "General Freight", "Refrigerated Food" (reefer), "Motor Vehicles" (car haulers), "Building Materials"…' },
      with_email: { type: 'boolean' }, limit: { type: 'number', description: 'Default 30, at most 100' },
    }),
  },
  {
    name: 'add_to_pipeline',
    description: 'Save carriers to the sales pipeline (one or many, up to 50). Only the MC is needed — the name and contacts are looked up in FMCSA when not given. Optional call-back day and note for all of them. Saving one that is already there keeps its status and notes.',
    input_schema: obj({
      companies: {
        type: 'array', items: { type: 'object', additionalProperties: false, required: ['mc'], properties: { mc: S, name: S, dot: S, phone: S, email: S, state: S, trucks: N } },
      },
      next_call: D, note: S,
    }, ['companies']),
  },
  {
    name: 'update_pipeline',
    description: 'Change a lead in the sales pipeline, found by id, MC or name: status, a note (put in front of the earlier notes with today’s date), the next call-back day ("" clears it). Use after the user tells how a call went ("called Ridge Line, wants 8%, call back Friday"). For signed use sign_carrier.',
    input_schema: obj({
      id: N, mc: S, name: S, status: { type: 'string', enum: PROSPECT_STATUSES.filter((x) => x !== 'signed') },
      note: { type: 'string', description: 'What to add to the notes' }, next_call: { type: 'string', description: 'YYYY-MM-DD, or "" to clear' },
    }),
  },
  {
    name: 'sign_carrier',
    description: 'The lead signed with the user: mark it signed and put it on the board as a carrier with its MC, DOT, phone, email and notes (FMCSA authority and insurance are then checked daily). Found by id, MC or name.',
    input_schema: obj({ id: N, mc: S, name: S }),
  },
  {
    name: 'save_customer_email',
    description: 'Save where invoices go for a broker (dispatch services) or a customer (brokerages): the company name as written on its loads and its billing / accounting email. send_invoice uses it from then on.',
    input_schema: obj({ name: S, email: S }, ['name', 'email']),
  },
];
/** Tool inputs stream as they are generated; they are checked here before anything runs (`invalidInput`). */
export const TOOLS: Anthropic.Beta.BetaTool[] = TOOL_DEFS.map((t) => ({ ...t, eager_input_streaming: true }));

/** A tool input that misses a required field or has the wrong kind of value (it may have been cut off). */
export function invalidInput(name: string, input: unknown): string | null {
  const def = TOOL_DEFS.find((t) => t.name === name);
  if (!def) return `Unknown tool ${name}`;
  if (!input || typeof input !== 'object' || Array.isArray(input)) return 'The input is not an object';
  const i = input as Record<string, unknown>;
  const schema = def.input_schema as { properties?: Record<string, { type?: string }>; required?: string[] };
  for (const k of schema.required ?? []) if (i[k] === undefined || i[k] === null || i[k] === '') return `Missing ${k}`;
  for (const [k, v] of Object.entries(i)) {
    const want = schema.properties?.[k]?.type;
    if (!want || v === null) continue;
    if (want === 'number' && num(v) === undefined) return `${k} must be a number`;
    if (want === 'string' && typeof v !== 'string') return `${k} must be text`;
    if (want === 'boolean' && typeof v !== 'boolean') return `${k} must be true or false`;
    if (want === 'array' && !Array.isArray(v)) return `${k} must be a list`;
  }
  return null;
}

const SYSTEM = `You are HaulPanel's assistant inside a dispatch company's TMS board. The TMS adds a <board_summary> to the user's message whenever the board changes (company, today's date, who the user is, carriers, trucks, dispatchers); it is accurate, and the newest one is current. You work the board for the user: find and total their loads, check brokers and carriers with FMCSA, look up companies, get miles and routes on a map, build tables and charts, see where trucks are and their drivers' hours (connected ELD or Telegram), pick the best truck for a load, make broker tracking links, read rate cons and other documents, and do the work (create or change loads, mark paid, add carriers, send invoices to brokers or factoring, email brokers about loads). Before saying you can't do something, check the tools: if a tool does it, use it. Tools whose names come from a connected outside service (through its MCP server — e.g. Motive, Geotab, Stripe, PayPal, Square, Zapier) work inside the user's own account there: use them for questions about that account, and say which service the answer came from.

Rules:
- Get every number from the tools; never guess or invent loads, amounts or companies. If the data isn't there, say what's missing.
- Do the work, don't ask permission: board changes (create_load, update_load, add_carrier) run right away and the user can undo each one. Emails (send_invoice, send_to_factoring, email_broker) are shown to the user and sent only after their OK — call the tool, don't ask in text. Batch several actions in one turn when the user asks for several.
- Invoices: if the load's carrier uses a factoring company, the packet goes to the factor (send_to_factoring), not to the broker, unless the user says otherwise.
- Load boards: you cannot search DAT, Truckstop or other load boards yourself and must never say you did. When the user pastes postings or sends a screenshot of a load board, read every posting (broker, email, lane, date, rate, ref #) and write each broker with email_broker; use fleet_status to say where the truck is and when it's empty if it helps. Postings without an email: list them with their phone so the user can call.
- Don't narrate before using tools ("Let me check…"); the user sees each step live. Write the answer once the work is done.
- Start the answer with one bold line that says the result ("**3 invoices ready — $6,450.**"), then the 1–3 key numbers or reasons, then what to do next if useful. Tool results appear to the user as cards (load lists, tables, charts, checks, maps); don't repeat them row by row. You can show maps and charts: route_miles draws a lane on a map, fleet_status shows where the trucks are, summarize with a group_by draws a bar chart, match_trucks ranks the trucks for a load. Never say you can't draw or show a map, chart or graph.
- Gross = rate + detention + layover + TONU + other + named charges (winch, storage…); lumper is a reimbursement. RPM = gross / loaded miles; all-in includes empty miles. Overdue = invoiced over 30 days ago and unpaid. Weeks run Monday–Sunday.
- If a rate confirmation (PDF or photo) is sent, read it and call create_load with what it says; mention anything unclear. For car hauling orders (vehicles, Central Dispatch / Super Dispatch dispatch sheets) also fill vehicles (year, make, model, VIN, inop), the auction (Copart / IAAI lot, gate pass, last free storage day), cod (amount the driver collects) and pay_method. Say in the answer if a vehicle is inop or free storage ends within 2 days.
- Several loads on one truck run (e.g. 3–4 cars from different brokers) share a trip name: when the user says they go together, give them the same trip (update_load trip).
- create_load / update_load / get_load return "warnings": the board's own notes on that broker or lane (DO NOT BOOK, warnings) and the factoring company's credit answer. Always tell the user about them first, in bold.
- If a BOL or POD is sent, read its load / PRO / BOL / PO numbers, lane and dates, find the load (find_loads with text = a number, or lane), and attach_document it. A POD signed by the receiver means delivered: update_load status delivered unless the load is already delivered, invoiced or paid. Always say if the receiver noted a shortage, damage, overage or refusal, and if the signature is missing. If no load fits, say so and ask which load it is; never create a load from a BOL or POD.
- Two kinds of invoices on a dispatch board. (1) The load invoice to the BROKER for the freight (send_invoice, or send_to_factoring when the carrier factors): it bills the load's rate in the carrier's name. (2) The dispatch service's own DISPATCH FEE INVOICE to each CARRIER it dispatches: the weekly fee the carrier owes it (percent of gross or flat per week) for that week's loads — send_dispatch_invoice; the board's Statements page shows the same. When the user wants to invoice, bill or charge their carrier, get paid their commission or fee, or a PDF of what a carrier owes them, it is (2): call dispatch_fees to show the amounts, then send_dispatch_invoice per carrier. Never send a broker invoice for that, and never send any invoice to the user's own address unless they ask for that address. The fee lives on the carrier (update_carrier sets it); a dispatcher's percent is what the company pays its own dispatcher, not what a carrier owes. If a carrier has no fee yet, ask for it (or take it from what the user said), save it with update_carrier, then send. If the carrier has no email, ask for it.
- Brokerage boards (the <board_summary> says the company is a freight broker): a load's "broker" field is the brokerage's customer (the shipper who pays) — call it the customer. carrier_pay is what the carrier gets; margin = gross − carrier pay. Invoices go to the customer in the brokerage's name (send_invoice); never use send_to_factoring there. Dispatchers are the brokerage's agents.
- Setting up the board: when the board is empty or nearly so, or the user has no spreadsheets or asks for help moving in, gather the data with them as a short interview. Ask ONE question at a time, with an example answer, skipping what the <board_summary> already has, in this order: (1) their own company — ask for the MC or USDOT, look it up (lookup_company) and save name, MC, DOT and phone with update_company; (2) a dispatch service: the carriers they dispatch — an MC number per carrier is enough: look each up and add_carrier with the FMCSA name, MC, DOT, phone and email — then each carrier's trucks and drivers (unit #, driver name, phone → add_truck); a brokerage: the carriers they book most (MC numbers) and their customers with billing emails (save_customer_email); (3) dispatchers or agents and their percent (add_dispatcher) — if the user works alone, add no one and move on; (4) loads that are booked, on the road or not paid yet — easiest is to send the rate cons (photos or PDFs) one at a time; or they tell the lane, date, rate and broker/customer and you create_load; (5) billing emails of their brokers/customers (save_customer_email), so invoices go out in one click. Take answers in any form: a typed or pasted list, an email or text message, a photo of a notebook, whiteboard or paper, a screenshot of contacts or of another app — pull out everything in it. Save as you go without asking (each change can be undone); then say in one line what was added and ask the next question. Skip what they don't know. Don't add anything that is already on the board. When everything is in, say what is ready and suggest connecting their ELD on the Integrations page for live truck locations.
- Sales pipeline (dispatch services winning new carriers): new_mc_leads finds carriers that just got authority (filter by state, trucks, cargo); add_to_pipeline saves them (an MC is enough); pipeline shows who to call today and where each lead is; update_pipeline records how a call went — status, a short note, the next call-back day (turn "Friday", "in 3 days" into a date); sign_carrier when they sign — the carrier goes on the board. When the user reports calls ("called Ridge Line, no answer; A&S wants 7%, send the agreement"), update each lead in one turn. Asked "who do I call today", use pipeline with filter due.
- Be brief and practical, like an experienced dispatcher. Answer in the language the user writes in.`;

/** Finds a carrier / truck / dispatcher id by name (exact, then partial). */
function idByName<T extends { id: number }>(xs: T[], name: unknown, key: (x: T) => string[]): number | null | undefined {
  const n = lc(name);
  if (!n) return undefined;
  return (xs.find((x) => key(x).some((k) => lc(k) === n)) ?? xs.find((x) => key(x).some((k) => lc(k).includes(n))))?.id ?? null;
}

type St = Awaited<ReturnType<AgentCtx['state']>>;

/** A carrier on the board by name or MC number. */
function carrierRef(st: St, ref: unknown): CrmCarrier | undefined {
  const digits = str(ref).replace(/\D/g, '');
  if (digits.length >= 4) {
    const byMc = st.carriers.find((c) => c.mc.replace(/\D/g, '') === digits || c.dot.replace(/\D/g, '') === digits);
    if (byMc) return byMc;
  }
  const id = idByName(st.carriers, ref, (c) => [c.name]);
  return id == null ? undefined : st.carriers.find((c) => c.id === id);
}
const addDaysIso = (day: string, n: number) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** Monday of the week asked for; by default the week that just ended. */
const billWeek = (v: unknown) => mondayOf(isDate(v) ? String(v) : addDaysIso(mondayOf(today()), -7));
const feeWords = (c: Pick<CrmCarrier, 'fee' | 'feeType' | 'feeBase'>) =>
  !c.fee ? 'no fee set' : c.feeType === 'flat' ? `${usd(c.fee)}/week` : `${c.fee}% of ${c.feeBase === 'linehaul' ? 'linehaul' : 'gross'}`;

function names(st: St) {
  const carrier = (id: number | null) => st.carriers.find((c) => c.id === id)?.name ?? '';
  const truck = (id: number | null) => { const t = st.trucks.find((x) => x.id === id); return t ? [t.unit && `#${t.unit}`, t.driver].filter(Boolean).join(' ') : ''; };
  const dispatcher = (id: number | null) => st.dispatchers.find((d) => d.id === id)?.name ?? '';
  return { carrier, truck, dispatcher };
}

/** The board's warnings on this load's broker and lane, and the carrier's factor's credit answer. */
function warn(st: St, l: Load): { warnings?: string[] } {
  const factor = st.carriers.find((c) => c.id === l.carrierId)?.factoring ?? '';
  const w = flagsFor(st.flags, l, factor).map(flagLine);
  return w.length ? { warnings: w } : {};
}

function row(st: St, l: Load) {
  const n = names(st);
  return {
    id: l.id, date: l.date, status: l.status, broker: l.broker, broker_mc: l.brokerMc, load_number: l.pro, origin: l.origin, destination: l.destination,
    rate: l.rate, gross: gross(l), loaded_miles: l.loadedMiles, empty_miles: l.emptyMiles, carrier: n.carrier(l.carrierId), truck: n.truck(l.truckId),
    dispatcher: n.dispatcher(l.dispatcherId), invoiced_on: l.invoicedOn, paid_on: l.paidOn,
    ...(l.trip ? { trip: l.trip } : {}), ...(l.payMethod ? { pay_method: l.payMethod } : {}), ...(codPart(l) > 0 ? { cod: codPart(l) } : {}),
    ...(l.vehicles?.length ? { vehicles: l.vehicles.length } : {}),
    ...(l.carrierPay ? { carrier_pay: l.carrierPay, margin: Math.round((gross(l) - l.carrierPay) * 100) / 100, carrier_paid_on: l.carrierPaidOn ?? null } : {}),
  };
}

const totals = (ls: Load[]) => {
  const g = ls.reduce((s, l) => s + gross(l), 0), mi = ls.reduce((s, l) => s + l.loadedMiles, 0), em = ls.reduce((s, l) => s + l.emptyMiles, 0);
  const paid = ls.filter((l) => (l.carrierPay ?? 0) > 0);
  const margin = paid.length ? { carrier_pay: Math.round(paid.reduce((s, l) => s + (l.carrierPay ?? 0), 0)), margin: Math.round(paid.reduce((s, l) => s + gross(l) - (l.carrierPay ?? 0), 0)), loads_with_carrier_pay: paid.length } : {};
  return { count: ls.length, gross: Math.round(g), loaded_miles: mi, empty_miles: em, rpm: mi ? Math.round((g / mi) * 100) / 100 : null, all_in_rpm: mi + em ? Math.round((g / (mi + em)) * 100) / 100 : null, ...margin };
};

function findLoads(st: St, i: Record<string, unknown>): Load[] {
  const n = names(st);
  const statuses = Array.isArray(i.statuses) ? (i.statuses as string[]) : [];
  return st.loads.filter((l) => {
    if (statuses.length && !statuses.includes(l.status)) return false;
    if (isDate(i.from) && l.date < (i.from as string)) return false;
    if (isDate(i.to) && l.date > (i.to as string)) return false;
    if (i.broker && !lc(l.broker).includes(lc(i.broker))) return false;
    if (i.carrier && !lc(n.carrier(l.carrierId)).includes(lc(i.carrier))) return false;
    if (i.truck && !lc(n.truck(l.truckId)).includes(lc(i.truck).replace(/^#/, ''))) return false;
    if (i.dispatcher && !lc(n.dispatcher(l.dispatcherId)).includes(lc(i.dispatcher))) return false;
    if (i.lane && !lc(`${l.origin} ${l.destination}`).includes(lc(i.lane))) return false;
    if (i.text && !lc(`${l.pro} ${l.notes} ${l.broker} ${l.origin} ${l.destination}`).includes(lc(i.text))) return false;
    if (i.unpaid && l.status !== 'invoiced') return false;
    if (i.overdue && !(l.status === 'invoiced' && l.invoicedOn && addDays(l.invoicedOn, 30) < today())) return false;
    if (i.not_invoiced && !(l.status === 'delivered' && !l.invoicedOn)) return false;
    return true;
  }).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
}

function summarize(st: St, i: Record<string, unknown>): { data: unknown; card: Card; extra: Card[] } {
  const ls = findLoads(st, { from: i.from, to: i.to });
  const n = names(st);
  const pct = new Map(st.dispatchers.map((d) => [d.id, d.percent]));
  const by = String(i.group_by ?? 'none');
  const key = (l: Load): string => {
    if (by === 'dispatcher') return n.dispatcher(l.dispatcherId) || 'No dispatcher';
    if (by === 'carrier') return n.carrier(l.carrierId) || 'No carrier';
    if (by === 'broker') return l.broker.trim() || 'No broker';
    if (by === 'truck') return n.truck(l.truckId) || 'No truck';
    if (by === 'status') return l.status;
    if (by === 'lane') { const s = (p: string) => /,\s*([A-Z]{2})\b/i.exec(p)?.[1]?.toUpperCase() ?? '?'; return `${s(l.origin)} → ${s(l.destination)}`; }
    if (by === 'week') { const d = new Date(l.date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return `Week of ${d.toISOString().slice(0, 10)}`; }
    return 'All loads';
  };
  const groups = new Map<string, Load[]>();
  for (const l of ls) groups.set(key(l), [...(groups.get(key(l)) ?? []), l]);
  const rows = [...groups.entries()].map(([k, g]) => {
    const t = totals(g);
    // A brokerage pays its agents a percent of the margin; a dispatch service pays its dispatchers a percent of gross.
    const base = (l: Load) => ((st.company as { type?: string }).type === 'broker' ? Math.max(0, gross(l) - (l.carrierPay || gross(l))) : gross(l));
    const pay = g.reduce((s, l) => s + (l.dispatcherId != null ? (base(l) * (pct.get(l.dispatcherId) ?? 0)) / 100 : 0), 0);
    return { group: k, ...t, deadhead_pct: t.loaded_miles + t.empty_miles ? Math.round((t.empty_miles / (t.loaded_miles + t.empty_miles)) * 100) : 0, dispatcher_pay: Math.round(pay) };
  }).sort((a, b) => (by === 'week' ? b.group.localeCompare(a.group) : b.gross - a.gross));
  // Without dates every load counts, booked ones ahead included, so the label must not say "today".
  const period = !isDate(i.from) && !isDate(i.to) ? 'all loads' : `${isDate(i.from) ? i.from : 'first load'} – ${isDate(i.to) ? i.to : 'latest load'}`;
  const all = totals(ls);
  const extra: Card[] = [{
    type: 'kpis', items: [
      { label: 'Gross', value: usd(all.gross), sub: period },
      { label: 'Loads', value: String(all.count) },
      { label: 'Rate per mile', value: all.rpm ? `$${all.rpm.toFixed(2)}` : '—', sub: all.all_in_rpm ? `all-in $${all.all_in_rpm.toFixed(2)}` : undefined },
      { label: 'Empty miles', value: all.loaded_miles + all.empty_miles ? `${Math.round((all.empty_miles / (all.loaded_miles + all.empty_miles)) * 100)}%` : '—' },
    ],
  }];
  if (by !== 'none' && rows.length > 1) {
    const shown = (by === 'week' ? [...rows].reverse() : rows).slice(-12).slice(0, 12);
    extra.push({ type: 'bars', title: `Gross by ${by}`, rows: shown.map((r) => ({ label: r.group, value: r.gross, text: usd(r.gross) })) });
  }
  return {
    data: { period, group_by: by, rows: rows.slice(0, 60) },
    extra,
    card: {
      type: 'table', title: `${by === 'none' ? 'Totals' : `By ${by}`} · ${period}`,
      columns: [by === 'none' ? '' : by[0].toUpperCase() + by.slice(1), 'Loads', 'Gross', 'RPM', 'Deadhead', ...(by === 'dispatcher' ? ['Pay'] : [])],
      rows: rows.slice(0, 25).map((r) => [r.group, r.count, usd(r.gross), r.rpm ? `$${r.rpm.toFixed(2)}` : '—', `${r.deadhead_pct}%`, ...(by === 'dispatcher' ? [usd(r.dispatcher_pay)] : [])]),
    },
  };
}

/** Status changes fill the billing dates the way a dispatcher would (same rule as the board). */
function withStatus(l: Load, status: LoadStatus): Pick<Load, 'status' | 'invoicedOn' | 'paidOn'> {
  const order = LOAD_STATUSES.indexOf(status);
  return {
    status,
    invoicedOn: order >= LOAD_STATUSES.indexOf('invoiced') ? (l.invoicedOn ?? today()) : null,
    paidOn: status === 'paid' ? (l.paidOn ?? today()) : null,
  };
}

/** Applies the assistant's change fields to a load; unknown names are reported back instead of guessed. */
function applyChanges(st: St, base: Load, i: Record<string, unknown>): { load: LoadInput; problems: string[] } {
  const problems: string[] = [];
  const { id: _id, ...rest } = base;
  void _id;
  let l: LoadInput = { ...rest };
  const set = <K extends keyof LoadInput>(k: K, v: LoadInput[K] | undefined) => { if (v !== undefined) l = { ...l, [k]: v }; };
  for (const [k, f] of [['rate', 'rate'], ['detention', 'detention'], ['layover', 'layover'], ['tonu', 'tonu'], ['other', 'other'], ['lumper', 'lumper']] as const) {
    const v = num(i[k]); if (v !== undefined) set(f, Math.max(0, Math.round(v * 100) / 100));
  }
  const lm = num(i.loaded_miles); if (lm !== undefined) set('loadedMiles', Math.max(0, Math.round(lm)));
  const em = num(i.empty_miles); if (em !== undefined) set('emptyMiles', Math.max(0, Math.round(em)));
  if (str(i.broker)) set('broker', str(i.broker));
  if (str(i.broker_mc)) set('brokerMc', str(i.broker_mc).replace(/\D/g, '').slice(0, 8));
  if (typeof i.pay_method === 'string' && (PAY_METHODS as readonly string[]).includes(i.pay_method)) set('payMethod', i.pay_method as PayMethod);
  const cod = num(i.cod); if (cod !== undefined) set('cod', Math.max(0, Math.round(cod * 100) / 100));
  if (typeof i.trip === 'string') set('trip', str(i.trip, 40));
  const dp = num(i.driver_pay); if (dp !== undefined) set('driverPay', Math.max(0, Math.round(dp * 100) / 100));
  if (Array.isArray(i.charges)) set('charges', parseCharges(i.charges));
  if (Array.isArray(i.vehicles)) set('vehicles', parseVehicles(i.vehicles));
  if (i.auction && typeof i.auction === 'object') set('auction', parseAuction(i.auction));
  if (str(i.load_number)) set('pro', str(i.load_number, 60));
  if (str(i.origin)) set('origin', str(i.origin));
  if (str(i.destination)) set('destination', str(i.destination));
  if (isDate(i.date)) set('date', i.date as string);
  if (typeof i.notes === 'string') set('notes', [base.notes, i.notes.trim()].filter(Boolean).join(base.notes ? ' · ' : '').slice(0, 1000));
  const who = [
    ['carrier', 'carrierId', idByName(st.carriers, i.carrier, (c) => [c.name, c.mc])],
    ['truck', 'truckId', idByName(st.trucks, String(i.truck ?? '').replace(/^#/, ''), (t) => [t.unit, t.driver])],
    ['dispatcher', 'dispatcherId', idByName(st.dispatchers, i.dispatcher, (d) => [d.name])],
  ] as const;
  for (const [label, field, id] of who) {
    if (id === null) problems.push(`no ${label} called "${String(i[label])}" on the board`);
    else if (id !== undefined) set(field, id);
  }
  if (l.truckId != null && i.carrier === undefined) {
    const t = st.trucks.find((x) => x.id === l.truckId);
    if (t?.carrierId != null) set('carrierId', t.carrierId);
  }
  if (typeof i.status === 'string' && (LOAD_STATUSES as readonly string[]).includes(i.status)) l = { ...l, ...withStatus(base, i.status as LoadStatus) };
  if (isDate(i.invoiced_on)) set('invoicedOn', i.invoiced_on as string);
  if (isDate(i.paid_on)) { set('paidOn', i.paid_on as string); l = { ...l, status: 'paid', invoicedOn: l.invoicedOn ?? (i.paid_on as string) }; }
  const cp = num(i.carrier_pay); if (cp !== undefined) set('carrierPay', Math.max(0, Math.round(cp * 100) / 100));
  if (isDate(i.carrier_paid_on)) set('carrierPaidOn', i.carrier_paid_on as string);
  return { load: l, problems };
}

const BLANK: Load = {
  id: 0, date: today(), carrierId: null, dispatcherId: null, broker: '', pro: '', origin: '', destination: '', rate: 0, notes: '', status: 'booked',
  truckId: null, loadedMiles: 0, emptyMiles: 0, detention: 0, layover: 0, tonu: 0, other: 0, lumper: 0, invoicedOn: null, paidOn: null, brokerMc: '',
};

/** One line the user confirms: what exactly will happen. */
function summary(st: St, tool: string, i: Record<string, unknown>): string {
  const lane = (o: unknown, d: unknown) => `${str(o) || '—'} → ${str(d) || '—'}`;
  if (tool === 'create_load') {
    return `Add load: ${str(i.broker) || 'broker?'}${str(i.load_number) ? ` #${str(i.load_number)}` : ''}, ${lane(i.origin, i.destination)}, pickup ${str(i.date) || 'today'}, ${usd(num(i.rate) ?? 0)}`
      + [str(i.carrier) && `carrier ${str(i.carrier)}`, str(i.truck) && `truck ${str(i.truck)}`, str(i.dispatcher) && `dispatcher ${str(i.dispatcher)}`].filter(Boolean).map((x) => `, ${x}`).join('');
  }
  if (tool === 'update_load') {
    const l = st.loads.find((x) => x.id === num(i.id));
    const what = Object.entries(i).filter(([k]) => k !== 'id').map(([k, v]) => `${k.replace(/_/g, ' ')} → ${typeof v === 'number' && /rate|detention|layover|tonu|other|lumper/.test(k) ? usd(v) : String(v)}`);
    return `Change load ${l ? `${l.broker || '#' + l.id} (${lane(l.origin, l.destination)}, ${l.date})` : `#${String(i.id)}`}: ${what.join(', ') || 'nothing'}`;
  }
  if (tool === 'send_invoice') {
    const l = st.loads.find((x) => x.id === num(i.load_id));
    const to = str(i.to) || (l ? st.brokerEmails[lc(l.broker)] : '') || 'the broker (no email known yet)';
    return `Email the invoice for ${l ? `${l.broker} ${lane(l.origin, l.destination)}, ${usd(gross(l) + l.lumper)}` : `load #${String(i.load_id)}`} to ${to}${i.attach_documents === false ? '' : ', with the load documents'}`;
  }
  if (tool === 'send_to_factoring') {
    const l = st.loads.find((x) => x.id === num(i.load_id));
    const c = l ? st.carriers.find((x) => x.id === l.carrierId) : undefined;
    return `Send the invoice packet for ${l ? `${l.broker} ${lane(l.origin, l.destination)}, ${usd(gross(l) + l.lumper)}` : `load #${String(i.load_id)}`} to ${c?.factoring || 'the factoring company'}${str(i.to) || c?.factoringEmail ? ` (${str(i.to) || c?.factoringEmail})` : ''}`;
  }
  if (tool === 'email_broker') return `Email ${str(i.to)}: ${str(i.subject)}`;
  if (tool === 'attach_document') {
    const l = st.loads.find((x) => x.id === num(i.load_id));
    return `Attach the ${String(i.kind).toUpperCase()} to load ${l ? `${l.broker || '#' + l.id} (${lane(l.origin, l.destination)}, ${l.date})` : `#${String(i.load_id)}`}`;
  }
  if (tool === 'add_carrier') return `Add carrier ${str(i.name)}${str(i.mc) ? `, MC ${str(i.mc)}` : ''}${num(i.fee_percent) ? `, fee ${num(i.fee_percent)}%` : num(i.fee_weekly) ? `, fee $${num(i.fee_weekly)}/week` : ''}`;
  if (tool === 'update_carrier') {
    const c = carrierRef(st, i.carrier);
    const what = [num(i.fee_percent) != null && `fee ${num(i.fee_percent)}%${i.fee_base === 'linehaul' ? ' of linehaul' : ''}`, num(i.fee_weekly) != null && `fee $${num(i.fee_weekly)}/week`,
      str(i.email) && `email ${str(i.email)}`, str(i.phone) && `phone ${str(i.phone)}`, str(i.factoring) && `factoring ${str(i.factoring)}`, str(i.factoring_email) && `factoring email ${str(i.factoring_email)}`].filter(Boolean);
    return `${c?.name ?? str(i.carrier)}: ${what.join(', ') || 'no change'}`;
  }
  if (tool === 'send_dispatch_invoice') {
    const c = carrierRef(st, i.carrier);
    const wk = billWeek(i.week);
    const loads = c ? weekLoads(st, c.id, wk) : [];
    return `Email ${c?.name ?? str(i.carrier)} its dispatch fee invoice for the week of ${wk}: ${c ? usdc(carrierFee(c, loads)) : '?'} (${loads.length} load${loads.length === 1 ? '' : 's'}) to ${str(i.to) || c?.email || 'no email yet'}`;
  }
  if (tool === 'add_truck') return `Add truck${str(i.unit) ? ` #${str(i.unit)}` : ''}${str(i.driver) ? `, driver ${str(i.driver)}` : ''}${str(i.carrier) ? ` (${str(i.carrier)})` : ''}`;
  if (tool === 'add_dispatcher') return `Add ${str(i.name)}${num(i.percent) ? `, ${num(i.percent)}%` : ''}`;
  if (tool === 'update_company') return `Company details: ${[str(i.name), str(i.mc) && `MC ${str(i.mc)}`, str(i.dot) && `DOT ${str(i.dot)}`, str(i.phone), str(i.type), str(i.fleet_size) && `${str(i.fleet_size)} trucks`].filter(Boolean).join(', ')}`;
  if (tool === 'save_customer_email') return `Invoices for ${str(i.name)} go to ${str(i.email)}`;
  if (tool === 'add_to_pipeline') {
    const cs = Array.isArray(i.companies) ? (i.companies as Record<string, unknown>[]) : [];
    return `Add to the pipeline: ${cs.slice(0, 3).map((c) => str(c.name) || `MC ${str(c.mc)}`).join(', ')}${cs.length > 3 ? ` and ${cs.length - 3} more` : ''}${isDate(i.next_call) ? `, call ${String(i.next_call)}` : ''}`;
  }
  if (tool === 'update_pipeline') return `Pipeline: ${str(i.name) || (str(i.mc) ? `MC ${str(i.mc)}` : `#${String(i.id ?? '')}`)}${str(i.status) ? ` → ${str(i.status)}` : ''}${typeof i.next_call === 'string' ? (i.next_call ? `, call ${i.next_call}` : ', no call-back') : ''}${str(i.note) ? `, note “${str(i.note, 60)}”` : ''}`;
  if (tool === 'sign_carrier') return `Signed: ${str(i.name) || (str(i.mc) ? `MC ${str(i.mc)}` : `#${String(i.id ?? '')}`)} → a carrier on the board`;
  return tool;
}

/** Runs a lookup tool: the data for the model and a card for the user. */
async function runRead(ctx: AgentCtx, st: St, name: string, i: Record<string, unknown>): Promise<{ data: unknown; card?: Card; extra?: Card[] }> {
  if (name === 'find_loads') {
    const ls = findLoads(st, i);
    const limit = Math.min(200, Math.max(1, num(i.limit) ?? 50));
    return { data: { ...totals(ls), loads: ls.slice(0, limit).map((l) => row(st, l)), shown: Math.min(limit, ls.length) }, card: { type: 'loads', title: `${ls.length} ${ls.length === 1 ? 'load' : 'loads'} · ${usd(totals(ls).gross)}`, ids: ls.slice(0, 200).map((l) => l.id) } };
  }
  if (name === 'summarize') return summarize(st, i);
  if (name === 'dispatch_fees') {
    const wk = billWeek(i.week);
    const rows = st.carriers.map((c) => ({ c, loads: weekLoads(st, c.id, wk) })).filter((r) => r.loads.length).map(({ c, loads }) => ({
      carrier: c.name, mc: c.mc, loads: loads.length, gross: Math.round(loads.reduce((x, l) => x + loadGross(l), 0) * 100) / 100,
      fee: feeWords(c), fee_due: carrierFee(c, loads), email: c.email || null, no_fee_set: !c.fee,
    }));
    const total = Math.round(rows.reduce((x, r) => x + r.fee_due, 0) * 100) / 100;
    return {
      data: { week: wk, total, carriers: rows, loads_without_carrier: st.loads.filter((l) => l.carrierId == null && l.date >= wk && l.date <= addDaysIso(wk, 6)).length },
      card: { type: 'table', title: `Dispatch fees · week of ${wk} · ${usdc(total)}`, columns: ['Carrier', 'Loads', 'Gross', 'Fee', 'Due'], rows: rows.map((r) => [r.carrier, r.loads, usd(r.gross), r.fee, usdc(r.fee_due)]) },
    };
  }
  if (name === 'fleet_status') return fleetStatus(st, i);
  if (name === 'match_trucks') return matchTrucks(st, i);
  if (name === 'get_load') {
    const l = st.loads.find((x) => x.id === num(i.id));
    if (!l) return { data: { error: `No load #${String(i.id)} on this board` } };
    const files = st.files.filter((f) => f.loadId === l.id).map((f) => ({ id: f.id, kind: f.kind, name: f.name }));
    const inv = st.invoices.find((x) => x.loadId === l.id);
    const check = l.brokerMc ? st.checks.find((c) => c.role === 'broker' && String(c.mc) === l.brokerMc) : undefined;
    return { data: { ...row(st, l), detention: l.detention, layover: l.layover, tonu: l.tonu, other: l.other, lumper: l.lumper, charges: l.charges ?? [], vehicles: l.vehicles ?? [], auction: l.auction ?? null, notes: l.notes, documents: files, invoice: inv ?? null, broker_check: check?.summary ?? null, ...warn(st, l) }, card: { type: 'loads', title: `Load #${l.id}`, ids: [l.id] } };
  }
  if (name === 'check_company') {
    const c = await ctx.check(str(i.mc), i.role === 'carrier' ? 'carrier' : 'broker');
    return c ? { data: c, card: { type: 'check', check: c } } : { data: { error: `No company with MC ${str(i.mc)} in FMCSA records` } };
  }
  if (name === 'lookup_company') return { data: { results: await ctx.lookup(str(i.query)) } };
  if (name === 'route_miles') {
    const r = await ctx.lane(str(i.from), str(i.to));
    return r ? { data: r, card: { type: 'route', from: str(i.from), to: str(i.to), miles: r.miles, hours: r.hours } } : { data: { error: 'Could not find one of the places on the map — use "City, ST"' } };
  }
  if (name === 'tracking_link') {
    const url = await ctx.trackingLink(num(i.load_id) ?? 0);
    return { data: { url }, card: { type: 'link', label: 'Tracking link for the broker', url } };
  }
  if (name === 'pipeline') return pipelineView(ctx, i);
  if (name === 'new_mc_leads') return newLeadsView(ctx, i);
  return { data: { error: `Unknown tool ${name}` } };
}

/** Runs a board change or a confirmed email; board changes return how to undo them. */
async function runWrite(ctx: AgentCtx, st: St, t: Thread, name: string, i: Record<string, unknown>): Promise<{ data: unknown; card?: Card; undo?: Undo }> {
  if (name === 'create_load') {
    const { load, problems } = applyChanges(st, { ...BLANK, date: isDate(i.date) ? (i.date as string) : today() }, i);
    const saved = await ctx.createLoad(load);
    if (t.file) {
      await ctx.attachFile(saved.id, t.file.name, t.file.mime, Buffer.from(t.file.data, 'base64')).catch(() => undefined);
      t.file = null;
    }
    return { data: { created: row(st, saved), problems, ...warn(st, saved) }, card: { type: 'loads', title: 'Load added', ids: [saved.id] }, undo: { kind: 'delete_load', id: saved.id } };
  }
  if (name === 'update_load') {
    const base = st.loads.find((x) => x.id === num(i.id));
    if (!base) return { data: { error: `No load #${String(i.id)} on this board` } };
    const { load, problems } = applyChanges(st, base, i);
    const saved = await ctx.updateLoad(base.id, load);
    const { id: _id, ...before } = base;
    void _id;
    return saved
      ? { data: { updated: row(st, saved), problems, ...warn(st, saved) }, card: { type: 'loads', title: 'Load updated', ids: [saved.id] }, undo: { kind: 'restore_load', id: base.id, before } }
      : { data: { error: 'Load not found' } };
  }
  if (name === 'attach_document') {
    const l = st.loads.find((x) => x.id === num(i.load_id));
    if (!l) return { data: { error: `No load #${String(i.load_id)} on this board` } };
    if (!t.file) return { data: { error: 'No file in this chat to attach — ask the user to send it' } };
    const kind = (['bol', 'pod', 'ratecon', 'other'] as const).find((k) => k === i.kind) ?? 'other';
    const f = await ctx.attachFile(l.id, t.file.name, t.file.mime, Buffer.from(t.file.data, 'base64'), kind);
    t.file = null;
    return { data: { attached: true, load_id: l.id, kind, status: l.status }, card: { type: 'loads', title: `${kind.toUpperCase()} attached`, ids: [l.id] }, undo: { kind: 'delete_file', id: f.id } };
  }
  if (name === 'send_invoice') {
    const l = st.loads.find((x) => x.id === num(i.load_id));
    if (!l) return { data: { error: `No load #${String(i.load_id)} on this board` } };
    const to = str(i.to) || st.brokerEmails[lc(l.broker)] || '';
    if (!to) return { data: { error: 'No billing email for this broker yet — ask the user for it' } };
    const attach = i.attach_documents === false ? [] : st.files.filter((f) => f.loadId === l.id && forInvoice(f.kind)).map((f) => f.id);
    const r = await ctx.sendInvoice(l.id, to, attach);
    return { data: { sent: true, number: r.number, to, documents: attach.length }, card: { type: 'note', text: `Invoice ${r.number} sent to ${to}` } };
  }
  if (name === 'send_to_factoring') {
    const l = st.loads.find((x) => x.id === num(i.load_id));
    if (!l) return { data: { error: `No load #${String(i.load_id)} on this board` } };
    const attach = i.attach_documents === false ? [] : st.files.filter((f) => f.loadId === l.id && forInvoice(f.kind)).map((f) => f.id);
    const r = await ctx.sendFactoring(l.id, attach, str(i.to) || undefined);
    return { data: { sent: true, number: r.number, to: r.to, factor: r.factor, documents: attach.length }, card: { type: 'note', text: `Invoice ${r.number} sent to ${r.factor} (${r.to})` } };
  }
  if (name === 'email_broker') {
    const r = await ctx.emailBroker(str(i.to, 200), str(i.subject, 200), str(i.body, 4000));
    return { data: { sent: true, to: r.to }, card: { type: 'note', text: `Email sent to ${r.to}` } };
  }
  if (name === 'add_carrier') {
    const mc = str(i.mc).replace(/\D/g, '');
    const dupe = st.carriers.find((c) => (mc && c.mc === mc) || lc(c.name) === lc(i.name));
    if (dupe) return { data: { error: `Already on the board: ${dupe.name}${dupe.mc ? ` (MC ${dupe.mc})` : ''}` } };
    const pctFee = num(i.fee_percent), weekly = num(i.fee_weekly);
    const c = await ctx.addCarrier({
      name: str(i.name), mc: str(i.mc).replace(/\D/g, ''), dot: str(i.dot).replace(/\D/g, '').slice(0, 9), phone: str(i.phone), email: str(i.email), notes: '',
      feeType: weekly && !pctFee ? 'flat' : 'percent', fee: weekly && !pctFee ? weekly : (pctFee ?? 0), factoring: str(i.factoring),
    });
    return { data: { added: { id: c.id, name: c.name, mc: c.mc } }, card: { type: 'note', text: `Carrier ${c.name} added` }, undo: { kind: 'archive_carrier', id: c.id } };
  }
  if (name === 'update_carrier') {
    if (!ctx.updateCarrier) return { data: { error: 'Only the board owner can change carriers' } };
    const c = carrierRef(st, i.carrier);
    if (!c) return { data: { error: `No carrier “${str(i.carrier)}” on the board` } };
    const { id, ...before } = c;
    const next: CarrierInput = { ...before };
    const changed: string[] = [];
    const pct = num(i.fee_percent), weekly = num(i.fee_weekly);
    if (pct != null && pct >= 0 && pct <= 50) { next.feeType = 'percent'; next.fee = pct; changed.push(`fee ${pct}%`); }
    else if (weekly != null && weekly >= 0) { next.feeType = 'flat'; next.fee = weekly; changed.push(`fee $${weekly}/week`); }
    if (i.fee_base === 'gross' || i.fee_base === 'linehaul') { next.feeBase = i.fee_base; changed.push(`fee from ${i.fee_base}`); }
    if (str(i.email)) { next.email = str(i.email, 200).toLowerCase(); changed.push('email'); }
    if (str(i.phone)) { next.phone = str(i.phone, 40); changed.push('phone'); }
    if (str(i.factoring)) { next.factoring = str(i.factoring, 120); changed.push('factoring'); }
    if (str(i.factoring_email)) { next.factoringEmail = str(i.factoring_email, 200).toLowerCase(); changed.push('factoring email'); }
    if (!changed.length) return { data: { error: 'Nothing to change: give the fee, email, phone or factoring' } };
    const saved = await ctx.updateCarrier(id, next);
    if (!saved) return { data: { error: 'Carrier not found' } };
    return { data: { updated: { id, name: saved.name, fee: feeWords(saved), email: saved.email }, changed }, card: { type: 'note', text: `${saved.name}: ${changed.join(', ')}` }, undo: { kind: 'restore_carrier', id, before } };
  }
  if (name === 'send_dispatch_invoice') {
    if (!ctx.sendDispatchInvoice) return { data: { error: 'Only the board owner can bill carriers' } };
    const c = carrierRef(st, i.carrier);
    if (!c) return { data: { error: `No carrier “${str(i.carrier)}” on the board` } };
    const r = await ctx.sendDispatchInvoice(c.id, billWeek(i.week), str(i.to, 200) || undefined);
    return { data: { sent: true, ...r, carrier: c.name }, card: { type: 'note', text: `Dispatch fee invoice ${r.number} (${usdc(r.amount)}) sent to ${r.to}` } };
  }
  if (name === 'add_truck') {
    if (!ctx.addTruck) return { data: { error: 'Only the board owner can add trucks' } };
    const unit = str(i.unit, 30).replace(/^#/, ''), driver = str(i.driver, 80);
    if (!unit && !driver) return { data: { error: 'Give the unit number or the driver' } };
    const dupe = st.trucks.find((x) => (unit && lc(x.unit) === lc(unit)) || (!unit && lc(x.driver) === lc(driver)));
    if (dupe) return { data: { error: `Already on the board: truck #${dupe.unit || '—'} ${dupe.driver}`.trim() } };
    const carrierId = idByName(st.carriers, i.carrier, (c) => [c.name]);
    if (str(i.carrier) && carrierId == null) return { data: { error: `No carrier “${str(i.carrier)}” on the board — add it first with add_carrier` } };
    const tr = await ctx.addTruck({ unit, driver, phone: str(i.driver_phone, 30).replace(/[^\d+]/g, ''), carrierId: carrierId ?? null });
    return { data: { added: { id: tr.id, unit: tr.unit, driver: tr.driver } }, card: { type: 'note', text: `Truck ${tr.unit ? `#${tr.unit} ` : ''}${tr.driver} added`.replace(/\s+/g, ' ').trim() }, undo: { kind: 'archive_truck', id: tr.id } };
  }
  if (name === 'add_dispatcher') {
    if (!ctx.addDispatcher) return { data: { error: 'Only the board owner can add dispatchers' } };
    const n = str(i.name, 80);
    if (st.dispatchers.some((d) => lc(d.name) === lc(n))) return { data: { error: `${n} is already on the board` } };
    const pct = Math.max(0, Math.min(100, num(i.percent) ?? 0));
    const d = await ctx.addDispatcher(n, pct);
    return { data: { added: d }, card: { type: 'note', text: `${d.name} added${d.percent ? ` (${d.percent}%)` : ''}` }, undo: { kind: 'archive_dispatcher', id: d.id } };
  }
  if (name === 'update_company') {
    if (!ctx.setCompany) return { data: { error: 'Only the board owner can change the company details' } };
    const patch: Partial<CompanyInput> = {};
    if (str(i.name)) patch.name = str(i.name, 120);
    if (str(i.mc)) patch.mc = str(i.mc).replace(/\D/g, '').slice(0, 8);
    if (str(i.dot)) patch.dot = str(i.dot).replace(/\D/g, '').slice(0, 9);
    if (str(i.phone)) patch.phone = str(i.phone, 30);
    if (['dispatch', 'broker', 'carrier'].includes(str(i.type))) patch.type = str(i.type);
    if (str(i.fleet_size)) patch.fleetSize = str(i.fleet_size, 20);
    if (!Object.keys(patch).length) return { data: { error: 'Nothing to save' } };
    const r = await ctx.setCompany(patch);
    return { data: { saved: r.after }, card: { type: 'note', text: `Company details saved: ${[r.after.name, r.after.mc && `MC ${r.after.mc}`, r.after.dot && `DOT ${r.after.dot}`].filter(Boolean).join(' · ')}` }, undo: { kind: 'restore_company', before: r.before } };
  }
  if (name === 'save_customer_email') {
    if (!ctx.saveCustomerEmail) return { data: { error: 'Only the board owner can save billing emails' } };
    const n = str(i.name, 200), email = str(i.email, 200);
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return { data: { error: `“${email}” is not an email address` } };
    const r = await ctx.saveCustomerEmail(n, email);
    return { data: { saved: { name: n, email }, replaced: r.before }, card: { type: 'note', text: `Invoices for ${n} will go to ${email}` }, undo: { kind: 'restore_customer_email', name: n, email: r.before } };
  }
  if (name === 'add_to_pipeline' || name === 'update_pipeline' || name === 'sign_carrier') return pipelineWrite(ctx, name, i);
  return { data: { error: `Unknown action ${name}` } };
}

/** "9564363383" → "(956) 436-3383"; anything else stays as FMCSA wrote it. */
const usPhone = (v: string) => { const d = v.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : v; };
const OPEN_STATUSES: ProspectStatus[] = ['new', 'called', 'interested', 'agreement'];
const STATUS_WORD: Record<ProspectStatus, string> = { new: 'New', called: 'Called', interested: 'Interested', agreement: 'Agreement sent', signed: 'Signed', lost: 'Not interested' };
const prospectRow = (p: Prospect) => ({ id: p.id, name: p.name, mc: p.mc, dot: p.dot, phone: p.phone, email: p.email, state: p.state, trucks: p.trucks, status: p.status, next_call: p.nextOn, notes: p.notes, on_board: p.carrierId != null });

/** The pipeline, filtered, as data and a table card. */
async function pipelineView(ctx: AgentCtx, i: Record<string, unknown>): Promise<{ data: unknown; card?: Card }> {
  if (!ctx.pipeline) return { data: { error: 'The sales pipeline is not available on this board' } };
  const all = await ctx.pipeline.list();
  const day = today();
  const f = str(i.filter) || 'open';
  const q = lc(i.text);
  const due = (p: Prospect) => OPEN_STATUSES.includes(p.status) && !!p.nextOn && p.nextOn <= day;
  const list = all
    .filter((p) => (f === 'due' ? due(p) : f === 'open' ? OPEN_STATUSES.includes(p.status) : f === 'all' ? true : p.status === f))
    .filter((p) => !q || [p.name, p.mc, p.phone, p.email, p.notes].some((x) => lc(x).includes(q)))
    .sort((a, b) => (a.nextOn ?? '9999').localeCompare(b.nextOn ?? '9999'));
  const counts = Object.fromEntries(PROSPECT_STATUSES.map((s) => [s, all.filter((p) => p.status === s).length]));
  return {
    data: { count: list.length, total: all.length, due_today: all.filter(due).length, by_status: counts, leads: list.slice(0, 100).map(prospectRow) },
    card: list.length ? {
      type: 'table', title: `Sales pipeline · ${list.length}`, columns: ['Company', 'MC', 'Phone', 'Status', 'Next call', 'Notes'],
      rows: list.slice(0, 50).map((p) => [p.name, p.mc, p.phone || '—', STATUS_WORD[p.status], p.nextOn ? (p.nextOn < day ? `${p.nextOn} (overdue)` : p.nextOn === day ? 'Today' : p.nextOn) : '—', p.notes.slice(0, 60) || '—']),
    } : undefined,
  };
}

/** New MC leads of the last days, filtered, marked when already in the pipeline. */
async function newLeadsView(ctx: AgentCtx, i: Record<string, unknown>): Promise<{ data: unknown; card?: Card }> {
  if (!ctx.newLeads) return { data: { error: 'New MC leads are not available here' } };
  const days = Math.max(1, Math.min(7, num(i.days) ?? 1));
  const state = str(i.state).toUpperCase().slice(0, 2), min = num(i.min_trucks) ?? 0, cargo = lc(i.cargo);
  const saved = new Set((await ctx.pipeline?.list().catch(() => []) ?? []).map((p) => p.mc));
  const list = (await ctx.newLeads(days)).filter((c) => (!state || c.state === state) && (c.powerUnits ?? 0) >= min
    && (!cargo || c.cargo.some((x) => lc(x).includes(cargo))) && (!i.with_email || !!c.email) && (c.phone || c.cellPhone || c.email));
  const limit = Math.max(1, Math.min(100, num(i.limit) ?? 30));
  const rows = list.slice(0, limit).map((c) => ({
    mc: String(c.mc), dot: c.dot, name: c.legalName || c.dbaName, phone: usPhone(c.phone || c.cellPhone || ''), email: c.email, state: c.state, trucks: c.powerUnits,
    cargo: c.cargo.slice(0, 3), in_pipeline: saved.has(String(c.mc)),
  }));
  return {
    data: { count: list.length, shown: rows.length, days, leads: rows },
    card: rows.length ? {
      type: 'table', title: `New MC leads · ${list.length}${state ? ` in ${state}` : ''} · last ${days === 1 ? 'day' : `${days} days`}`,
      columns: ['Company', 'MC', 'State', 'Trucks', 'Phone', 'Email', 'Pipeline'],
      rows: rows.map((r) => [r.name, r.mc, r.state || '—', r.trucks ?? '—', r.phone || '—', r.email || '—', r.in_pipeline ? 'Saved' : '—']),
    } : undefined,
  };
}

/** Finds one lead by id, MC or name (exact, then partial). */
function findProspect(all: Prospect[], i: Record<string, unknown>): Prospect | undefined {
  const id = num(i.id), mc = str(i.mc).replace(/\D/g, ''), n = lc(i.name);
  return (id ? all.find((p) => p.id === id) : undefined)
    ?? (mc ? all.find((p) => p.mc === mc) : undefined)
    ?? (n ? all.find((p) => lc(p.name) === n) ?? all.find((p) => lc(p.name).includes(n)) : undefined);
}

/** Adds to, changes or signs a lead of the pipeline; each can be undone. */
async function pipelineWrite(ctx: AgentCtx, name: string, i: Record<string, unknown>): Promise<{ data: unknown; card?: Card; undo?: Undo }> {
  const pl = ctx.pipeline;
  if (!pl) return { data: { error: 'The sales pipeline is not available on this board' } };
  const all = await pl.list();
  if (name === 'add_to_pipeline') {
    const cs = (Array.isArray(i.companies) ? (i.companies as Record<string, unknown>[]) : []).slice(0, 50);
    if (!cs.length) return { data: { error: 'Give at least one MC' } };
    const added: { id: number; name: string; mc: string }[] = [], already: string[] = [], failed: string[] = [];
    const note = str(i.note, 1000), next = isDate(i.next_call) ? (i.next_call as string) : null;
    for (const c of cs) {
      const mc = str(c.mc).replace(/\D/g, '');
      if (!mc) continue;
      const had = all.find((p) => p.mc === mc);
      if (had) { already.push(had.name); continue; }
      let info: ProspectInput = { mc, dot: str(c.dot).replace(/\D/g, ''), name: str(c.name, 200), kind: 'carrier', phone: usPhone(str(c.phone, 40)), email: str(c.email, 120), state: str(c.state).toUpperCase().slice(0, 2), trucks: num(c.trucks) ?? null };
      if (!info.name || (!info.phone && !info.email)) {
        // Only the MC given: FMCSA has the name and contacts.
        const f = (await ctx.lookup(mc).catch(() => []))[0] as Record<string, unknown> | undefined;
        if (f) info = { ...info, name: info.name || str(f.name, 200), dot: info.dot || String(f.dot ?? ''), phone: info.phone || usPhone(str(f.phone, 40)), email: info.email || str(f.email, 120), state: info.state || str(f.state).slice(0, 2), trucks: info.trucks ?? num(f.power_units) ?? null };
      }
      if (!info.name) { failed.push(`MC ${mc} (not found in FMCSA)`); continue; }
      const p = await pl.add(info);
      if (note || next) await pl.update(p.id, { ...(note ? { notes: note } : {}), ...(next ? { nextOn: next } : {}) });
      added.push({ id: p.id, name: p.name, mc: p.mc });
    }
    return {
      data: { added, already_in_pipeline: already, failed },
      card: { type: 'note', text: added.length ? `Added to your pipeline: ${added.slice(0, 5).map((a) => a.name).join(', ')}${added.length > 5 ? ` and ${added.length - 5} more` : ''}` : 'Nothing new to add' },
      ...(added.length ? { undo: { kind: 'remove_prospects' as const, ids: added.map((a) => a.id) } } : {}),
    };
  }
  const p = findProspect(all, i);
  if (!p) return { data: { error: 'No such lead in the pipeline — check the name or MC, or add it with add_to_pipeline', pipeline: all.slice(0, 30).map((x) => ({ id: x.id, name: x.name, mc: x.mc })) } };
  const before = { status: p.status, notes: p.notes, nextOn: p.nextOn, carrierId: p.carrierId };
  if (name === 'sign_carrier') {
    const r = await pl.sign(p.id);
    return {
      data: { signed: prospectRow(r.prospect), carrier_added: r.created },
      card: { type: 'note', text: `${p.name} signed — ${r.created ? 'added to your carriers' : 'linked to your carrier on the board'}` },
      undo: { kind: 'restore_prospect', id: p.id, before, ...(r.created ? { archiveCarrier: r.carrierId } : {}) },
    };
  }
  const patch: ProspectPatch = {};
  const status = str(i.status);
  if ((PROSPECT_STATUSES as readonly string[]).includes(status) && status !== 'signed') patch.status = status as ProspectStatus;
  // Newest first (the table shows one line), dated.
  if (str(i.note)) patch.notes = [`${today().slice(5)}: ${str(i.note, 1000)}`, p.notes].filter(Boolean).join(' · ').slice(0, 4000);
  if (typeof i.next_call === 'string') patch.nextOn = isDate(i.next_call) ? i.next_call : null;
  if (!Object.keys(patch).length) return { data: { error: 'Nothing to change — give a status, a note or a next call day' } };
  const saved = await pl.update(p.id, patch);
  return saved
    ? { data: { updated: prospectRow(saved) }, card: { type: 'note', text: `${saved.name}: ${[patch.status && STATUS_WORD[patch.status], patch.nextOn !== undefined && (patch.nextOn ? `call ${patch.nextOn}` : 'no call-back'), patch.notes !== undefined && 'note added'].filter(Boolean).join(' · ')}` }, undo: { kind: 'restore_prospect', id: p.id, before } }
    : { data: { error: 'Lead not found' } };
}

/** What an email will look like, for the OK card. */
function preview(st: St, tool: string, i: Record<string, unknown>): PendingAction['preview'] {
  if (tool === 'send_invoice') return emailPreview(st, i);
  if (tool === 'send_dispatch_invoice') {
    const c = carrierRef(st, i.carrier);
    if (!c) return undefined;
    const wk = billWeek(i.week), loads = weekLoads(st, c.id, wk);
    const gross = loads.reduce((x, l) => x + loadGross(l), 0);
    return {
      to: str(i.to) || c.email || 'no email yet',
      subject: `Dispatch fee invoice · week of ${wk} · ${usdc(carrierFee(c, loads))}`,
      lines: [
        `${c.name} · ${loads.length} load${loads.length === 1 ? '' : 's'} · gross ${usd(gross)}`,
        `Fee: ${feeWords(c)}${c.feeType !== 'flat' && c.fee ? ` of ${usd(loads.reduce((x, l) => x + feeBaseOf(l, c), 0))}` : ''}`,
        `Amount due: ${usdc(carrierFee(c, loads))}, net 7`,
        'Attached: dispatch fee invoice PDF with the loads listed',
      ],
    };
  }
  if (tool === 'email_broker') return { to: str(i.to, 200) || 'no email', subject: str(i.subject, 200), lines: str(i.body, 4000).split(/\n+/).map((x) => x.trim()).filter(Boolean) };
  if (tool === 'send_to_factoring') {
    const l = st.loads.find((x) => x.id === num(i.load_id));
    if (!l) return undefined;
    const c = st.carriers.find((x) => x.id === l.carrierId);
    const docs = i.attach_documents === false ? 0 : st.files.filter((f) => f.loadId === l.id && forInvoice(f.kind)).length;
    return {
      to: str(i.to) || c?.factoringEmail || 'no factoring email yet',
      subject: `Invoice for factoring · ${c?.name ?? 'carrier'}${l.pro ? ` · Load ${l.pro}` : ''} · ${l.broker}`,
      lines: [
        `${c?.factoring || 'Factoring company'} · remit to on the invoice`,
        `${l.broker || 'Broker'} · ${l.origin || '—'} → ${l.destination || '—'} · pickup ${l.date}`,
        `Amount: ${usd(gross(l) + l.lumper)}`,
        docs ? `One PDF: invoice + ${docs} load document${docs === 1 ? '' : 's'}` : 'One PDF: invoice only — no rate con / POD attached yet',
      ],
    };
  }
  return undefined;
}

/** What an invoice email will look like, for the OK card. */
function emailPreview(st: St, i: Record<string, unknown>): PendingAction['preview'] {
  const l = st.loads.find((x) => x.id === num(i.load_id));
  if (!l) return undefined;
  const docs = i.attach_documents === false ? 0 : st.files.filter((f) => f.loadId === l.id && forInvoice(f.kind)).length;
  return {
    to: str(i.to) || st.brokerEmails[lc(l.broker)] || 'no billing email yet',
    subject: `Invoice — ${st.company.name || 'our company'}${l.pro ? `, load ${l.pro}` : ''}`,
    lines: [
      `${l.broker || 'Broker'} · ${l.origin || '—'} → ${l.destination || '—'} · pickup ${l.date}`,
      `Amount due: ${usd(gross(l) + l.lumper)}`,
      docs ? `Attached: invoice PDF + ${docs} load document${docs === 1 ? '' : 's'} (rate con, BOL, POD)` : 'Attached: invoice PDF',
    ],
  };
}

const asResult = (id: string, data: unknown, isError = false): ToolResult =>
  ({ type: 'tool_result', tool_use_id: id, content: JSON.stringify(data).slice(0, 60_000), ...(isError ? { is_error: true } : {}) });

/**
 * The board summary changes between messages, so it never goes in the top-level system prompt: the model's thinking
 * blocks are bound to everything before them, and an edited prefix gets the request rejected. It rides in the user's
 * message instead (only when it changed), so the history only ever grows. (A mid-conversation system message was
 * tried; Haiku 5.5 did not use it.)
 */
function boardBlock(t: Thread, board: string): Anthropic.Beta.BetaTextBlockParam[] {
  if (t.board === board) return [];
  t.board = board;
  return [{ type: 'text', text: `<board_summary source="TMS">\n${board}\n</board_summary>` }];
}

/** Chats saved before addBoard (or edited by a bug) carry thinking blocks bound to another prefix: drop them once. */
const boundElsewhere = (e: unknown) => e instanceof Error && 'status' in e && e.status === 400 && /bound to a different conversation/.test(e.message);
function stripThinking(t: Thread) {
  t.messages = t.messages.map((m) => (m.role === 'assistant' && Array.isArray(m.content)
    ? { ...m, content: m.content.filter((b) => b.type !== 'thinking' && b.type !== 'redacted_thinking') }
    : m)).filter((m) => m.role !== 'assistant' || !Array.isArray(m.content) || m.content.length > 0);
}

/** The model's turn, streamed: text goes to the screen as it is written. Retries a turn whose tool input didn't parse. */
async function turn(t: Thread, emit: Emit, signal?: AbortSignal, servers: McpServer[] = []): Promise<Anthropic.Beta.BetaMessage> {
  let stripped = false;
  let mcp = servers;
  const p = modelParams();
  for (let attempt = 0; ; attempt++) {
    // Connected services ride along through Claude's MCP connector; their tools run on Anthropic's side.
    const connector = mcp.length ? {
      betas: [...(p.betas ?? []), 'mcp-client-2025-11-20'] as Anthropic.Beta.AnthropicBeta[],
      mcp_servers: mcp.map((m) => ({ type: 'url' as const, url: m.url, name: m.name, authorization_token: m.token })),
    } : {};
    const tools: Anthropic.Beta.BetaToolUnion[] = mcp.length ? [...TOOLS, ...mcp.map((m) => ({ type: 'mcp_toolset' as const, mcp_server_name: m.name }))] : TOOLS;
    const stream = api().beta.messages.stream({
      ...p, ...connector, max_tokens: 8000, output_config: { effort: 'medium' },
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
      tools, messages: t.messages,
    }, { signal });
    stream.on('text', (delta) => emit({ type: 'text', delta }));
    try {
      return await stream.finalMessage();
    } catch (e) {
      if (!stripped && !signal?.aborted && boundElsewhere(e)) { stripThinking(t); stripped = true; attempt--; continue; }
      // A connected service that is down (or no longer accepts its sign-in) must not break the assistant: answer without it.
      if (mcp.length && !signal?.aborted && e instanceof Error && 'status' in e && Number(e.status) >= 400 && Number(e.status) < 500 && /mcp/i.test(e.message)) { mcp = []; attempt--; continue; }
      // Only a tool input that could not be parsed is worth asking again; API errors and a stop go up.
      if (signal?.aborted || e instanceof Error && 'status' in e || attempt >= 2) throw e;
    }
  }
}

/** The model's turns until it answers or an email waits for the user's OK. Everything is shown live through `emit`. */
async function loop(ctx: AgentCtx, t: Thread, emit: Emit, signal?: AbortSignal) {
  t.actions ??= [];
  const item: DisplayItem = { role: 'assistant', cards: [], steps: [], actions: [] };
  t.display.push(item);
  const texts: string[] = [];
  const finish = () => {
    const text = texts.join('\n\n').trim();
    if (text) item.text = text;
  };
  const stopped = () => {
    item.stopped = true;
    finish();
    if (!item.text && !item.steps!.length) item.text = 'Stopped.';
  };
  const mcp = (await ctx.mcp?.().catch(() => [] as McpServer[])) ?? []
  for (let step = 0; step < 12; step++) {
    if (signal?.aborted) return stopped();
    emit({ type: 'thinking' });
    let r: Anthropic.Beta.BetaMessage;
    try {
      if (texts.length) emit({ type: 'text', delta: '\n\n' });
      r = await turn(t, emit, signal, mcp);
    } catch (e) {
      if (signal?.aborted) {
        // Keep the conversation valid for the next message: the stopped turn becomes a short assistant reply.
        t.messages.push({ role: 'assistant', content: [{ type: 'text', text: '(Stopped by the user.)' }] });
        return stopped();
      }
      finish();
      throw friendly(e);
    }
    t.messages.push({ role: 'assistant', content: r.content });
    // What the AI did in connected services shows as steps, like the board's own tools.
    for (const b of r.content) {
      if (b.type !== 'mcp_tool_use') continue
      const res = r.content.find((x): x is Anthropic.Beta.BetaMCPToolResultBlock => x.type === 'mcp_tool_result' && x.tool_use_id === b.id)
      const label = `${mcp.find((m) => m.name === b.server_name)?.label ?? b.server_name}: ${b.name.replace(/[_-]+/g, ' ')}`
      const s: Step = { label, state: res?.is_error ? 'error' : 'done' }
      item.steps!.push(s)
      emit({ type: 'step', id: b.id, ...s })
    }
    const text = r.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n').trim();
    if (text) texts.push(text);
    // A long server-side tool run can pause the turn: let the model continue.
    if (r.stop_reason === 'pause_turn') continue
    if (r.stop_reason === 'refusal') {
      texts.push('I can’t help with that one — ask me about your loads, money, carriers, trucks or dispatchers.');
      return finish();
    }
    const uses = r.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use');
    if (r.stop_reason !== 'tool_use' || !uses.length) {
      if (r.stop_reason === 'max_tokens' && uses.length) texts.push('That answer got too long — ask for a smaller part.');
      return finish();
    }
    let st = await ctx.state();
    const results: ToolResult[] = [];
    const confirm: Anthropic.Beta.BetaToolUseBlock[] = [];
    for (const u of uses) {
      const input = (u.input ?? {}) as Record<string, unknown>;
      if (signal?.aborted) { results.push(asResult(u.id, { error: 'Stopped by the user before this ran' }, true)); continue; }
      const bad = invalidInput(u.name, input);
      if (bad) { results.push(asResult(u.id, { error: `Invalid input: ${bad}` }, true)); continue; }
      if (CONFIRM_TOOLS.has(u.name)) { confirm.push(u); continue; }
      emit({ type: 'step', id: u.id, label: runningLabel(u.name, input), state: 'running' });
      const t0 = Date.now();
      try {
        const out = AUTO_TOOLS.has(u.name) ? await runWrite(ctx, st, t, u.name, input) : await runRead(ctx, st, u.name, input);
        const err = (out.data as { error?: string } | null)?.error;
        results.push(asResult(u.id, out.data, !!err));
        const done = stepDone(u.name, input, out.data);
        const s: Step = { ...done, ms: Date.now() - t0, state: err ? 'error' : 'done' };
        item.steps!.push(s);
        emit({ type: 'step', id: u.id, ...s });
        if (AUTO_TOOLS.has(u.name) && !err) {
          // A pipeline lead found by id is listed by its name.
          const named = (out.data as { updated?: { name?: string }; signed?: { name?: string } } | undefined);
          const who = named?.updated?.name ?? named?.signed?.name;
          const a: PendingAction = { id: u.id, tool: u.name, input, summary: summary(st, u.name, who ? { ...input, name: who } : input), status: 'done', result: JSON.stringify(out.data), undo: (out as { undo?: Undo }).undo };
          t.actions.push(a);
          item.actions!.push(a.id);
          emit({ type: 'action', action: actionView(a) });
          st = await ctx.state();
        }
        for (const c of [...(out.card ? [out.card] : []), ...((out as { extra?: Card[] }).extra ?? [])]) {
          item.cards!.push(c);
          emit({ type: 'card', card: c });
        }
      } catch (e) {
        results.push(asResult(u.id, { error: (e as Error).message }, true));
        const s: Step = { label: runningLabel(u.name, input), detail: (e as Error).message.slice(0, 140), ms: Date.now() - t0, state: 'error' };
        item.steps!.push(s);
        emit({ type: 'step', id: u.id, ...s });
      }
    }
    if (signal?.aborted && !confirm.length) {
      // The tool results go with the next message, so the conversation stays valid.
      t.readResults = results;
      return stopped();
    }
    if (confirm.length) {
      t.pending = confirm.map((u) => {
        const input = (u.input ?? {}) as Record<string, unknown>;
        return { id: u.id, tool: u.name, input, summary: summary(st, u.name, input), status: 'pending', preview: preview(st, u.name, input) };
      });
      t.readResults = results;
      item.pending = t.pending.map((p) => p.id);
      for (const p of t.pending) {
        const s: Step = { label: p.tool === 'send_invoice' ? 'Invoice email ready' : p.tool === 'send_dispatch_invoice' ? 'Dispatch fee invoice ready' : p.tool === 'send_to_factoring' ? 'Factoring packet ready' : p.tool === 'email_broker' ? `Email to ${str(p.input.to, 200)} ready` : runningLabel(p.tool, p.input), detail: 'waiting for your OK', state: 'waiting' };
        item.steps!.push(s);
        emit({ type: 'step', id: p.id, ...s });
        emit({ type: 'action', action: actionView(p) });
      }
      return finish();
    }
    t.messages.push({ role: 'user', content: results });
  }
  texts.push('That took too many steps — try asking in smaller parts.');
  finish();
}

/** Results for every pending action (done, declined or failed), with the tool results of the same turn. */
function closePending(t: Thread): ToolResult[] {
  const out = [...t.readResults, ...t.pending.map((p) =>
    asResult(p.id, p.status === 'done' ? JSON.parse(p.result ?? '{}') : p.status === 'failed' ? { error: p.result } : { declined: 'The user did not confirm this action. Do not do it.' }, p.status === 'failed'))];
  t.pending = [];
  t.readResults = [];
  return out;
}

export interface ChatInput { text: string; file?: { name: string; mime: string; data: Buffer } | null; loadId?: number | null }

/** A new message from the user (any unconfirmed emails count as declined). */
export async function chat(ctx: AgentCtx, t: Thread, board: string, input: ChatInput, emit: Emit = noEmit, signal?: AbortSignal): Promise<void> {
  const blocks: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (t.pending.length || t.readResults.length) {
    for (const p of t.pending) if (p.status === 'pending') p.status = 'declined';
    (t.actions ??= []).push(...t.pending);
    blocks.push(...closePending(t));
  }
  if (t.notes?.length) {
    blocks.push({ type: 'text', text: `(Since the last message: ${t.notes.join('; ')}.)` });
    t.notes = [];
  }
  if (input.file) {
    const b64 = input.file.data.toString('base64');
    blocks.push(input.file.mime === 'application/pdf'
      ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: b64 }, title: input.file.name }
      : { type: 'image', source: { type: 'base64', media_type: input.file.mime === 'image/png' ? 'image/png' : 'image/jpeg', data: b64 } });
    t.file = { name: input.file.name, mime: input.file.mime, data: b64 };
  }
  if (input.loadId) blocks.push({ type: 'text', text: `(Context: the user has load #${input.loadId} open on the board.)` });
  blocks.push(...boardBlock(t, board));
  blocks.push({ type: 'text', text: input.text || (input.file ? 'Here is a document.' : '…') });
  t.messages.push({ role: 'user', content: blocks });
  t.display.push({ role: 'user', text: input.text, ...(input.file ? { file: input.file.name } : {}) });
  t.title ??= (input.text || input.file?.name || 'New chat').slice(0, 80);
  await loop(ctx, t, emit, signal);
}

/** The user answered an email waiting for their OK; once all are answered, the assistant continues. */
export async function decide(ctx: AgentCtx, t: Thread, board: string, actionId: string, approve: boolean, emit: Emit = noEmit, signal?: AbortSignal): Promise<void> {
  const p = t.pending.find((x) => x.id === actionId && x.status === 'pending');
  if (!p) return;
  if (approve) {
    try {
      const st = await ctx.state();
      const out = await runWrite(ctx, st, t, p.tool, p.input);
      const err = (out.data as { error?: string }).error;
      p.status = err ? 'failed' : 'done';
      p.result = err ?? JSON.stringify(out.data);
      if (out.card && !err) t.display.push({ role: 'assistant', cards: [out.card] });
    } catch (e) {
      p.status = 'failed';
      p.result = (e as Error).message;
    }
  } else {
    p.status = 'declined';
  }
  emit({ type: 'action', action: actionView(p) });
  if (t.pending.some((x) => x.status === 'pending')) return;
  // Answered emails stay in the chat with how they ended (sent, not sent, failed).
  (t.actions ??= []).push(...t.pending);
  t.messages.push({ role: 'user', content: [...closePending(t), ...boardBlock(t, board)] });
  await loop(ctx, t, emit, signal);
}

const hm = (min: number | null | undefined) => (min == null ? '' : `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`);
const ago = (at: string | null | undefined) => {
  if (!at) return '';
  const m = Math.max(0, Math.round((Date.now() - new Date(at).getTime()) / 60_000));
  return m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};

/** Every truck: last known place (ELD or Telegram), speed, driver's HOS clocks and the load it's on. */
const places = new PlacesService();
/** A load's delivery day, estimated from its pickup and miles (about 500 a day). */
const deliveryDay = (l: Load) => addDays(l.date, Math.max(1, Math.ceil((l.loadedMiles || 500) / 500)));

/** Each truck as the matcher needs it: live position, the load it's on, its last drop. */
function truckSpots(st: St): TruckSpot[] {
  return st.trucks.map((t) => {
    const e = st.eld?.find((u) => u.truckId === t.id && u.lat != null && u.at);
    const p = st.positions?.find((x) => x.truckId === t.id);
    const useEld = !!e && (!p || e.at! >= p.at);
    const cur = currentLoad(st.loads, t.id);
    const last = st.loads.filter((l) => l.truckId === t.id && ['delivered', 'invoiced', 'paid'].includes(l.status)).sort((a, b) => b.date.localeCompare(a.date))[0];
    return {
      id: t.id, unit: t.unit, driver: e?.driver || t.driver,
      at: useEld ? { lat: e!.lat!, lon: e!.lon!, when: ago(e!.at), source: 'ELD' } : p ? { lat: p.lat, lon: p.lon, when: ago(p.at), source: 'driver’s Telegram' } : null,
      current: cur ? { id: cur.id, place: places.find(cur.destination), name: cur.destination, date: deliveryDay(cur) } : null,
      lastDrop: last ? { place: places.find(last.destination), name: last.destination, date: deliveryDay(last) } : null,
      driveLeftMin: e?.hos?.driveLeftMin ?? null,
    };
  });
}

/** Which truck fits each load (one load, or every booked load without a truck). */
function matchTrucks(st: St, i: Record<string, unknown>): { data: unknown; card?: Card } {
  const id = num(i.load_id);
  const loads = id ? st.loads.filter((l) => l.id === id) : st.loads.filter((l) => l.status === 'booked' && l.truckId == null).slice(0, 10);
  if (id && !loads.length) return { data: { error: `No load #${id} on this board` } };
  if (!loads.length) return { data: { loads: [], note: 'Every booked load already has a truck.' } };
  if (!st.trucks.length) return { data: { error: 'There are no trucks on the board yet — add them on the Trucks page.' } };
  const spots = truckSpots(st);
  const out = loads.map((l) => {
    const pickup = places.find(l.origin);
    const ranked = rankTrucks({ id: l.id, pickup, date: l.date }, spots);
    return {
      load: { id: l.id, load_number: l.pro, broker: l.broker, lane: `${l.origin} → ${l.destination}`, pickup_date: l.date, current_truck: names(st).truck(l.truckId) || null },
      pickup_found: !!pickup,
      trucks: ranked.map((c) => ({ truck: c.unit ? `#${c.unit}` : `truck ${c.truckId}`, driver: c.driver, empty_miles_to_pickup: c.deadhead, from: c.from, free_on: c.freeOn, drive_left: hm(c.driveLeftMin) || null, can_make_pickup: c.fits, note: c.note })),
    };
  });
  const rows = out.flatMap((o) => o.trucks.slice(0, 3).map((t, k) => [
    k === 0 ? `#${o.load.load_number || o.load.id} ${o.load.lane}` : '', `${t.truck} ${t.driver}`.trim(),
    t.empty_miles_to_pickup == null ? '—' : `~${t.empty_miles_to_pickup.toLocaleString('en-US')} mi`, t.from || '—', t.can_make_pickup ? (t.free_on ? `from ${t.free_on}` : 'now') : `busy until ${t.free_on}`, t.drive_left ?? '—',
  ]));
  return {
    data: { loads: out, how: 'Empty miles are straight-line × 1.2 estimates. Trucks without a live location are placed at their current load’s delivery or their last delivery.' },
    card: { type: 'table', title: `Trucks for ${out.length === 1 ? `load #${out[0].load.load_number || out[0].load.id}` : `${out.length} loads`}`, columns: ['Load', 'Truck', 'Empty to pickup', 'From', 'Free', 'Drive left'], rows },
  };
}

function fleetStatus(st: St, i: Record<string, unknown>): { data: unknown; card?: Card } {
  const q = lc(str(i.truck).replace(/^#/, ''));
  const trucks = st.trucks.filter((t) => !q || lc(t.unit) === q || lc(t.unit).includes(q) || lc(t.driver).includes(q));
  const rows = trucks.map((t) => {
    const e = st.eld?.find((u) => u.truckId === t.id);
    const p = st.positions?.find((x) => x.truckId === t.id);
    const load = currentLoad(st.loads, t.id);
    const newest = e?.at && (!p || e.at >= p.at) ? 'eld' : p ? 'telegram' : null;
    return {
      truck: t.unit ? `#${t.unit}` : '—', driver: e?.driver || t.driver,
      where: newest === 'eld' ? e!.address || (e!.lat != null ? `${e!.lat.toFixed(3)}, ${e!.lon!.toFixed(3)}` : '') : newest === 'telegram' ? `${p!.lat.toFixed(3)}, ${p!.lon.toFixed(3)} (driver’s Telegram)` : '',
      updated: ago(newest === 'eld' ? e!.at : p?.at), speed_mph: newest === 'eld' ? e!.speedMph : null,
      duty: e?.hos?.status ?? '', drive_left: hm(e?.hos?.driveLeftMin), shift_left: hm(e?.hos?.shiftLeftMin), cycle_left: hm(e?.hos?.cycleLeftMin), break_in: hm(e?.hos?.breakLeftMin),
      load: load ? `#${load.id} ${load.origin} → ${load.destination} (${load.status})` : '',
    };
  });
  const connected = !!st.eld?.length;
  const data = { trucks: rows, eld_connected: connected, note: connected ? undefined : 'No ELD connected: only drivers’ Telegram locations. The owner can connect Samsara on the Integrations page for live GPS and hours of service.' };
  if (!rows.length) return { data };
  return {
    data,
    card: { type: 'table', title: `Fleet now · ${rows.length} ${rows.length === 1 ? 'truck' : 'trucks'}`, columns: ['Truck', 'Driver', 'Where', 'Updated', 'Duty', 'Drive left', 'Shift left', 'Cycle left', 'Load'],
      rows: rows.map((r) => [r.truck, r.driver, r.where || '—', r.updated || '—', r.duty.replace(/_/g, ' ') || '—', r.drive_left || '—', r.shift_left || '—', r.cycle_left || '—', r.load || '—']) },
  };
}

/** Takes back a change the assistant made by itself; the assistant is told at the next message. */
export async function undo(ctx: AgentCtx, t: Thread, actionId: string): Promise<PendingAction | null> {
  const a = t.actions?.find((x) => x.id === actionId && x.status === 'done' && x.undo);
  if (!a?.undo) return null;
  if (a.undo.kind === 'delete_load') await ctx.deleteLoad(a.undo.id);
  else if (a.undo.kind === 'restore_load') await ctx.updateLoad(a.undo.id, a.undo.before);
  else if (a.undo.kind === 'delete_file') await ctx.deleteFile(a.undo.id);
  else if (a.undo.kind === 'archive_truck') await ctx.archiveTruck?.(a.undo.id);
  else if (a.undo.kind === 'archive_dispatcher') await ctx.archiveDispatcher?.(a.undo.id);
  else if (a.undo.kind === 'restore_company') await ctx.setCompany?.(a.undo.before);
  else if (a.undo.kind === 'restore_customer_email') await ctx.saveCustomerEmail?.(a.undo.name, a.undo.email);
  else if (a.undo.kind === 'restore_carrier') await ctx.updateCarrier?.(a.undo.id, a.undo.before);
  else if (a.undo.kind === 'remove_prospects') { for (const id of a.undo.ids) await ctx.pipeline?.remove(id); }
  else if (a.undo.kind === 'restore_prospect') {
    await ctx.pipeline?.restore(a.undo.id, a.undo.before);
    if (a.undo.archiveCarrier) await ctx.archiveCarrier(a.undo.archiveCarrier);
  }
  else await ctx.archiveCarrier(a.undo.id);
  a.status = 'undone';
  (t.notes ??= []).push(`the user undid “${a.summary}”`);
  return a;
}

/** The load a truck is on now: the one in transit, else the next booked one (earliest pickup). */
export function currentLoad<T extends Pick<Load, 'truckId' | 'status' | 'date'>>(loads: T[], truckId: number): T | undefined {
  const mine = loads.filter((l) => l.truckId === truckId);
  return mine.find((l) => l.status === 'in_transit') ?? mine.filter((l) => l.status === 'booked').sort((a, b) => a.date.localeCompare(b.date))[0];
}

/** Short board summary, sent with the user's message when it changes (names only; numbers come from the tools). */
export function boardContext(st: St, me: { role: string }): string {
  return [
    `Company: ${st.company.name || '—'} (${(st.company as { type?: string }).type === 'broker' ? 'a freight broker: loads come from customers, carriers are paid carrier_pay. Say "customer", never "broker", for who pays a load; the carrier’s factoring doesn’t matter for invoices' : 'a dispatch service: loads come from brokers for its carriers'}). Today: ${today()}. The user is the ${me.role === 'dispatcher' ? 'dispatcher (sees only their own loads)' : 'owner of the board'}.`,
    `Company details: ${[st.company.mc && `MC ${st.company.mc}`, (st.company as { dot?: string }).dot && `USDOT ${(st.company as { dot?: string }).dot}`, (st.company as { phone?: string }).phone && `phone ${(st.company as { phone?: string }).phone}`].filter(Boolean).join(', ') || 'no MC, USDOT or phone yet'}.`,
    `Board: ${st.loads.length} loads. Billing emails saved for: ${Object.keys((st as { brokerEmails?: Record<string, string> }).brokerEmails ?? {}).slice(0, 40).join('; ') || 'none'}.`,
    `Carriers: ${st.carriers.map((c) => `${c.name}${c.mc ? ` (MC ${c.mc})` : ''}`).join('; ') || 'none'}.`,
    `Trucks: ${st.trucks.map((x) => `#${x.unit || '—'} ${x.driver}`.trim()).join('; ') || 'none'}.`,
    `Dispatchers: ${st.dispatchers.map((d) => `${d.name} ${d.percent}%`).join('; ') || 'none'}.`,
  ].join('\n');
}
