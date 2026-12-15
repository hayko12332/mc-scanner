import type { PlaceStats, PublicCompany } from './companies.store.js';
import { cargoIn, fmt, monthYear, plural, type Lang } from './i18n.js';

// Every sentence of the company pages (/mc/<n>) and the directory (/carriers, states, cities), in English, Spanish
// and Russian. The English text is exactly what the pages said before languages were added (search engines already
// know those pages). Russian: place names are never declined — "в штате Техас", "в городе Dallas, TX".

/** What the company page knows about one company, worked out once. */
export interface Co {
  c: PublicCompany;
  /** Display name (title case, abbreviations kept). */
  nm: string;
  /** "Dallas, TX", "TX" or "". */
  where: string;
  /** Title-cased city or "". */
  city: string;
  /** Broker only (no carrier authority). */
  broker: boolean;
  /** Both carrier and broker. */
  both: boolean;
  /** Full years since the USDOT number was added, or null. */
  age: number | null;
}

/** A state or city page's place. */
export interface Place {
  /** "Texas" / "Dallas, TX" (already in the page's language for states). */
  where: string;
  /** True for a city page. */
  city: boolean;
}

export interface CompanyCopy {
  kind: Record<string, string>;
  operation: Record<string, string>;
  /** "motor carrier" / "freight broker" / "carrier and freight broker". */
  role(x: Co): string;
  since(day: string | null): string;
  about(x: Co): string;
  faq(x: Co): { q: string; a: string }[];
  title(x: Co): string;
  /** First sentence of the meta description (also the lead). */
  summary(x: Co): string;
  /** Meta description = summary + this. */
  checkTail: string;
  dba(name: string): string;
  facts(x: Co): [string, string][];
  ui: Record<string, string>;
  safeTo(x: Co): string;
  watchText(x: Co): string;
  ownPoints: { carrier: string[]; broker: string[] };
  ownRun(nm: string): string;
  ownNote(mc: number): string;
  dispatchLike(broker: boolean): string;
  /** The line under the company name for people who came to dispatch or broker: {0}, {1} are the links. */
  tmsStrip(broker: boolean): { q: string; text: string; links: [string, string][] };
  faqTitle(nm: string): string;
  beforeTitle(nm: string): string;
  othersIn(broker: boolean, p: Place): string;
  allIn(p: Place): string;
  listSmall(mc: number, trucks: number | null, broker: boolean): string;
  notFound(mc: number): { title: string; description: string; lead: string; search: string };
  // directory
  dirTitle: string; dirDescription: string; dirH1: string;
  dirLead(total: number): string;
  companiesInState(state: string): string;
  // state / city
  placeH1(p: Place): string;
  placeTitle(p: Place, total: number, page: number): string;
  placeLeadFallback(p: Place, total: number): string;
  placeDescriptionFallback(p: Place, total: number): string;
  appBoxTitle(p: Place): string;
  largest(page: number, city: boolean, total: number): string;
  otherCities(state: string): string;
  allInState(state: string): string;
  pageOf(page: number, last: number): string;
  summaryParts(p: Place, s: PlaceStats, big: { nm: string; trucks: number }[], topCity: string): string[];
  placeFacts(s: PlaceStats): [string, string][];
  freight(s: PlaceStats): string;
  placeQa(p: Place, s: PlaceStats, big: { nm: string; mc: number; trucks: number }[]): [string, string][];
  placeDescription(p: Place, s: PlaceStats): string;
  newestIn(p: Place): string;
  sinceShort(day: string): string;
}

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

// ---------------------------------------------------------------- English

const enN = (v: number | null) => (v == null ? '—' : v.toLocaleString('en-US'));
const s1 = (n: number, w: string) => `${w}${n === 1 ? '' : 's'}`;

const EN: CompanyCopy = {
  kind: { C: 'Carrier', B: 'Broker', S: 'Shipper', F: 'Freight forwarder', I: 'Cargo tank', R: 'Registrant', T: 'Intermodal equipment provider' },
  operation: { A: 'Interstate', B: 'Intrastate (hazmat)', C: 'Intrastate (non-hazmat)' },
  role: (x) => (x.broker ? 'freight broker' : x.both ? 'carrier and freight broker' : 'motor carrier'),
  since: (d) => (d ? monthYear('en', d) : '—'),
  about(x) {
    const { c, nm, where, broker } = x;
    const op = EN.operation[c.operation];
    const parts = [`${nm} is a ${EN.role(x)}${where ? ` based in ${where}` : ''}, registered with the FMCSA under MC-${c.mc} and USDOT ${c.dot}${c.operation && op ? ` for ${op.toLowerCase()} operation` : ''}.`];
    if (!broker && c.powerUnits) {
      const ratio = c.drivers && c.powerUnits ? ` — about ${(c.drivers / c.powerUnits).toFixed(1)} driver${c.drivers / c.powerUnits === 1 ? '' : 's'} per truck` : '';
      parts.push(`Its census record lists ${enN(c.powerUnits)} ${s1(c.powerUnits, 'power unit')}${c.drivers ? ` and ${enN(c.drivers)} ${s1(c.drivers, 'driver')}${ratio}` : ''}.`);
    }
    if (!broker && c.cargo.length) parts.push(`Its FMCSA census record lists these cargo types: ${c.cargo.slice(0, 6).map((v) => v.toLowerCase()).join(', ')}${c.cargo.length > 6 ? ', among others' : ''}.`);
    if (!broker && (c.operation === 'B' || c.operation === 'C')) parts.push('An active USDOT number is not interstate operating authority: as an intrastate carrier, it is not registered for interstate for-hire operation.');
    if (x.age != null) parts.push(`${broker ? 'It' : 'The company'} has been in the FMCSA register since ${EN.since(c.addedOn)}${x.age > 0 ? ` (about ${x.age} ${s1(x.age, 'year')})` : ''}${c.mcs150On ? `, with its most recent MCS-150 update in ${EN.since(c.mcs150On)}` : ''}.`);
    return parts.join(' ');
  },
  faq(x) {
    const { c, nm, where, broker, age } = x;
    const op = EN.operation[c.operation];
    const faqs = [
      { q: `What are ${nm}'s MC and USDOT numbers?`, a: `${nm} operates under MC-${c.mc} and USDOT ${c.dot}${where ? `, based in ${where}` : ''}.` },
      { q: `Is ${nm} a carrier or a broker?`, a: `FMCSA registers ${nm} as a ${EN.role(x)}${c.operation && op ? `, ${op.toLowerCase()} operation` : ''}.` },
    ];
    if (!broker && c.powerUnits) faqs.push({ q: `How big is ${nm}'s fleet?`, a: `The FMCSA census lists ${enN(c.powerUnits)} ${s1(c.powerUnits, 'power unit')}${c.drivers ? ` and ${enN(c.drivers)} ${s1(c.drivers, 'driver')}` : ''} for ${nm}. Fleet size changes over time — check the live record for current numbers.` });
    if (!broker && c.cargo.length) faqs.push({ q: `What does ${nm} haul?`, a: `${nm} lists these cargo types with FMCSA: ${c.cargo.join(', ')}.` });
    if (age != null) faqs.push({ q: `How long has ${nm} been in business with FMCSA?`, a: `${nm} has held FMCSA registration since ${EN.since(c.addedOn)}${age > 0 ? `, about ${age} ${s1(age, 'year')}` : ''}.` });
    faqs.push({ q: `How do I verify ${nm} before working with them?`, a: `Check MC-${c.mc} live with FMCSA for current operating authority and insurance on file before you ${broker ? 'haul for them' : 'book a load or pay an invoice'} — authority can be revoked and insurance can lapse at any time.` });
    return faqs;
  },
  title: (x) => `${x.nm} — MC ${x.c.mc}, USDOT ${x.c.dot}${x.where ? ` · ${x.where}` : ''} | HaulPanel`,
  summary(x) {
    const { c } = x;
    const fleet = c.powerUnits ? `${enN(c.powerUnits)} ${s1(c.powerUnits, 'power unit')}` : '';
    const drivers = c.drivers ? `${enN(c.drivers)} ${s1(c.drivers, 'driver')}` : '';
    return `${x.nm} (MC ${c.mc}, USDOT ${c.dot}) is a ${EN.role(x)}${x.where ? ` in ${x.where}` : ''}${fleet ? ` with ${fleet}${drivers ? ` and ${drivers}` : ''}` : ''}.`;
  },
  checkTail: ' Check its authority, insurance and safety before you book.',
  dba: (n) => `Doing business as <b>${n}</b>. `,
  facts(x) {
    const { c } = x;
    return [
      ['MC number', `MC-${c.mc}`], ['USDOT number', String(c.dot)], ['USDOT status', 'Active'],
      ['Type', x.c.kinds.split(/[,;\s]+/).filter(Boolean).map((k) => EN.kind[k] ?? k).join(', ') || '—'],
      ['Operation', EN.operation[c.operation] ?? (c.operation || '—')], ['Location', x.where || '—'],
      ['Power units', enN(c.powerUnits)], ['Drivers', enN(c.drivers)],
      ['Registered with FMCSA', `${EN.since(c.addedOn)}${x.age != null && x.age > 0 ? ` (${x.age} ${s1(x.age, 'year')})` : ''}`],
      ['Last MCS-150 update', EN.since(c.mcs150On)],
    ];
  },
  ui: {
    dir: 'Carrier directory', active: '● USDOT active', mine: 'Is this your company? Run it in HaulPanel free →', check: 'Check authority & insurance live',
    trackBrokers: 'Track loads with brokers — free TMS', watch: 'Watch this carrier — free', cargo: 'Cargo carried',
    beforeText: 'The facts above come from the FMCSA company census, updated weekly. Operating authority can be revoked and insurance can lapse at any time — check them live before you book a load or pay an invoice.',
    safer: 'FMCSA SAFER snapshot', note: 'HaulPanel’s check shows authority status and history, insurance on file and its history, and other companies that share the same phone or email — a common sign of fraud.',
    ownTitle: 'Is this your company?', ownBtn: 'Set up my company — free', dispatchText: 'HaulPanel is a free TMS with an AI assistant: rate cons become loads, BOLs and PODs file themselves, invoices are one click.',
    startFree: 'Start free', addCarrier: 'Add to my carriers — free', freeBeta: 'Free during beta · no credit card', findTitle: 'Find new carriers',
    findText: '150+ carriers get their MC authority every day. See them with phone and email.', leads: 'New MC leads →', byState: 'By state',
    topCities: 'Cities with the most trucking companies', cities: 'Cities', newCarriers: 'New carriers with phone &amp; email',
    appText: 'Check any company here live, save the ones you work with and HaulPanel re-checks their authority and insurance every day. Loads, rate cons and invoices in the same free TMS.',
    freightHauled: 'Freight hauled', leadsDaily: 'New MC leads with phone and email, every day →', questions: 'Questions',
    prev: '← Previous', next: 'Next →', dirSearch: 'Carrier directory',
  },
  safeTo: (x) => `Is ${x.nm} safe to ${x.broker ? 'haul for' : 'book'}?`,
  watchText: (x) => `Authority and insurance can be revoked or lapse any day. Check MC ${x.c.mc} live with FMCSA now${x.broker ? '' : ', or let HaulPanel watch it and email you the day something changes'}.`,
  ownPoints: {
    carrier: ['Drop a rate con — the load fills itself', 'Invoices to brokers in one click, factoring packets ready', 'We re-check your authority and insurance every day and email you if something changes'],
    broker: ['Customers, carriers and your margin on every load', 'Rate cons, BOLs and PODs filed by the AI assistant', 'Check any carrier’s authority and insurance before you book'],
  },
  ownRun: (nm) => `Run ${nm} in HaulPanel — a free TMS with an AI assistant.`,
  ownNote: (mc) => `MC ${mc} fills in from FMCSA · no credit card`,
  dispatchLike: (broker) => `Dispatch or broker loads with ${broker ? 'brokers like this one' : 'carriers like this one'}?`,
  tmsStrip: (broker) => broker
    ? { q: 'Freight broker?', text: '{0}: customers, carrier pay and margin on every load, with an AI assistant.', links: [['/freight-broker-tms', 'A free freight broker TMS']] }
    : { q: 'Truck dispatcher?', text: '{0} with an AI assistant — and a way to {1}.', links: [['/truck-dispatch-software', 'Free truck dispatch software'], ['/dispatcher-crm', 'find new carriers to dispatch']] },
  faqTitle: (nm) => `${nm} — frequently asked questions`,
  beforeTitle: (nm) => `Before you work with ${nm}`,
  othersIn: (broker, p) => `Other ${broker ? 'companies' : 'carriers'} in ${p.where}`,
  allIn: (p) => `All companies in ${p.where} →`,
  listSmall: (mc, trucks, broker) => `${broker ? 'Broker · ' : ''}MC ${mc}${trucks ? ` · ${enN(trucks)} ${s1(trucks, 'truck')}` : ''}`,
  notFound: (mc) => ({
    title: `MC ${mc} | HaulPanel`, description: `No active company with MC ${mc} in the FMCSA census.`,
    lead: `There is no company with an active USDOT number and MC ${mc} in the FMCSA census we keep. It may be inactive, revoked or brand new.`,
    search: `Search FMCSA live for MC ${mc}`,
  }),
  dirTitle: 'Trucking Company Directory — Carriers & Brokers by State | HaulPanel',
  dirDescription: 'Every active trucking company and freight broker with an MC number, by state and city: MC, USDOT, fleet size, and a live authority and insurance check.',
  dirH1: 'Trucking company directory',
  dirLead: (total) => `${total ? `${total.toLocaleString('en-US')} carriers and freight brokers` : 'Carriers and freight brokers'} with an active USDOT number and an MC number, from FMCSA public records — by state and city. Every company has its own page with MC, USDOT, fleet size and a live authority and insurance check.`,
  companiesInState: (st) => `Trucking companies in ${st}`,
  placeH1: (p) => `Trucking companies in ${p.where}`,
  placeTitle: (p, total, page) => `Trucking Companies in ${p.where} (${total.toLocaleString('en-US')}) — List with MC & USDOT${page > 1 ? `, page ${page}` : ''}`,
  placeLeadFallback: (p, total) => (p.city
    ? `${total.toLocaleString('en-US')} carrier${total === 1 ? '' : 's'} and freight broker${total === 1 ? '' : 's'} based in ${p.where} with an active USDOT number and an MC number, largest fleets first.`
    : `${total.toLocaleString('en-US')} carriers and freight brokers based in ${p.where} with an active USDOT number and an MC number.`),
  placeDescriptionFallback: (p, total) => (p.city
    ? `${total} trucking companies and freight brokers in ${p.where}: MC and USDOT numbers, fleet size and a live authority and insurance check for each.`
    : `${total.toLocaleString('en-US')} trucking companies and freight brokers in ${p.where} with active USDOT and MC numbers, by city: fleet size, MC, USDOT and a live authority check.`),
  appBoxTitle: (p) => `Booking or dispatching carriers in ${p.where}?`,
  largest: (page, city, total) => `${!city || total > 1 ? 'Largest fleets' + (city ? ' first' : '') : 'Company'}${page > 1 ? ` — page ${page}` : ''}`,
  otherCities: (st) => `Other cities in ${st}`,
  allInState: (st) => `All trucking companies in ${st} →`,
  pageOf: (p, last) => `Page ${p} of ${last}`,
  summaryParts({ where }, s, big, topCity) {
    const fw = (b: { nm: string; trucks: number }) => `${b.nm} (${b.trucks.toLocaleString('en-US')} truck${b.trucks === 1 ? '' : 's'})`;
    const num = (v: number) => v.toLocaleString('en-US');
    return [
      `${num(s.total)} trucking ${s.total === 1 ? 'company is' : 'companies are'} based in ${where} with an active USDOT number and an MC number: ${num(s.carriers)} motor carrier${s.carriers === 1 ? '' : 's'} and ${num(s.brokers)} freight broker${s.brokers === 1 ? '' : 's'}.`,
      s.trucks ? `Together they run ${num(s.trucks)} truck${s.trucks === 1 ? '' : 's'}${s.drivers ? ` with ${num(s.drivers)} driver${s.drivers === 1 ? '' : 's'}` : ''}${s.solo ? `; ${pct(s.solo, s.total)}% are one-truck owner-operators` : ''}.` : '',
      big[0] ? `By trucks reported to FMCSA, the largest fleet is ${fw(big[0])}${big.length > 1 ? `, followed by ${big.slice(1).map(fw).join(' and ')}` : ''}.` : '',
      s.newYear ? `${num(s.newYear)} got their USDOT number in the last 12 months.` : '',
      topCity ? `Most are in ${topCity}.` : '',
    ];
  },
  placeFacts: (s) => {
    const num = (v: number) => v.toLocaleString('en-US');
    return [
      ['Companies with MC', num(s.total)], ['Motor carriers', num(s.carriers)], ['Freight brokers', num(s.brokers)], ['Trucks (power units)', num(s.trucks)],
      ['Owner-operators (1 truck)', `${num(s.solo)}${s.total ? ` · ${pct(s.solo, s.total)}%` : ''}`], ['Fleets of 2–10 trucks', num(s.small)],
      ['Fleets of 11–100 trucks', num(s.mid)], ['Fleets over 100 trucks', num(s.large)],
      ['New in the last 12 months', num(s.newYear)], ['Interstate operation', `${pct(s.interstate, s.total)}%`],
    ];
  },
  freight: (s) => (s.cargo.length ? `Most common freight: ${s.cargo.map((c) => `${c.name} (${c.n.toLocaleString('en-US')})`).join(', ')}.` : ''),
  placeQa({ where }, s, big) {
    const num = (v: number) => v.toLocaleString('en-US');
    const fw = (b: { nm: string; trucks: number }) => `${b.nm} (${num(b.trucks)} truck${b.trucks === 1 ? '' : 's'})`;
    return [
      [`How many trucking companies are in ${where}?`, `${num(s.total)} companies based in ${where} have an active USDOT number and an MC number: ${num(s.carriers)} motor carriers and ${num(s.brokers)} freight brokers. The list comes from the FMCSA company census and is updated weekly.`],
      ...(big[0] ? [[`What is the largest trucking company in ${where}?`, `By trucks reported to FMCSA, ${big[0].nm} (MC ${big[0].mc}) is the largest with ${num(big[0].trucks)} truck${big[0].trucks === 1 ? '' : 's'}${big[1] ? `, then ${big.slice(1).map(fw).join(' and ')}` : ''}.`] as [string, string]] : []),
      [`How many new trucking companies are in ${where}?`, `${num(s.newYear)} companies in ${where} got their USDOT number in the last 12 months. Carriers that got their MC authority this week, with phone and email, are in HaulPanel’s New MC leads.`],
      [`How do I check a trucking company in ${where} before booking a load?`, `Open the company’s page and press “Check authority & insurance live”: it shows the operating authority and its history, insurance on file, and other companies that share the same phone or email — a common sign of fraud.`],
    ];
  },
  placeDescription: ({ where }, s) => {
    const num = (v: number) => v.toLocaleString('en-US');
    return `List of ${num(s.total)} trucking companies in ${where}: ${num(s.carriers)} carriers and ${num(s.brokers)} freight brokers${s.trucks ? ` running ${num(s.trucks)} trucks` : ''}. ${s.newYear ? `${num(s.newYear)} new this year. ` : ''}MC, USDOT, fleet size and a live authority check.`;
  },
  newestIn: (p) => `Newest companies in ${p.where}`,
  sinceShort: (d) => `since ${monthYear('en', d)}`,
};

// ---------------------------------------------------------------- Spanish (Latin America)

const esN = (v: number | null) => (v == null ? '—' : fmt('es', v));
const esW = (n: number, one: string, other: string) => plural('es', n, { one, other });
const esCargo = (c: string) => cargoIn('es', c);

const ES: CompanyCopy = {
  kind: { C: 'Transportista', B: 'Bróker', S: 'Remitente', F: 'Transitario', I: 'Tanque de carga', R: 'Registrante', T: 'Proveedor de equipo intermodal' },
  operation: { A: 'Interestatal', B: 'Intraestatal (materiales peligrosos)', C: 'Intraestatal (sin materiales peligrosos)' },
  role: (x) => (x.broker ? 'bróker de carga' : x.both ? 'transportista y bróker de carga' : 'transportista (motor carrier)'),
  since: (d) => (d ? monthYear('es', d) : '—'),
  about(x) {
    const { c, nm, where, broker } = x;
    const op = ES.operation[c.operation];
    const parts = [`${nm} es un ${ES.role(x)}${where ? ` con sede en ${where}` : ''}, registrado ante la FMCSA con MC-${c.mc} y USDOT ${c.dot}${c.operation && op ? ` para operación ${op.toLowerCase()}` : ''}.`];
    if (!broker && c.powerUnits) {
      const r = c.drivers && c.powerUnits ? c.drivers / c.powerUnits : 0;
      const ratio = r ? ` — unos ${r.toFixed(1)} ${r === 1 ? 'conductor' : 'conductores'} por camión` : '';
      parts.push(`Su registro en el censo indica ${esN(c.powerUnits)} ${esW(c.powerUnits, 'unidad motriz', 'unidades motrices')}${c.drivers ? ` y ${esN(c.drivers)} ${esW(c.drivers, 'conductor', 'conductores')}${ratio}` : ''}.`);
    }
    if (!broker && c.cargo.length) parts.push(`Su registro en el censo de la FMCSA indica estos tipos de carga: ${c.cargo.slice(0, 6).map((v) => esCargo(v).toLowerCase()).join(', ')}${c.cargo.length > 6 ? ', entre otros' : ''}.`);
    if (!broker && (c.operation === 'B' || c.operation === 'C')) parts.push('Un número USDOT activo no es autoridad operativa interestatal: como transportista intraestatal, no está registrado para el transporte interestatal por contrato.');
    if (x.age != null) parts.push(`${broker ? 'Figura' : 'La empresa figura'} en el registro de la FMCSA desde ${ES.since(c.addedOn)}${x.age > 0 ? ` (unos ${x.age} ${esW(x.age, 'año', 'años')})` : ''}${c.mcs150On ? `, y su última actualización del MCS-150 fue en ${ES.since(c.mcs150On)}` : ''}.`);
    return parts.join(' ');
  },
  faq(x) {
    const { c, nm, where, broker, age } = x;
    const op = ES.operation[c.operation];
    const faqs = [
      { q: `¿Cuáles son los números MC y USDOT de ${nm}?`, a: `${nm} opera con MC-${c.mc} y USDOT ${c.dot}${where ? `, con sede en ${where}` : ''}.` },
      { q: `¿${nm} es transportista o bróker?`, a: `La FMCSA registra a ${nm} como ${ES.role(x)}${c.operation && op ? `, con operación ${op.toLowerCase()}` : ''}.` },
    ];
    if (!broker && c.powerUnits) faqs.push({ q: `¿Qué tan grande es la flota de ${nm}?`, a: `El censo de la FMCSA registra ${esN(c.powerUnits)} ${esW(c.powerUnits, 'unidad motriz', 'unidades motrices')}${c.drivers ? ` y ${esN(c.drivers)} ${esW(c.drivers, 'conductor', 'conductores')}` : ''} para ${nm}. El tamaño de la flota cambia con el tiempo: consulta el registro en vivo para ver los números actuales.` });
    if (!broker && c.cargo.length) faqs.push({ q: `¿Qué transporta ${nm}?`, a: `${nm} declara estos tipos de carga ante la FMCSA: ${c.cargo.map(esCargo).join(', ')}.` });
    if (age != null) faqs.push({ q: `¿Desde cuándo está registrado ${nm} ante la FMCSA?`, a: `${nm} tiene registro ante la FMCSA desde ${ES.since(c.addedOn)}${age > 0 ? `, unos ${age} ${esW(age, 'año', 'años')}` : ''}.` });
    faqs.push({ q: `¿Cómo verifico a ${nm} antes de trabajar con ellos?`, a: `Verifica el MC-${c.mc} en vivo con la FMCSA para ver la autoridad operativa y el seguro vigentes antes de ${broker ? 'transportar para ellos' : 'reservar una carga o pagar una factura'}: la autoridad puede revocarse y el seguro puede vencer en cualquier momento.` });
    return faqs;
  },
  title: (x) => `${x.nm} — MC ${x.c.mc}, USDOT ${x.c.dot}${x.where ? ` · ${x.where}` : ''} | Verificar empresa · HaulPanel`,
  summary(x) {
    const { c } = x;
    const fleet = c.powerUnits ? `${esN(c.powerUnits)} ${esW(c.powerUnits, 'unidad motriz', 'unidades motrices')}` : '';
    const drivers = c.drivers ? `${esN(c.drivers)} ${esW(c.drivers, 'conductor', 'conductores')}` : '';
    return `${x.nm} (MC ${c.mc}, USDOT ${c.dot}) es un ${ES.role(x)}${x.where ? ` en ${x.where}` : ''}${fleet ? ` con ${fleet}${drivers ? ` y ${drivers}` : ''}` : ''}.`;
  },
  checkTail: ' Verifica su autoridad, seguro y seguridad antes de reservar.',
  dba: (n) => `Opera como <b>${n}</b>. `,
  facts(x) {
    const { c } = x;
    return [
      ['Número MC', `MC-${c.mc}`], ['Número USDOT', String(c.dot)], ['Estado del USDOT', 'Activo'],
      ['Tipo', x.c.kinds.split(/[,;\s]+/).filter(Boolean).map((k) => ES.kind[k] ?? k).join(', ') || '—'],
      ['Operación', ES.operation[c.operation] ?? (c.operation || '—')], ['Ubicación', x.where || '—'],
      ['Unidades motrices', esN(c.powerUnits)], ['Conductores', esN(c.drivers)],
      ['Registrado ante la FMCSA', `${ES.since(c.addedOn)}${x.age != null && x.age > 0 ? ` (${x.age} ${esW(x.age, 'año', 'años')})` : ''}`],
      ['Última actualización del MCS-150', ES.since(c.mcs150On)],
    ];
  },
  ui: {
    dir: 'Directorio de transportistas', active: '● USDOT activo', mine: '¿Es tu empresa? Adminístrala gratis en HaulPanel →', check: 'Verificar autoridad y seguro en vivo',
    trackBrokers: 'Gestiona cargas con brókers — TMS gratis', watch: 'Vigilar este transportista — gratis', cargo: 'Tipos de carga',
    beforeText: 'Los datos de arriba vienen del censo de empresas de la FMCSA, que se actualiza cada semana. La autoridad operativa puede revocarse y el seguro puede vencer en cualquier momento: verifícalos en vivo antes de reservar una carga o pagar una factura.',
    safer: 'Ficha FMCSA SAFER', note: 'La verificación de HaulPanel muestra el estado y el historial de la autoridad, el seguro registrado y su historial, y otras empresas que comparten el mismo teléfono o correo — una señal común de fraude.',
    ownTitle: '¿Es tu empresa?', ownBtn: 'Configurar mi empresa — gratis', dispatchText: 'HaulPanel es un TMS gratuito con asistente de IA: las rate cons se convierten en cargas, los BOL y POD se archivan solos y las facturas salen en un clic.',
    startFree: 'Empieza gratis', addCarrier: 'Agregar a mis transportistas — gratis', freeBeta: 'Gratis durante la beta · sin tarjeta de crédito', findTitle: 'Encuentra nuevos transportistas',
    findText: 'Más de 150 transportistas obtienen su autoridad MC cada día. Míralos con teléfono y correo.', leads: 'Nuevos leads MC →', byState: 'Por estado',
    topCities: 'Ciudades con más empresas de transporte', cities: 'Ciudades', newCarriers: 'Nuevos transportistas con teléfono y correo',
    appText: 'Verifica en vivo cualquier empresa de esta lista, guarda las que trabajas y HaulPanel revisa su autoridad y seguro cada día. Cargas, rate cons y facturas en el mismo TMS gratuito.',
    freightHauled: 'Carga transportada', leadsDaily: 'Nuevos leads MC con teléfono y correo, cada día →', questions: 'Preguntas frecuentes',
    prev: '← Anterior', next: 'Siguiente →', dirSearch: 'Directorio de transportistas',
  },
  safeTo: (x) => `¿Es seguro ${x.broker ? 'transportar para' : 'reservar con'} ${x.nm}?`,
  watchText: (x) => `La autoridad y el seguro pueden revocarse o vencer cualquier día. Verifica el MC ${x.c.mc} en vivo con la FMCSA ahora${x.broker ? '' : ', o deja que HaulPanel lo vigile y te avise por correo el día que algo cambie'}.`,
  ownPoints: {
    carrier: ['Sube una rate con y la carga se llena sola', 'Facturas a brókers en un clic, paquetes de factoring listos', 'Revisamos tu autoridad y seguro cada día y te avisamos por correo si algo cambia'],
    broker: ['Clientes, transportistas y tu margen en cada carga', 'Rate cons, BOL y POD archivados por el asistente de IA', 'Verifica la autoridad y el seguro de cualquier transportista antes de reservar'],
  },
  ownRun: (nm) => `Administra ${nm} en HaulPanel — un TMS gratuito con asistente de IA.`,
  ownNote: (mc) => `El MC ${mc} se completa desde la FMCSA · sin tarjeta de crédito`,
  dispatchLike: (broker) => `¿Despachas o gestionas cargas con ${broker ? 'brókers como este' : 'transportistas como este'}?`,
  tmsStrip: (broker) => broker
    ? { q: '¿Bróker de carga?', text: '{0}: clientes, pago al transportista y margen en cada carga, con asistente de IA.', links: [['/freight-broker-tms', 'Un TMS gratis para brókers de carga']] }
    : { q: '¿Despachador de camiones?', text: '{0} con asistente de IA — y una forma de {1}.', links: [['/truck-dispatch-software', 'Software de despacho de camiones gratis'], ['/dispatcher-crm', 'encontrar nuevos transportistas para despachar']] },
  faqTitle: (nm) => `${nm} — preguntas frecuentes`,
  beforeTitle: (nm) => `Antes de trabajar con ${nm}`,
  othersIn: (broker, p) => `${broker ? 'Otras empresas' : 'Otros transportistas'} en ${p.where}`,
  allIn: (p) => `Todas las empresas en ${p.where} →`,
  listSmall: (mc, trucks, broker) => `${broker ? 'Bróker · ' : ''}MC ${mc}${trucks ? ` · ${esN(trucks)} ${esW(trucks, 'camión', 'camiones')}` : ''}`,
  notFound: (mc) => ({
    title: `MC ${mc} | HaulPanel`, description: `No hay una empresa activa con MC ${mc} en el censo de la FMCSA.`,
    lead: `No hay ninguna empresa con número USDOT activo y MC ${mc} en el censo de la FMCSA que mantenemos. Puede estar inactiva, revocada o ser muy nueva.`,
    search: `Buscar el MC ${mc} en vivo en la FMCSA`,
  }),
  dirTitle: 'Directorio de empresas de transporte — Transportistas y brókers por estado | HaulPanel',
  dirDescription: 'Todas las empresas de transporte y brókers de carga activos con número MC, por estado y ciudad: MC, USDOT, tamaño de flota y verificación en vivo de autoridad y seguro.',
  dirH1: 'Directorio de empresas de transporte',
  dirLead: (total) => `${total ? `${fmt('es', total)} transportistas y brókers de carga` : 'Transportistas y brókers de carga'} con número USDOT activo y número MC, de los registros públicos de la FMCSA, por estado y ciudad. Cada empresa tiene su propia página con MC, USDOT, tamaño de flota y verificación en vivo de autoridad y seguro.`,
  companiesInState: (st) => `Empresas de transporte en ${st}`,
  placeH1: (p) => `Empresas de transporte en ${p.where}`,
  placeTitle: (p, total, page) => `Empresas de transporte en ${p.where} (${fmt('es', total)}) — Lista con MC y USDOT${page > 1 ? `, página ${page}` : ''}`,
  placeLeadFallback: (p, total) => `${fmt('es', total)} ${esW(total, 'transportista o bróker de carga', 'transportistas y brókers de carga')} con sede en ${p.where}, con número USDOT activo y número MC${p.city ? ', primero las flotas más grandes' : ''}.`,
  placeDescriptionFallback: (p, total) => `${fmt('es', total)} empresas de transporte y brókers de carga en ${p.where}: números MC y USDOT, tamaño de flota y verificación en vivo de autoridad y seguro de cada una.`,
  appBoxTitle: (p) => `¿Reservas o despachas transportistas en ${p.where}?`,
  largest: (page, city, total) => `${!city || total > 1 ? 'Las flotas más grandes' + (city ? ' primero' : '') : 'Empresa'}${page > 1 ? ` — página ${page}` : ''}`,
  otherCities: (st) => `Otras ciudades de ${st}`,
  allInState: (st) => `Todas las empresas de transporte en ${st} →`,
  pageOf: (p, last) => `Página ${p} de ${last}`,
  summaryParts({ where }, s, big, topCity) {
    const num = (v: number) => fmt('es', v);
    const fw = (b: { nm: string; trucks: number }) => `${b.nm} (${num(b.trucks)} ${esW(b.trucks, 'camión', 'camiones')})`;
    return [
      `${num(s.total)} ${esW(s.total, 'empresa de transporte tiene', 'empresas de transporte tienen')} sede en ${where} con número USDOT activo y número MC: ${num(s.carriers)} ${esW(s.carriers, 'transportista', 'transportistas')} y ${num(s.brokers)} ${esW(s.brokers, 'bróker de carga', 'brókers de carga')}.`,
      s.trucks ? `En conjunto operan ${num(s.trucks)} ${esW(s.trucks, 'camión', 'camiones')}${s.drivers ? ` con ${num(s.drivers)} ${esW(s.drivers, 'conductor', 'conductores')}` : ''}${s.solo ? `; el ${pct(s.solo, s.total)}% son propietarios-operadores de un solo camión` : ''}.` : '',
      big[0] ? `Según los camiones declarados ante la FMCSA, la flota más grande es la de ${fw(big[0])}${big.length > 1 ? `, seguida de ${big.slice(1).map(fw).join(' y ')}` : ''}.` : '',
      s.newYear ? `${num(s.newYear)} ${esW(s.newYear, 'obtuvo', 'obtuvieron')} su número USDOT en los últimos 12 meses.` : '',
      topCity ? `La mayoría está en ${topCity}.` : '',
    ];
  },
  placeFacts: (s) => {
    const num = (v: number) => fmt('es', v);
    return [
      ['Empresas con MC', num(s.total)], ['Transportistas', num(s.carriers)], ['Brókers de carga', num(s.brokers)], ['Camiones (unidades motrices)', num(s.trucks)],
      ['Propietarios-operadores (1 camión)', `${num(s.solo)}${s.total ? ` · ${pct(s.solo, s.total)}%` : ''}`], ['Flotas de 2 a 10 camiones', num(s.small)],
      ['Flotas de 11 a 100 camiones', num(s.mid)], ['Flotas de más de 100 camiones', num(s.large)],
      ['Nuevas en los últimos 12 meses', num(s.newYear)], ['Operación interestatal', `${pct(s.interstate, s.total)}%`],
    ];
  },
  freight: (s) => (s.cargo.length ? `Cargas más comunes: ${s.cargo.map((c) => `${esCargo(c.name)} (${fmt('es', c.n)})`).join(', ')}.` : ''),
  placeQa({ where }, s, big) {
    const num = (v: number) => fmt('es', v);
    const fw = (b: { nm: string; trucks: number }) => `${b.nm} (${num(b.trucks)} ${esW(b.trucks, 'camión', 'camiones')})`;
    return [
      [`¿Cuántas empresas de transporte hay en ${where}?`, `${num(s.total)} empresas con sede en ${where} tienen número USDOT activo y número MC: ${num(s.carriers)} transportistas y ${num(s.brokers)} brókers de carga. La lista viene del censo de empresas de la FMCSA y se actualiza cada semana.`],
      ...(big[0] ? [[`¿Cuál es la empresa de transporte más grande de ${where}?`, `Según los camiones declarados ante la FMCSA, ${big[0].nm} (MC ${big[0].mc}) es la más grande, con ${num(big[0].trucks)} ${esW(big[0].trucks, 'camión', 'camiones')}${big[1] ? `; le siguen ${big.slice(1).map(fw).join(' y ')}` : ''}.`] as [string, string]] : []),
      [`¿Cuántas empresas de transporte nuevas hay en ${where}?`, `${num(s.newYear)} empresas de ${where} obtuvieron su número USDOT en los últimos 12 meses. Los transportistas que obtuvieron su autoridad MC esta semana, con teléfono y correo, están en Nuevos leads MC de HaulPanel.`],
      [`¿Cómo verifico una empresa de transporte de ${where} antes de reservar una carga?`, `Abre la página de la empresa y pulsa “Verificar autoridad y seguro en vivo”: muestra la autoridad operativa y su historial, el seguro registrado y otras empresas que comparten el mismo teléfono o correo — una señal común de fraude.`],
    ];
  },
  placeDescription: ({ where }, s) => {
    const num = (v: number) => fmt('es', v);
    return `Lista de ${num(s.total)} empresas de transporte en ${where}: ${num(s.carriers)} transportistas y ${num(s.brokers)} brókers de carga${s.trucks ? ` con ${num(s.trucks)} camiones` : ''}. ${s.newYear ? `${num(s.newYear)} nuevas este año. ` : ''}MC, USDOT, tamaño de flota y verificación de autoridad en vivo.`;
  },
  newestIn: (p) => `Empresas más nuevas en ${p.where}`,
  sinceShort: (d) => `desde ${monthYear('es', d)}`,
};

// ---------------------------------------------------------------- Russian

const ruN = (v: number | null) => (v == null ? '—' : fmt('ru', v));
const ruW = (n: number, one: string, few: string, many: string) => plural('ru', n, { one, few, many, other: few });
const ruCargo = (c: string) => cargoIn('ru', c);
const trucksRu = (n: number) => `${ruN(n)} ${ruW(n, 'трак', 'трака', 'траков')}`;
const yearsRu = (n: number) => `${n} ${ruW(n, 'год', 'года', 'лет')}`;
/** After "около" the count is genitive: около 1 года, около 3 лет, около 21 года. */
const aboutYearsRu = (n: number) => `около ${n} ${n % 10 === 1 && n % 100 !== 11 ? 'года' : 'лет'}`;
/** A sentence that ends with "2026 г." gets no second full stop. */
const endRu = (s: string) => s.replace(/\.\.$/, '.');
/** "в городе Dallas, TX" / "в штате Техас" — the place word keeps the name itself undeclined. */
const ruIn = (where: string, city: boolean) => (city ? `в городе ${where}` : `в штате ${where}`);
const ruInP = (p: Place) => ruIn(p.where, p.city);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "декабря 2026 г." — the month in the genitive, for "с декабря 2026 г." (a full date's month is genitive in Russian). */
const ruGen = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/^\d+\s/, '');
/** For a company: its "where" is "Dallas, TX" when it has a city, else just "TX". */
const ruCoIn = (x: Co) => (x.city ? `в городе ${x.where}` : `в штате ${x.where}`);

const RU: CompanyCopy = {
  kind: { C: 'Перевозчик', B: 'Брокер', S: 'Грузоотправитель', F: 'Экспедитор', I: 'Цистерна', R: 'Регистрант', T: 'Поставщик интермодального оборудования' },
  operation: { A: 'Межштатные перевозки', B: 'Внутри штата (опасные грузы)', C: 'Внутри штата (без опасных грузов)' },
  role: (x) => (x.broker ? 'фрейт-брокер' : x.both ? 'перевозчик и фрейт-брокер' : 'автоперевозчик (motor carrier)'),
  since: (d) => (d ? monthYear('ru', d) : '—'),
  about(x) {
    const { c, nm, where, broker } = x;
    const op = RU.operation[c.operation];
    const parts = [`${nm} — ${RU.role(x)}${where ? ` ${ruCoIn(x)}` : ''}, зарегистрирован в FMCSA под номерами MC-${c.mc} и USDOT ${c.dot}${c.operation && op ? ` (${op.toLowerCase()})` : ''}.`];
    if (!broker && c.powerUnits) {
      const r = c.drivers && c.powerUnits ? c.drivers / c.powerUnits : 0;
      const ratio = r ? ` — примерно ${r.toFixed(1).replace('.', ',')} водителя на трак` : '';
      parts.push(`По данным переписи FMCSA, у компании ${ruN(c.powerUnits)} ${ruW(c.powerUnits, 'тягач', 'тягача', 'тягачей')}${c.drivers ? ` и ${ruN(c.drivers)} ${ruW(c.drivers, 'водитель', 'водителя', 'водителей')}${ratio}` : ''}.`);
    }
    if (!broker && c.cargo.length) parts.push(`В переписи FMCSA указаны виды грузов: ${c.cargo.slice(0, 6).map((v) => ruCargo(v).toLowerCase()).join(', ')}${c.cargo.length > 6 ? ' и другое' : ''}.`);
    if (!broker && (c.operation === 'B' || c.operation === 'C')) parts.push('Активный номер USDOT — это не лицензия на межштатные перевозки: компания работает только внутри штата и не зарегистрирована для коммерческих перевозок между штатами.');
    if (x.age != null && c.addedOn) parts.push(`Компания в реестре FMCSA с ${ruGen(c.addedOn)}${x.age > 0 ? ` (${aboutYearsRu(x.age)})` : ''}${c.mcs150On ? `, последнее обновление MCS-150 — ${RU.since(c.mcs150On)}` : ''}.`);
    return endRu(parts.join(' '));
  },
  faq(x) {
    const { c, nm, where, broker, age } = x;
    const op = RU.operation[c.operation];
    const faqs = [
      { q: `Какие MC и USDOT номера у ${nm}?`, a: `${nm} работает под номерами MC-${c.mc} и USDOT ${c.dot}${where ? `, ${ruCoIn(x)}` : ''}.` },
      { q: `${nm} — перевозчик или брокер?`, a: `В FMCSA ${nm} зарегистрирован как ${RU.role(x)}${c.operation && op ? ` (${op.toLowerCase()})` : ''}.` },
    ];
    if (!broker && c.powerUnits) faqs.push({ q: `Насколько большой флот у ${nm}?`, a: `По переписи FMCSA у ${nm} ${ruN(c.powerUnits)} ${ruW(c.powerUnits, 'тягач', 'тягача', 'тягачей')}${c.drivers ? ` и ${ruN(c.drivers)} ${ruW(c.drivers, 'водитель', 'водителя', 'водителей')}` : ''}. Размер флота меняется — актуальные цифры смотрите в живой проверке.` });
    if (!broker && c.cargo.length) faqs.push({ q: `Что возит ${nm}?`, a: `${nm} указал в FMCSA такие виды грузов: ${c.cargo.map(ruCargo).join(', ')}.` });
    if (age != null && c.addedOn) faqs.push({ q: `Как давно ${nm} зарегистрирован в FMCSA?`, a: `${nm} зарегистрирован в FMCSA с ${ruGen(c.addedOn)}${age > 0 ? ` — это ${aboutYearsRu(age)}` : ''}.`.replace(/\.\.$/, '.') });
    faqs.push({ q: `Как проверить ${nm} перед работой?`, a: `Проверьте MC-${c.mc} онлайн в FMCSA — действующие авторити (operating authority) и страховку — до того, как ${broker ? 'возить для них' : 'брать груз или оплачивать инвойс'}: авторити могут отозвать, а страховка может закончиться в любой момент.` });
    return faqs;
  },
  title: (x) => `${x.nm} — MC ${x.c.mc}, USDOT ${x.c.dot}${x.where ? ` · ${x.where}` : ''} | Проверка компании · HaulPanel`,
  summary(x) {
    const { c } = x;
    const fleet = c.powerUnits ? `${ruN(c.powerUnits)} ${ruW(c.powerUnits, 'тягач', 'тягача', 'тягачей')}` : '';
    const drivers = c.drivers ? `${ruN(c.drivers)} ${ruW(c.drivers, 'водитель', 'водителя', 'водителей')}` : '';
    return `${x.nm} (MC ${c.mc}, USDOT ${c.dot}) — ${RU.role(x)}${x.where ? ` ${ruCoIn(x)}` : ''}${fleet ? `, ${fleet}${drivers ? ` и ${drivers}` : ''}` : ''}.`;
  },
  checkTail: ' Проверьте авторити, страховку и безопасность до того, как брать груз.',
  dba: (n) => `Работает под названием <b>${n}</b>. `,
  facts(x) {
    const { c } = x;
    return [
      ['Номер MC', `MC-${c.mc}`], ['Номер USDOT', String(c.dot)], ['Статус USDOT', 'Активен'],
      ['Тип', x.c.kinds.split(/[,;\s]+/).filter(Boolean).map((k) => RU.kind[k] ?? k).join(', ') || '—'],
      ['Вид перевозок', RU.operation[c.operation] ?? (c.operation || '—')], ['Где находится', x.where || '—'],
      ['Тягачи', ruN(c.powerUnits)], ['Водители', ruN(c.drivers)],
      ['Регистрация в FMCSA', `${RU.since(c.addedOn)}${x.age != null && x.age > 0 ? ` (${yearsRu(x.age)})` : ''}`],
      ['Последнее обновление MCS-150', RU.since(c.mcs150On)],
    ];
  },
  ui: {
    dir: 'Каталог перевозчиков', active: '● USDOT активен', mine: 'Это ваша компания? Ведите её в HaulPanel бесплатно →', check: 'Проверить авторити и страховку онлайн',
    trackBrokers: 'Грузы с брокерами — бесплатная TMS', watch: 'Следить за перевозчиком — бесплатно', cargo: 'Виды грузов',
    beforeText: 'Данные выше взяты из переписи компаний FMCSA, она обновляется каждую неделю. Авторити могут отозвать, а страховка может закончиться в любой момент — проверяйте их онлайн до того, как брать груз или оплачивать инвойс.',
    safer: 'Карточка FMCSA SAFER', note: 'Проверка HaulPanel показывает статус и историю авторити, страховку и её историю, а также другие компании с тем же телефоном или email — частый признак мошенничества.',
    ownTitle: 'Это ваша компания?', ownBtn: 'Подключить мою компанию — бесплатно', dispatchText: 'HaulPanel — бесплатная TMS с ИИ-ассистентом: рейт-коны превращаются в грузы, BOL и POD раскладываются сами, инвойсы — в один клик.',
    startFree: 'Начать бесплатно', addCarrier: 'Добавить в мои перевозчики — бесплатно', freeBeta: 'Бесплатно на время беты · без карты', findTitle: 'Найдите новых перевозчиков',
    findText: 'Каждый день 150+ перевозчиков получают MC-авторити. Смотрите их с телефоном и email.', leads: 'Новые MC-лиды →', byState: 'По штатам',
    topCities: 'Города, где больше всего траковых компаний', cities: 'Города', newCarriers: 'Новые перевозчики с телефоном и email',
    appText: 'Проверьте любую компанию из списка онлайн, сохраните тех, с кем работаете, — и HaulPanel будет каждый день перепроверять их авторити и страховку. Грузы, рейт-коны и инвойсы — в той же бесплатной TMS.',
    freightHauled: 'Какие грузы возят', leadsDaily: 'Новые MC-лиды с телефоном и email каждый день →', questions: 'Вопросы и ответы',
    prev: '← Назад', next: 'Дальше →', dirSearch: 'Каталог перевозчиков',
  },
  safeTo: (x) => (x.broker ? `Безопасно ли возить для ${x.nm}?` : `Можно ли доверить груз ${x.nm}?`),
  watchText: (x) => `Авторити и страховку могут отозвать или они могут закончиться в любой день. Проверьте MC ${x.c.mc} онлайн в FMCSA прямо сейчас${x.broker ? '' : ' — или пусть HaulPanel следит за ним и напишет вам в тот же день, когда что-то изменится'}.`,
  ownPoints: {
    carrier: ['Загрузите рейт-кон — груз заполнится сам', 'Инвойсы брокерам в один клик, пакеты для факторинга готовы', 'Каждый день проверяем ваши авторити и страховку и пишем, если что-то изменилось'],
    broker: ['Клиенты, перевозчики и ваша маржа по каждому грузу', 'Рейт-коны, BOL и POD раскладывает ИИ-ассистент', 'Проверка авторити и страховки любого перевозчика до букинга'],
  },
  ownRun: (nm) => `Ведите ${nm} в HaulPanel — бесплатной TMS с ИИ-ассистентом.`,
  ownNote: (mc) => `MC ${mc} заполнится из FMCSA · без карты`,
  dispatchLike: (broker) => `Работаете с ${broker ? 'такими брокерами' : 'такими перевозчиками'} как диспетчер или брокер?`,
  tmsStrip: (broker) => broker
    ? { q: 'Вы брокер?', text: '{0}: клиенты, оплата перевозчику и маржа по каждому грузу, с ИИ-ассистентом.', links: [['/freight-broker-tms', 'Бесплатная TMS для брокеров']] }
    : { q: 'Вы диспетчер?', text: '{0} с ИИ-ассистентом — и способ {1}.', links: [['/truck-dispatch-software', 'Бесплатная программа для диспетчеров'], ['/dispatcher-crm', 'найти новых перевозчиков']] },
  faqTitle: (nm) => `${nm} — вопросы и ответы`,
  beforeTitle: (nm) => `Перед работой с ${nm}`,
  othersIn: (broker, p) => `Другие ${broker ? 'компании' : 'перевозчики'} ${ruInP(p)}`,
  allIn: (p) => `Все компании ${ruInP(p)} →`,
  listSmall: (mc, trucks, broker) => `${broker ? 'Брокер · ' : ''}MC ${mc}${trucks ? ` · ${trucksRu(trucks)}` : ''}`,
  notFound: (mc) => ({
    title: `MC ${mc} | HaulPanel`, description: `В переписи FMCSA нет активной компании с MC ${mc}.`,
    lead: `В переписи FMCSA, которую мы ведём, нет компании с активным номером USDOT и MC ${mc}. Возможно, она неактивна, авторити отозвано или компания совсем новая.`,
    search: `Найти MC ${mc} онлайн в FMCSA`,
  }),
  dirTitle: 'Каталог траковых компаний США — перевозчики и брокеры по штатам | HaulPanel',
  dirDescription: 'Все действующие траковые компании и фрейт-брокеры с номером MC — по штатам и городам: MC, USDOT, размер флота и проверка авторити и страховки онлайн.',
  dirH1: 'Каталог траковых компаний',
  dirLead: (total) => `${total ? `${fmt('ru', total)} перевозчиков и фрейт-брокеров` : 'Перевозчики и фрейт-брокеры'} с активным номером USDOT и номером MC из открытых реестров FMCSA — по штатам и городам. У каждой компании своя страница с MC, USDOT, размером флота и проверкой авторити и страховки онлайн.`,
  companiesInState: (st) => `Траковые компании в штате ${st}`,
  placeH1: (p) => `Траковые компании ${ruIn(p.where, p.city)}`,
  placeTitle: (p, total, page) => `Траковые компании ${ruIn(p.where, p.city)} (${fmt('ru', total)}) — список с MC и USDOT${page > 1 ? `, страница ${page}` : ''}`,
  placeLeadFallback: (p, total) => `${fmt('ru', total)} ${ruW(total, 'перевозчик или фрейт-брокер', 'перевозчика и фрейт-брокера', 'перевозчиков и фрейт-брокеров')} ${ruIn(p.where, p.city)} с активным номером USDOT и номером MC${p.city ? '; сначала крупные флоты' : ''}.`,
  placeDescriptionFallback: (p, total) => `${fmt('ru', total)} ${ruW(total, 'траковая компания', 'траковые компании', 'траковых компаний')} и фрейт-брокеров ${ruIn(p.where, p.city)}: номера MC и USDOT, размер флота и проверка авторити и страховки онлайн для каждой.`,
  appBoxTitle: (p) => `Букаете или диспетчите перевозчиков ${ruInP(p)}?`,
  largest: (page, city, total) => `${!city || total > 1 ? 'Крупнейшие флоты' : 'Компания'}${page > 1 ? ` — страница ${page}` : ''}`,
  otherCities: (st) => `Другие города штата ${st}`,
  allInState: (st) => `Все траковые компании штата ${st} →`,
  pageOf: (p, last) => `Страница ${p} из ${last}`,
  summaryParts(p, s, big, topCity) {
    const num = (v: number) => fmt('ru', v);
    const fw = (b: { nm: string; trucks: number }) => `${b.nm} (${trucksRu(b.trucks)})`;
    return [
      `${cap(ruInP(p))} — ${num(s.total)} ${ruW(s.total, 'траковая компания', 'траковые компании', 'траковых компаний')} с активным номером USDOT и номером MC: ${num(s.carriers)} ${ruW(s.carriers, 'перевозчик', 'перевозчика', 'перевозчиков')} и ${num(s.brokers)} ${ruW(s.brokers, 'фрейт-брокер', 'фрейт-брокера', 'фрейт-брокеров')}.`,
      s.trucks ? `Вместе у них ${trucksRu(s.trucks)}${s.drivers ? ` и ${num(s.drivers)} ${ruW(s.drivers, 'водитель', 'водителя', 'водителей')}` : ''}${s.solo ? `; ${pct(s.solo, s.total)}% — овнер-операторы с одним траком` : ''}.` : '',
      big[0] ? `По числу траков в FMCSA крупнейший флот у ${fw(big[0])}${big.length > 1 ? `, дальше — ${big.slice(1).map(fw).join(' и ')}` : ''}.` : '',
      s.newYear ? `${num(s.newYear)} ${ruW(s.newYear, 'компания получила', 'компании получили', 'компаний получили')} номер USDOT за последние 12 месяцев.` : '',
      topCity ? `Больше всего их в городе ${topCity}.` : '',
    ];
  },
  placeFacts: (s) => {
    const num = (v: number) => fmt('ru', v);
    return [
      ['Компании с MC', num(s.total)], ['Перевозчики', num(s.carriers)], ['Фрейт-брокеры', num(s.brokers)], ['Траки (тягачи)', num(s.trucks)],
      ['Овнер-операторы (1 трак)', `${num(s.solo)}${s.total ? ` · ${pct(s.solo, s.total)}%` : ''}`], ['Флоты 2–10 траков', num(s.small)],
      ['Флоты 11–100 траков', num(s.mid)], ['Флоты больше 100 траков', num(s.large)],
      ['Новые за 12 месяцев', num(s.newYear)], ['Межштатные перевозки', `${pct(s.interstate, s.total)}%`],
    ];
  },
  freight: (s) => (s.cargo.length ? `Самые частые грузы: ${s.cargo.map((c) => `${ruCargo(c.name)} (${fmt('ru', c.n)})`).join(', ')}.` : ''),
  placeQa(p, s, big) {
    const num = (v: number) => fmt('ru', v);
    const inP = ruInP(p);
    const fw = (b: { nm: string; trucks: number }) => `${b.nm} (${trucksRu(b.trucks)})`;
    return [
      [`Сколько траковых компаний ${inP}?`, `${cap(inP)} — ${num(s.total)} ${ruW(s.total, 'компания', 'компании', 'компаний')} с активным номером USDOT и номером MC — ${num(s.carriers)} ${ruW(s.carriers, 'перевозчик', 'перевозчика', 'перевозчиков')} и ${num(s.brokers)} ${ruW(s.brokers, 'фрейт-брокер', 'фрейт-брокера', 'фрейт-брокеров')}. Список взят из переписи компаний FMCSA и обновляется каждую неделю.`],
      ...(big[0] ? [[`Какая траковая компания самая большая ${inP}?`, `По числу траков в FMCSA самая большая — ${big[0].nm} (MC ${big[0].mc}), у неё ${trucksRu(big[0].trucks)}${big[1] ? `; дальше — ${big.slice(1).map(fw).join(' и ')}` : ''}.`] as [string, string]] : []),
      [`Сколько новых траковых компаний ${inP}?`, `${cap(inP)} ${num(s.newYear)} ${ruW(s.newYear, 'компания получила', 'компании получили', 'компаний получили')} номер USDOT за последние 12 месяцев. Перевозчики, получившие MC-авторити на этой неделе, — с телефоном и email — в разделе «Новые MC-лиды» HaulPanel.`],
      [`Как проверить траковую компанию ${inP} перед тем, как брать груз?`, `Откройте страницу компании и нажмите «Проверить авторити и страховку онлайн»: там видно авторити и его историю, страховку и другие компании с тем же телефоном или email — частый признак мошенничества.`],
    ];
  },
  placeDescription: (p, s) => {
    const num = (v: number) => fmt('ru', v);
    return `Список траковых компаний ${ruInP(p)}: ${num(s.total)}, из них ${num(s.carriers)} ${ruW(s.carriers, 'перевозчик', 'перевозчика', 'перевозчиков')} и ${num(s.brokers)} ${ruW(s.brokers, 'фрейт-брокер', 'фрейт-брокера', 'фрейт-брокеров')}${s.trucks ? `, ${trucksRu(s.trucks)}` : ''}. ${s.newYear ? `Новых за год: ${num(s.newYear)}. ` : ''}MC, USDOT, размер флота и проверка авторити онлайн.`;
  },
  newestIn: (p) => `Самые новые компании ${ruInP(p)}`,
  sinceShort: (d) => `с ${ruGen(d)}`,
};

export const COMPANY_COPY: Record<Lang, CompanyCopy> = { en: EN, es: ES, ru: RU };
