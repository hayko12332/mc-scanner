import { Injectable, Logger } from '@nestjs/common';
import { lookup } from 'node:dns/promises';
import type pg from 'pg';
import { db } from '../db.js';
import { DATASETS, inList, SocrataClient } from './socrata.client.js';

// Open or enclosed car hauler? FMCSA doesn't record trailer bodies (research 2026-12-02, research_enclosed.md), so:
// 1. Trailers seen at roadside inspections: SMS Inspection (rbkj-cgst) has the second unit's VIN (vin2), and NHTSA vPIC
//    decodes trailer VINs into a body type ("Auto Transporter", "Car Hauler Trailer", "Box or Van Enclosed Trailer"…).
//    Reliable, but a brand-new carrier has no inspections yet (~30% have one after a year).
// 2. Words in the company name, DBA or email ("ENCLOSED", "EXOTIC", "BOX TRAILER"…): rare but strong.
// 3. The company's own website when its email is on its own domain (~18% of new carriers), only if the page names the
//    carrier (DOT, MC or name), so a look-alike company or a broker's SEO page doesn't count.
// 4. The dispatcher's own tag (stored per board) — for brand-new MCs often the only sure answer.

export type TrailerKind = 'open' | 'enclosed' | 'both' | '';
export interface TrailerInfo {
  dot: string
  kind: TrailerKind
  /** Where it comes from: "inspection Oct 3, 2026 · Cottrell auto transporter", "name", "website", "your tag". */
  source: string
  /** Confident (inspection, the dispatcher's tag) or a hint (name, website). */
  sure: boolean
}

const VPIC = 'https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVINValuesBatch/';
/** Makers whose car-hauling trailers are enclosed (ATC, Featherlite) or who build enclosed/cargo trailers only. */
const ENCLOSED_MAKERS = /\b(ATC|ALUMINUM TRAILER|FEATHER ?LITE|FEATHERLITE|INTECH|HAULMARK|VINTAGE|KENTUCKY|PACE AMERICAN|LOOK TRAILERS|LGS|ELITE CARGO|ROCK SOLID|FREEDOM|UNITED EXPRESS|CONTINENTAL CARGO|WELLS CARGO|INTERSTATE|AMERICAN HAULER|DIAMOND CARGO|FORMULA|US CARGO|CARGO EXPRESS|STEALTH|BRAVO|LEGEND|SPARTAN CARGO|CARGO MATE|COVERED WAGON|DOUBLEDOWN|DOUBLE DOWN)\b/i;
/** Dry-van builders: a van from them is general freight, not an enclosed car hauler. */
const VAN_OEMS = /\b(GREAT DANE|WABASH|UTILITY|HYUNDAI|VANGUARD|STOUGHTON|STRICK|FRUEHAUF|TRAILMOBILE|MANAC|CIMC)\b/i;
/** Open car-hauler makers whose VINs vPIC often can't decode. */
const OPEN_MAKERS = /\b(KAUFMAN|BOYD|SUNDOWNER|SUN ?COUNTR|COTTRELL|WALLY|DELCO|TEXAS PRIDE|BUCKEYE|TAKE ?3|AMERICAN PRIDE|INFINITY|KAUFMAN)\b/i;
const NAME_WORDS = /ENCLOS|EXOTIC|LUXUR|SUPERCAR|WHITE ?GLOVE|CONCIERGE|BOX ?TRAILER|COVERED|COLLECTOR/i;
const FREE_MAIL = /@(gmail|yahoo|ymail|outlook|hotmail|live|msn|icloud|me|mac|aol|proton(mail)?|pm|gmx|mail|zoho|yandex|comcast|att|sbcglobal|verizon|bellsouth|cox|charter|earthlink)\./i;

export interface DecodedTrailer { vin: string; body: string; make: string; model: string }

/** One trailer → open / enclosed / '' (not a car-hauling trailer, or unknown). */
export function trailerKind(t: { body: string; make: string; model: string }, makeText = ''): 'open' | 'enclosed' | '' {
  const body = t.body.toLowerCase(), make = `${t.make} ${makeText}`;
  if (/enclosed car hauler/i.test(t.model)) return 'enclosed';
  if (/auto transporter|car hauler/.test(body)) return ENCLOSED_MAKERS.test(make) ? 'enclosed' : 'open';
  // A van body is an enclosed car hauler only from enclosed / cargo-trailer builders; anyone else's van is general freight.
  if (/box or van|enclosed/.test(body)) return ENCLOSED_MAKERS.test(make) && !VAN_OEMS.test(make) ? 'enclosed' : '';
  if (/flatbed|platform|utility|equipment/.test(body)) return 'open';
  if (!body) return ENCLOSED_MAKERS.test(make) ? 'enclosed' : OPEN_MAKERS.test(make) ? 'open' : '';
  return '';
}

/** Several trailers of one carrier → open / enclosed / both. */
export function combine(kinds: ('open' | 'enclosed' | '')[]): TrailerKind {
  const o = kinds.includes('open'), e = kinds.includes('enclosed');
  return o && e ? 'both' : e ? 'enclosed' : o ? 'open' : '';
}

/** A hint from the company's own words. */
export const nameHint = (c: { legalName?: string; dbaName?: string; email?: string }) =>
  NAME_WORDS.test(`${c.legalName ?? ''} ${c.dbaName ?? ''} ${c.email ?? ''}`) ? 'enclosed' as const : '';

/** The company's own domain from its email ("info@acme-auto.com" → "acme-auto.com"), never a free mail service. */
export function ownDomain(email: string): string {
  const e = email.trim().toLowerCase();
  if (!e.includes('@') || FREE_MAIL.test(e)) return '';
  const d = e.split('@')[1] ?? '';
  return /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(d) && !/(^|\.)localhost$|\.local$|\.internal$/.test(d) ? d : '';
}

/** What a company's website says, if the page is really about this carrier. */
export function websiteKind(text: string, c: { dot: string; mc: string | number; legalName: string }): TrailerKind {
  const t = text.replace(/\s+/g, ' ');
  const words = c.legalName.toLowerCase().replace(/\b(llc|inc|corp|co|ltd)\b/g, '').replace(/[^a-z0-9 ]/g, ' ').trim().split(/\s+/).filter((w) => w.length > 3);
  const aboutThem = (c.dot && t.includes(c.dot)) || (String(c.mc) && new RegExp(`MC[#\\s-]*0*${c.mc}\\b`, 'i').test(t))
    || (words.length > 0 && words.every((w) => t.toLowerCase().includes(w)));
  if (!aboutThem) return '';
  const enc = /enclosed (auto|car|vehicle|transport|trailer|carrier)|enclosed-trailer|fully enclosed/i.test(t);
  const open = /open (auto|car|vehicle|carrier|transport|trailer)|\b[5-9][- ]car (hauler|carrier|trailer)|\bwedge\b|stinger/i.test(t);
  return enc && open ? 'both' : enc ? 'enclosed' : open ? 'open' : '';
}

/** The host resolves only to public internet addresses (never the server's own network). */
async function publicHost(host: string): Promise<boolean> {
  try {
    const addrs = await lookup(host, { all: true });
    return addrs.length > 0 && addrs.every(({ address: a }) => !(
      /^(10\.|127\.|0\.|169\.254\.|192\.168\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a)
      || /^(::1?$|f[cd]|fe80|::ffff:(10|127|169\.254|192\.168)\.)/i.test(a)));
  } catch {
    return false;
  }
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/** SMS dates come as "30-OCT-24" (also accepts ISO); '' when unreadable. */
export function inspDate(v: string): string {
  const m = /^(\d{1,2})-([A-Z]{3})-(\d{2})$/i.exec(v.trim());
  if (m) {
    const mon = MONTHS.indexOf(m[2].toUpperCase());
    return mon < 0 ? '' : `20${m[3]}-${String(mon + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : '';
}

const fmtDate = (iso: string) => new Date(iso.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

@Injectable()
export class TrailerService {
  private readonly logger = new Logger(TrailerService.name);
  private readonly pool: pg.Pool | null = db();
  private ready: Promise<unknown> | null = null;

  constructor(private readonly socrata: SocrataClient) {}

  private async schema() {
    if (!this.pool) return;
    this.ready ??= this.pool.query(`
      CREATE TABLE IF NOT EXISTS fmcsa_trailer_vins (
        vin TEXT PRIMARY KEY, body TEXT NOT NULL DEFAULT '', make TEXT NOT NULL DEFAULT '', model TEXT NOT NULL DEFAULT '', decoded_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      -- What we found for a carrier (inspections, website), re-checked after a day
      CREATE TABLE IF NOT EXISTS fmcsa_trailer_tags (
        dot TEXT PRIMARY KEY, kind TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT '', sure BOOLEAN NOT NULL DEFAULT false, checked_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      -- The dispatcher's own tag for a carrier, per board
      CREATE TABLE IF NOT EXISTS crm_trailer_tags (
        workspace_id BIGINT NOT NULL REFERENCES crm_workspaces(id) ON DELETE CASCADE, dot TEXT NOT NULL, kind TEXT NOT NULL,
        tagged_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (workspace_id, dot)
      );`);
    await this.ready;
  }

  /** Decodes trailer VINs with NHTSA vPIC (50 per call), cached forever by VIN. */
  async decode(vins: string[], f: typeof fetch = fetch): Promise<Map<string, DecodedTrailer>> {
    const out = new Map<string, DecodedTrailer>();
    const uniq = [...new Set(vins.map((v) => v.trim().toUpperCase()).filter((v) => /^[A-HJ-NPR-Z0-9]{17}$/.test(v)))];
    if (!uniq.length) return out;
    if (this.pool) {
      const { rows } = await this.pool.query('SELECT vin, body, make, model FROM fmcsa_trailer_vins WHERE vin = ANY($1::text[])', [uniq]);
      for (const r of rows) out.set(String(r.vin), { vin: String(r.vin), body: String(r.body), make: String(r.make), model: String(r.model) });
    }
    const todo = uniq.filter((v) => !out.has(v));
    for (let i = 0; i < todo.length; i += 50) {
      const part = todo.slice(i, i + 50);
      try {
        const res = await f(VPIC, {
          method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ DATA: part.join(';'), format: 'json' }).toString(), signal: AbortSignal.timeout(30_000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const j = (await res.json()) as { Results?: Record<string, string>[] };
        for (const r of j.Results ?? []) {
          const d = { vin: String(r.VIN ?? '').toUpperCase(), body: r.TrailerBodyType ?? '', make: r.Make ?? '', model: r.Model ?? '' };
          if (!d.vin) continue;
          out.set(d.vin, d);
          await this.pool?.query('INSERT INTO fmcsa_trailer_vins (vin, body, make, model) VALUES ($1,$2,$3,$4) ON CONFLICT (vin) DO NOTHING', [d.vin, d.body, d.make, d.model]);
        }
      } catch (e) {
        this.logger.warn(`vPIC: ${(e as Error).message}`);
      }
    }
    return out;
  }

  /** Trailers seen at inspections of these carriers (SMS Inspection, last 24 months) → open / enclosed per DOT. */
  async fromInspections(dots: string[]): Promise<Map<string, { kind: TrailerKind; source: string }>> {
    const out = new Map<string, { kind: TrailerKind; source: string }>();
    const rows: Record<string, string | undefined>[] = [];
    for (let i = 0; i < dots.length; i += 100) {
      rows.push(...await this.socrata.query(DATASETS.smsInspection, {
        $select: 'dot_number,insp_date,unit_type_desc2,unit_make2,vin2',
        $where: `dot_number in (${inList(dots.slice(i, i + 100))}) AND vin2 IS NOT NULL`,
        $limit: '5000',
      }));
    }
    const decoded = await this.decode(rows.map((r) => r.vin2 ?? ''));
    const byDot = new Map<string, { kinds: ('open' | 'enclosed' | '')[]; last: string; what: string }>();
    for (const r of rows) {
      const dot = String(Number(r.dot_number ?? 0) || '');
      if (!dot || !/trailer/i.test(r.unit_type_desc2 ?? 'trailer')) continue;
      const d = decoded.get((r.vin2 ?? '').toUpperCase()) ?? { vin: '', body: '', make: '', model: '' };
      const k = trailerKind(d, r.unit_make2 ?? '');
      const e = byDot.get(dot) ?? { kinds: [], last: '', what: '' };
      e.kinds.push(k);
      const when = inspDate(r.insp_date ?? '');
      if (k && when >= e.last) { e.what = `${d.make || r.unit_make2 || 'trailer'} ${d.body || ''}`.trim().toLowerCase(); e.last = when; }
      byDot.set(dot, e);
    }
    for (const [dot, e] of byDot) {
      const kind = combine(e.kinds);
      if (kind) out.set(dot, { kind, source: `trailer at inspection${e.last ? ` ${fmtDate(e.last)}` : ''} · ${e.what}` });
    }
    return out;
  }

  /** Reads the company's own site (first page only) when its email is on its own domain. */
  private async fromWebsite(c: { dot: string; mc: number | string; legalName: string; email: string }, f: typeof fetch = fetch): Promise<TrailerKind> {
    const domain = ownDomain(c.email);
    if (!domain) return '';
    for (const start of [`https://${domain}`, `https://www.${domain}`]) {
      try {
        // Only public addresses of the company's own domain: redirects are followed by hand and must stay on it.
        let url = start, res: Response | null = null;
        for (let hop = 0; hop < 4; hop++) {
          const host = new URL(url).hostname;
          if (url.slice(0, 8) !== 'https://' || (host !== domain && !host.endsWith(`.${domain}`)) || !(await publicHost(host))) { res = null; break; }
          res = await f(url, { redirect: 'manual', signal: AbortSignal.timeout(6000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HaulPanel/1.0)' } });
          const next = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
          if (!next) break;
          url = new URL(next, url).toString();
          res = null;
        }
        if (!res || !res.ok || !/text\/html/i.test(res.headers.get('content-type') ?? '')) continue;
        const html = (await res.text()).slice(0, 400_000);
        const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&amp;/g, ' ');
        return websiteKind(text, c);
      } catch { /* next */ }
    }
    return '';
  }

  /**
   * Open / enclosed for a list of car haulers: the board's own tags first, then inspections (re-checked after a day),
   * then words in the name / email, then the company's website. Up to 300 carriers per call.
   */
  async lookup(ws: number, carriers: { dot: string; mc: number | string; legalName: string; dbaName?: string; email: string }[]): Promise<TrailerInfo[]> {
    await this.schema();
    const list = carriers.filter((c) => /^\d+$/.test(String(c.dot))).slice(0, 300);
    const dots = list.map((c) => String(Number(c.dot)));
    const tags = new Map<string, TrailerKind>();
    const cached = new Map<string, { kind: TrailerKind; source: string; sure: boolean }>();
    if (this.pool && dots.length) {
      for (const r of (await this.pool.query('SELECT dot, kind FROM crm_trailer_tags WHERE workspace_id = $1 AND dot = ANY($2::text[])', [ws, dots])).rows) tags.set(String(r.dot), String(r.kind) as TrailerKind);
      for (const r of (await this.pool.query(`SELECT dot, kind, source, sure FROM fmcsa_trailer_tags WHERE dot = ANY($1::text[]) AND checked_at > now() - interval '1 day'`, [dots])).rows) {
        cached.set(String(r.dot), { kind: String(r.kind) as TrailerKind, source: String(r.source), sure: !!r.sure });
      }
    }
    const fresh = dots.filter((d) => !cached.has(d) && !tags.has(d));
    const seen = fresh.length ? await this.fromInspections(fresh).catch((e: Error) => { this.logger.warn(`Inspections: ${e.message}`); return new Map<string, { kind: TrailerKind; source: string }>(); }) : new Map<string, { kind: TrailerKind; source: string }>();
    // Websites only for what inspections didn't answer; a few at a time.
    const sites = new Map<string, TrailerKind>();
    const ask = list.filter((c) => fresh.includes(String(Number(c.dot))) && !seen.has(String(Number(c.dot))) && ownDomain(c.email));
    for (let i = 0; i < ask.length; i += 8) {
      const got = await Promise.all(ask.slice(i, i + 8).map((c) => this.fromWebsite({ ...c, dot: String(Number(c.dot)) })));
      ask.slice(i, i + 8).forEach((c, j) => { if (got[j]) sites.set(String(Number(c.dot)), got[j]); });
    }
    const out: TrailerInfo[] = [];
    for (const c of list) {
      const dot = String(Number(c.dot));
      let info: TrailerInfo;
      if (tags.has(dot)) info = { dot, kind: tags.get(dot)!, source: 'your tag', sure: true };
      else if (cached.has(dot)) info = { dot, ...cached.get(dot)! };
      else if (seen.has(dot)) info = { dot, ...seen.get(dot)!, sure: true };
      else if (sites.has(dot)) info = { dot, kind: sites.get(dot)!, source: `their website (${ownDomain(c.email)})`, sure: false };
      else if (nameHint(c)) info = { dot, kind: 'enclosed', source: 'company name or email', sure: false };
      else info = { dot, kind: '', source: '', sure: false };
      if (!tags.has(dot) && !cached.has(dot) && this.pool) {
        await this.pool.query(
          `INSERT INTO fmcsa_trailer_tags (dot, kind, source, sure) VALUES ($1,$2,$3,$4)
           ON CONFLICT (dot) DO UPDATE SET kind = EXCLUDED.kind, source = EXCLUDED.source, sure = EXCLUDED.sure, checked_at = now()`,
          [dot, info.kind, info.source, info.sure]);
      }
      out.push(info);
    }
    return out;
  }

  /** The dispatcher tags a carrier open / enclosed / both ('' removes the tag). */
  async tag(ws: number, dot: string, kind: TrailerKind) {
    await this.schema();
    if (!this.pool) return;
    if (!kind) await this.pool.query('DELETE FROM crm_trailer_tags WHERE workspace_id = $1 AND dot = $2', [ws, dot]);
    else await this.pool.query(
      `INSERT INTO crm_trailer_tags (workspace_id, dot, kind) VALUES ($1,$2,$3) ON CONFLICT (workspace_id, dot) DO UPDATE SET kind = EXCLUDED.kind, tagged_at = now()`, [ws, dot, kind]);
  }
}
