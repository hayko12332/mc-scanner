import { describe, expect, it } from 'vitest';
import { prospectInput, prospectPatch } from './crm.input.js';
import { LeadsDigestService } from './leads-digest.service.js';
import type { Prospect } from './prospects.store.js';

describe('sales pipeline input', () => {
  it('keeps the digits of the MC and needs a name', () => {
    const p = prospectInput({ mc: 'MC-1563190', dot: 'USDOT 4012345', name: ' Ridge Line LLC ', phone: '(214) 555-0100', state: 'tx', trucks: 3 });
    expect(p).toMatchObject({ mc: '1563190', dot: '4012345', name: 'Ridge Line LLC', kind: 'carrier', state: 'TX', trucks: 3 });
    expect(() => prospectInput({ name: 'No MC' })).toThrow('MC number is required');
    expect(() => prospectInput({ mc: 123 })).toThrow('Company name is required');
  });

  it('a patch changes only what it names; an empty day clears the call-back', () => {
    expect(prospectPatch({ status: 'interested' })).toEqual({ status: 'interested' });
    expect(prospectPatch({ nextOn: '2026-12-12', notes: 'call after 2pm' })).toEqual({ nextOn: '2026-12-12', notes: 'call after 2pm' });
    expect(prospectPatch({ nextOn: '' })).toEqual({ nextOn: null });
    expect(() => prospectPatch({ status: 'maybe' })).toThrow('Unknown status');
  });
});

describe('morning email call-backs', () => {
  const p = (name: string, notes = ''): Prospect => ({
    id: 1, mc: '1', dot: '', name, kind: 'carrier', phone: '(214) 555-0100', email: '', state: 'TX', trucks: 1, status: 'called',
    notes, nextOn: '2026-12-11', carrierId: null, createdAt: '', updatedAt: '',
  });
  const svc = new LeadsDigestService({} as never);

  it('lists who to call with their phone and note, escaped', () => {
    const r = svc.callbacks([p('Ridge <Line>', 'wants a 10% fee'), p('Blue Mesa')]);
    expect(r.subject).toBe('2 call-backs due today');
    expect(r.text).toContain('• Ridge <Line> · (214) 555-0100 · “wants a 10% fee”');
    expect(r.html).toContain('Ridge &lt;Line&gt;');
    expect(svc.callbacks([p('One')]).subject).toBe('1 call-back due today');
  });

  it('shows ten and counts the rest', () => {
    const r = svc.callbacks(Array.from({ length: 13 }, (_, i) => p(`Co ${i}`)));
    expect(r.text).toContain('…and 3 more');
  });
});
