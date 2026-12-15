import { esc, FEATURE_LINKS, page, SITE, T } from './layout.js';
import { makeT, pick, type Lang } from './i18n.js';
import { FEATURES_ES, UI_ES } from './features.es.js';
import { FEATURES_RU, UI_RU } from './features.ru.js';

// Feature pages, one per search intent ("freight broker TMS", "truck dispatch software", "rate confirmation AI",
// "BOL POD software"). Plain, honest copy about what HaulPanel does today — no invented numbers or reviews.

export interface Feature {
  title: string;
  description: string;
  kicker: string;
  h1: string;
  lead: string;
  image: string;
  /** Width and height of the image when it isn't 1600×941. */
  imageSize?: [number, number];
  imageAlt: string;
  cards: { icon: string; h: string; p: string; points?: string[] }[];
  steps: [string, string][];
  faq: [string, string][];
}

export const FEATURES: Record<string, Feature> = {
  '/truck-dispatch-software': {
    title: 'Free Truck Dispatch Software with an AI Assistant | HaulPanel',
    description: 'Truck dispatch software for dispatch companies: loads, trucks and drivers, rate per mile, carrier statements, invoices and factoring — with an AI assistant that does the paperwork. Free during beta.',
    kicker: 'For truck dispatch companies',
    h1: 'Truck dispatch software that does the paperwork for you',
    lead: 'Every load from booking to payment on one board — and an AI assistant that turns rate cons into loads, files BOLs and PODs, and prepares invoices for you to approve.',
    image: '/auth-board.jpg',
    imageAlt: 'HaulPanel dispatch board: loads by week with lane, miles, rate per mile, carrier, truck and status',
    cards: [
      { icon: '▦', h: 'One board for every load', p: 'Broker, load number, lane with loaded and empty miles, truck and driver, rate per mile and status — grouped by week, with gross and unpaid totals.' },
      { icon: '$', h: 'Carrier statements in one click', p: 'Each carrier’s dispatch fee as a percent of gross or a flat weekly amount, weekly statement PDFs, and every dispatcher’s pay by their percent.' },
      { icon: '✉', h: 'Invoices and factoring', p: 'Email the invoice with the rate con, BOL and POD in one PDF, get polite reminders sent while it’s unpaid, or send the packet to the carrier’s factoring company.' },
      { icon: '✦', h: 'AI assistant', p: 'Ask in plain words: “invoice everything delivered this week”, “which truck fits this load”, “check MC 1188808”. It does the work; emails wait for your OK.' },
      { icon: '⌖', h: 'Trucks on the map', p: 'Live location and hours of service from Samsara, or the driver’s location from our Telegram bot — and a tracking link for the broker.' },
      { icon: '⇪', h: 'Bring your spreadsheet', p: 'Drop your Excel or Google Sheets load log, carrier list or old TMS export: AI maps the columns and you check the preview before anything is saved.' },
    ],
    steps: [['Create a free account', 'Name, company and MC number — the rest fills in from FMCSA.'], ['Bring your loads in', 'Drop rate cons, spreadsheets or screenshots; AI puts them on the board.'], ['Work from one panel', 'Book, track, invoice and pay out carriers — with the AI doing the typing.']],
    faq: [
      ['Is HaulPanel really free?', 'Yes — HaulPanel is free during beta, with no credit card. If we introduce paid plans later, we will tell you before anything is billed.'],
      ['Who is it for?', 'Truck dispatch services that book loads from brokers for their carriers. Freight brokers have their own mode — see the freight broker TMS page.'],
      ['Can I import my current loads?', 'Yes. Excel, CSV, Google Sheets and exports or screenshots of other TMSs work. AI reads the columns and you review everything before it is saved.'],
      ['Does it work with ELDs and factoring companies?', 'Samsara connects with the carrier’s API token for live location and hours of service. Invoice packets can be emailed to any factoring company.'],
      ['Does the AI send emails on its own?', 'No. The assistant makes board changes you can undo, but every email — invoices, factoring packets, messages to brokers — waits for your OK.'],
    ],
  },
  '/freight-broker-tms': {
    title: 'Freight Broker TMS — Customers, Carrier Pay & Margin, with AI | HaulPanel',
    description: 'A simple TMS for freight brokers: customers, carrier pay and margin on every load, rate confirmations emailed to carriers, invoices to customers, carrier checks and BOL/POD handling. Free during beta.',
    kicker: 'For freight brokers',
    h1: 'A freight broker TMS that keeps the margin in view',
    lead: 'Customer rate, carrier pay and margin on every load. Rate confirmations to carriers in one click, invoices to customers in your name, and an AI assistant that handles the documents.',
    image: '/feature-broker.jpg',
    imageAlt: 'HaulPanel in freight broker mode: customers, carriers, margin on every load and what is owed to carriers',
    cards: [
      { icon: '%', h: 'Margin on every load', p: 'Enter the customer rate and the carrier pay; margin and margin % show on the load, on the board and in reports. Agents are paid a percent of the margin.' },
      { icon: '✍', h: 'Rate cons to carriers', p: 'A clean rate confirmation PDF with the lane, dates, carrier pay, instructions and a signature line — emailed to the carrier, with a copy kept on the load.' },
      { icon: '✉', h: 'Invoices to customers', p: 'Invoice the customer in your company’s name with the BOL and POD attached. The carrier’s rate con never goes to the customer.' },
      { icon: '☰', h: 'Customers in one list', p: 'Revenue, margin, open invoices and how fast each customer pays, built from your loads — no separate CRM to keep up to date.' },
      { icon: '⇄', h: 'Owed to carriers', p: 'See what you owe carriers for delivered loads and mark them paid. Delivered, invoiced and paid are tracked separately for customers and carriers.' },
      { icon: '✓', h: 'Carrier checks', p: 'Check any carrier by MC or USDOT before you book: authority, insurance on file and other companies sharing its phone or email.' },
    ],
    steps: [['Sign up as a freight broker', 'Choose “Freight broker” — the board switches to customers, carrier pay and margin.'], ['Book a load', 'Customer, lane, customer rate, carrier and carrier pay — or drop the customer’s order and let AI fill it in.'], ['Send the paperwork', 'Rate con to the carrier, invoice with POD to the customer, payment tracked on both sides.']],
    faq: [
      ['Is this a full enterprise brokerage TMS?', 'No — HaulPanel is built for small brokerages that want the essentials done fast: loads, margin, rate cons, invoices, documents and carrier checks. It is free during beta.'],
      ['Do you store payment card or bank details?', 'No. HaulPanel tracks amounts and dates; payments themselves stay with your bank or accounting software.'],
      ['Can agents work on the same board?', 'Yes. Invite each agent by email; agents see their own loads and their pay as a percent of the margin.'],
      ['Can I switch from dispatcher mode?', 'Yes — click your company name in the sidebar and choose Freight broker.'],
    ],
  },
  '/rate-confirmation-ai': {
    title: 'Rate Confirmation Reader — AI Turns Rate Cons into Loads | HaulPanel',
    description: 'Drop a rate confirmation PDF or photo and AI reads the broker, load number, pickup and delivery, dates and rate into a new load in seconds. Part of HaulPanel, free during beta.',
    kicker: 'AI rate confirmation reader',
    h1: 'Drop a rate con. The load is on your board.',
    lead: 'HaulPanel’s AI reads rate confirmations — PDFs or phone photos — and fills in the broker, MC, load number, pickup and delivery, dates, rate and notes. You check it and save.',
    image: '/haulpanel-demo.jpg',
    imageAlt: 'HaulPanel new load form filled from a rate confirmation',
    cards: [
      { icon: '⇪', h: 'PDF or photo', p: 'Works with broker rate cons as PDFs and with photos taken on a phone. Several pages and extra stops are fine.' },
      { icon: '✦', h: 'The fields that matter', p: 'Broker name and MC, billing email, load number, first pickup and last delivery, dates, total pay, miles and the appointment and reference notes.' },
      { icon: '📎', h: 'Kept with the load', p: 'The rate con is attached to the load, ready to go out with the invoice in one PDF.' },
      { icon: '✓', h: 'Broker checked', p: 'The broker’s MC is checked with FMCSA as soon as it is read — authority and bond on file.' },
    ],
    steps: [['Open “New load”', 'Or just drop the file into the AI chat.'], ['Drop the rate con', 'AI reads it in a few seconds.'], ['Check and save', 'Fix anything unclear; the file stays with the load.']],
    faq: [
      ['Which rate confirmations does it read?', 'Any broker’s rate con as a PDF, JPEG or PNG up to 10 MB, including phone photos. If something isn’t printed on it, the field is left empty for you.'],
      ['Is my document used to train AI?', 'No. Documents are sent to our AI provider only to read them for you and are not used to train models.'],
      ['Does it work for brokers too?', 'Yes — on a freight broker board it reads your customer’s order or tender into a new load the same way.'],
    ],
  },
  '/bol-pod-software': {
    title: 'BOL & POD Software — AI Files Every Document to Its Load | HaulPanel',
    description: 'Drop a stack of BOLs and PODs: AI reads load numbers, lanes and dates, finds the right load, checks the receiver’s signature, notes shortages and damage, and marks signed PODs delivered.',
    kicker: 'BOL & POD processing',
    h1: 'Drop the BOLs and PODs. AI files each one to its load.',
    lead: 'No more renaming photos and hunting for the right load. HaulPanel reads every bill of lading and proof of delivery, matches it to the load and marks signed PODs delivered — ready to invoice.',
    image: '/feature-bol-pod.jpg',
    imageAlt: 'HaulPanel BOL and POD upload: each POD matched to its load, receiver signature and shortage noted',
    cards: [
      { icon: '⧉', h: 'A whole stack at once', p: 'Drop as many PDFs and phone photos as you have. Each one is read on its own and shown with what was found.' },
      { icon: '⌕', h: 'Matched to the right load', p: 'Load, PRO, BOL and PO numbers settle it; otherwise the pickup and delivery cities and dates point to the load. Unsure? You pick.' },
      { icon: '✍', h: 'Signature and exceptions', p: 'It checks that the receiver signed and notes shortages, damage or refusals — and keeps them in the load’s notes.' },
      { icon: '✓', h: 'Delivered, ready to invoice', p: 'A signed POD marks the load delivered. The invoice goes out with the rate con, BOL and POD in one PDF.' },
      { icon: '✈', h: 'From drivers too', p: 'Drivers can send the POD photo to our Telegram bot; it lands on their load and marks it delivered.' },
      { icon: '✦', h: 'Or just ask the AI', p: 'Send a POD in the AI chat and it finds the load, attaches it and updates the status — and tells you if a signature is missing.' },
    ],
    steps: [['Click “BOL / POD”', 'On the Loads page.'], ['Drop the documents', 'PDFs or photos, as many as you have.'], ['Check and save', 'Each document goes to its load; signed PODs mark loads delivered.']],
    faq: [
      ['What if a document matches the wrong load?', 'Nothing is saved until you press Save. Every document shows the load it was matched to and why, and you can pick another load.'],
      ['What does it read from a POD?', 'Reference numbers, shipper and consignee, cities, pickup and delivery dates, pieces and weight, whether the receiver signed, and any exceptions written on it.'],
      ['Is it only for brokers?', 'No — dispatch companies and freight brokers both use it.'],
    ],
  },
  '/dispatch-fee-invoice': {
    title: 'Dispatch Fee Invoice for Truck Dispatchers — Bill Carriers Weekly | HaulPanel',
    description: 'Bill every carrier its dispatch fee each week: a dispatch fee invoice PDF with the week’s loads, gross and your percent or flat fee, emailed to the carrier in one click. Free during beta.',
    kicker: 'For truck dispatch services',
    h1: 'Bill your carriers their dispatch fee in one click',
    lead: 'HaulPanel adds up each carrier’s week — the loads, the gross and your fee — and makes the dispatch fee invoice for you. Email it to the carrier or download the PDF.',
    image: '/auth-board.jpg',
    imageAlt: 'HaulPanel dispatch board with each carrier’s loads, gross and dispatch fee for the week',
    cards: [
      { icon: '%', h: 'Your fee, your way', p: 'A percent of the gross, a percent of the linehaul only, or a flat amount per week — set for each carrier.' },
      { icon: '▦', h: 'The whole week on one page', p: 'Every load of the week with its date, load number, broker, lane and gross, then the fee line and the amount due.' },
      { icon: '✉', h: 'Emailed to the carrier', p: 'One click sends the PDF to the carrier from your company name. Their reply comes to your own email.' },
      { icon: '✦', h: 'Or ask the AI', p: '“Send Blue Ridge Freight my 5% invoice for last week” — the assistant shows you the email and sends it after your OK.' },
      { icon: '!', h: 'Nothing slips', p: 'Carriers without a fee are flagged, and you can set the fee right there before you bill them.' },
      { icon: '⇪', h: 'Built from your loads', p: 'The invoice comes from the loads already on your board, and AI puts loads there from rate cons — nothing to retype.' },
    ],
    steps: [
      ['Set each carrier’s fee', 'A percent of gross, a percent of linehaul, or a flat weekly amount.'],
      ['Dispatch as usual', 'Loads go on the board from rate cons, spreadsheets or by hand.'],
      ['Send the invoices', 'Open Carrier invoices, pick the week and email each carrier its invoice.'],
    ],
    faq: [
      ['What is a dispatch fee invoice?', 'The invoice a truck dispatch service sends to a carrier it dispatches for: usually a percent of the gross the carrier earned on the loads booked that week, or a flat weekly fee.'],
      ['How do dispatchers usually charge carriers?', 'Most dispatch services take a percent of the gross, often somewhere between 3% and 10%, and some charge a flat weekly fee instead. HaulPanel works with either, and with a percent of the linehaul only.'],
      ['Is this the same as the invoice to the broker?', 'No. The broker invoice bills the freight in the carrier’s name; the dispatch fee invoice bills the carrier for your service. HaulPanel makes both and never mixes them up.'],
      ['Can I see the invoice before it goes out?', 'Yes. Download the PDF first, or let the AI assistant prepare the email — nothing is sent until you press Send or say OK.'],
      ['Is it free?', 'Yes — HaulPanel is free during beta, with no credit card.'],
    ],
  },
  '/free-tms': {
    title: 'Free TMS for Truck Dispatchers and Small Brokerages, with AI | HaulPanel',
    description: 'A free TMS for truck dispatch services and small freight brokerages: loads, rate cons, BOL/POD, invoices with documents, factoring packets, carrier fees and an AI assistant. Free during beta, no credit card.',
    kicker: 'Free during beta · No credit card',
    h1: 'A free TMS that does the paperwork for you',
    lead: 'Loads, documents, invoices and carrier pay on one board — with an AI assistant that reads rate cons and PODs, files them to the right load and prepares your invoices. No credit card and no setup fee.',
    image: '/haulpanel-demo.jpg',
    imageSize: [1280, 720],
    imageAlt: 'HaulPanel free TMS: a new load filled in from a rate confirmation by the AI assistant',
    cards: [
      { icon: '▦', h: 'The whole job on one board', p: 'Every load from booking to payment: broker, load number, lane, loaded and empty miles, truck and driver, rate per mile and status.' },
      { icon: '✦', h: 'AI that saves hours', p: 'Drop a rate con and the load is on the board. Drop a stack of BOLs and PODs and each one is filed to its load.' },
      { icon: '✉', h: 'Get paid faster', p: 'Invoices with the rate con, BOL and POD in one PDF, polite reminders while unpaid, or the packet straight to the factoring company.' },
      { icon: '$', h: 'Carrier and dispatcher pay', p: 'Weekly dispatch fee invoices to carriers and each dispatcher’s pay by their percent — or margin and carrier pay in broker mode.' },
      { icon: '⇪', h: 'Move in from spreadsheets', p: 'Drop your Excel or Google Sheets load log or another TMS export; AI maps the columns and you check before anything is saved.' },
      { icon: '⌕', h: 'Carrier and broker checks', p: 'Look up any MC or USDOT: authority, insurance on file and companies sharing the same phone or email — from FMCSA data.' },
    ],
    steps: [
      ['Create a free account', 'With your email or Google. Add your MC and the company details fill in from FMCSA.'],
      ['Bring your loads in', 'Rate cons, spreadsheets or screenshots — the AI puts them on the board.'],
      ['Run your week', 'Book, track, invoice and pay out from one panel.'],
    ],
    faq: [
      ['Is HaulPanel really free?', 'Yes — it is free during beta, with no credit card. If paid plans come later, you will be told before anything is billed.'],
      ['Who is it for?', 'Truck dispatch services that book loads for their carriers, small carriers that dispatch their own trucks, and small freight brokerages (broker mode with customers, carrier pay and margin).'],
      ['What do I need to start?', 'An email address or a Google account. Everything else can be added later, and the AI assistant can walk you through setting up the board.'],
      ['How is it different from other free TMSs?', 'The AI assistant does the paperwork: it reads rate cons, BOLs and PODs, fills the loads in and prepares invoices — you check and approve instead of typing.'],
    ],
  },
  '/dispatcher-crm': {
    title: 'Truck Dispatcher CRM — Find New Carriers, Track Calls, Sign Them | HaulPanel',
    description: 'A CRM for truck dispatchers: carriers with new MC authority every day with phone and email, a sales pipeline for calls and call-backs, and each carrier you sign goes onto your dispatch board. Free during beta.',
    kicker: 'For dispatchers looking for carriers',
    h1: 'Find carriers to dispatch, call them, sign them',
    lead: 'Every day FMCSA grants authority to new carriers who need loads. HaulPanel lists them with phone and email, keeps every call in a simple pipeline, and puts each carrier you sign on your dispatch board.',
    image: '/new-mc-leads.jpg',
    imageSize: [1600, 900],
    imageAlt: 'HaulPanel New MC leads: carriers that just got operating authority, with phone, email and fleet size',
    cards: [
      { icon: '★', h: 'New MC carriers every day', p: 'Carriers that just got operating authority, with phone, email, fleet size and state. Filter them and export to Excel or Google Sheets.' },
      { icon: '☰', h: 'A pipeline, not a spreadsheet', p: 'Save a carrier in one click, then track it: called, interested, agreement, signed — with a one-line note and the day to call back.' },
      { icon: '⏰', h: 'Call-backs in your morning email', p: 'The carriers to call today come first in your morning email, and the sidebar shows how many are due.' },
      { icon: '✓', h: 'Signed — on your board', p: 'Mark a carrier signed and it becomes a carrier on your dispatch board, ready for loads, rate cons and invoices.' },
      { icon: '✦', h: 'Or ask the AI', p: '“Find new carriers in Texas with 2+ trucks and save them to my pipeline” or “Who do I call today?”' },
      { icon: '⌕', h: 'Check before you sign', p: 'Authority, insurance on file and other companies sharing the same phone or email, from FMCSA data.' },
    ],
    steps: [
      ['Open New MC leads', 'Pick the state, fleet size and cargo you dispatch for.'],
      ['Save and call', 'Each saved carrier keeps its status, notes and call-back day.'],
      ['Sign and dispatch', 'Signed carriers move onto your board, ready for their first load.'],
    ],
    faq: [
      ['Where do the carriers come from?', 'From FMCSA’s public data: carriers that recently got operating authority, with the phone and email they registered with FMCSA.'],
      ['How is this better than a spreadsheet?', 'Each carrier keeps its status, notes and call-back date; the calls due today are listed every morning; and a signed carrier moves onto your board with its MC, phone and email — no copying.'],
      ['Can a company remove its details?', 'Yes. Any company can ask us to remove its details by writing to support@haulpanel.com.'],
      ['Is it free?', 'Yes — HaulPanel is free during beta, with no credit card.'],
    ],
  },
};

const FT = makeT({ es: UI_ES, ru: UI_RU });

/** A feature page in a language, or null for other paths. */
export function featurePage(path: string, lang: Lang = 'en'): string | null {
  if (!FEATURES[path]) return null;
  const f = pick(lang, { en: FEATURES, es: FEATURES_ES ?? undefined, ru: FEATURES_RU ?? undefined })[path] ?? FEATURES[path];
  const t = (s: string) => esc(FT(lang, s));
  const c = (s: string) => esc(T(lang, s));
  const others = FEATURE_LINKS.filter(([p]) => p !== path);
  const size = f.imageSize ?? FEATURES[path].imageSize ?? (f.image === '/haulpanel-demo.jpg' ? [1280, 720] : [1600, 941]);
  const body = `<div class="wrap"><div class="hero">
<div><span class="kicker">✦ ${esc(f.kicker)}</span><h1>${esc(f.h1)}</h1><p class="lead">${esc(f.lead)}</p>
<div class="actions"><a class="btn primary big" href="/#/crm?signup">${c('Start free')}</a><a class="btn big" href="/#/crm?demo=1">${c('Open the demo board')}</a></div>
<p class="note">${c('Free during beta · No credit card · Set up in minutes')}</p></div>
<div class="shot"><img src="${esc(f.image)}" alt="${esc(f.imageAlt)}" width="${size[0]}" height="${size[1]}" loading="eager"></div>
</div></div>
<div class="band"><div class="wrap"><h2>${t('What you get')}</h2><div class="grid3" style="margin-top:20px">
${f.cards.map((x) => `<div class="card"><div class="ico" aria-hidden="true">${esc(x.icon)}</div><h3>${esc(x.h)}</h3><p class="muted">${esc(x.p)}</p></div>`).join('')}
</div></div></div>
<section class="pad"><div class="wrap"><h2>${t('How it works')}</h2><ol class="steps" style="margin-top:20px">
${f.steps.map(([h, p]) => `<li><h3>${esc(h)}</h3><p class="muted">${esc(p)}</p></li>`).join('')}
</ol></div></section>
<div class="band"><div class="wrap" style="max-width:820px"><h2>${c('Questions')}</h2>
${f.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
</div></div>
<section class="final"><div class="wrap"><h2>${c('Try HaulPanel free')}</h2><p class="lead" style="margin:0 auto">${t('The AI TMS for truck dispatchers and freight brokers.')}</p>
<div class="actions"><a class="btn primary big" href="/#/crm?signup">${c('Create a free account')}</a><a class="btn big" href="/#/crm?demo=1">${c('Open the demo board')}</a></div>
<p class="note">${t('Also:')} ${others.map(([p, l]) => `<a href="${p}">${c(l)}</a>`).join(' · ')} · <a href="/mc-number-lookup">${c('MC number lookup')}</a></p></div></section>`;
  return page({
    lang, path, title: f.title, description: f.description, body, image: SITE + f.image, imageSize: size,
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'HaulPanel', url: SITE + path, applicationCategory: 'BusinessApplication', operatingSystem: 'Web browser',
        description: f.description, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD', description: FT(lang, 'Free during beta') }, screenshot: SITE + f.image },
      { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: f.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    ],
  });
}
