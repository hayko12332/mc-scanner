import { esc, page, pricingLive, SITE } from './layout.js';
import { fullDate, makeT, pick, type Lang } from './i18n.js';
import { EXTRA_TRUCK, PAID_FROM, PAID_FROM_DAY, type Plan, type PricingCopy, type Row } from './pricing.kit.js';
import { PRICING_ES, UI_ES } from './pricing.es.js';
import { PRICING_RU, UI_RU } from './pricing.ru.js';

export { EXTRA_TRUCK, PAID_FROM };

// /pricing — the plans. Behind a flag until paid plans are announced: with PRICING_PAGE=1 on the server the page is
// public (menu, footer, sitemap, IndexNow); without it only /pricing?preview=1 opens it, marked noindex, so the
// team can look at it while every account stays free.

export const PLANS: Plan[] = [
  {
    id: 'free', name: 'Free', monthly: 0, yearly: 0, who: 'For a new dispatcher or owner-operator.', cta: 'Start free',
    features: ['Up to 2 trucks, 1 user', '20 loads a month', 'AI assistant — 50 messages a month', 'Rate con → load with AI', 'Invoices with rate con, BOL and POD', 'MC / USDOT lookup and broker checks', 'Driver location from the Telegram bot'],
  },
  {
    id: 'pro', name: 'Pro', monthly: 49, yearly: 39, who: 'For a dispatcher running a few trucks.', cta: 'Try it free',
    features: ['Up to 5 trucks, 3 users', 'Unlimited loads', 'AI assistant without a monthly cap*', 'Carrier statements and dispatcher pay', 'Invoice reminders and factoring packets', 'Load alerts inbox and broker tracking links', 'ELD: Samsara (Motive coming soon)', 'QuickBooks Online'],
  },
  {
    id: 'team', name: 'Team', monthly: 129, yearly: 103, who: 'For a dispatch company with a team and many carriers.', cta: 'Try it free', popular: true,
    features: ['Up to 20 trucks, unlimited users', `$${EXTRA_TRUCK} a month for each truck over 20`, 'Everything in Pro', 'Roles and permissions', 'Help moving your data from another TMS', 'Priority support'],
  },
  {
    id: 'broker', name: 'Broker', monthly: 199, yearly: 159, who: 'For a small freight brokerage.', cta: 'Try it free',
    features: ['Unlimited users and carriers', 'Everything in Team', 'Customers, carrier pay and margin on every load', 'Rate confirmations to carriers', 'Invoices to customers in your name', 'Agent pay by margin', 'Carrier checks before you book'],
  },
];

/** Feature table: [feature, free, pro, team, broker]; true = included, a string = the limit. */
const TABLE: Row[] = [
  ['Trucks', '2', '5', `20, then $${EXTRA_TRUCK} each`, 'Unlimited'],
  ['Users', '1', '3', 'Unlimited', 'Unlimited'],
  ['Loads a month', '20', 'Unlimited', 'Unlimited', 'Unlimited'],
  ['AI assistant messages', '50 a month', 'No monthly cap*', 'No monthly cap*', 'No monthly cap*'],
  ['Rate con, BOL and POD reading with AI', true, true, true, true],
  ['Import from Excel, Google Sheets or another TMS', true, true, true, true],
  ['Invoices with documents attached', true, true, true, true],
  ['MC / USDOT lookup, broker and carrier checks', true, true, true, true],
  ['New MC leads', true, true, true, true],
  ['Invoice reminders', false, true, true, true],
  ['Factoring packets', false, true, true, true],
  ['Carrier statements and dispatcher pay', false, true, true, true],
  ['Load alerts inbox', false, true, true, true],
  ['ELD: Samsara (Motive coming soon)', false, true, true, true],
  ['QuickBooks Online', false, true, true, true],
  ['Roles and permissions', false, false, true, true],
  ['Help moving from another TMS', false, false, true, true],
  ['Freight broker mode: customers, carrier pay, margin', false, false, false, true],
  ['Rate confirmations to carriers', false, false, false, true],
  ['Support', 'Email', 'Email', 'Priority', 'Priority'],
];

const FAQ: [string, string][] = [
  ['Is HaulPanel free right now?', `Yes. During the beta every account has every feature with no limits and no credit card. Paid plans start on ${PAID_FROM}; we will email you well before that.`],
  ['What happens to my account when paid plans start?', `Nothing is billed automatically. Your account moves to the Free plan unless you choose a paid plan, and all your loads, carriers and documents stay. You can export your data at any time.`],
  ['What is the founding price?', `Everyone who creates an account before ${PAID_FROM} gets any paid plan at half price for as long as the subscription stays active.`],
  ['Do I pay per user or per truck?', `Not per user: Team and Broker have unlimited users, so adding a dispatcher costs nothing. Each plan includes a number of trucks; on Team every truck over 20 is $${EXTRA_TRUCK} a month.`],
  ['Is there a trial of the paid plans?', 'Yes. After the beta every new account gets 14 days of Team free, with no credit card. During the beta everything is free anyway.'],
  ['What does “no monthly cap” on the AI mean?', '*Normal use of the assistant is included: reading rate cons, creating loads, invoices and checks. We only step in for automated or unusual volume, and we will talk to you first.'],
  ['Can I switch or cancel?', 'Yes, any time from the account settings. Switching up takes effect at once; cancelling keeps your plan until the end of the paid period.'],
  ['How can I pay?', 'Visa, Mastercard, American Express and other major cards. Prices are in US dollars; sales tax is added where it applies.'],
];

const CSS = `<style>
.pr-hero{text-align:center;padding:44px 0 8px}.pr-hero .lead{margin:0 auto}
.beta{display:block;text-align:center;margin:22px auto 0;max-width:760px;padding:12px 18px;border-radius:12px;background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;font-size:15px}
.beta b{color:#064e3b}
.toggle{display:inline-flex;margin:26px auto 0;padding:4px;border:1px solid var(--line);border-radius:99px;background:var(--soft)}
.toggle button{border:0;background:none;font:600 14px/1 inherit;font-family:inherit;padding:9px 16px;border-radius:99px;color:var(--muted);cursor:pointer}
.toggle button[aria-pressed=true]{background:var(--bg);color:var(--text);box-shadow:0 1px 3px rgba(15,23,42,.12)}
.toggle small{color:var(--ok);font-weight:700}
.plans{display:grid;grid-template-columns:repeat(4,1fr);gap:18px;margin:28px 0 12px;align-items:stretch}
.plan{position:relative;display:flex;flex-direction:column;border:1px solid var(--line);border-radius:16px;padding:22px;background:var(--bg)}
.plan.pop{border:2px solid var(--accent);box-shadow:0 20px 50px rgba(37,99,235,.14)}
.plan .badge{position:absolute;top:-12px;left:26px;background:var(--accent);color:#fff;font-size:12px;font-weight:800;padding:4px 10px;border-radius:99px;letter-spacing:.02em}
.plan h2{font-size:20px;margin:0 0 4px}.plan .who{color:var(--muted);font-size:14.5px;line-height:1.45;min-height:42px;margin:0 0 14px}
.price{display:flex;align-items:baseline;gap:6px;margin:0 0 4px}.price b{font-size:44px;letter-spacing:-.03em;line-height:1}.price span{color:var(--muted);font-size:15px}
.billed{font-size:13px;color:var(--muted);min-height:20px;margin:0 0 18px}
.founding{font-size:13px;color:#065f46;background:#ecfdf5;border-radius:8px;padding:6px 10px;margin:0 0 16px}
.plan ul{list-style:none;margin:18px 0 0;padding:0;display:grid;gap:9px;font-size:14.5px}
.plan li{display:flex;gap:9px;align-items:flex-start}.plan li svg{flex:none;margin-top:3px;color:var(--ok)}
.plan .btn{width:100%}
.cmp{width:100%;border-collapse:collapse;margin:14px 0 8px;font-size:15px}
.cmp th,.cmp td{padding:12px 14px;border-bottom:1px solid var(--line);text-align:center}
.cmp th:first-child,.cmp td:first-child{text-align:left}
.cmp thead th{font-size:14px;color:var(--muted);text-transform:uppercase;letter-spacing:.04em;background:var(--soft)}
.cmp tbody tr:nth-child(even){background:#fbfcfe}
.cmp .no{color:#cbd5e1}.cmp .yes{color:var(--ok)}
.tblwrap{overflow-x:auto;border:1px solid var(--line);border-radius:14px}
.fineprint{font-size:13px;color:var(--muted)}
@media (max-width:1100px){.plans{grid-template-columns:repeat(2,1fr)}}@media (max-width:700px){.plans{grid-template-columns:1fr}.plan .who{min-height:0}.cmp{min-width:680px}}
</style>`;

const PT = makeT({ es: UI_ES, ru: UI_RU });
const COPY: PricingCopy = { plans: PLANS, table: TABLE, faq: FAQ };

const check = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

function planCard(lang: Lang, p: Plan): string {
  const t = (s: string) => esc(PT(lang, s));
  const paid = p.monthly > 0;
  const yearly = PT(lang, '{total} billed yearly', { total: `$${(p.yearly * 12).toLocaleString('en-US')}` });
  return `<div class="plan${p.popular ? ' pop' : ''}">${p.popular ? `<span class="badge">${t('Most popular')}</span>` : ''}
<h2>${esc(p.name)}</h2><p class="who">${esc(p.who)}</p>
<div class="price"><b data-m="${p.monthly}" data-y="${p.yearly}">$${p.monthly}</b><span>${t('/ month')}</span></div>
<p class="billed" data-m="${paid ? t('Billed monthly') : t('Free forever')}" data-y="${paid ? esc(yearly) : t('Free forever')}">${paid ? t('Billed monthly') : t('Free forever')}</p>
${paid ? `<p class="founding">${PT(lang, 'Founding price: {price} for accounts created before {date}', { price: `<b>$${Math.round(p.monthly / 2)}${t('/month')}</b>`, date: esc(fullDate(lang, PAID_FROM_DAY)) })}</p>` : ''}
<a class="btn${p.popular ? ' primary' : ''}" href="/#/crm?signup" data-track="pricing_${p.id}">${esc(p.cta)}</a>
<ul>${p.features.map((f) => `<li>${check}<span>${esc(f)}</span></li>`).join('')}</ul></div>`;
}

const TOGGLE_JS = `document.querySelectorAll('.toggle button').forEach(function (b) { b.addEventListener('click', function () {
  var y = b.dataset.p === 'y';
  document.querySelectorAll('.toggle button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
  document.querySelectorAll('.price b').forEach(function (el) { el.textContent = '$' + (y ? el.dataset.y : el.dataset.m); });
  document.querySelectorAll('.billed').forEach(function (el) { el.textContent = y ? el.dataset.y : el.dataset.m; });
}); });`;

/** The pricing page, or null when it is not live and this is not a preview. */
export function pricingPage(query: Record<string, unknown>, lang: Lang = 'en'): string | null {
  const live = pricingLive();
  if (!live && query.preview !== '1') return null;
  const c = pick(lang, { en: COPY, es: PRICING_ES ?? undefined, ru: PRICING_RU ?? undefined });
  const t = (s: string) => esc(PT(lang, s));
  const date = esc(fullDate(lang, PAID_FROM_DAY));
  const cell = (v: string | boolean) => (v === true ? `<span class="yes" aria-label="${t('Included')}">${check}</span>` : v === false ? `<span class="no" aria-label="${t('Not included')}">—</span>` : esc(v));
  const body = `${CSS}<div class="wrap" style="padding-bottom:56px">
<div class="pr-hero"><h1>${t('Simple pricing for dispatchers and brokers')}</h1>
<p class="lead">${t('A flat price for your company, with the AI included. Start free, and upgrade when your board gets busy.')}</p>
<div class="beta">${PT(lang, '{b}Free during beta.{/b} Every feature is free with no limits until {date}. Sign up before then to keep half price on any paid plan.', { b: '<b>', '/b': '</b>', date })}</div>
<div class="toggle" role="group" aria-label="${t('Billing period')}"><button type="button" data-p="m" aria-pressed="true">${t('Monthly')}</button><button type="button" data-p="y" aria-pressed="false">${t('Yearly')} <small>${t('save 20%')}</small></button></div></div>
<div class="plans">${c.plans.map((p) => planCard(lang, p)).join('')}</div>
<p class="fineprint" style="text-align:center">${t('Prices in US dollars. Sales tax added where it applies. Cancel any time.')}</p>
<section class="pad" style="padding-bottom:0"><h2>${t('Compare plans')}</h2>
<div class="tblwrap"><table class="cmp"><thead><tr><th scope="col">${t('Feature')}</th>${c.plans.map((p) => `<th scope="col">${esc(p.name)}</th>`).join('')}</tr></thead>
<tbody>${c.table.map(([f, ...v]) => `<tr><td>${esc(f)}</td>${v.map((x) => `<td>${cell(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
<p class="fineprint">${t('* Normal use of the assistant is included. We only step in for automated or unusual volume, and we talk to you first.')}</p></section>
<section class="pad" style="padding-bottom:0"><h2>${t('Questions')}</h2>${c.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</section>
<div class="final"><h2>${t('Try every feature free during beta')}</h2><p class="muted">${t('No credit card. Bring your loads in from a spreadsheet or rate cons in minutes.')}</p><div class="actions"><a class="btn primary big" href="/#/crm?signup" data-track="pricing_final">${t('Create your free account')}</a></div></div>
</div><script>${TOGGLE_JS}</script>`;
  const offers = c.plans.map((p) => ({ '@type': 'Offer', name: p.name, price: String(p.monthly), priceCurrency: 'USD', url: `${SITE}/pricing` }));
  return page({
    lang,
    path: '/pricing',
    title: PT(lang, 'HaulPanel Pricing — Plans for Dispatch Companies and Freight Brokers'),
    description: PT(lang, 'HaulPanel pricing for dispatch companies and freight brokers: Free, Pro {pro}, Team {team} and Broker {broker} a month, with the AI included. Free during beta until {date}.',
      { pro: `$${c.plans[1].monthly}`, team: `$${c.plans[2].monthly}`, broker: `$${c.plans[3].monthly}`, date: fullDate(lang, PAID_FROM_DAY) }),
    body,
    noindex: !live,
    jsonLd: live ? [
      { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'HaulPanel', url: SITE, applicationCategory: 'BusinessApplication', operatingSystem: 'Web browser', offers },
      { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: c.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    ] : [],
  });
}
