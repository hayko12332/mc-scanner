import type pg from 'pg';

// The dispatcher's sales pipeline: carriers (or brokers) saved from New MC leads, worked from "new" to "signed".
// Signing one makes it a carrier on the board, so the TMS starts where prospecting ends.

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS crm_prospects (
    id            BIGSERIAL PRIMARY KEY,
    workspace_id  BIGINT NOT NULL REFERENCES crm_workspaces(id) ON DELETE CASCADE,
    mc            TEXT NOT NULL,
    dot           TEXT NOT NULL DEFAULT '',
    name          TEXT NOT NULL,
    kind          TEXT NOT NULL DEFAULT 'carrier',
    phone         TEXT NOT NULL DEFAULT '',
    email         TEXT NOT NULL DEFAULT '',
    state         TEXT NOT NULL DEFAULT '',
    trucks        INT,
    status        TEXT NOT NULL DEFAULT 'new',
    notes         TEXT NOT NULL DEFAULT '',
    next_on       DATE,
    carrier_id    BIGINT REFERENCES crm_carriers(id) ON DELETE SET NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (workspace_id, mc)
  );
  CREATE INDEX IF NOT EXISTS crm_prospects_due ON crm_prospects (workspace_id, next_on) WHERE status NOT IN ('signed', 'lost');
`;

export const PROSPECT_STATUSES = ['new', 'called', 'interested', 'agreement', 'signed', 'lost'] as const;
export type ProspectStatus = (typeof PROSPECT_STATUSES)[number];

export interface Prospect {
  id: number;
  mc: string;
  dot: string;
  name: string;
  kind: 'carrier' | 'broker';
  phone: string;
  email: string;
  state: string;
  trucks: number | null;
  status: ProspectStatus;
  notes: string;
  /** Day to call back (YYYY-MM-DD), or null. */
  nextOn: string | null;
  /** The board carrier it became when signed. */
  carrierId: number | null;
  createdAt: string;
  updatedAt: string;
}

export type ProspectInput = Pick<Prospect, 'mc' | 'dot' | 'name' | 'kind' | 'phone' | 'email' | 'state' | 'trucks'>;
export interface ProspectPatch { status?: ProspectStatus; notes?: string; nextOn?: string | null }

// next_on comes back as text: a DATE read into a JS Date lands on the day before in time zones east of UTC.
const COLS = 'id, mc, dot, name, kind, phone, email, state, trucks, status, notes, next_on::text AS next_on, carrier_id, created_at, updated_at';
const day = (v: unknown) => (v == null ? null : String(v).slice(0, 10));
const toProspect = (r: Record<string, unknown>): Prospect => ({
  id: Number(r.id), mc: String(r.mc), dot: String(r.dot ?? ''), name: String(r.name), kind: r.kind === 'broker' ? 'broker' : 'carrier',
  phone: String(r.phone ?? ''), email: String(r.email ?? ''), state: String(r.state ?? ''), trucks: r.trucks == null ? null : Number(r.trucks),
  status: (PROSPECT_STATUSES as readonly string[]).includes(String(r.status)) ? (r.status as ProspectStatus) : 'new',
  notes: String(r.notes ?? ''), nextOn: day(r.next_on), carrierId: r.carrier_id == null ? null : Number(r.carrier_id),
  createdAt: new Date(r.created_at as string).toISOString(), updatedAt: new Date(r.updated_at as string).toISOString(),
});

export class ProspectsStore {
  private made: Promise<unknown> | null = null;
  /** Sets up the table once (after the board's tables exist); a failure is tried again on the next call. */
  private get ready(): Promise<unknown> {
    return (this.made ??= this.after.catch(() => undefined).then(() => this.pool.query(SCHEMA)).catch((e: Error) => { this.made = null; throw e; }));
  }

  constructor(private readonly pool: pg.Pool, private readonly after: Promise<unknown> = Promise.resolve()) {
    this.ready.catch(() => undefined);
  }

  async list(ws: number): Promise<Prospect[]> {
    await this.ready;
    const { rows } = await this.pool.query(`SELECT ${COLS} FROM crm_prospects WHERE workspace_id = $1 ORDER BY updated_at DESC LIMIT 2000`, [ws]);
    return rows.map(toProspect);
  }

  /** Saves a lead; saving the same MC again keeps its status and notes and refreshes the contacts. */
  async add(ws: number, p: ProspectInput): Promise<Prospect> {
    await this.ready;
    const { rows } = await this.pool.query(
      `INSERT INTO crm_prospects (workspace_id, mc, dot, name, kind, phone, email, state, trucks) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (workspace_id, mc) DO UPDATE SET
         dot = COALESCE(NULLIF(EXCLUDED.dot, ''), crm_prospects.dot), name = EXCLUDED.name,
         phone = COALESCE(NULLIF(EXCLUDED.phone, ''), crm_prospects.phone), email = COALESCE(NULLIF(EXCLUDED.email, ''), crm_prospects.email),
         state = COALESCE(NULLIF(EXCLUDED.state, ''), crm_prospects.state), trucks = COALESCE(EXCLUDED.trucks, crm_prospects.trucks)
       RETURNING ${COLS}`,
      [ws, p.mc, p.dot, p.name, p.kind, p.phone, p.email, p.state, p.trucks],
    );
    return toProspect(rows[0]);
  }

  async update(ws: number, id: number, p: ProspectPatch): Promise<Prospect | null> {
    await this.ready;
    const { rows } = await this.pool.query(
      `UPDATE crm_prospects SET status = COALESCE($3, status), notes = COALESCE($4, notes),
         next_on = CASE WHEN $5::boolean THEN $6::date ELSE next_on END, updated_at = now()
       WHERE workspace_id = $1 AND id = $2 RETURNING ${COLS}`,
      [ws, id, p.status ?? null, p.notes ?? null, p.nextOn !== undefined, p.nextOn ?? null],
    );
    return rows[0] ? toProspect(rows[0]) : null;
  }

  async remove(ws: number, id: number): Promise<void> {
    await this.ready;
    await this.pool.query('DELETE FROM crm_prospects WHERE workspace_id = $1 AND id = $2', [ws, id]);
  }

  async byId(ws: number, id: number): Promise<Prospect | null> {
    await this.ready;
    const { rows } = await this.pool.query(`SELECT ${COLS} FROM crm_prospects WHERE workspace_id = $1 AND id = $2`, [ws, id]);
    return rows[0] ? toProspect(rows[0]) : null;
  }

  /** A board carrier with this MC already (not removed), so signing doesn't add it twice. */
  async carrierByMc(ws: number, mc: string): Promise<number | null> {
    await this.ready;
    const { rows } = await this.pool.query(
      `SELECT id FROM crm_carriers WHERE workspace_id = $1 AND NOT archived AND regexp_replace(mc, '\\D', '', 'g') = $2 ORDER BY id LIMIT 1`, [ws, mc]);
    return rows[0] ? Number(rows[0].id) : null;
  }

  /** Marks it signed and links the board carrier it became. */
  async signed(ws: number, id: number, carrierId: number): Promise<Prospect | null> {
    await this.ready;
    const { rows } = await this.pool.query(
      `UPDATE crm_prospects SET status = 'signed', carrier_id = $3, next_on = NULL, updated_at = now()
       WHERE workspace_id = $1 AND id = $2 RETURNING ${COLS}`, [ws, id, carrierId]);
    return rows[0] ? toProspect(rows[0]) : null;
  }

  /** Puts a lead back as it was (the assistant's Undo): status, notes, call-back day and its board carrier. */
  async restore(ws: number, id: number, before: Pick<Prospect, 'status' | 'notes' | 'nextOn' | 'carrierId'>): Promise<void> {
    await this.ready;
    await this.pool.query(
      `UPDATE crm_prospects SET status = $3, notes = $4, next_on = $5::date, carrier_id = $6, updated_at = now() WHERE workspace_id = $1 AND id = $2`,
      [ws, id, before.status, before.notes, before.nextOn, before.carrierId]);
  }

  /** Call-backs due today or overdue, per user (the board owner), for the morning email. */
  async dueFor(userIds: number[], today: string): Promise<Map<number, Prospect[]>> {
    const out = new Map<number, Prospect[]>();
    if (!userIds.length) return out;
    await this.ready;
    const { rows } = await this.pool.query(
      `SELECT w.owner_id, ${COLS.split(', ').map((c) => `p.${c}`).join(', ')}
         FROM crm_prospects p JOIN crm_workspaces w ON w.id = p.workspace_id
        WHERE w.owner_id = ANY($1::bigint[]) AND p.next_on <= $2::date AND p.status NOT IN ('signed', 'lost')
        ORDER BY p.next_on, p.id`, [userIds, today]);
    for (const r of rows) {
      const k = Number(r.owner_id);
      out.set(k, [...(out.get(k) ?? []), toProspect(r)]);
    }
    return out;
  }
}
