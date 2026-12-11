import Anthropic from '@anthropic-ai/sdk';
import { afterEach, describe, expect, it } from 'vitest';
import { setAiClient } from './ai.js';
import { chat, newThread, undo, type AgentCtx } from './ai-agent.js';
import type { Prospect, ProspectInput, ProspectPatch } from './prospects.store.js';
import type { Carrier } from '../fmcsa/fmcsa.types.js';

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

const lead = (mc: number, state: string, trucks: number): Carrier => ({
  mc, dot: String(mc + 1), legalName: `CO ${mc} LLC`, dbaName: '', phone: '(214) 555-0100', cellPhone: '', fax: '', email: `co${mc}@x.example`, usdotStatus: 'ACTIVE',
  entityTypes: 'C', operation: 'A', state, powerUnits: trucks, trucks, drivers: trucks, cdlDrivers: null, addedOn: null, officers: [], physicalAddress: '', mailingAddress: '',
  mcs150Date: null, mileage: null, mileageYear: '', safetyRating: '', safetyRatingDate: null, hazmat: false, cargo: ['General Freight'],
} as unknown as Carrier);

function ctxWithPipeline() {
  const list: Prospect[] = [];
  const carriers: number[] = [], archived: number[] = [];
  let id = 0;
  const pipeline: NonNullable<AgentCtx['pipeline']> = {
    list: async () => list.map((p) => ({ ...p })),
    add: async (p: ProspectInput) => { const x: Prospect = { ...p, id: ++id, status: 'new', notes: '', nextOn: null, carrierId: null, createdAt: '', updatedAt: '' }; list.push(x); return { ...x }; },
    update: async (i: number, patch: ProspectPatch) => { const x = list.find((p) => p.id === i)!; Object.assign(x, patch); return { ...x }; },
    remove: async (i: number) => { list.splice(list.findIndex((p) => p.id === i), 1); },
    restore: async (i, before) => { Object.assign(list.find((p) => p.id === i)!, before); },
    sign: async (i: number) => { const x = list.find((p) => p.id === i)!; const before = { ...x }; carriers.push(50 + i); Object.assign(x, { status: 'signed', carrierId: 50 + i, nextOn: null }); return { prospect: { ...x }, carrierId: 50 + i, created: true, before }; },
  };
  const ctx: AgentCtx = {
    state: async () => ({ company: { name: 'Acme', type: 'dispatch', mc: '', dot: '', phone: '', fleetSize: '' }, loads: [], carriers: [], trucks: [], dispatchers: [], checks: [], files: [], invoices: [], brokerEmails: {}, drivers: [], positions: [] }) as never,
    check: async () => null, lane: async () => null,
    lookup: async (q) => (q === '999' ? [{ name: 'LOOKED UP LLC', dot: '7', phone: '(555) 000-0000', email: '', state: 'GA', power_units: 4 }] : []),
    createLoad: async (l) => ({ ...l, id: 1 }), updateLoad: async () => null, sendInvoice: async () => ({ number: '' }), sendFactoring: async () => ({ number: '', to: '', factor: '' }),
    emailBroker: async (to) => ({ to }), addCarrier: async (c) => ({ ...c, id: 1 }), trackingLink: async () => '', attachFile: async () => ({ id: 1 }),
    deleteLoad: async () => undefined, deleteFile: async () => undefined, archiveCarrier: async (i) => { archived.push(i); },
    pipeline,
    newLeads: async () => [lead(1001, 'TX', 3), lead(1002, 'TX', 1), lead(1003, 'FL', 5)],
  };
  return { ctx, list, carriers, archived };
}

describe('AI assistant and the sales pipeline', () => {
  it('finds new leads, saves them, logs a call, signs one — and each step can be undone', async () => {
    const { ctx, list, archived } = ctxWithPipeline();
    const t = newThread();
    fakeApi([
      [tool('a', 'new_mc_leads', { state: 'TX', min_trucks: 2 }), tool('b', 'add_to_pipeline', { companies: [{ mc: '1001', name: 'CO 1001 LLC', phone: '(214) 555-0100' }, { mc: '999' }], next_call: '2026-12-14' })],
      [text('**Saved 2 carriers.**')],
    ]);
    await chat(ctx, t, 'board', { text: 'save new TX carriers with 2+ trucks and MC 999, call them Monday' });
    expect(list.map((p) => [p.mc, p.name, p.nextOn])).toEqual([['1001', 'CO 1001 LLC', '2026-12-14'], ['999', 'LOOKED UP LLC', '2026-12-14']]);
    const card = t.display.at(-1)!.cards!.find((c) => c.type === 'table') as { rows: unknown[][] };
    expect(card.rows).toHaveLength(1); // only the TX carrier with 2+ trucks

    fakeApi([
      [tool('c', 'update_pipeline', { name: 'co 1001', status: 'interested', note: 'wants 7%', next_call: '' }), tool('d', 'sign_carrier', { mc: '999' })],
      [text('Done.')],
    ]);
    await chat(ctx, t, 'board', { text: 'CO 1001 interested, wants 7%; Looked Up signed' });
    expect(list[0]).toMatchObject({ status: 'interested', nextOn: null });
    expect(list[0].notes).toMatch(/^\d{2}-\d{2}: wants 7%$/);
    expect(list[1]).toMatchObject({ status: 'signed', carrierId: 52 });

    await undo(ctx, t, 'd');
    expect(list[1]).toMatchObject({ status: 'new', carrierId: null, nextOn: '2026-12-14' });
    expect(archived).toEqual([52]); // the carrier it put on the board is taken off again
    await undo(ctx, t, 'b');
    expect(list).toHaveLength(0);
  });

  it('who to call today: the due call-backs', async () => {
    const { ctx, list } = ctxWithPipeline();
    await ctx.pipeline!.add({ mc: '1', dot: '', name: 'DUE CO', kind: 'carrier', phone: '1', email: '', state: 'TX', trucks: 1 });
    await ctx.pipeline!.add({ mc: '2', dot: '', name: 'LATER CO', kind: 'carrier', phone: '2', email: '', state: 'TX', trucks: 1 });
    list[0].nextOn = '2020-01-01';
    list[1].nextOn = '2999-01-01';
    const t = newThread();
    fakeApi([[tool('p', 'pipeline', { filter: 'due' })], [text('Call DUE CO.')]]);
    await chat(ctx, t, 'board', { text: 'who do I call today?' });
    const card = t.display.at(-1)!.cards![0] as { rows: unknown[][] };
    expect(card.rows.map((r) => r[0])).toEqual(['DUE CO']);
  });
});
