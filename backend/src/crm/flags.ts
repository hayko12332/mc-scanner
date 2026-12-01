import type { Flag, Load } from './crm.types.js';

// Which of the board's warnings apply to a load: the broker's (by MC, else by name), the lane's, and what the
// carrier's factoring company said about the broker's credit. The same rules run in the browser (frontend/src/lib/flags.ts).

const lc = (s: string) => s.trim().toLowerCase();
/** "TQL, LLC" and "Tql llc." are the same broker. */
export const brokerKey = (s: string) => lc(s).replace(/[^a-z0-9 ]+/g, ' ').replace(/\b(llc|inc|corp|corporation|co|ltd|company)\b/g, '').replace(/\s+/g, ' ').trim();
const stateOf = (p: string) => /,\s*([A-Za-z]{2})\b/.exec(p)?.[1]?.toUpperCase() ?? '';

/** "TX" matches any place in Texas; "Dallas" or "Dallas, TX" matches that city. Empty matches anything. */
export function placeMatches(pattern: string, place: string): boolean {
  const q = pattern.trim();
  if (!q) return true;
  if (!place.trim()) return false;
  if (/^[A-Za-z]{2}$/.test(q)) return stateOf(place) === q.toUpperCase();
  const city = (p: string) => lc(p.split(',')[0]);
  return city(q) === city(place) && (!stateOf(q) || stateOf(q) === stateOf(place));
}

export function sameBroker(f: Pick<Flag, 'broker' | 'brokerMc'>, broker: string, brokerMc: string): boolean {
  if (f.brokerMc && brokerMc) return f.brokerMc === brokerMc;
  return !!f.broker && !!broker && brokerKey(f.broker) === brokerKey(broker);
}

/** Warnings for this load, worst first; credit answers only for the given factoring company. */
export function flagsFor(flags: Flag[] | undefined, l: Pick<Load, 'broker' | 'brokerMc' | 'origin' | 'destination'>, factor = ''): Flag[] {
  const order = { block: 0, warn: 1, ok: 2 } as const;
  return (flags ?? []).filter((f) => {
    if (f.kind === 'broker') return sameBroker(f, l.broker, l.brokerMc);
    if (f.kind === 'lane') return placeMatches(f.origin, l.origin) && placeMatches(f.destination, l.destination);
    return !!factor && lc(f.factor) === lc(factor) && sameBroker(f, l.broker, l.brokerMc);
  }).sort((a, b) => order[a.level] - order[b.level]);
}

/** One line per warning, for the assistant and emails. */
export const flagLine = (f: Flag) => f.kind === 'credit'
  ? `${f.factor}: credit ${f.level === 'ok' ? `approved${f.amount ? ` up to $${f.amount.toLocaleString('en-US')}` : ''}` : f.level === 'block' ? 'declined' : 'limited'}${f.note ? ` (${f.note})` : ''} — ${f.at.slice(0, 10)}`
  : `${f.level === 'block' ? 'DO NOT BOOK' : 'Warning'} (${f.kind === 'lane' ? `lane ${f.origin || 'any'} → ${f.destination || 'any'}` : `broker ${f.broker || 'MC ' + f.brokerMc}`}): ${f.note} — ${f.by}, ${f.at.slice(0, 10)}`;
