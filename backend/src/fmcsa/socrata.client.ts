import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { config } from '../config.js';
import { sourceMonitor } from './source-monitor.js';

const FMCSA_HOST = 'data.transportation.gov';

/** FMCSA datasets on data.transportation.gov (Socrata), all refreshed daily. */
export const DATASETS = {
  census: 'az4n-8mr2', // Company Census File
  legacyCarrier: '6eyk-hxee', // L&I Carrier - All With History (authority + insurance on file)
  motusCarrier: 'inys-ebih', // Motus Carrier - All With History (current registration system)
  legacyInsurance: 'qh9u-swkp', // L&I ActPendInsur - legacy policies, no new filings since 05/2026
  motusInsurance: 'c5y8-a4uz', // Motus Insur - current active/pending policies
  motusInsuranceHistory: '3uet-3z4i', // Motus InsHist - cancelled/replaced policies
  motusAuthHistory: 'yu5v-wbh6', // Motus AuthHist - authority status changes with dates (grants of new carriers)
  smsInspection: 'rbkj-cgst', // SMS Input - Inspection (24 months): units seen at roadside inspections, with the trailer's VIN
} as const;

/** Readable name of an FMCSA dataset id for alerts. */
const DATASET_NAMES: Record<string, string> = Object.fromEntries(Object.entries(DATASETS).map(([k, v]) => [v, `${k} (${v})`]));

export type Row = Record<string, string | undefined>;

/** SoQL `in (...)` list. Values are generated docket/MC strings, never user text. */
export const inList = (values: (string | number)[]) => values.map((v) => `'${v}'`).join(',');

/** SoQL string literal for user-supplied text. */
export const soqlString = (value: string) => `'${value.replace(/'/g, "''")}'`;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

@Injectable()
export class SocrataClient {
  private readonly logger = new Logger(SocrataClient.name);

  /** When the dataset's rows last changed (ms), from its metadata; null when the portal doesn't say. */
  async updatedAt(dataset: string, host = FMCSA_HOST): Promise<number | null> {
    const headers: Record<string, string> = config.socrataAppToken ? { 'X-App-Token': config.socrataAppToken } : {};
    try {
      const res = await fetch(`https://${host}/api/views/${dataset}.json`, { headers, signal: AbortSignal.timeout(15_000) });
      if (!res.ok) return null;
      const meta = (await res.json()) as { rowsUpdatedAt?: number };
      return typeof meta.rowsUpdatedAt === 'number' ? meta.rowsUpdatedAt * 1000 : null;
    } catch {
      return null;
    }
  }

  /** Query a dataset; `host` defaults to FMCSA's portal (several state open-data portals run Socrata too). */
  async query<T = Row>(dataset: string, params: Record<string, string>, host = FMCSA_HOST): Promise<T[]> {
    const url = `https://${host}/resource/${dataset}.json?${new URLSearchParams(params)}`;
    // Socrata app tokens are valid on every Socrata portal.
    const headers: Record<string, string> = config.socrataAppToken ? { 'X-App-Token': config.socrataAppToken } : {};
    let lastError = '';
    for (let attempt = 0; attempt < 5; attempt++) {
      if (attempt) await sleep(Math.min(15_000, 1000 * 2 ** attempt));
      try {
        const res = await fetch(url, { headers, signal: AbortSignal.timeout(60_000) });
        if (res.ok) {
          const rows = (await res.json()) as T[];
          if (host === FMCSA_HOST) sourceMonitor.ok(DATASET_NAMES[dataset] ?? dataset);
          return rows;
        }
        lastError = `HTTP ${res.status}`;
        // 4xx other than throttling means a bad query; retrying won't help.
        if (res.status < 500 && res.status !== 429) break;
      } catch (e) {
        lastError = (e as Error).message;
      }
      this.logger.warn(`${host}/${dataset}: ${lastError} (attempt ${attempt + 1})`);
    }
    // FMCSA datasets are watched: removal (404), schema changes (400) and outages reach the owner in Telegram.
    if (host === FMCSA_HOST) sourceMonitor.failed(DATASET_NAMES[dataset] ?? dataset, lastError);
    throw new BadGatewayException(`Open data ${host} (${dataset}): ${lastError}`);
  }
}
