import { BadGatewayException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CarriersService } from './carriers.service.js';
import { DATASETS, type Row, type SocrataClient } from './socrata.client.js';
import { SourceMonitor } from './source-monitor.js';

describe('SourceMonitor', () => {
  function monitor() {
    const sent: string[] = [];
    let now = 1_000_000;
    const m = new SourceMonitor({ send: async (t) => void sent.push(t), now: () => now });
    return { m, sent, tick: (ms: number) => (now += ms) };
  }

  const MIN = 60_000;

  it('says nothing about a short blip', () => {
    const { m, sent, tick } = monitor();
    m.failed('census (az4n-8mr2)', 'HTTP 429');
    tick(MIN);
    m.ok('census (az4n-8mr2)');
    tick(MIN);
    m.failed('census (az4n-8mr2)', 'HTTP 429');
    tick(MIN);
    m.ok('census (az4n-8mr2)');
    expect(sent).toEqual([]);
    expect(m.status()).toEqual({});
  });

  it('alerts once it keeps failing past the grace period, then reminds every few hours', () => {
    const { m, sent, tick } = monitor();
    m.failed('legacyCarrier (6eyk-hxee)', 'HTTP 404');
    tick(10 * MIN);
    m.failed('legacyCarrier (6eyk-hxee)', 'HTTP 404');
    expect(sent).toHaveLength(0);
    tick(6 * MIN);
    m.failed('legacyCarrier (6eyk-hxee)', 'HTTP 404');
    m.failed('legacyCarrier (6eyk-hxee)', 'HTTP 404');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain('not answering: legacyCarrier (6eyk-hxee)');
    expect(sent[0]).toContain('HTTP 404');
    tick(6 * 3_600_000);
    m.failed('legacyCarrier (6eyk-hxee)', 'HTTP 404');
    expect(sent).toHaveLength(2);
    expect(sent[1]).toContain('failing since');
    expect(m.status()).toEqual({ 'legacyCarrier (6eyk-hxee)': 'HTTP 404' });
  });

  it('calls throttling what it is', () => {
    const { m, sent, tick } = monitor();
    m.failed('census (az4n-8mr2)', 'HTTP 429');
    tick(20 * MIN);
    m.failed('census (az4n-8mr2)', 'HTTP 429');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain('limiting our requests');
    expect(sent[0]).not.toContain('removed');
  });

  it('flapping after an alert is one outage: no new alert, "back" only once it is steady', () => {
    const { m, sent, tick } = monitor();
    m.failed('census', 'HTTP 503');
    tick(16 * MIN);
    m.failed('census', 'HTTP 503');
    expect(sent).toHaveLength(1);
    for (let i = 0; i < 5; i++) {
      tick(MIN);
      m.ok('census');
      tick(MIN);
      m.failed('census', 'HTTP 503');
    }
    expect(sent).toHaveLength(1);
    tick(MIN);
    m.ok('census');
    tick(29 * MIN);
    m.ok('census');
    expect(sent).toHaveLength(1);
    tick(2 * MIN);
    m.ok('census');
    m.ok('census');
    expect(sent).toHaveLength(2);
    expect(sent[1]).toContain('is back: census');
    expect(m.status()).toEqual({});
  });

  it('nothing for sources that never failed', () => {
    const { m, sent } = monitor();
    m.ok('census');
    expect(sent).toEqual([]);
  });
});

describe('CarriersService.authorities without the legacy L&I file', () => {
  const motusRow: Row = {
    docket_number: 'MC12345678', op_auth_type: 'Motor Carrier of Property (Except Household Goods)', op_auth_status: 'Active',
    min_cov_amount: '750000', bipd_file: '750000', cargo_req: 'N', cargo_file: 'N', bond_req: 'N', bond_file: 'N',
  };
  const fake = (failing: string[]) => ({
    query: async (dataset: string) => {
      if (failing.includes(dataset)) throw new BadGatewayException(`Open data (${dataset}): HTTP 404`);
      return dataset === DATASETS.motusCarrier ? [motusRow] : [];
    },
  }) as unknown as SocrataClient;

  it('keeps working on Motus when the legacy file is gone', async () => {
    const service = new CarriersService(fake([DATASETS.legacyCarrier]));
    const result = await service.authorities([12345678], 'strict');
    expect(result.get(12345678)?.motusCarrier).toBe('A');
  });

  it('fails only when both systems fail', async () => {
    const service = new CarriersService(fake([DATASETS.legacyCarrier, DATASETS.motusCarrier]));
    await expect(service.authorities([12345678], 'strict')).rejects.toThrow('HTTP 404');
  });
});
