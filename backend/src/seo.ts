import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HREFLANG, HTML_LANG, LANG_NAMES, LANGS, localPath, OG_LOCALE, splitLang, type Lang } from './site/i18n.js';

// Search pages: the app is one page with #/routes, which search engines treat as a single URL. These real paths
// serve the same app with their own title, description, canonical link and readable text, so each can rank for
// its own searches ("new MC leads", "MC number lookup"...). The app opens the matching tool on them.

export interface SeoPage {
  title: string; description: string; h1: string; intro: string; points: string[];
  /** More readable sections under the points (headings with a paragraph). */
  more?: [string, string][];
  /** Questions and answers, shown on the page and marked up as an FAQ for search engines. */
  faq?: [string, string][];
}

/** The picture search results and link previews show for the tool pages. */
export const SEO_IMAGE = { path: '/haulpanel-cover.jpg', width: 1600, height: 900 };

const SITE = 'https://haulpanel.com';

export const SEO_PAGES: Record<string, SeoPage> = {
  '/new-mc-leads': {
    title: 'New MC Leads Daily — Carriers with Phone & Email | HaulPanel',
    description: 'New MC leads every day: carriers and freight brokers that just got FMCSA authority, with phone and email. Export to Excel, Sheets or CSV. Free.',
    h1: 'New MC leads — carriers that just got their authority',
    intro: 'Every day 150+ carriers get their FMCSA operating authority, and most of them don’t have a dispatcher yet. HaulPanel lists them with phone and email so you can call them first.',
    points: [
      'New MC numbers granted today, yesterday, or in the last 7, 14 or 30 days',
      'Phone and email for every carrier, authority verified live on SAFER',
      'New freight brokers too — switch between Carriers and Brokers',
      'Export to Excel, Google Sheets, CSV or your phone’s contacts',
    ],
    more: [
      ['Why call carriers with a brand-new MC', 'A carrier that just got its operating authority usually has no dispatcher, no broker setups and no load history yet. Calling in its first days, before other dispatchers do, is the fastest way for a dispatcher to sign new carriers.'],
      ['What each lead shows', 'Company name, MC and USDOT numbers, the day the authority was granted, state, trucks and drivers, cargo types, and the phone and email from the company’s FMCSA registration — with the authority status checked live.'],
      ['From lead to signed carrier', 'Save a lead to your sales pipeline, note each call and the day to call back, and when the carrier signs it moves onto your HaulPanel dispatch board, ready for loads, rate cons and invoices.'],
    ],
    faq: [
      ['Where does the data come from?', 'From FMCSA’s public data, refreshed every day: the operating authority grants and the company census with each company’s registered phone and email.'],
      ['How many new carriers are there each day?', 'Usually 150 or more on a business day. The list shows how many were granted each day.'],
      ['Are freight brokers included?', 'Yes. Switch between Carriers and Brokers to see new freight brokers with their contacts.'],
      ['Is it free?', 'Yes — New MC leads are free during beta, along with the rest of HaulPanel.'],
      ['Can a company remove its details?', 'Yes. Any company can ask us to hide its details by writing to support@haulpanel.com.'],
    ],
  },
  '/mc-number-lookup': {
    title: 'MC Number Lookup — Check Carriers by MC or USDOT | HaulPanel',
    description: 'Free MC and USDOT lookup: authority, insurance history, live SAFER status, fleet, state registration and companies sharing the same phone or email.',
    h1: 'MC number & USDOT lookup',
    intro: 'Check any trucking company or freight broker before you work with it. Search by MC number, USDOT number, email or phone.',
    points: [
      'Operating authority status and history, verified live on SAFER',
      'Insurance on file: BIPD, cargo, bond — and policy history',
      'Fleet size, cargo types, state business registration, liens and courts',
      'Other companies using the same phone number or email',
    ],
  },
  '/mc-scanner': {
    title: 'MC Scanner — Active Carriers with Phone & Email | HaulPanel',
    description: 'Scan any MC number range and collect authorized carriers or brokers with phone and email, verified live on SAFER. Export to CSV or Excel. Free.',
    h1: 'MC scanner — authorized carriers with phone & email',
    intro: 'Pick a starting MC number and the scanner walks the range, keeping only companies with active authority, a phone and an email.',
    points: [
      'Carriers or freight brokers, active USDOT only',
      'Every company re-checked live on FMCSA SAFER',
      'Copy all phones or emails in one click',
      'Export to CSV, Excel or your phone’s contacts',
    ],
  },
};

/** The app's pages in Spanish and Russian, including the home page ('/'), whose English text lives in index.html. */
const SEO_ES: Record<string, SeoPage> = {
  '/': {
    title: 'HaulPanel — TMS gratis con IA para despachadores y brókers',
    description: 'TMS gratis con IA para despachadores y brókers de carga: rate cons a cargas, BOL/POD, facturas, pagos a transportistas y margen. Además, búsqueda MC y leads MC.',
    h1: 'HaulPanel — el TMS con IA para despachadores de camiones y brókers de carga',
    intro: 'El TMS que hace el papeleo por ti. Gratis durante la beta.',
    points: [
      'Asistente de IA: sube una rate confirmation y la carga aparece en el tablero; sube BOL y POD y cada uno se archiva en su carga; pídele que facture todo lo entregado esta semana.',
      'Para brókers de carga: clientes, pago al transportista y margen en cada carga, rate confirmations por correo a los transportistas y facturas a los clientes.',
      'Tablero de despacho: cada carga desde la reserva hasta el pago, con millas cargadas y vacías, camión y conductor, tarifa por milla, facturas y pagos atrasados.',
      'Búsqueda de empresas por MC, USDOT, correo o teléfono, y nuevos leads MC con teléfono y correo cada día.',
    ],
  },
  '/new-mc-leads': {
    title: 'Nuevos leads MC cada día, con teléfono y correo | HaulPanel',
    description: 'Nuevos leads MC cada día: transportistas y brókers que acaban de obtener autoridad de la FMCSA, con teléfono y correo. Exporta a Excel, Sheets o CSV. Gratis.',
    h1: 'Nuevos leads MC — transportistas que acaban de obtener su autoridad',
    intro: 'Cada día más de 150 transportistas obtienen su autoridad operativa de la FMCSA, y la mayoría todavía no tiene despachador. HaulPanel los muestra con teléfono y correo para que los llames primero.',
    points: [
      'Números MC otorgados hoy, ayer o en los últimos 7, 14 o 30 días',
      'Teléfono y correo de cada transportista, autoridad verificada en vivo en SAFER',
      'También nuevos brókers de carga: cambia entre Transportistas y Brókers',
      'Exporta a Excel, Google Sheets, CSV o los contactos de tu teléfono',
    ],
  },
  '/mc-number-lookup': {
    title: 'Búsqueda de número MC — verifica por MC o USDOT | HaulPanel',
    description: 'Búsqueda gratis de MC y USDOT: autoridad, historial de seguros, estado en vivo en SAFER, flota, registro estatal y empresas con el mismo teléfono o correo.',
    h1: 'Búsqueda de número MC y USDOT',
    intro: 'Verifica cualquier empresa de transporte o bróker de carga antes de trabajar con ella. Busca por número MC, número USDOT, correo o teléfono.',
    points: [
      'Estado e historial de la autoridad operativa, verificado en vivo en SAFER',
      'Seguro registrado: BIPD, carga, fianza — e historial de pólizas',
      'Tamaño de flota, tipos de carga, registro estatal de la empresa, gravámenes y tribunales',
      'Otras empresas que usan el mismo teléfono o correo',
    ],
  },
  '/mc-scanner': {
    title: 'Escáner de MC — transportistas con teléfono | HaulPanel',
    description: 'Escanea cualquier rango de números MC y reúne transportistas o brókers autorizados con teléfono y correo, verificados en vivo en SAFER. Exporta a CSV o Excel.',
    h1: 'Escáner de MC — transportistas autorizados con teléfono y correo',
    intro: 'Elige un número MC inicial y el escáner recorre el rango, quedándose solo con las empresas con autoridad activa, teléfono y correo.',
    points: [
      'Transportistas o brókers de carga, solo con USDOT activo',
      'Cada empresa se verifica de nuevo en vivo en FMCSA SAFER',
      'Copia todos los teléfonos o correos en un clic',
      'Exporta a CSV, Excel o los contactos de tu teléfono',
    ],
  },
};

const SEO_RU: Record<string, SeoPage> = {
  '/': {
    title: 'HaulPanel — бесплатная TMS с ИИ для диспетчеров и брокеров',
    description: 'Бесплатная TMS с ИИ-ассистентом для диспетчеров траков и фрейт-брокеров: рейт-коны в грузы, BOL/POD, инвойсы, стейтменты, маржа. Плюс проверка MC и MC-лиды.',
    h1: 'HaulPanel — TMS с ИИ для траковых диспетчеров и фрейт-брокеров',
    intro: 'TMS, которая делает бумажную работу за вас. Бесплатно на время беты.',
    points: [
      'ИИ-ассистент: загрузите рейт-конфирмейшен — и груз уже на доске; загрузите BOL и POD — каждый ляжет к своему грузу; попросите выставить инвойсы за всё доставленное на этой неделе.',
      'Для фрейт-брокеров: клиенты, оплата перевозчику и маржа по каждому грузу, рейт-коны перевозчикам на email, инвойсы клиентам.',
      'Диспетчерская доска: каждый груз от букинга до оплаты — гружёные и пустые мили, трак и водитель, ставка за милю, инвойсы и просроченные оплаты.',
      'Проверка компаний по MC, USDOT, email или телефону и новые MC-лиды с телефоном и email каждый день.',
    ],
  },
  '/new-mc-leads': {
    title: 'Новые MC-лиды каждый день — с телефоном и email | HaulPanel',
    description: 'Новые MC-лиды каждый день: перевозчики и брокеры, только что получившие авторити FMCSA, с телефоном и email. Выгрузка в Excel, Sheets или CSV. Бесплатно.',
    h1: 'Новые MC-лиды — перевозчики, только что получившие авторити',
    intro: 'Каждый день 150+ перевозчиков получают operating authority в FMCSA, и у большинства ещё нет диспетчера. HaulPanel показывает их с телефоном и email, чтобы вы позвонили первыми.',
    points: [
      'MC-номера, выданные сегодня, вчера или за последние 7, 14 или 30 дней',
      'Телефон и email каждого перевозчика, авторити проверено онлайн в SAFER',
      'И новые фрейт-брокеры — переключайтесь между «Перевозчики» и «Брокеры»',
      'Выгрузка в Excel, Google Sheets, CSV или контакты телефона',
    ],
  },
  '/mc-number-lookup': {
    title: 'Проверка MC-номера — перевозчик по MC или USDOT | HaulPanel',
    description: 'Бесплатная проверка MC и USDOT: авторити, история страховок, статус в SAFER онлайн, флот, регистрация в штате и компании с тем же телефоном или email.',
    h1: 'Проверка MC и USDOT',
    intro: 'Проверьте любую траковую компанию или фрейт-брокера перед работой. Поиск по MC, USDOT, email или телефону.',
    points: [
      'Статус и история авторити, проверка онлайн в SAFER',
      'Страховка: BIPD, cargo, bond — и история полисов',
      'Размер флота, виды грузов, регистрация компании в штате, залоги и суды',
      'Другие компании с тем же телефоном или email',
    ],
  },
  '/mc-scanner': {
    title: 'MC-сканер — перевозчики с телефоном и email | HaulPanel',
    description: 'Сканируйте любой диапазон MC-номеров и собирайте перевозчиков и брокеров с активным авторити, телефоном и email, проверенных в SAFER. Выгрузка в CSV или Excel.',
    h1: 'MC-сканер — перевозчики с авторити, телефоном и email',
    intro: 'Выберите стартовый MC-номер — сканер пройдёт по диапазону и оставит только компании с активным авторити, телефоном и email.',
    points: [
      'Перевозчики или фрейт-брокеры, только с активным USDOT',
      'Каждая компания перепроверяется онлайн в FMCSA SAFER',
      'Все телефоны или email копируются в один клик',
      'Выгрузка в CSV, Excel или контакты телефона',
    ],
  },
};

const FALLBACK_WORDS: Record<Lang, { partOf: string; tms: string; more: string; faq: string }> = {
  en: { partOf: 'Part of {link} — the AI TMS for truck dispatchers and freight brokers. Data: official FMCSA open data and SAFER.', tms: 'HaulPanel TMS', more: 'More tools:', faq: 'Questions' },
  es: { partOf: 'Parte de {link} — el TMS con IA para despachadores de camiones y brókers de carga. Datos: datos abiertos oficiales de la FMCSA y SAFER.', tms: 'HaulPanel TMS', more: 'Más herramientas:', faq: 'Preguntas frecuentes' },
  ru: { partOf: 'Часть {link} — TMS с ИИ для траковых диспетчеров и фрейт-брокеров. Данные: официальные открытые данные FMCSA и SAFER.', tms: 'HaulPanel TMS', more: 'Другие инструменты:', faq: 'Вопросы и ответы' },
};

/**
 * Which app page an address is, in which language: the search pages in all three languages, and the home page in
 * Spanish and Russian (/es, /ru). The English home page is index.html as built. Null for anything else.
 */
export function seoPageFor(fullPath: string): { lang: Lang; path: string; page: SeoPage } | null {
  const { lang, path } = splitLang(fullPath.replace(/\/+$/, '') || '/');
  const page = lang === 'es' ? SEO_ES[path] : lang === 'ru' ? SEO_RU[path] : path === '/' ? undefined : SEO_PAGES[path];
  return page ? { lang, path, page } : null;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The app's index.html with a search page's own title, description, canonical URL, language links and readable text. */
export function seoHtml(html: string, path: string, page: SeoPage, lang: Lang = 'en'): string {
  const url = SITE + (lang === 'en' && path === '/' ? '/' : localPath(lang, path));
  const w = FALLBACK_WORDS[lang];
  const pages = lang === 'es' ? SEO_ES : lang === 'ru' ? SEO_RU : SEO_PAGES;
  const home = SITE + (lang === 'en' ? '/' : localPath(lang, '/'));
  const fallback = `<main class="boot-text" style="max-width: 760px; margin: 0 auto; padding: 24px 16px; font: 15px/1.5 -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif">
        <h1>${esc(page.h1)}</h1>
        <p>${esc(page.intro)}</p>
        <ul>${page.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
        ${(page.more ?? []).map(([h, p]) => `<h2>${esc(h)}</h2><p>${esc(p)}</p>`).join('')}
        ${page.faq?.length ? `<h2>${esc(w.faq)}</h2><dl>${page.faq.map(([q, a]) => `<dt><b>${esc(q)}</b></dt><dd>${esc(a)}</dd>`).join('')}</dl>` : ''}
        <p>${esc(w.partOf).replace('{link}', `<a href="${home}">HaulPanel</a>`)}</p>
        <p>${esc(w.more)} ${Object.entries(pages).filter(([p]) => p !== path && p !== '/').map(([p, x]) => `<a href="${SITE}${localPath(lang, p)}">${esc(x.h1.split(' — ')[0])}</a>`).join(' · ')} · <a href="${home}">${esc(w.tms)}</a></p>
        <p>${LANGS.map((l) => `<a href="${SITE}${l === 'en' && path === '/' ? '/' : localPath(l, path)}" hreflang="${HREFLANG[l]}">${LANG_NAMES[l]}</a>`).join(' · ')}</p>
      </main>`;
  const img = SITE + SEO_IMAGE.path;
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebPage', url, name: page.title, inLanguage: HTML_LANG[lang],
    primaryImageOfPage: { '@type': 'ImageObject', url: img, width: SEO_IMAGE.width, height: SEO_IMAGE.height }, image: img, isPartOf: { '@id': `${SITE}/#site` } }).replace(/</g, '\\u003c');
  const faqLd = page.faq?.length
    ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: page.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }).replace(/</g, '\\u003c')}</script>`
    : '';
  const alternates = LANGS.map((l) => `<link rel="alternate" hreflang="${HREFLANG[l]}" href="${SITE}${l === 'en' && path === '/' ? '/' : localPath(l, path)}" />`).join('\n    ')
    + `\n    <link rel="alternate" hreflang="x-default" href="${SITE}${path}" />`;
  return html
    .replace(/<html lang="[^"]*"/, `<html lang="${HTML_LANG[lang]}"`)
    .replace(/<script type="application\/ld\+json" id="ld-page">[\s\S]*?<\/script>/, `<script type="application/ld+json" id="ld-page">${ld}</script>${faqLd}`)
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(page.title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${esc(page.description)}$2`)
    .replace(/\s*<link rel="alternate" hreflang="[^"]*" href="[^"]*" \/>/g, '')
    .replace(/(<link rel="canonical" href=")[^"]*(" \/>)/, `$1${url}$2\n    ${alternates}`)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${url}$2`)
    .replace(/(<meta property="og:locale" content=")[^"]*(")/, `$1${OG_LOCALE[lang]}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${esc(page.title)}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${esc(page.description)}$2`)
    .replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${esc(page.title)}$2`)
    .replace(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${esc(page.description)}$2`)
    .replace(/<main(?: class="[^"]*")? style="[^"]*">[\s\S]*?<\/main>/, fallback);
}

const indexPath = fileURLToPath(new URL('../../frontend/dist/index.html', import.meta.url));
let cached: { mtime: number; html: string } | null = null;

/** The built index.html, re-read when a new build replaces it. */
export function indexHtml(): string | null {
  try {
    const mtime = statSync(indexPath).mtimeMs;
    if (!cached || cached.mtime !== mtime) cached = { mtime, html: readFileSync(indexPath, 'utf8') };
    return cached.html;
  } catch {
    return null;
  }
}
