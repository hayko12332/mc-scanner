import { companiesStore, slug, titleCase, type PlaceStats, type PublicCompany } from './companies.store.js';
import { esc, page, SITE, stateName, STATES } from './layout.js';
import { isSuppressed } from '../fmcsa/suppression.js';
import { COMPANY_COPY, type Co, type Place } from './companies.copy.js';
import { cargoIn, fmt, type Lang } from './i18n.js';

// Public company pages: /mc/<number> for every active company with an MC number, and the directory that links
// them (/carriers → state → city), so search engines can reach all of them. In English, Spanish and Russian:
// the words live in companies.copy.ts; this file builds the pages.

const KINDS: Record<string, string> = COMPANY_COPY.en.kind;
const PER_PAGE = 100;

export const kindsOf = (c: Pick<PublicCompany, 'kinds'>) => c.kinds.split(/[,;\s]+/).filter(Boolean).map((k) => KINDS[k] ?? k);
const isBrokerOnly = (c: PublicCompany) => { const k = kindsOf(c); return k.includes('Broker') && !k.includes('Carrier'); };
const place = (c: Pick<PublicCompany, 'city' | 'state'>) => [titleCase(c.city), c.state].filter(Boolean).join(', ');
const years = (d: string | null) => (d ? Math.floor((Date.now() - Date.parse(`${d}T12:00:00Z`)) / (365.25 * 86_400_000)) : null);
const name = (c: PublicCompany) => titleCaseName(c.name);
/** Company names keep their abbreviations (LLC, INC, USA) but stop shouting. */
function titleCaseName(s: string) {
  return s.split(' ').map((w) => (/^(LLC|INC|LTD|CO|CORP|USA|US|LP|LLP|PC|DBA|II|III|IV|[A-Z]{1,2}|[A-Z]&[A-Z])\.?$/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase())).join(' ');
}
const lookupHref = (mc: number) => `/mc-number-lookup#/lookup?q=${mc}&type=mc`;
/** Sign up and get the company added to the new board, where HaulPanel re-checks it every day. */
export const watchHref = (mc: number) => `/#/crm?signup&amp;watch=${mc}`;
/** "Is this your company?": sign up with this company's MC already filled in (brokers start in broker mode). */
export const ownHref = (c: Pick<PublicCompany, 'mc' | 'kinds'>) => `/#/crm?signup&amp;mine=${c.mc}${isBrokerOnly(c as PublicCompany) ? '&amp;as=broker' : ''}`;
const stateHref = (st: string) => `/carriers/${st.toLowerCase()}`;
const cityHref = (st: string, city: string) => `/carriers/${st.toLowerCase()}/${slug(city)}`;

function co(c: PublicCompany): Co {
  const k = kindsOf(c);
  return { c, nm: name(c), where: place(c), city: titleCase(c.city), broker: isBrokerOnly(c), both: k.includes('Broker') && k.includes('Carrier'), age: years(c.addedOn) };
}

/** One line under the company name that sends dispatchers and brokers to the TMS pages (plain links Google follows too). */
const tmsStrip = (s: { q: string; text: string; links: [string, string][] }) =>
  `<p class="tms-strip"><b>${esc(s.q)}</b> ${esc(s.text).replace(/\{(\d)\}/g, (_, i: string) => { const [href, label] = s.links[Number(i)]; return `<a href="${href}" data-t="tms">${esc(label)}</a>`; })}</p>`;

/** /mc/<number> */
export async function companyPage(mc: number, lang: Lang = 'en'): Promise<{ status: number; html: string }> {
  const c = await companiesStore.byMc(mc);
  if (!c) return { status: 404, html: notFound(mc, lang) };
  // A company that opted out has no public profile page.
  if (isSuppressed(c.mc, c.dot)) return { status: 404, html: notFound(mc, lang) };
  const k = COMPANY_COPY[lang];
  const u = k.ui;
  const x = co(c);
  const { nm, where } = x;
  const broker = x.broker;
  const neighbors = (c.city ? await companiesStore.neighbors(c) : []).filter((o) => !isSuppressed(o.mc, o.dot));
  const faqs = k.faq(x);
  const summary = k.summary(x);
  const description = summary + k.checkTail;
  const sName = stateName(c.state, lang);
  const here: Place = { where, city: !!c.city };
  const body = `<div class="wrap">
<nav class="crumbs"><a href="/carriers">${esc(u.dir)}</a>${c.state && STATES[c.state] ? ` › <a href="${stateHref(c.state)}">${esc(sName)}</a>` : ''}${c.city && STATES[c.state] ? ` › <a href="${cityHref(c.state, c.city)}">${esc(titleCase(c.city))}</a>` : ''}</nav>
<div class="cols"><div>
<h1>${esc(nm)}</h1>
<p class="lead">${c.dba ? k.dba(esc(titleCaseName(c.dba))) : ''}${esc(summary)}</p>
<p><span class="pill">${esc(u.active)}</span> <a class="own-link" href="${ownHref(c)}" data-t="mine">${esc(u.mine)}</a></p>
${tmsStrip(k.tmsStrip(broker))}
<div class="box watch">
<b>${esc(k.safeTo(x))}</b>
<p class="muted">${esc(k.watchText(x))}</p>
<div class="actions"><a class="btn primary big" href="${lookupHref(c.mc)}" data-t="check">${esc(u.check)}</a>${broker
  ? `<a class="btn big" href="/#/crm?signup" data-t="signup">${esc(u.trackBrokers)}</a>`
  : `<a class="btn big" href="${watchHref(c.mc)}" data-t="watch">${esc(u.watch)}</a>`}</div>
</div>
<dl class="facts">${k.facts(x).map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
<p class="about">${esc(k.about(x))}</p>
${c.cargo.length ? `<h2>${esc(u.cargo)}</h2><p class="muted">${c.cargo.map((v) => esc(cargoIn(lang, v))).join(' · ')}</p>` : ''}
<h2>${esc(k.faqTitle(nm))}</h2>
<dl class="faq">${faqs.map((f) => `<div><dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd></div>`).join('')}</dl>
<h2>${esc(k.beforeTitle(nm))}</h2>
<p class="muted">${esc(u.beforeText)}</p>
<div class="actions"><a class="btn primary big" href="${lookupHref(c.mc)}" data-t="check">${esc(u.check)}</a><a class="btn big" href="https://safer.fmcsa.dot.gov/query.asp?searchtype=ANY&amp;query_type=queryCarrierSnapshot&amp;query_param=USDOT&amp;query_string=${c.dot}" rel="nofollow noopener">${esc(u.safer)}</a></div>
<p class="note">${esc(u.note)}</p>
${neighbors.length ? `<h2 style="margin-top:36px">${esc(k.othersIn(broker, here))}</h2>
<ul class="list">${neighbors.map((o) => `<li><a href="/mc/${o.mc}">${esc(name(o))}</a><small>${esc(k.listSmall(o.mc, o.powerUnits, false))}</small></li>`).join('')}</ul>
<p style="margin-top:12px"><a href="${cityHref(c.state, c.city)}">${esc(k.allIn(here))}</a></p>` : ''}
</div>
<aside>
<div class="box own"><h3>${esc(u.ownTitle)}</h3>
<p class="muted">${esc(k.ownRun(nm))}</p>
<ul class="ticks">${k.ownPoints[broker ? 'broker' : 'carrier'].map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
<a class="btn primary" style="width:100%" href="${ownHref(c)}" data-t="mine">${esc(u.ownBtn)}</a>
<p class="note">${esc(k.ownNote(c.mc))}</p></div>
<div class="box"><h3>${esc(k.dispatchLike(broker))}</h3>
<p class="muted">${esc(u.dispatchText)}</p>
${broker
  ? `<a class="btn primary" style="width:100%" href="/#/crm?signup" data-t="signup">${esc(u.startFree)}</a>`
  : `<a class="btn primary" style="width:100%" href="${watchHref(c.mc)}" data-t="watch">${esc(u.addCarrier)}</a>`}<p class="note">${esc(u.freeBeta)}</p></div>
<div class="box"><h3>${esc(u.findTitle)}</h3><p class="muted">${esc(u.findText)}</p><a href="/new-mc-leads" data-t="leads">${esc(u.leads)}</a></div>
</aside></div></div>`;
  return {
    status: 200,
    html: page({
      lang, path: `/mc/${c.mc}`, title: k.title(x), description, body,
      jsonLd: [
        { '@context': 'https://schema.org', '@type': 'Organization', name: nm, ...(c.dba ? { alternateName: titleCaseName(c.dba) } : {}), url: `${SITE}/mc/${c.mc}`,
          ...(where ? { address: { '@type': 'PostalAddress', addressLocality: titleCase(c.city), addressRegion: c.state, addressCountry: 'US' } } : {}),
          identifier: [{ '@type': 'PropertyValue', propertyID: 'MC', value: String(c.mc) }, { '@type': 'PropertyValue', propertyID: 'USDOT', value: String(c.dot) }],
          ...(c.drivers ? { numberOfEmployees: { '@type': 'QuantitativeValue', value: c.drivers } } : {}) },
        breadcrumbs([[u.dir, '/carriers'], ...(STATES[c.state] ? [[sName, stateHref(c.state)] as [string, string]] : []), [nm, `/mc/${c.mc}`]]),
        { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
      ],
    }),
  };
}

function notFound(mc: number, lang: Lang) {
  const k = COMPANY_COPY[lang];
  const nf = k.notFound(mc);
  return page({
    lang, path: `/mc/${mc}`, noindex: true, title: nf.title, description: nf.description,
    body: `<div class="wrap" style="padding:56px 20px"><h1>MC ${mc}</h1><p class="lead">${esc(nf.lead)}</p>
<div class="actions"><a class="btn primary big" href="${lookupHref(mc)}">${esc(nf.search)}</a><a class="btn big" href="/carriers">${esc(k.ui.dir)}</a></div></div>`,
  });
}

const breadcrumbs = (items: [string, string][]) => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: items.map(([nm, href], i) => ({ '@type': 'ListItem', position: i + 1, name: nm, item: SITE + href })),
});

/** /carriers */
export async function directoryPage(lang: Lang = 'en'): Promise<{ status: number; html: string }> {
  const k = COMPANY_COPY[lang];
  const [all, top] = await Promise.all([companiesStore.states(), companiesStore.topCities(60)]);
  const states = all.filter((s) => STATES[s.state]);
  const total = states.reduce((a, s) => a + s.n, 0);
  const body = `<div class="wrap" style="padding:32px 20px 56px">
<h1>${esc(k.dirH1)}</h1>
<p class="lead">${esc(k.dirLead(total))}</p>
<h2 style="margin-top:28px">${esc(k.ui.byState)}</h2>
<ul class="cityl">${states.map((s) => `<li><a href="${stateHref(s.state)}">${esc(k.companiesInState(stateName(s.state, lang)))}</a> <small>${fmt(lang, s.n)}</small></li>`).join('')}</ul>
${top.length ? `<h2 style="margin-top:32px">${esc(k.ui.topCities)}</h2>
<ul class="cityl">${top.filter((c) => STATES[c.state]).map((c) => `<li><a href="${cityHref(c.state, c.city)}">${esc(titleCase(c.city))}, ${c.state}</a> <small>${fmt(lang, c.n)}</small></li>`).join('')}</ul>` : ''}
</div>`;
  return { status: 200, html: page({ lang, path: '/carriers', title: k.dirTitle, description: k.dirDescription, body, jsonLd: [breadcrumbs([[k.ui.dir, '/carriers']])] }) };
}

const appBox = (lang: Lang, p: Place) => {
  const k = COMPANY_COPY[lang];
  return `<div class="box watch"><b>${esc(k.appBoxTitle(p))}</b>
<p class="muted">${esc(k.ui.appText)}</p>
<div class="actions"><a class="btn primary big" href="/#/crm?signup" data-t="signup">${esc(k.ui.startFree)}</a><a class="btn big" href="/new-mc-leads" data-t="leads">${k.ui.newCarriers}</a></div></div>
${tmsStrip(k.tmsStrip(false))}`;
};

/** /carriers/<state> */
export async function statePage(st: string, pageNo: number, lang: Lang = 'en'): Promise<{ status: number; html: string } | null> {
  const state = st.toUpperCase();
  // The state list goes 20 pages deep (largest fleets); every company is also reachable from its city.
  if (!STATES[state] || pageNo > 20) return null;
  const [cities, list, st0] = await Promise.all([companiesStore.cities(state), companiesStore.list(state, null, (pageNo - 1) * PER_PAGE, PER_PAGE), pageNo === 1 ? companiesStore.stats(state, null) : null]);
  if (!list.total) return null;
  const k = COMPANY_COPY[lang];
  const nm = stateName(state, lang);
  const p: Place = { where: nm, city: false };
  const sum = st0 && placeSummary(nm, st0, list.rows, cities[0] ? `${titleCase(cities[0].city)} (${fmt(lang, cities[0].n)})` : '', lang, false);
  const path = `${stateHref(state)}${pageNo > 1 ? `?page=${pageNo}` : ''}`;
  const body = `<div class="wrap" style="padding-bottom:56px">
<nav class="crumbs"><a href="/carriers">${esc(k.ui.dir)}</a> › ${esc(nm)}</nav>
<h1>${esc(k.placeH1(p))}</h1>
<p class="lead">${sum ? sum.lead : esc(k.placeLeadFallback(p, list.total))}</p>
${sum ? sum.facts : ''}
${appBox(lang, p)}
${pageNo === 1 ? `<h2 style="margin-top:28px">${esc(k.ui.cities)}</h2><ul class="cityl">${cities.slice(0, 300).map((c) => `<li><a href="${cityHref(state, c.city)}">${esc(titleCase(c.city))}</a> <small>${c.n}</small></li>`).join('')}</ul>` : ''}
<h2 style="margin-top:32px">${esc(k.largest(pageNo, false, list.total))}</h2>
${companyList(lang, list.rows)}
${pager(lang, stateHref(state), pageNo, Math.min(list.total, 20 * PER_PAGE))}
${sum ? sum.more : ''}
</div>`;
  return { status: 200, html: page({ lang, path, title: k.placeTitle(p, st0?.total ?? list.total, pageNo), description: sum ? sum.description : k.placeDescriptionFallback(p, list.total), body, jsonLd: [breadcrumbs([[k.ui.dir, '/carriers'], [nm, stateHref(state)]]), ...(sum ? [sum.faqLd] : [])] }) };
}

/** /carriers/<state>/<city> */
export async function cityPage(st: string, citySlug: string, pageNo: number, lang: Lang = 'en'): Promise<{ status: number; html: string } | null> {
  const state = st.toUpperCase();
  if (!STATES[state]) return null;
  const [list, st0, cities] = await Promise.all([companiesStore.list(state, citySlug, (pageNo - 1) * PER_PAGE, PER_PAGE), pageNo === 1 ? companiesStore.stats(state, citySlug) : null, companiesStore.cities(state)]);
  if (!list.total) return null;
  const k = COMPANY_COPY[lang];
  const city = titleCase(list.rows[0]?.city ?? citySlug.replace(/-/g, ' '));
  const where = `${city}, ${state}`;
  const p: Place = { where, city: true };
  const sName = stateName(state, lang);
  const base = `${stateHref(state)}/${citySlug}`;
  const sum = st0 && st0.total >= 3 ? placeSummary(where, st0, list.rows, '', lang, true) : null;
  const others = cities.filter((c) => c.slug !== citySlug).slice(0, 24);
  const body = `<div class="wrap" style="padding-bottom:56px">
<nav class="crumbs"><a href="/carriers">${esc(k.ui.dir)}</a> › <a href="${stateHref(state)}">${esc(sName)}</a> › ${esc(city)}</nav>
<h1>${esc(k.placeH1(p))}</h1>
<p class="lead">${sum ? sum.lead : esc(k.placeLeadFallback(p, list.total))}</p>
${sum ? sum.facts : ''}
${appBox(lang, p)}
<h2 style="margin-top:28px">${esc(k.largest(pageNo, true, list.total))}</h2>
${companyList(lang, list.rows)}
${pager(lang, base, pageNo, list.total)}
${sum ? sum.more : ''}
${others.length ? `<h2 style="margin-top:36px">${esc(k.otherCities(sName))}</h2>
<ul class="cityl">${others.map((c) => `<li><a href="${cityHref(state, c.city)}">${esc(titleCase(c.city))}</a> <small>${fmt(lang, c.n)}</small></li>`).join('')}</ul>
<p style="margin-top:12px"><a href="${stateHref(state)}">${esc(k.allInState(sName))}</a></p>` : ''}
</div>`;
  // A city with one or two companies is too thin a page for search; people still reach it from the lists.
  return { status: 200, html: page({ lang, path: `${base}${pageNo > 1 ? `?page=${pageNo}` : ''}`, noindex: list.total < 3, title: k.placeTitle(p, sum && st0 ? st0.total : list.total, pageNo), description: sum ? sum.description : k.placeDescriptionFallback(p, list.total), body, jsonLd: [breadcrumbs([[k.ui.dir, '/carriers'], [sName, stateHref(state)], [city, base]]), ...(sum ? [sum.faqLd] : [])] }) };
}

/**
 * The part of a state or city page written from its own numbers: a lead paragraph, key figures, the freight hauled,
 * the newest companies and answers to the questions people search for. Every place gets different text.
 */
export function placeSummary(where: string, s: PlaceStats, largest: PublicCompany[], topCity: string, lang: Lang = 'en', isCity = true) {
  const k = COMPANY_COPY[lang];
  const p: Place = { where, city: isCity };
  const big = largest.filter((c, i, xs) => c.powerUnits && xs.findIndex((o) => o.dot === c.dot) === i).slice(0, 3)
    .map((c) => ({ nm: name(c), mc: c.mc, trucks: c.powerUnits ?? 0 }));
  const lead = esc(k.summaryParts(p, s, big, topCity).filter(Boolean).join(' '));
  const facts = `<dl class="facts">${k.placeFacts(s).map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>`;
  const freight = k.freight(s);
  const qa = k.placeQa(p, s, big);
  const more = `${freight ? `<h2 style="margin-top:32px">${esc(k.ui.freightHauled)}</h2><p class="muted">${esc(freight)}</p>` : ''}
${s.newest.length ? `<h2 style="margin-top:32px">${esc(k.newestIn(p))}</h2>
<ul class="list">${s.newest.map((x) => `<li><span><a href="/mc/${x.mc}">${esc(name(x))}</a>${x.city ? ` <small class="muted">${esc(titleCase(x.city))}</small>` : ''}</span><small>MC ${x.mc}${x.addedOn ? ` · ${esc(k.sinceShort(x.addedOn))}` : ''}</small></li>`).join('')}</ul>
<p style="margin-top:12px"><a href="/new-mc-leads">${esc(k.ui.leadsDaily)}</a></p>` : ''}
<h2 style="margin-top:36px">${esc(k.ui.questions)}</h2>
${qa.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}`;
  const description = k.placeDescription(p, s);
  const faqLd = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: qa.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
  return { lead, facts, more, description, faqLd };
}

function companyList(lang: Lang, rows: PublicCompany[]) {
  const k = COMPANY_COPY[lang];
  return `<ul class="list">${rows.filter((x) => !isSuppressed(x.mc, x.dot)).map((x) => `<li><span><a href="/mc/${x.mc}">${esc(name(x))}</a>${x.city ? ` <small class="muted">${esc(titleCase(x.city))}</small>` : ''}</span><small>${esc(k.listSmall(x.mc, x.powerUnits, isBrokerOnly(x)))}</small></li>`).join('')}</ul>`;
}

function pager(lang: Lang, base: string, pageNo: number, total: number) {
  const k = COMPANY_COPY[lang];
  const last = Math.ceil(total / PER_PAGE);
  if (last <= 1) return '';
  return `<div class="pager"><span>${pageNo > 1 ? `<a class="btn" href="${base}${pageNo > 2 ? `?page=${pageNo - 1}` : ''}">${esc(k.ui.prev)}</a>` : ''}</span><span class="muted" style="align-self:center">${esc(k.pageOf(pageNo, last))}</span><span>${pageNo < last ? `<a class="btn" href="${base}?page=${pageNo + 1}">${esc(k.ui.next)}</a>` : ''}</span></div>`;
}
