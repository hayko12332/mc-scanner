// The shared frame of the server-rendered public pages (company pages, state and city lists, feature pages):
// light, fast, readable without JavaScript, with the same brand as the app. In English, Spanish and Russian.

import {
  HREFLANG, HTML_LANG, LANG_NAMES, LANG_SHORT, LANGS, localizeLinks, localizeUrl, localPath, makeT, OG_LOCALE, stateIn, type Lang,
} from './i18n.js';


/** Google Tag Manager (GA4 is set up in the container). Loads only on haulpanel.com, never in development. */
const GTM_HEAD = "<script>if(location.hostname==='haulpanel.com'){(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','GTM-NXLL2S8B');}</script>";
const GTM_BODY = '<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-NXLL2S8B" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>';

export const SITE = 'https://haulpanel.com';

/** The pricing page is public only with PRICING_PAGE=1 on the server (see pricing.ts). */
export const pricingLive = () => process.env.PRICING_PAGE === '1';

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const STATES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia',
  FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine',
  MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada',
  NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon',
  PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia',
  WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', PR: 'Puerto Rico', GU: 'Guam', VI: 'U.S. Virgin Islands', AS: 'American Samoa', MP: 'Northern Mariana Islands',
  AB: 'Alberta', BC: 'British Columbia', MB: 'Manitoba', NB: 'New Brunswick', NL: 'Newfoundland and Labrador', NS: 'Nova Scotia', ON: 'Ontario', PE: 'Prince Edward Island',
  QC: 'Quebec', SK: 'Saskatchewan',
};
export const stateName = (st: string, lang: Lang = 'en') => stateIn(lang, st, STATES[st] ?? st);

/** The site frame's words, and phrases many pages share (buttons, "Questions", "Free during beta"…). */
export const T = makeT({
  es: {
    Dispatchers: 'Despachadores', Brokers: 'Brókers', 'Dispatch software': 'Software de despacho', 'Broker TMS': 'TMS para brókers',
    'Dispatch fee invoices': 'Facturas a transportistas', 'Free TMS': 'TMS gratis', 'Dispatcher CRM': 'CRM para despachadores', 'MC lookup': 'Buscar MC', 'New MC leads': 'Nuevos leads MC', 'Free tools': 'Herramientas gratis',
    Pricing: 'Precios', 'Log in': 'Iniciar sesión', 'Start free': 'Empieza gratis', Product: 'Producto', 'Truck dispatch software': 'Software de despacho de camiones',
    'Freight broker TMS': 'TMS para brókers de carga', 'Rate confirmation AI': 'IA para confirmaciones de tarifa', 'BOL & POD software': 'Software de BOL y POD',
    'HaulPanel TMS': 'HaulPanel TMS', Tools: 'Herramientas', 'MC number lookup': 'Búsqueda de número MC', 'MC scanner': 'Escáner de MC',
    'Carrier directory': 'Directorio de transportistas', 'Free trucking tools': 'Herramientas gratis para transporte', 'Rate per mile calculator': 'Calculadora de tarifa por milla',
    'Freight invoice template': 'Plantilla de factura de flete', 'How to become a dispatcher': 'Cómo ser despachador', 'Trucking services': 'Servicios para transportistas',
    'Carriers by state': 'Transportistas por estado', Company: 'Empresa', 'Help & setup guides': 'Ayuda y guías', 'Privacy Policy': 'Política de privacidad (en inglés)',
    'Terms of Service': 'Términos del servicio (en inglés)', 'Telegram bot': 'Bot de Telegram', 'HaulPanel on G2': 'HaulPanel en G2', Language: 'Idioma',
    'Company data from FMCSA public records; HaulPanel is not affiliated with FMCSA or USDOT.': 'Datos de empresas de los registros públicos de la FMCSA; HaulPanel no está afiliado a la FMCSA ni al USDOT.',
    Questions: 'Preguntas frecuentes', 'Open the demo board': 'Abrir el tablero demo', 'Create a free account': 'Crear una cuenta gratis', 'Try HaulPanel free': 'Prueba HaulPanel gratis',
    'Free during beta · No credit card · Set up in minutes': 'Gratis durante la beta · Sin tarjeta de crédito · Listo en minutos', 'Free during beta · no credit card': 'Gratis durante la beta · sin tarjeta de crédito',
  },
  ru: {
    Dispatchers: 'Диспетчерам', Brokers: 'Брокерам', 'Dispatch software': 'Софт для диспетчеров', 'Broker TMS': 'TMS для брокеров',
    'Dispatch fee invoices': 'Инвойсы перевозчикам', 'Free TMS': 'Бесплатная TMS', 'Dispatcher CRM': 'CRM для диспетчеров', 'MC lookup': 'Проверка MC', 'New MC leads': 'Новые MC-лиды', 'Free tools': 'Бесплатные инструменты',
    Pricing: 'Цены', 'Log in': 'Войти', 'Start free': 'Начать бесплатно', Product: 'Продукт', 'Truck dispatch software': 'Программа для диспетчеров траков',
    'Freight broker TMS': 'TMS для фрейт-брокеров', 'Rate confirmation AI': 'ИИ для рейт-конфирмейшенов', 'BOL & POD software': 'Программа для BOL и POD',
    'HaulPanel TMS': 'HaulPanel TMS', Tools: 'Инструменты', 'MC number lookup': 'Проверка MC-номера', 'MC scanner': 'MC-сканер',
    'Carrier directory': 'Каталог перевозчиков', 'Free trucking tools': 'Бесплатные инструменты для траков', 'Rate per mile calculator': 'Калькулятор ставки за милю',
    'Freight invoice template': 'Шаблон инвойса за перевозку', 'How to become a dispatcher': 'Как стать диспетчером', 'Trucking services': 'Сервисы для траковых компаний',
    'Carriers by state': 'Перевозчики по штатам', Company: 'Компания', 'Help & setup guides': 'Помощь и инструкции', 'Privacy Policy': 'Политика конфиденциальности (англ.)',
    'Terms of Service': 'Условия использования (англ.)', 'Telegram bot': 'Telegram-бот', 'HaulPanel on G2': 'HaulPanel на G2', Language: 'Язык',
    'Company data from FMCSA public records; HaulPanel is not affiliated with FMCSA or USDOT.': 'Данные о компаниях — из открытых реестров FMCSA; HaulPanel не связан с FMCSA и USDOT.',
    Questions: 'Вопросы и ответы', 'Open the demo board': 'Открыть демо-доску', 'Create a free account': 'Создать бесплатный аккаунт', 'Try HaulPanel free': 'Попробовать HaulPanel бесплатно',
    'Free during beta · No credit card · Set up in minutes': 'Бесплатно на время беты · Без карты · Настройка за минуты', 'Free during beta · no credit card': 'Бесплатно на время беты · без карты',
  },
});

/** The feature pages, for the menu, the footer and the sitemap. */
export const FEATURE_LINKS: [string, string][] = [
  ['/truck-dispatch-software', 'Truck dispatch software'],
  ['/freight-broker-tms', 'Freight broker TMS'],
  ['/rate-confirmation-ai', 'Rate confirmation AI'],
  ['/bol-pod-software', 'BOL & POD software'],
  ['/dispatch-fee-invoice', 'Dispatch fee invoices'],
  ['/dispatcher-crm', 'Dispatcher CRM'],
  ['/free-tms', 'Free TMS'],
];

const CSS = `
@font-face{font-family:"Inter Fallback";src:local("Arial"),local("Helvetica");size-adjust:107.4%;ascent-override:90.2%;descent-override:22.48%;line-gap-override:0%}
:root{--bg:#fff;--soft:#f6f8fc;--text:#0f172a;--muted:#5b6678;--line:#e3e8f0;--accent:#2563eb;--accent-soft:#eef3ff;--ok:#15803d;--bad:#b91c1c}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
html{color-scheme:light}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 Inter,"Inter Fallback",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}
.wrap{max-width:1120px;margin:0 auto;padding:0 20px}
.top{position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
.top .wrap{display:flex;align-items:center;gap:22px;height:62px}
.brand{display:flex;align-items:center;gap:9px;font-weight:800;font-size:18px;color:var(--text)!important;text-decoration:none!important}
.brand img{border-radius:8px}
.nav{display:flex;gap:18px;margin-left:8px;font-size:14.5px}.nav a{color:var(--muted)}.nav a:hover{color:var(--text);text-decoration:none}
.cta{margin-left:auto;display:flex;gap:10px;align-items:center}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:42px;padding:0 18px;border-radius:10px;font-weight:700;font-size:15px;border:1px solid var(--line);color:var(--text);background:var(--bg);text-decoration:none!important}
.btn.primary{background:var(--accent);border-color:var(--accent);color:#fff;box-shadow:0 6px 16px rgba(37,99,235,.22)}
.btn.big{height:50px;padding:0 24px;font-size:16px}
.crumbs{font-size:13.5px;color:var(--muted);margin:22px 0 6px}.crumbs a{color:var(--muted)}
h1{font-size:40px;line-height:1.12;letter-spacing:-.03em;margin:8px 0 12px;text-wrap:balance}
h2{font-size:26px;line-height:1.2;letter-spacing:-.02em;margin:0 0 12px;text-wrap:balance}
h3{font-size:17px;margin:0 0 6px}
p{margin:0 0 14px}.muted{color:var(--muted)}.lead{font-size:19px;color:var(--muted);max-width:640px}
.hero{display:grid;grid-template-columns:1fr 1.05fr;gap:48px;align-items:center;padding:40px 0 56px}
.kicker{display:inline-flex;align-items:center;gap:7px;padding:6px 12px;border-radius:99px;background:var(--accent-soft);color:var(--accent);font-weight:700;font-size:13px}
.shot{border-radius:14px;overflow:hidden;border:1px solid var(--line);box-shadow:0 30px 70px rgba(15,23,42,.16)}.shot img{display:block;width:100%;height:auto}
.actions{display:flex;gap:12px;flex-wrap:wrap;margin-top:22px}
.note{font-size:13.5px;color:var(--muted);margin-top:12px}
.band{background:var(--soft);border-top:1px solid var(--line);border-bottom:1px solid var(--line);padding:56px 0}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}.grid2{display:grid;grid-template-columns:repeat(2,1fr);gap:18px}
.card{background:var(--bg);border:1px solid var(--line);border-radius:14px;padding:22px}
.card .ico{display:grid;place-items:center;width:38px;height:38px;border-radius:10px;background:var(--accent-soft);color:var(--accent);font-size:18px;margin-bottom:12px}
.card ul{margin:8px 0 0;padding-left:18px;color:var(--muted)}.card li{margin:4px 0}
section.pad{padding:56px 0}
.steps{counter-reset:s;display:grid;grid-template-columns:repeat(3,1fr);gap:18px;margin:0;padding:0;list-style:none}
.steps li{counter-increment:s;padding:22px;border:1px solid var(--line);border-radius:14px}
.steps li::before{content:counter(s);display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:var(--accent);color:#fff;font-weight:800;margin-bottom:10px}
details{border:1px solid var(--line);border-radius:12px;padding:14px 18px;margin:10px 0;background:var(--bg)}
summary{cursor:pointer;font-weight:700}details p{margin:10px 0 0;color:var(--muted)}
.final{text-align:center;padding:64px 0}.final .actions{justify-content:center}
.facts{display:grid;grid-template-columns:repeat(2,1fr);gap:0;border:1px solid var(--line);border-radius:14px;overflow:hidden;margin:18px 0 24px}
.facts div{padding:14px 18px;border-bottom:1px solid var(--line)}.facts div:nth-child(odd){border-right:1px solid var(--line)}
.facts dt{font-size:12.5px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}.facts dd{margin:3px 0 0;font-size:16px;font-weight:600}
.pill{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:99px;font-size:13px;font-weight:700;background:#dcfce7;color:#15803d}
.about{max-width:720px}
.faq{margin:10px 0 26px}.faq>div{padding:14px 0;border-bottom:1px solid var(--line)}.faq dt{font-weight:700;font-size:15.5px}.faq dd{margin:6px 0 0;color:var(--muted);max-width:720px}
.box{border:1px solid var(--line);border-radius:14px;padding:22px;background:var(--soft);margin:0 0 24px}
.cols{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:32px;align-items:start;padding-bottom:48px}
.list{list-style:none;margin:0;padding:0}.list li{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid var(--line)}
.list li small{color:var(--muted);white-space:nowrap}
.cityl{columns:3;column-gap:28px;list-style:none;padding:0;margin:0}.cityl li{break-inside:avoid;padding:4px 0}.cityl small{color:var(--muted)}
.pager{display:flex;gap:10px;justify-content:space-between;margin:20px 0}
.foot{border-top:1px solid var(--line);padding:40px 0;font-size:14px;color:var(--muted)}
.foot .cols4{display:grid;grid-template-columns:repeat(4,1fr);gap:20px;margin-bottom:24px}.foot b{color:var(--text);display:block;margin-bottom:8px}
.foot a{display:block;color:var(--muted);padding:2px 0}
@media (max-width:900px){.hero,.cols{grid-template-columns:1fr}.grid3,.steps{grid-template-columns:1fr}.grid2{grid-template-columns:1fr}.nav{display:none}h1{font-size:32px}.cityl{columns:2}.foot .cols4{grid-template-columns:1fr 1fr}.facts{grid-template-columns:1fr}.facts div:nth-child(odd){border-right:0}}
.tms-strip{margin:4px 0 18px;padding:11px 14px;border:1px solid #c7d7fe;background:var(--accent-soft);border-radius:12px;font-size:15px;line-height:1.5}.tms-strip a{font-weight:700}
.own-link{font-size:14.5px;font-weight:600;margin-left:8px;white-space:nowrap}.own{border-color:#c7d7fe}.ticks{margin:10px 0 16px;padding-left:18px;color:var(--muted);font-size:14.5px}.ticks li{margin:5px 0}
.watch{margin:18px 0 8px;background:var(--accent-soft);border-color:#c7d7fe}.watch>b{font-size:17px}.watch p{margin:6px 0 0}.watch .actions{margin-top:14px}
@media (max-width:480px){.cta .btn:not(.primary){display:none}.cityl{columns:1}.watch .btn{width:100%;justify-content:center}}
.langs{display:flex;gap:2px;font-size:12.5px;font-weight:700}.langs a{color:var(--muted);padding:4px 6px;border-radius:6px}.langs a:hover{background:var(--soft);text-decoration:none}.langs a.on{color:var(--text);background:var(--soft)}
.foot .langl a{display:inline;margin-right:12px}
`;

export interface PageOpts {
  path: string;
  title: string;
  description: string;
  body: string;
  /** schema.org objects for this page. */
  jsonLd?: object[];
  noindex?: boolean;
  /** Full URL of the page's main picture (search thumbnail, link previews); the HaulPanel cover by default. */
  image?: string;
  imageSize?: [number, number];
  /**
   * The page's language (English by default). `path` stays the English path: the page's own address, canonical link,
   * hreflang alternates and every internal link in `body` are moved into the language here.
   */
  lang?: Lang;
}

/** Turns every absolute link to our own site inside a structured-data object into the language. */
function localizeLd(lang: Lang, x: unknown): unknown {
  if (typeof x === 'string') return localizeUrl(lang, x, SITE);
  if (Array.isArray(x)) return x.map((v) => localizeLd(lang, v));
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, localizeLd(lang, v)]));
  return x;
}

export const COVER = { url: `${SITE}/haulpanel-cover.jpg`, size: [1600, 900] as [number, number] };

/**
 * Usage analytics for the public pages, sent to the same endpoint and with the same visitor id as the app
 * (localStorage `mcScanner.visitor`), so a visit can be followed from a Google result into the app.
 * Records the view, link clicks (links marked data-t are the buttons into the app), and on leaving the time
 * spent and how far down the page the visitor scrolled. Failures are ignored.
 */
export const TRACKER = `<script>(function(){try{
var E='/api/analytics/events',P=location.pathname+location.search,t0=Date.now(),deep=0,left=0;
function id(s,k){try{var v=s.getItem(k);if(!v){v=crypto.randomUUID?crypto.randomUUID():Math.random().toString(36).slice(2)+Date.now().toString(36);s.setItem(k,v)}return v}catch(e){return 'x'+Math.random().toString(36).slice(2,14)}}
var V=id(localStorage,'mcScanner.visitor'),S=id(sessionStorage,'mcScanner.session');
function send(ev,pr,beacon){var b=JSON.stringify({visitorId:V,sessionId:S,referrer:document.referrer,events:[{event:ev,props:pr,path:P,at:new Date().toISOString()}]});
if(beacon&&navigator.sendBeacon&&navigator.sendBeacon(E,new Blob([b],{type:'application/json'})))return;
fetch(E,{method:'POST',headers:{'Content-Type':'application/json'},body:b,keepalive:true}).catch(function(){})}
function depth(){var h=document.documentElement.scrollHeight||1,d=Math.min(100,Math.round(100*(scrollY+innerHeight)/h));if(d>deep)deep=d}
send('site_view',{page:location.pathname});depth();addEventListener('scroll',depth,{passive:true});
document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a,button');if(!a)return;
var t=a.getAttribute('data-t'),label=(a.textContent||'').trim().replace(/\\s+/g,' ').slice(0,50);
if(t)send('site_cta',{what:t,label:label},true);else send('site_click',{to:(a.getAttribute('href')||'').slice(0,150),label:label},true)},true);
function leave(){if(left)return;left=1;send('site_leave',{secs:Math.round((Date.now()-t0)/1000),scroll:deep},true)}
addEventListener('pagehide',leave);document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')leave()});
}catch(e){}})()</script>`;

/** A full HTML page in the site frame. */
export function page(o: PageOpts): string {
  const lang = o.lang ?? 'en';
  const t = (s: string) => esc(T(lang, s));
  /** An internal link in this page's language. */
  const L = (href: string) => esc(localPath(lang, href));
  const url = SITE + localPath(lang, o.path);
  const image = o.image ?? COVER.url;
  const [w, h] = o.image ? (o.imageSize ?? [0, 0]) : COVER.size;
  // The page's preferred picture for search results.
  const pageLd = o.noindex ? [] : [{ '@context': 'https://schema.org', '@type': 'WebPage', url, name: o.title, image, inLanguage: HTML_LANG[lang],
    primaryImageOfPage: { '@type': 'ImageObject', url: image, ...(w ? { width: w, height: h } : {}) } }];
  const ld = [...pageLd, ...(o.jsonLd ?? []).map((x) => localizeLd(lang, x))]
    .map((x) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`).join('');
  // The same page in every language, for search engines (hreflang) and for people (the switcher).
  const alternates = o.noindex ? '' : LANGS.map((l) => `<link rel="alternate" hreflang="${HREFLANG[l]}" href="${esc(SITE + localPath(l, o.path))}">`).join('')
    + `<link rel="alternate" hreflang="x-default" href="${esc(SITE + o.path)}">`;
  const switcher = (cls: string) => `<nav class="${cls}" aria-label="${t('Language')}">${LANGS.map((l) =>
    `<a href="${esc(localPath(l, o.path))}" hreflang="${HREFLANG[l]}" lang="${HTML_LANG[l]}"${l === lang ? ' class="on" aria-current="true"' : ''} title="${LANG_NAMES[l]}">${cls === 'langs' ? LANG_SHORT[l] : LANG_NAMES[l]}</a>`).join('')}</nav>`;
  return `<!doctype html>
<html lang="${HTML_LANG[lang]}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${GTM_HEAD}
<title>${esc(o.title)}</title><meta name="description" content="${esc(o.description)}">
${o.noindex ? '<meta name="robots" content="noindex">' : `<meta name="robots" content="index, follow, max-image-preview:large"><link rel="canonical" href="${esc(url)}">`}${alternates}
<meta property="og:type" content="website"><meta property="og:site_name" content="HaulPanel"><meta property="og:url" content="${esc(url)}"><meta property="og:locale" content="${OG_LOCALE[lang]}">
<meta property="og:title" content="${esc(o.title)}"><meta property="og:description" content="${esc(o.description)}"><meta property="og:image" content="${esc(image)}">${w ? `<meta property="og:image:width" content="${w}"><meta property="og:image:height" content="${h}">` : ''}
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${esc(image)}">
<link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" type="image/svg+xml" href="/logo.svg"><link rel="apple-touch-icon" href="/logo.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>${CSS}</style>${ld}
</head><body>${GTM_BODY}
<header class="top"><div class="wrap">
<a class="brand" href="${L('/')}"><img src="/logo.svg" alt="" width="28" height="28">HaulPanel</a>
<nav class="nav"><a href="${L('/truck-dispatch-software')}">${t('Dispatch software')}</a><a href="${L('/freight-broker-tms')}">${t('Broker TMS')}</a><a href="${L('/mc-number-lookup')}">${t('MC lookup')}</a><a href="${L('/new-mc-leads')}">${t('New MC leads')}</a><a href="${L('/free-trucking-tools')}">${t('Free tools')}</a>${pricingLive() ? `<a href="${L('/pricing')}">${t('Pricing')}</a>` : ''}</nav>
<div class="cta">${switcher('langs')}<a class="btn" href="${L('/#/crm?login')}">${t('Log in')}</a><a class="btn primary" href="${L('/#/crm?signup')}" data-t="signup">${t('Start free')}</a></div>
</div></header>
<main>${localizeLinks(lang, o.body)}</main>
<footer class="foot"><div class="wrap">
<div class="cols4">
<div><b>${t('Product')}</b>${FEATURE_LINKS.map(([href, label]) => `<a href="${L(href)}">${t(label)}</a>`).join('')}<a href="${L('/')}">${t('HaulPanel TMS')}</a>${pricingLive() ? `<a href="${L('/pricing')}">${t('Pricing')}</a>` : ''}</div>
<div><b>${t('Tools')}</b><a href="${L('/mc-number-lookup')}">${t('MC number lookup')}</a><a href="${L('/new-mc-leads')}">${t('New MC leads')}</a><a href="${L('/mc-scanner')}">${t('MC scanner')}</a><a href="${L('/carriers')}">${t('Carrier directory')}</a><a href="${L('/free-trucking-tools')}">${t('Free trucking tools')}</a><a href="${L('/rate-per-mile-calculator')}">${t('Rate per mile calculator')}</a><a href="${L('/freight-invoice-template')}">${t('Freight invoice template')}</a><a href="${L('/how-to-become-a-truck-dispatcher')}">${t('How to become a dispatcher')}</a><a href="${L('/trucking-services')}">${t('Trucking services')}</a></div>
<div><b>${t('Carriers by state')}</b>${['TX', 'CA', 'FL', 'IL', 'GA', 'NJ', 'NY', 'PA'].map((s) => `<a href="${L(`/carriers/${s.toLowerCase()}`)}">${esc(stateName(s, lang))}</a>`).join('')}</div>
<div><b>${t('Company')}</b><a href="${L('/help')}">${t('Help & setup guides')}</a><a href="mailto:support@haulpanel.com">support@haulpanel.com</a><a href="/privacy.html">${t('Privacy Policy')}</a><a href="/terms.html">${t('Terms of Service')}</a><a href="https://t.me/MCUSDOTScannerbot">${t('Telegram bot')}</a><a href="https://www.g2.com/products/haulpanel/reviews" rel="noopener">${t('HaulPanel on G2')}</a></div>
</div>
<div class="langl" style="margin-bottom:12px"><b style="display:inline;margin-right:10px">${t('Language')}:</b>${switcher('langl-links').replace(/^<nav class="langl-links"[^>]*>|<\/nav>$/g, '')}</div>
<div>© ${new Date().getFullYear()} HaulPanel. ${t('Company data from FMCSA public records; HaulPanel is not affiliated with FMCSA or USDOT.')}</div>
</div></footer>
${TRACKER}
</body></html>`;
}
