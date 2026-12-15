import Anthropic from '@anthropic-ai/sdk';
import { afterEach, describe, expect, it } from 'vitest';
import { setAiClient } from './ai.js';
import { chat, decide, newThread, undo, type AgentCtx } from './ai-agent.js';
import type { CarrierInput } from './crm.store.js';
import type { CrmCarrier, CrmState, CrmUser, Load } from './crm.types.js';
import { buildDispatchInvoicePdf, dispatchInvoiceData, mondayOf } from './dispatch-invoice.js';

const day = (offset: number, from = new Date()) => { const d = new Date(from); d.setUTCDate(d.getUTCDate() + offset); return d.toISOString().slice(0, 10); };
const lastMonday = day(-7, new Date(mondayOf(new Date().toISOString().slice(0, 10)) + 'T12:00:00Z'));

const load = (id: number, date: string, rate: number, carrierId: number | null, extra: Partial<Load> = {}): Load => ({
  id, date, carrierId, dispatcherId: null, broker: `Broker ${id}`, pro: `P${id}`, origin: 'Dallas, TX', destination: 'Atlanta, GA', rate,
  detention: 0, layover: 0, tonu: 0, other: 0, lumper: 0, charges: [], status: 'delivered', loadedMiles: 800, emptyMiles: 0, truckId: null, notes: '', ...extra,
} as unknown as Load);
const carrier = (o: Partial<CrmCarrier> = {}): CrmCarrier => ({
  id: 7, name: 'Mpt transport LLC', mc: '1427295', dot: '3900001', phone: '', email: 'mpt@x.example', notes: '', feeType: 'percent', fee: 3, factoring: '', feeBase: 'gross', ...o,
});
const user = { id: 1, name: 'Hector Torres', email: 'corporate@dfyou.example' } as CrmUser;
const state = (c: CrmCarrier, loads: Load[]) => ({
  company: { name: 'DFYOU LLC', type: 'dispatch', mc: '', dot: '', phone: '9284334167', fleetSize: '' }, carriers: [c], loads, trucks: [], dispatchers: [],
}) as unknown as CrmState;

describe('dispatch fee invoice', () => {
  const week = [load(1, lastMonday, 9000, 7), load(2, day(2, new Date(lastMonday + 'T12:00:00Z')), 1200, 7, { detention: 150 }), load(3, day(6, new Date(lastMonday + 'T12:00:00Z')), 5800, 7)];
  const outside = [load(4, day(7, new Date(lastMonday + 'T12:00:00Z')), 5000, 7), load(5, lastMonday, 4000, 8)];

  it('bills the carrier its percent of the week’s gross, only for that week and that carrier', () => {
    const d = dispatchInvoiceData(state(carrier(), [...week, ...outside]), user, 7, day(3, new Date(lastMonday + 'T12:00:00Z')));
    expect(d.week.from).toBe(lastMonday);
    expect(d.loads.map((l) => l.pro)).toEqual(['P1', 'P2', 'P3']);
    expect(d.gross).toBe(16150);
    expect(d.fee).toBe(484.5);
    expect(d.feeLine).toBe('Dispatch fee (3% of gross)');
    expect(d.number).toBe(`DF-${lastMonday.slice(2).replace(/-/g, '')}-007`);
    expect(d.from.name).toBe('DFYOU LLC');
    expect(d.billTo).toMatchObject({ name: 'Mpt transport LLC', mc: '1427295', email: 'mpt@x.example' });
  });

  it('linehaul-only and flat weekly fees', () => {
    expect(dispatchInvoiceData(state(carrier({ feeBase: 'linehaul' }), week), user, 7, lastMonday).fee).toBe(480);
    expect(dispatchInvoiceData(state(carrier({ feeType: 'flat', fee: 250 }), week), user, 7, lastMonday).fee).toBe(250);
  });

  it('says what is missing instead of billing $0', () => {
    expect(() => dispatchInvoiceData(state(carrier({ fee: 0 }), week), user, 7, lastMonday)).toThrow(/Set Mpt transport LLC’s dispatch fee first/);
    expect(() => dispatchInvoiceData(state(carrier(), []), user, 7, lastMonday)).toThrow(/has no loads in the week/);
  });

  it('makes a PDF, over several pages when the week is long', async () => {
    const many = Array.from({ length: 40 }, (_, i) => load(100 + i, day(i % 7, new Date(lastMonday + 'T12:00:00Z')), 1000 + i, 7, { broker: 'A very long broker name that does not fit the column LLC' }));
    const pdf = await buildDispatchInvoicePdf(dispatchInvoiceData(state(carrier(), many), user, 7, lastMonday));
    expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(1500);
  });
});

// The assistant, asked the way Hector asked it.
type Block = { type: 'text'; text: string } | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> };
const text = (t: string): Block => ({ type: 'text', text: t });
const tool = (id: string, name: string, input: Record<string, unknown>): Block => ({ type: 'tool_use', id, name, input });
function sse(content: Block[]): string {
  const ev = (type: string, data: object) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  let out = ev('message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 0 } } });
  content.forEach((b, index) => {
    if (b.type === 'text') {
      out += ev('content_block_start', { index, content_block: { type: 'text', text: '' } });
      out += ev('content_block_delta', { index, delta: { type: 'text_delta', text: b.text } });
    } else {
      out += ev('content_block_start', { index, content_block: { type: 'tool_use', id: b.id, name: b.name, input: {} } });
      out += ev('content_block_delta', { index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(b.input) } });
    }
    out += ev('content_block_stop', { index });
  });
  out += ev('message_delta', { delta: { stop_reason: content.some((b) => b.type === 'tool_use') ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } });
  return out + ev('message_stop', {});
}
function fakeApi(responses: Block[][]) {
  const fetch = (async () => new Response(sse(responses.shift()!), { headers: { 'content-type': 'text/event-stream' } })) as unknown as typeof globalThis.fetch;
  setAiClient(new Anthropic({ apiKey: 'test', fetch, maxRetries: 0 }));
}
afterEach(() => setAiClient(null));

describe('AI assistant bills a carrier its dispatch fee', () => {
  it('shows what is owed, sets the missing fee, sends the invoice after the OK; the fee change can be undone', async () => {
    let c = carrier({ fee: 0, email: '' });
    const loads = [load(11, lastMonday, 9000, 7), load(12, lastMonday, 1200, 7), load(13, day(1, new Date(lastMonday + 'T12:00:00Z')), 5800, 7)];
    const sent: { carrierId: number; week: string; to?: string }[] = [];
    const ctx = {
      state: async () => ({ ...state(c, loads), checks: [], files: [], invoices: [], brokerEmails: {}, drivers: [], positions: [] }),
      check: async () => null, lane: async () => null, lookup: async () => [],
      createLoad: async (l: unknown) => l, updateLoad: async () => null, sendInvoice: async () => { throw new Error('a broker invoice must not be sent'); },
      sendFactoring: async () => ({ number: '', to: '', factor: '' }), emailBroker: async (to: string) => ({ to }), addCarrier: async (x: CarrierInput) => ({ ...x, id: 1 }),
      trackingLink: async () => '', attachFile: async () => ({ id: 1 }), deleteLoad: async () => undefined, deleteFile: async () => undefined, archiveCarrier: async () => undefined,
      updateCarrier: async (id: number, x: CarrierInput) => { c = { ...x, id }; return c; },
      sendDispatchInvoice: async (carrierId: number, week: string, to?: string) => { sent.push({ carrierId, week, to }); return { number: 'DF-1', to: to ?? c.email, amount: 480, loads: 3, week }; },
    } as unknown as AgentCtx;

    const t = newThread();
    fakeApi([
      [tool('f', 'dispatch_fees', {})],
      [tool('u', 'update_carrier', { carrier: 'mpt transport', fee_percent: 3 }), tool('s', 'send_dispatch_invoice', { carrier: 'MC 1427295', to: 'jose.mart@dfyou.example' })],
      [text('**Mpt owes you $480 for last week.** The invoice is ready to send.')],
    ]);
    await chat(ctx, t, 'board', { text: 'quiero cobrarle mi comision al carrier, 3% para mpt' });
    const table = t.display.at(-1)!.cards!.find((x) => x.type === 'table') as { title: string; rows: unknown[][] };
    expect(table.title).toContain(`week of ${lastMonday}`);
    expect(table.rows[0]).toEqual(['Mpt transport LLC', 3, '$16,000', 'no fee set', '$0.00']);
    expect(c.fee).toBe(3);
    const pending = t.pending.find((p) => p.tool === 'send_dispatch_invoice')!;
    expect(pending.summary).toBe(`Email Mpt transport LLC its dispatch fee invoice for the week of ${lastMonday}: $480.00 (3 loads) to jose.mart@dfyou.example`);
    expect(pending.preview?.lines).toContain('Amount due: $480.00, net 7');
    expect(sent).toEqual([]);

    fakeApi([[text('Sent.')]]);
    await decide(ctx, t, 'board', pending.id, true);
    expect(sent).toEqual([{ carrierId: 7, week: lastMonday, to: 'jose.mart@dfyou.example' }]);

    await undo(ctx, t, 'u');
    expect(c.fee).toBe(0);
  });
});
