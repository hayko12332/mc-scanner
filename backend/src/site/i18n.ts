// Languages of the public site: English at the root, Latin-American Spanish under /es, Russian under /ru.
// Every page exists in all three, with its own canonical address and hreflang links to the other two.
// Slugs stay English (/es/truck-dispatch-software): one address scheme, and the MC/USDOT pages keep their numbers.

export type Lang = 'en' | 'es' | 'ru';
export type OtherLang = Exclude<Lang, 'en'>;
export const LANGS: readonly Lang[] = ['en', 'es', 'ru'];

/** Name of each language in itself, for the switcher. */
export const LANG_NAMES: Record<Lang, string> = { en: 'English', es: 'Español', ru: 'Русский' };
export const LANG_SHORT: Record<Lang, string> = { en: 'EN', es: 'ES', ru: 'RU' };
/** <html lang>: es-419 is Latin-American Spanish. */
export const HTML_LANG: Record<Lang, string> = { en: 'en', es: 'es-419', ru: 'ru' };
/** hreflang values: plain "es" so Spanish speakers anywhere (US Hispanic dispatchers included) get the Spanish page. */
export const HREFLANG: Record<Lang, string> = { en: 'en', es: 'es', ru: 'ru' };
export const OG_LOCALE: Record<Lang, string> = { en: 'en_US', es: 'es_LA', ru: 'ru_RU' };
/** Locale for numbers and dates. */
export const LOCALE: Record<Lang, string> = { en: 'en-US', es: 'es-419', ru: 'ru-RU' };

export const isLang = (s: unknown): s is Lang => s === 'en' || s === 'es' || s === 'ru';

/** "/es/mc/123" → { lang: 'es', path: '/mc/123' }; "/ru" → { lang: 'ru', path: '/' }; anything else is English. */
export function splitLang(path: string): { lang: Lang; path: string } {
  const m = /^\/(es|ru)(?=\/|$)/.exec(path);
  if (!m) return { lang: 'en', path };
  return { lang: m[1] as Lang, path: path.slice(m[0].length) || '/' };
}

/** A file (has an extension), an API call, or already in a language: links that are never localized. */
const keepAsIs = (p: string) => p.startsWith('/api/') || /\.[a-z0-9]{2,5}$/i.test(p) || /^\/(es|ru)(\/|$)/.test(p);

/**
 * The address of an internal link in a language, keeping its ?query and #hash:
 * ("es", "/#/crm?signup") → "/es#/crm?signup"; ("ru", "/mc/12") → "/ru/mc/12". External links are unchanged.
 */
export function localPath(lang: Lang, href: string): string {
  if (lang === 'en' || !href.startsWith('/') || href.startsWith('//')) return href;
  const i = href.search(/[?#]/);
  const p = i < 0 ? href : href.slice(0, i);
  const tail = i < 0 ? '' : href.slice(i);
  if (keepAsIs(p)) return href;
  return `/${lang}${p === '/' ? '' : p}${tail}`;
}

/** Rewrites every internal link (href="/…") in an HTML fragment into the language. */
export function localizeLinks(lang: Lang, html: string): string {
  if (lang === 'en') return html;
  return html.replace(/href="(\/[^"]*)"/g, (_, h: string) => `href="${localPath(lang, h)}"`);
}

/** Same for absolute links to our own site inside structured data ("https://haulpanel.com/x" → ".../es/x"). */
export function localizeUrl(lang: Lang, url: string, site: string): string {
  if (lang === 'en' || !url.startsWith(site + '/') && url !== site) return url;
  return site + localPath(lang, url.slice(site.length) || '/');
}

// ---------- numbers, plurals, dates ----------

export const fmt = (lang: Lang, v: number) => v.toLocaleString(LOCALE[lang]);

const pluralRules: Partial<Record<Lang, Intl.PluralRules>> = {};
/**
 * The right word for a count. English/Spanish use one/other; Russian also few/many
 * (1 грузовик, 2 грузовика, 5 грузовиков). Returns only the word — add the number yourself.
 */
export function plural(lang: Lang, n: number, forms: { one: string; few?: string; many?: string; other: string }): string {
  const rules = (pluralRules[lang] ??= new Intl.PluralRules(LOCALE[lang]));
  const k = rules.select(n);
  return (k === 'one' ? forms.one : k === 'few' ? forms.few : k === 'many' ? forms.many : undefined) ?? forms.other;
}

/** "December 2026" / "diciembre de 2026" / "декабрь 2026 г." */
export const monthYear = (lang: Lang, day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString(LOCALE[lang], { month: 'long', year: 'numeric', timeZone: 'UTC' });
/** "December 3, 2026" / "3 de diciembre de 2026" / "3 декабря 2026 г." */
export const fullDate = (lang: Lang, day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString(LOCALE[lang], { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

// ---------- dictionaries ----------

/** English text → its translation, per language. The English text itself is the key. */
export type Dict = Record<OtherLang, Record<string, string>>;

/** Strings asked for in a language that has no translation for them (tests check that none are missing). */
export const MISSING = new Set<string>();

/**
 * A translator for one dictionary: t(lang, 'Start free') → 'Comienza gratis'. Missing → English, and remembered.
 * `{name}` placeholders are filled from `vars` after translation, so word order can differ per language.
 */
export function makeT(dict: Dict) {
  return (lang: Lang, s: string, vars?: Record<string, string | number>): string => {
    let out = s;
    if (lang !== 'en') {
      const hit = dict[lang][s];
      if (hit === undefined) MISSING.add(`${lang}: ${s}`);
      else out = hit;
    }
    // {name}, and {/b}-style closing markers.
    return vars ? out.replace(/\{(\/?\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : out;
  };
}

/** Pick the data for a language: { en, es, ru }[lang], falling back to English. */
export const pick = <T>(lang: Lang, by: { en: T; es?: T; ru?: T }): T => by[lang] ?? by.en;

// ---------- places and FMCSA words ----------

/** US state / Canadian province names that are spelled differently in Spanish or Russian (others stay as in English). */
const STATE_ES: Record<string, string> = {
  DC: 'Distrito de Columbia', HI: 'Hawái', LA: 'Luisiana', MI: 'Míchigan', MN: 'Minesota', MS: 'Misisipi', MO: 'Misuri',
  NH: 'Nuevo Hampshire', NJ: 'Nueva Jersey', NM: 'Nuevo México', NY: 'Nueva York', NC: 'Carolina del Norte', ND: 'Dakota del Norte',
  OR: 'Oregón', PA: 'Pensilvania', SC: 'Carolina del Sur', SD: 'Dakota del Sur', TN: 'Tennessee', VA: 'Virginia', WV: 'Virginia Occidental',
  PR: 'Puerto Rico', VI: 'Islas Vírgenes de EE. UU.', AS: 'Samoa Americana', MP: 'Islas Marianas del Norte', AB: 'Alberta',
  BC: 'Columbia Británica', NB: 'Nuevo Brunswick', NL: 'Terranova y Labrador', NS: 'Nueva Escocia', PE: 'Isla del Príncipe Eduardo', QC: 'Quebec',
};
const STATE_RU: Record<string, string> = {
  AL: 'Алабама', AK: 'Аляска', AZ: 'Аризона', AR: 'Арканзас', CA: 'Калифорния', CO: 'Колорадо', CT: 'Коннектикут', DE: 'Делавэр', DC: 'Округ Колумбия',
  FL: 'Флорида', GA: 'Джорджия', HI: 'Гавайи', ID: 'Айдахо', IL: 'Иллинойс', IN: 'Индиана', IA: 'Айова', KS: 'Канзас', KY: 'Кентукки', LA: 'Луизиана', ME: 'Мэн',
  MD: 'Мэриленд', MA: 'Массачусетс', MI: 'Мичиган', MN: 'Миннесота', MS: 'Миссисипи', MO: 'Миссури', MT: 'Монтана', NE: 'Небраска', NV: 'Невада',
  NH: 'Нью-Гэмпшир', NJ: 'Нью-Джерси', NM: 'Нью-Мексико', NY: 'Нью-Йорк', NC: 'Северная Каролина', ND: 'Северная Дакота', OH: 'Огайо', OK: 'Оклахома', OR: 'Орегон',
  PA: 'Пенсильвания', RI: 'Род-Айленд', SC: 'Южная Каролина', SD: 'Южная Дакота', TN: 'Теннесси', TX: 'Техас', UT: 'Юта', VT: 'Вермонт', VA: 'Виргиния',
  WA: 'Вашингтон', WV: 'Западная Виргиния', WI: 'Висконсин', WY: 'Вайоминг', PR: 'Пуэрто-Рико', GU: 'Гуам', VI: 'Виргинские Острова (США)', AS: 'Американское Самоа',
  MP: 'Северные Марианские острова', AB: 'Альберта', BC: 'Британская Колумбия', MB: 'Манитоба', NB: 'Нью-Брансуик', NL: 'Ньюфаундленд и Лабрадор',
  NS: 'Новая Шотландия', ON: 'Онтарио', PE: 'Остров Принца Эдуарда', QC: 'Квебек', SK: 'Саскачеван',
};
export const stateIn = (lang: Lang, st: string, english: string) => (lang === 'es' ? STATE_ES[st] : lang === 'ru' ? STATE_RU[st] : undefined) ?? english;

/** FMCSA cargo classifications (census.mapper.ts CARGO) in Spanish and Russian. */
const CARGO_ES: Record<string, string> = {
  'General Freight': 'Carga general', 'Household Goods': 'Mudanzas (artículos del hogar)', 'Metal: sheets, coils, rolls': 'Metal: láminas, bobinas, rollos',
  'Motor Vehicles': 'Vehículos de motor', 'Drive/Tow away': 'Vehículos remolcados o conducidos', 'Logs, Poles, Beams, Lumber': 'Troncos, postes, vigas, madera',
  'Building Materials': 'Materiales de construcción', 'Mobile Homes': 'Casas móviles', 'Machinery, Large Objects': 'Maquinaria y objetos grandes',
  'Fresh Produce': 'Productos frescos', 'Liquids/Gases': 'Líquidos y gases', 'Intermodal Cont.': 'Contenedores intermodales', Passengers: 'Pasajeros',
  'Oilfield Equipment': 'Equipo petrolero', Livestock: 'Ganado', 'Grain, Feed, Hay': 'Granos, forraje, heno', 'Coal/Coke': 'Carbón y coque', Meat: 'Carne',
  'Garbage/Refuse': 'Basura y desechos', 'US Mail': 'Correo de EE. UU.', Chemicals: 'Químicos', 'Commodities Dry Bulk': 'Graneles secos',
  'Refrigerated Food': 'Alimentos refrigerados', Beverages: 'Bebidas', 'Paper Products': 'Productos de papel', Utilities: 'Servicios públicos',
  'Agricultural/Farm Supplies': 'Insumos agrícolas', Construction: 'Construcción', 'Water Well': 'Pozos de agua', Other: 'Otros',
};
const CARGO_RU: Record<string, string> = {
  'General Freight': 'Генеральные грузы', 'Household Goods': 'Домашние вещи (переезды)', 'Metal: sheets, coils, rolls': 'Металл: листы, рулоны, катушки',
  'Motor Vehicles': 'Автомобили', 'Drive/Tow away': 'Перегон и буксировка ТС', 'Logs, Poles, Beams, Lumber': 'Лес, столбы, балки, пиломатериалы',
  'Building Materials': 'Стройматериалы', 'Mobile Homes': 'Мобильные дома', 'Machinery, Large Objects': 'Техника и крупногабаритные грузы',
  'Fresh Produce': 'Свежие овощи и фрукты', 'Liquids/Gases': 'Жидкости и газы', 'Intermodal Cont.': 'Интермодальные контейнеры', Passengers: 'Пассажиры',
  'Oilfield Equipment': 'Нефтепромысловое оборудование', Livestock: 'Скот', 'Grain, Feed, Hay': 'Зерно, корма, сено', 'Coal/Coke': 'Уголь и кокс', Meat: 'Мясо',
  'Garbage/Refuse': 'Мусор и отходы', 'US Mail': 'Почта США', Chemicals: 'Химикаты', 'Commodities Dry Bulk': 'Сухие навалочные грузы',
  'Refrigerated Food': 'Охлаждённые продукты', Beverages: 'Напитки', 'Paper Products': 'Бумажная продукция', Utilities: 'Коммунальные грузы',
  'Agricultural/Farm Supplies': 'Сельхозтовары', Construction: 'Строительство', 'Water Well': 'Водяные скважины', Other: 'Другое',
};
export const cargoIn = (lang: Lang, c: string) => (lang === 'es' ? CARGO_ES[c] : lang === 'ru' ? CARGO_RU[c] : undefined) ?? c;
