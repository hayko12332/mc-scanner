import { esc, page, SITE, T } from './layout.js';
import { makeT, pick, type Lang } from './i18n.js';
import { HELP_ES, UI_ES } from './help.es.js';
import { HELP_RU, UI_RU } from './help.ru.js';

// Help center: short, step-by-step articles on how to set things up in HaulPanel. Each article says where the setting
// is, what the user needs from someone else (a factoring key, a COI…), and what happens after. The app links here.

export interface Step { title: string; text: string }
export interface Article {
  title: string;
  /** One line for the index and the meta description. */
  summary: string;
  /** Where it is in the app. */
  where: string;
  intro: string;
  /** What to have ready before starting. */
  need?: string[];
  steps: Step[];
  /** Extra sections: heading + paragraphs / bullet lists (HTML-safe text, '- ' lines become bullets). */
  more?: [string, string][];
  faq?: [string, string][];
}

const UPDATED = '2026-12-02';

export const HELP: Record<string, Article> = {
  'broker-credit-checks': {
    title: 'Check a broker’s credit with the carrier’s factoring company',
    summary: 'Connect a carrier to OTR Solutions, Denim or HaulPay once — every load’s broker is then checked by itself.',
    where: 'Carriers → Papers (on the carrier’s row) → Broker credit checks',
    intro: 'Before you book a load, the carrier’s factoring company has to approve the broker, or it won’t buy the invoice. HaulPanel can ask the factoring company for you and show the answer on the load: approved, call the office, or declined — with the credit limit when the factor gives one.',
    need: [
      'The carrier’s factoring company, written on the carrier (Carriers → Factoring column).',
      'OTR Solutions: the carrier’s OTR portal username and password.',
      'Denim: an API key the carrier makes in Denim (Settings → API Access → Generate API Key). If the tab is missing, Denim support turns it on.',
      'HaulPay: an API token. The carrier asks HaulPay once to turn on integration access, then makes the token in app.haulpay.io.',
    ],
    steps: [
      { title: 'Open the carrier’s papers', text: 'Go to Carriers and click the Papers chip on the carrier’s row.' },
      { title: 'Connect the factoring company', text: 'Under Broker credit checks click Connect, choose OTR Solutions, Denim or HaulPay, and paste the key (or the OTR login). Click Connect.' },
      { title: 'HaulPanel tests it', text: 'HaulPanel asks the factoring company about one well-known broker. A wrong key is not saved — you see the error right away.' },
      { title: 'Open any load of this carrier', text: 'Make sure the load has the broker’s MC. The answer appears at the top of the load in a few seconds and is saved for the whole team. It is asked again after 24 hours.' },
    ],
    more: [
      ['Factoring companies without a connection', 'RTS Financial, Triumph, Apex, TAFS, eCapital and most others don’t let other software ask about brokers. For them HaulPanel shows a reminder on the load: check the broker in your factoring app, then click Approved or Declined (with the limit, if they gave one). Everyone on your board sees that answer on every load with this broker.'],
      ['Is the key safe?', 'The key or login is stored encrypted and used only to ask about brokers. It is never shown again, even to you. Disconnect removes it.'],
      ['OTR Solutions', 'OTR also needs a key issued to HaulPanel itself. Until OTR issues it, an OTR connection is saved but checks don’t run yet; the load shows the manual Approved / Declined buttons meanwhile.'],
    ],
    faq: [
      ['Who enters the key — the carrier or the dispatcher?', 'The dispatcher, once per carrier. The key belongs to the carrier’s factoring account, so the carrier creates it (or gives the OTR login) and sends it to the dispatcher.'],
      ['The load says “Add the broker’s MC”.', 'Factoring companies look brokers up by MC. Type it in the load’s Broker MC field.'],
    ],
  },

  factoring: {
    title: 'Send invoices to factoring — with one click or by itself',
    summary: 'One PDF with the invoice, rate con, BOL and POD goes to the factor. Turn on “send by itself” and it leaves as soon as the signed POD is added.',
    where: 'Load → Invoice → Send to factoring; Carriers → Papers → automatic sending',
    intro: 'Factoring companies want the invoice, the rate confirmation and the signed BOL / POD together. HaulPanel puts them into one PDF made out to the factor (“remit payment to …”) and emails it to the factor’s address for invoices.',
    need: ['The factoring company’s name and the email they take invoices at (in their portal or welcome email, often “submit invoices to …”).'],
    steps: [
      { title: 'Add the documents to the load', text: 'Drop the rate con, BOL and the signed POD into Documents on the load (or the driver sends photos through Telegram).' },
      { title: 'Send once by hand', text: 'In Invoice click Send to factoring, check the factor’s name and email, the documents, and send. The name and email are saved on the carrier.' },
      { title: 'Or let it go by itself', text: 'Tick “From now on, send this carrier’s packets by themselves when the signed POD is added” (in the same form, or Carriers → Papers).' },
    ],
    more: [
      ['When it sends by itself', '- The load’s carrier has the switch on and a factoring email.\n- The load is paid through factoring (not COD, QuickPay or direct).\n- A signed POD was just added — by upload, the driver’s Telegram, Ask AI, or by changing a document’s type to POD.\n- The load wasn’t invoiced yet.\nThe carrier and the board owner get a copy of the email. The load is marked invoiced.'],
      ['COD on the load', 'If the driver collected part of the money (COD), the invoice takes it off and bills only the rest.'],
    ],
  },

  'carrier-documents': {
    title: 'Carrier papers: W-9, insurance (COI), authority and the setup packet',
    summary: 'Keep each carrier’s papers in one place, send the setup packet to a broker in one click, and get an email before the insurance runs out.',
    where: 'Carriers → Papers',
    intro: 'Brokers ask for the same papers every time you set a carrier up with them. Keep them on the carrier once.',
    steps: [
      { title: 'Add the files', text: 'Carriers → Papers → pick the type (W-9, Insurance (COI), MC authority letter, Dispatch agreement) → Add file. PDF or a photo.' },
      { title: 'Insurance date', text: 'When you add a COI, HaulPanel reads its expiry date. Check it under Insurance, or type it if it wasn’t read.' },
      { title: 'Send the setup packet', text: 'Download PDF gives all papers in one file (W-9 first). Email to a broker sends it from HaulPanel; the broker’s reply comes to you.' },
    ],
    more: [
      ['Insurance reminders', 'The board owner gets an email 30, 7 and 1 day before a carrier’s COI runs out, so you can ask for the renewed one before brokers stop loads. The Papers chip turns amber, then red.'],
      ['Daily FMCSA check', 'Separately, every carrier’s authority and insurance on file with FMCSA is re-checked every day; you get an email if something gets worse.'],
    ],
  },

  'driver-pay-and-trips': {
    title: 'Driver pay, trips and the trip sheet',
    summary: 'Set how each driver is paid, group loads hauled together into a trip, and print one trip sheet for the driver.',
    where: 'Trucks → Driver pay; Load → Trip',
    intro: 'Car haulers often carry 3–4 cars from different brokers on one run. Each broker still gets its own invoice; the driver gets one trip sheet with every stop and his pay.',
    steps: [
      { title: 'Set the driver’s pay', text: 'Trucks → Driver pay column. Type “25%” (of gross), “$0.65/mi” (per loaded mile), “$0.55/mi all” (per mile including empty) or “$300/load”.' },
      { title: 'Group the loads', text: 'Open a load → Trip → New trip (it becomes T-1, T-2…). Open the other loads of the run and pick the same trip.' },
      { title: 'Print the trip sheet', text: 'In the Trip box click “Trip sheet for the driver”: every stop, the cars with VINs, gate passes, what to collect COD, and the driver’s pay for the trip.' },
    ],
    more: [
      ['How trip pay is counted', 'Percent and per-load pay add up load by load. Per-mile pay counts the road once for the whole trip (the longest load’s miles, plus empty miles for “all miles”), because the cars ride on the same truck.'],
      ['A different amount on one load', 'Type it in Driver pay on the load; it replaces the calculated amount for that load.'],
    ],
  },

  'cod-and-accessorials': {
    title: 'COD, QuickPay, accessorials and the dispatch fee',
    summary: 'How a load is paid, COD collected by the driver, named charges like winch or storage, billing accessorials right away, and a fee from the linehaul only.',
    where: 'Load → Pay; Carriers → Papers → Dispatch fee is taken from',
    intro: 'Some cars on a trailer are factored, others are paid in cash at delivery. HaulPanel keeps them apart on invoices and statements.',
    steps: [
      { title: 'Choose how the load is paid', text: 'Load → Pay → Paid by: Factoring, QuickPay, Direct, or COD (the driver collects everything). Leave “Carrier’s usual” to follow the carrier.' },
      { title: 'Part paid COD', text: 'Type the amount in “COD the driver collects”. The broker invoice takes it off; the trip sheet tells the driver what to collect.' },
      { title: 'Named charges', text: 'Under the rate: + Winch, + Storage, + Dry run, + Inop fee… Each one is its own line on the invoice and part of gross.' },
      { title: 'Bill accessorials right away', text: 'In Invoice tick “Bill only the accessorials now”. TONU, detention, winch, storage and the rest go on their own invoice (INV-…-A); the main invoice later bills the linehaul.' },
      { title: 'Fee from the linehaul only', text: 'Carriers → Papers → “Dispatch fee is taken from: Linehaul rate only”. TONU, detention and other charges then don’t count toward your fee.' },
    ],
    more: [['Statements', 'The weekly statement splits each carrier’s money by how it was paid — factoring, QuickPay, direct, and COD collected by the driver — and shows the fee on the right base.']],
  },

  'vehicles-and-auctions': {
    title: 'Cars on a load: VINs, inop and auction pickups',
    summary: 'Ask AI reads year, make, model, VIN, inop and Copart / IAAI details from the dispatch sheet; free storage days are counted for you.',
    where: 'Load → Vehicles; Ask AI',
    intro: 'For auto transport the load keeps every car and the auction pickup, so the driver and the team see the same details.',
    steps: [
      { title: 'From the dispatch sheet', text: 'Drop the dispatch sheet or rate con into Ask AI or New load → Fill from the rate con. AI fills the cars (year, make, model, VIN, inop), the auction (lot, gate pass, last free storage day), COD and how it’s paid.' },
      { title: 'By hand', text: 'Load → Vehicles → + Vehicle. A VIN that isn’t 17 characters (no I, O, Q) is highlighted.' },
      { title: 'Auction pickup', text: '+ Auction pickup → name, lot, gate pass, free storage until. When free storage ends within a day or two the date turns red.' },
    ],
  },

  'broker-and-lane-notes': {
    title: 'Team notes on brokers and lanes (“do not book”)',
    summary: 'Mark a broker or a lane “Careful” or “Do not book” once — every dispatcher sees it on every load.',
    where: 'Brokers tab; the top of every load',
    intro: 'Keep the team’s experience in one place: brokers that pay late or double-broker, lanes with tolls or no truck parking.',
    steps: [
      { title: 'Note on a broker', text: 'Brokers → ⚑ Note on the broker’s row, or ⚑ Note on <broker> at the top of a load. Choose Careful or Do not book and write why.' },
      { title: 'Note on a lane', text: 'Brokers → Add a lane note, or ⚑ Note on this lane on a load. Use a state (NY) or a city (Brooklyn, NY) for either end.' },
      { title: 'Where it shows', text: 'At the top of each matching load, while typing a new load, as a ⚑ flag in the loads list, and in Ask AI’s answers.' },
    ],
  },

  'car-hauler-leads': {
    title: 'New car haulers: open or enclosed',
    summary: 'Filter New MC leads to car haulers, then to open or enclosed trailers — and tag the ones you know.',
    where: 'New MC leads → Hauls: Car haulers → Open or enclosed',
    intro: 'FMCSA records that a carrier hauls motor vehicles, but not whether its trailer is open or enclosed. HaulPanel finds it where it can.',
    steps: [
      { title: 'Car haulers only', text: 'New MC leads → Hauls → Car haulers (auto transport).' },
      { title: 'Open or enclosed', text: 'The second list: Open only, Enclosed only, or Not known yet. Each car hauler gets a chip.' },
      { title: 'Tag what you know', text: 'Click a chip and choose Open, Enclosed or Both after you talk to the carrier. Your tag is kept for your board and wins over everything else.' },
    ],
    more: [
      ['Where the answer comes from', '- Trailer seen at a roadside inspection (its VIN decoded with NHTSA): the most reliable.\n- Words in the company name or email, like “enclosed” or “exotic” — marked with “?”.\n- The company’s own website, when its email is on its own domain — marked with “?”.\n- Your own tag.'],
      ['Why most new carriers say “Trailer?”', 'A carrier that got its authority days ago usually hasn’t had an inspection yet, and most have no website. The chip fills in after the first inspection — or when you tag it.'],
    ],
  },
};

export const HELP_PATHS = ['/help', ...Object.keys(HELP).map((s) => `/help/${s}`)];

const CSS = `<style>
.help{display:grid;grid-template-columns:240px minmax(0,1fr);gap:40px;padding:28px 0 64px}
.help-nav{position:sticky;top:84px;align-self:start;display:grid;gap:2px}
.help-nav b{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:0 0 8px}
.help-nav a{padding:7px 10px;border-radius:8px;color:var(--text);font-size:14px;line-height:1.35;text-decoration:none}
.help-nav a:hover{background:var(--soft,#f4f6fa)}.help-nav a.on{background:var(--accent-soft);color:var(--accent);font-weight:600}
.help article{max-width:720px}.help h1{font-size:30px;line-height:1.2;margin:6px 0 10px}
.help .where{display:inline-flex;gap:6px;align-items:center;font-size:13.5px;color:var(--muted);background:var(--soft,#f4f6fa);border:1px solid var(--line,#e5e7eb);border-radius:8px;padding:6px 10px;margin:4px 0 18px}
.help .where b{color:var(--text);font-weight:600}
.help .need{border:1px solid var(--line,#e5e7eb);border-radius:12px;padding:14px 18px;margin:18px 0}
.help .need h2{font-size:15px;margin:0 0 6px}.help .need ul{margin:0;padding-left:18px}.help .need li{margin:4px 0}
.help ol.help-steps{list-style:none;counter-reset:s;padding:0;margin:22px 0}
.help ol.help-steps li{counter-increment:s;position:relative;padding:0 0 18px 46px}
.help ol.help-steps li::before{content:counter(s);position:absolute;left:0;top:-2px;width:30px;height:30px;border-radius:50%;background:var(--accent);color:#fff;font-weight:700;display:grid;place-items:center;font-size:14px}
.help ol.help-steps li:not(:last-child)::after{content:'';position:absolute;left:14.5px;top:32px;bottom:4px;width:1px;background:var(--line,#e5e7eb)}
.help ol.help-steps b{display:block;font-size:16px;margin-bottom:3px}.help ol.help-steps p{margin:0;color:var(--muted)}
.help h2{font-size:19px;margin:30px 0 8px}.help article p{line-height:1.6}
.help details{border-top:1px solid var(--line,#e5e7eb);padding:12px 0}.help summary{font-weight:600;cursor:pointer}
.help-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px;margin:22px 0}
.help-cards a{display:block;border:1px solid var(--line,#e5e7eb);border-radius:12px;padding:16px 18px;text-decoration:none;color:var(--text);background:#fff}
.help-cards a:hover{border-color:var(--accent);box-shadow:0 4px 18px rgba(15,23,42,.06)}
.help-cards b{display:block;margin-bottom:6px;line-height:1.3}.help-cards small{color:var(--muted);font-size:13.5px;line-height:1.45}
.help .contact{margin-top:36px;padding:16px 18px;border-radius:12px;background:var(--accent-soft)}
@media (max-width:820px){.help{grid-template-columns:1fr;gap:18px}.help-nav{position:static;grid-auto-flow:column;overflow-x:auto;padding-bottom:6px}.help-nav b{display:none}.help-nav a{white-space:nowrap}}
</style>`;

const HT = makeT({ es: UI_ES, ru: UI_RU });
const articles = (lang: Lang) => pick(lang, { en: HELP, es: HELP_ES ?? undefined, ru: HELP_RU ?? undefined });

const nav = (lang: Lang, on: string) => `<nav class="help-nav" aria-label="${esc(HT(lang, 'Help articles'))}"><b>${esc(HT(lang, 'Help'))}</b><a href="/help"${on === '' ? ' class="on"' : ''}>${esc(HT(lang, 'All articles'))}</a>${Object.keys(HELP).map((s) =>
  `<a href="/help/${s}"${s === on ? ' class="on"' : ''}>${esc((articles(lang)[s] ?? HELP[s]).title.split(/[:—(]/)[0].trim())}</a>`).join('')}</nav>`;
const para = (t: string) => (t.includes('\n- ') || t.startsWith('- ')
  ? `${t.split('\n').filter((l) => !l.startsWith('- ')).map((l) => `<p>${esc(l)}</p>`).join('')}<ul>${t.split('\n').filter((l) => l.startsWith('- ')).map((l) => `<li>${esc(l.slice(2))}</li>`).join('')}</ul>`
  : `<p>${esc(t)}</p>`);
const contact = (lang: Lang) => `<div class="contact">${HT(lang, 'Stuck? Write to {email} — the HaulPanel team answers within a day.', { email: '<a href="mailto:support@haulpanel.com">support@haulpanel.com</a>' })}</div>`;

export function helpPage(path: string, lang: Lang = 'en'): string | null {
  const t = (s: string) => esc(HT(lang, s));
  const all = articles(lang);
  if (path === '/help') {
    const body = `${CSS}<div class="wrap help">${nav(lang, '')}<article style="max-width:none">
<h1>${t('HaulPanel help')}</h1><p class="lead">${t('Step-by-step guides: what to set up, where it is, and what you need from your carrier or factoring company.')}</p>
<div class="help-cards">${Object.keys(HELP).map((s) => { const a = all[s] ?? HELP[s]; return `<a href="/help/${s}"><b>${esc(a.title)}</b><small>${esc(a.summary)}</small></a>`; }).join('')}</div>${contact(lang)}</article></div>`;
    return page({ lang, path, title: HT(lang, 'HaulPanel Help — Setup Guides for Dispatchers'), description: HT(lang, 'How to set up HaulPanel: broker credit checks with your factoring company, sending invoices to factoring, carrier papers, driver pay and trips, COD and accessorials, car hauler leads.'), body });
  }
  const slug = /^\/help\/([a-z0-9-]+)$/.exec(path)?.[1];
  if (!slug || !HELP[slug]) return null;
  const a = all[slug] ?? HELP[slug];
  const body = `${CSS}<div class="wrap help">${nav(lang, slug)}<article>
<nav class="crumbs"><a href="/help">${t('Help')}</a> › ${esc(a.title.split(/[:—(]/)[0].trim())}</nav>
<h1>${esc(a.title)}</h1>
<div class="where">${t('Where:')} <b>${esc(a.where)}</b></div>
<p class="lead">${esc(a.intro)}</p>
${a.need?.length ? `<div class="need"><h2>${t('What you need')}</h2><ul>${a.need.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>` : ''}
<ol class="help-steps">${a.steps.map((s) => `<li><b>${esc(s.title)}</b><p>${esc(s.text)}</p></li>`).join('')}</ol>
${(a.more ?? []).map(([h, x]) => `<h2>${esc(h)}</h2>${para(x)}`).join('')}
${a.faq?.length ? `<h2>${esc(T(lang, 'Questions'))}</h2>${a.faq.map(([q, x]) => `<details><summary>${esc(q)}</summary><p>${esc(x)}</p></details>`).join('')}` : ''}
${contact(lang)}</article></div>`;
  return page({
    lang, path, title: `${a.title} — ${HT(lang, 'HaulPanel Help')}`, description: a.summary, body,
    jsonLd: [{ '@context': 'https://schema.org', '@type': 'HowTo', name: a.title, description: a.summary, url: SITE + path, dateModified: UPDATED, step: a.steps.map((s, i) => ({ '@type': 'HowToStep', position: i + 1, name: s.title, text: s.text })) }],
  });
}
