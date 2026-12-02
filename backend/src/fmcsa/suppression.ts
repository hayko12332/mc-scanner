/**
 * Companies that asked us to stop showing their data (a data opt-out). We don't list them in New MC leads, in the
 * data we export or sample, in the public carrier directory, or on their /mc profile page.
 *
 * This only controls what HaulPanel publishes. FMCSA's own records stay public: a direct, live FMCSA lookup of an
 * MC the user types still reflects whatever FMCSA shows, because that data is open regardless of this list.
 *
 * Each entry: who asked and when, so the list is auditable. Add new opt-outs here.
 */
interface OptOut { mc?: string; dot?: string; name: string; on: string }

const OPT_OUTS: OptOut[] = [
  { name: 'Studee Transportation LLC', mc: '1790556', dot: '4519648', on: '2026-12-03' },
];

const digits = (v: unknown) => String(v ?? '').replace(/\D/g, '');
const MCS = new Set(OPT_OUTS.map((o) => digits(o.mc)).filter(Boolean));
const DOTS = new Set(OPT_OUTS.map((o) => digits(o.dot)).filter(Boolean));

/** True when a company (by MC and/or USDOT) has opted out of being shown. */
export function isSuppressed(mc?: unknown, dot?: unknown): boolean {
  const m = digits(mc);
  const d = digits(dot);
  return (!!m && MCS.has(m)) || (!!d && DOTS.has(d));
}
