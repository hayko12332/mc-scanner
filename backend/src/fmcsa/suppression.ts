/**
 * Companies that asked us to stop showing their data (a data opt-out). We don't list them in New MC leads, in the
 * data we export or sample, in the public carrier directory, or on their /mc profile page.
 *
 * This only controls what HaulPanel publishes. FMCSA's own records stay public at FMCSA. Our MC lookup still says
 * who the company is and whether its authority and insurance are active (that is what people check before booking),
 * but without its phone, email, officers or street addresses (see withoutContacts).
 *
 * Each entry: who asked and when, so the list is auditable. Add new opt-outs here.
 */
interface OptOut { mc?: string; dot?: string; name: string; on: string }

const OPT_OUTS: OptOut[] = [
  { name: 'Studee Transportation LLC', mc: '1790556', dot: '4519648', on: '2026-12-03' },
  { name: 'LP & R Logistics LLC', mc: '1234959', dot: '3618236', on: '2026-12-15' },
];

const digits = (v: unknown) => String(v ?? '').replace(/\D/g, '');
const MCS = new Set(OPT_OUTS.map((o) => digits(o.mc)).filter(Boolean));
const DOTS = new Set(OPT_OUTS.map((o) => digits(o.dot)).filter(Boolean));

/**
 * A company record without the personal contact details of a company that opted out: phone, cell, fax, email,
 * officers and street addresses are blanked (city and state stay). Other companies are returned unchanged.
 */
export function withoutContacts<T extends { mc?: unknown; dot?: unknown; phone?: string; cellPhone?: string; fax?: string; email?: string; officers?: string[]; physicalAddress?: string; mailingAddress?: string; state?: string }>(c: T): T {
  if (!isSuppressed(c.mc, c.dot)) return c;
  return { ...c, phone: '', cellPhone: '', fax: '', email: '', officers: [], physicalAddress: c.state ?? '', mailingAddress: '' };
}

/** True when a company (by MC and/or USDOT) has opted out of being shown. */
export function isSuppressed(mc?: unknown, dot?: unknown): boolean {
  const m = digits(mc);
  const d = digits(dot);
  return (!!m && MCS.has(m)) || (!!d && DOTS.has(d));
}
