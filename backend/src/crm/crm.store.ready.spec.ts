import { describe, expect, it, vi } from 'vitest';
import type pg from 'pg';
import { CrmStore } from './crm.store.js';
import { IntegrationsStore } from './integrations/integrations.store.js';

describe('store setup after the database was down at start', () => {
  it('tries again on the next call instead of failing forever', async () => {
    let up = false;
    const query = vi.fn(async () => {
      if (!up) throw new Error('Your account or project has exceeded the quota');
      return { rows: [] };
    });
    const store = new CrmStore({ query } as unknown as pg.Pool);
    await expect(store.ready).rejects.toThrow('quota');
    up = true;
    await expect(store.ready).resolves.toBeDefined();
    const calls = query.mock.calls.length;
    await store.ready; // set up once: no more schema queries
    expect(query.mock.calls.length).toBe(calls);
  });

  it('a store that waits for the board tables retries too', async () => {
    let up = false;
    const query = vi.fn(async () => {
      if (!up) throw new Error('down');
      return { rows: [] };
    });
    const pool = { query } as unknown as pg.Pool;
    const crm = new CrmStore(pool);
    const ig = new IntegrationsStore(pool, crm.ready);
    await expect((ig as unknown as { ready: Promise<unknown> }).ready).rejects.toThrow('down');
    up = true;
    await expect((ig as unknown as { ready: Promise<unknown> }).ready).resolves.toBeDefined();
  });
});
