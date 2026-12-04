import type { Dict } from './i18n.js';
import { area, BASE_JS, docToolsIn, field, group, type FreePage } from './free.kit.js';

// The free tools and guides (FREE in free.ts) in Russian: the same paths as keys, the same shape, the same form
// field keys (data-k) and script logic — only the words change. Printed documents (invoice, rate con, agreement,
// carrier packet) stay in English: they go to US brokers and shippers.

const DOC_TOOLS = docToolsIn(
  'Скачать PDF / Печать',
  'В окне печати выберите «Сохранить как PDF». Документ формируется на английском — так его ждут брокеры и клиенты в США. Всё, что вы вводите, остаётся в браузере.',
);

export const FREE_RU: Record<string, FreePage> = {
  '/rate-per-mile-calculator': {
    kind: 'tool', name: 'Калькулятор ставки за милю',
    title: 'Калькулятор ставки за милю (RPM) для траков — с дедхедом, топливом и комиссией диспетчера',
    description: 'Бесплатный калькулятор ставки за милю для траковиков и диспетчеров: RPM по гружёным милям и all-in с учётом пустого пробега (дедхеда), стоимость топлива, комиссия диспетчера и сколько груз реально приносит с мили. Также подскажет, какую ставку просить, чтобы выйти на целевой RPM.',
    h1: 'Калькулятор ставки за милю',
    lead: 'Стоит ли брать этот груз? Введите ставку и мили — и увидите ставку за милю по гружёным милям и all-in, топливо, комиссию диспетчера и то, что остаётся с каждой мили.',
    body: `<div class="tool">
<form class="tool-form" onsubmit="return false">
${group('Груз', field('rate', 'Ставка linehaul, $', '2400', 'number') + field('extra', 'Детеншн, лампер, другие доплаты, $', '0', 'number') + field('loaded', 'Гружёные мили', '920', 'number') + field('dead', 'Пустой пробег (дедхед), мили', '80', 'number'))}
${group('Ваши расходы', field('fuel', 'Цена дизеля, $/галлон', '3.75', 'number') + field('mpg', 'Расход трака, MPG (миль на галлон)', '6.5', 'number') + field('fee', 'Комиссия диспетчера, % от гросса', '8', 'number') + field('tolls', 'Платные дороги и другие расходы рейса, $', '0', 'number'))}
${group('Цель', field('target', 'Ваш целевой all-in RPM, $', '2.50', 'number'))}
</form>
<div class="tool-out" id="out" aria-live="polite"></div>
</div>`,
    script: `${BASE_JS}
on(function () {
  var gross = num('rate') + num('extra'), loaded = num('loaded'), dead = num('dead'), total = loaded + dead;
  var gal = num('mpg') > 0 ? total / num('mpg') : 0, fuel = gal * num('fuel'), fee = gross * num('fee') / 100, tolls = num('tolls');
  var net = gross - fuel - fee - tolls;
  var need = num('target') * total;
  var rows = [
    ['RPM по гружёным милям', loaded ? usd(gross / loaded) + ' /миля' : '—', 'гросс ÷ гружёные мили'],
    ['All-in RPM', total ? usd(gross / total) + ' /миля' : '—', 'гросс ÷ (гружёные + дедхед)'],
    ['Дедхед', total ? Math.round(dead / total * 100) + '%' : '—', dead.toLocaleString('en-US') + ' пустых из ' + total.toLocaleString('en-US') + ' миль всего'],
    ['Топливо', usd(fuel), gal ? Math.round(gal).toLocaleString('en-US') + ' гал.' : ''],
    ['Комиссия диспетчера', usd(fee), num('fee') + '% от ' + usd(gross)],
    ['Остаток после топлива, комиссии и дорог', usd(net), total ? usd(net / total) + ' с каждой пройденной мили' : ''],
  ];
  $('#out').innerHTML = '<div class="big-num"><small>All-in ставка за милю</small><b>' + (total ? usd(gross / total) : '—') + '</b></div>'
    + '<dl class="res">' + rows.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + (r[2] ? '<small>' + h(r[2]) + '</small>' : '') + '</dd></div>'; }).join('') + '</dl>'
    + (num('target') && total ? '<p class="hint">' + (gross >= need ? '✓ Укладывается в вашу цель ' + usd(num('target')) + '/миля.' : '✗ Ниже вашей цели ' + usd(num('target')) + '/миля — просите ' + usd(need - num('extra')) + ' за linehaul (на ' + usd(need - gross) + ' больше).') + '</p>' : '');
});`,
    faq: [
      ['Какая ставка за милю считается хорошей?', 'Зависит от типа трейлера, лейна и сезона. Сравните груз с текущими рыночными ставками на этом лейне (инструменты ставок DAT или Truckstop) и со своей себестоимостью мили — топливо, платёж за трак, страховка, обслуживание и водитель. Груз хороший, только если all-in ставка за милю с учётом дедхеда выше вашей себестоимости мили.'],
      ['Чем ставка за гружёную милю отличается от all-in?', 'Loaded RPM — это оплата, делённая на мили с грузом. All-in RPM — оплата, делённая на все мили, которые трак проезжает ради этого груза, включая пустой перегон до погрузки. All-in — честная цифра: пустые мили тоже стоят топлива и времени.'],
      ['Как посчитать процент дедхеда?', 'Дедхед, % = пустые мили ÷ (гружёные + пустые мили) × 100. Многие перевозчики стараются держать его ниже 10–15%.'],
      ['Сколько стоит топливо на милю для трака?', 'Цена дизеля, делённая на MPG. При $3.75 за галлон и 6.5 MPG это около $0.58 за милю.'],
    ],
    upsell: 'HaulPanel показывает ставку за милю по каждому грузу на вашей доске — по гружёным милям и all-in — и суммирует её по неделям, брокерам и тракам. Мили AI заполняет сам из рейт-кона.',
    partners: ['123lb', 'truckstop', 'dat'],
  },

  '/fuel-cost-calculator': {
    kind: 'tool', name: 'Калькулятор расходов на топливо',
    title: 'Калькулятор топлива для трака — стоимость дизеля на рейс и на милю',
    description: 'Бесплатный калькулятор топлива для траков: галлоны и стоимость дизеля на рейс, расходы на топливо на милю и сколько за год экономят лучший MPG или более дешёвое топливо.',
    h1: 'Калькулятор расходов на топливо для трака',
    lead: 'Топливо — самая большая статья расходов на милю после водителя. Узнайте, во что рейс обходится в дизеле и сколько за год дают лучший MPG или скидка по топливной карте.',
    body: `<div class="tool">
<form class="tool-form" onsubmit="return false">
${group('Рейс', field('miles', 'Мили рейса (гружёные + пустые)', '1000', 'number') + field('mpg', 'Расход трака, MPG', '6.5', 'number') + field('price', 'Цена дизеля, $/галлон', '3.75', 'number') + field('reefer', 'Топливо для рефа, галлоны (если есть)', '0', 'number'))}
${group('За год', field('year', 'Миль в год', '110000', 'number') + field('mpg2', 'С лучшим MPG', '7.2', 'number') + field('disc', 'Скидка по топливной карте, ¢ с галлона', '30', 'number'))}
</form>
<div class="tool-out" id="out" aria-live="polite"></div>
</div>`,
    script: `${BASE_JS}
on(function () {
  var mpg = num('mpg'), price = num('price'), miles = num('miles');
  var gal = (mpg > 0 ? miles / mpg : 0) + num('reefer'), cost = gal * price, perMile = miles ? cost / miles : 0;
  var yGal = mpg > 0 ? num('year') / mpg : 0, yCost = yGal * price;
  var yGal2 = num('mpg2') > 0 ? num('year') / num('mpg2') : yGal, saveMpg = (yGal - yGal2) * price, saveCard = yGal * num('disc') / 100;
  $('#out').innerHTML = '<div class="big-num"><small>Топливо на этот рейс</small><b>' + usd(cost) + '</b></div><dl class="res">'
    + [['Галлоны', Math.round(gal).toLocaleString('en-US') + ' гал.', ''], ['Топливо на милю', usd(perMile) + ' /миля', 'цена ÷ MPG'],
       ['Топливо за год', usd(yCost), Math.round(yGal).toLocaleString('en-US') + ' гал.'], ['Экономия при ' + num('mpg2') + ' MPG', usd(saveMpg) + ' /год', ''],
       ['Экономия с топливной картой', usd(saveCard) + ' /год', num('disc') + '¢ скидки с каждого галлона']]
      .map(function (r) { return '<div><dt>' + h(r[0]) + '</dt><dd>' + r[1] + (r[2] ? '<small>' + h(r[2]) + '</small>' : '') + '</dd></div>'; }).join('') + '</dl>';
});`,
    faq: [
      ['Как посчитать стоимость топлива на рейс трака?', 'Галлоны = мили ÷ MPG. Стоимость топлива = галлоны × цена дизеля за галлон. На рейс в 1000 миль при 6.5 MPG уходит около 154 галлонов — примерно $577 при цене $3.75.'],
      ['Какой MPG у трака с полуприцепом?', 'Большинство гружёных тягачей с полуприцепом проходят примерно 6–8 миль на галлон — в зависимости от трака, веса груза, скорости, рельефа и работы на холостом ходу.'],
      ['Действительно ли топливные карты экономят деньги?', 'Топливные карты для траков (AtoB, Mudflap, TCS, WEX, Comdata и другие) дают скидки на партнёрских трак-стопах — часто десятки центов с галлона. При 15 000+ галлонов в год это тысячи долларов.'],
    ],
    upsell: 'HaulPanel хранит гружёные и пустые мили по каждому грузу и показывает ставку за милю и дедхед по каждому траку — видно, какие траки и лейны зарабатывают после топлива.',
    partners: ['coast', 'motive'],
  },

  '/detention-calculator': {
    kind: 'tool', name: 'Калькулятор детеншна',
    title: 'Калькулятор детеншна для траковиков — оплата часов сверх free time',
    description: 'Бесплатный калькулятор детеншна: введите время прибытия и отъезда, free time и почасовую ставку из рейт-кона — получите оплачиваемые часы детеншна и сумму для инвойса.',
    h1: 'Калькулятор оплаты детеншна',
    lead: 'Ждали у шиппера или ресивера? Введите время заезда и выезда из BOL — увидите, сколько часов оплачивается после free time и какую сумму добавить в инвойс.',
    body: `<div class="tool">
<form class="tool-form" onsubmit="return false">
${group('На объекте', field('in', 'Прибыл (check-in)', '2026-11-26T08:00', 'datetime-local') + field('out', 'Уехал (check-out)', '2026-11-26T13:30', 'datetime-local') + field('appt', 'Время аппойнтмента (необязательно)', '', 'datetime-local'))}
${group('Из рейт-кона', field('free', 'Free time, часы', '2', 'number') + field('rate', 'Ставка детеншна, $ в час', '50', 'number') + field('round', 'Считать шагами по, минут', '15', 'number') + field('cap', 'Лимит в день, $ (0 = без лимита)', '0', 'number'))}
</form>
<div class="tool-out" id="out" aria-live="polite"></div>
</div>`,
    script: `${BASE_JS}
on(function () {
  var a = Date.parse(val('in')), b = Date.parse(val('out')), ap = Date.parse(val('appt'));
  if (!isFinite(a) || !isFinite(b) || b <= a) { $('#out').innerHTML = '<p class="hint">Введите время прибытия и отъезда.</p>'; return; }
  // Free time usually counts from the appointment when the truck was early.
  var start = isFinite(ap) && ap > a ? ap : a;
  var mins = Math.max(0, (b - start) / 60000), billMins = Math.max(0, mins - num('free') * 60), step = num('round') > 0 ? num('round') : 1;
  billMins = Math.floor(billMins / step) * step;
  var amount = billMins / 60 * num('rate');
  if (num('cap') > 0) amount = Math.min(amount, num('cap') * Math.ceil(mins / 1440));
  function hm(m) { return Math.floor(m / 60) + ' ч ' + Math.round(m % 60) + ' мин'; }
  $('#out').innerHTML = '<div class="big-num"><small>Детеншн к оплате в инвойсе</small><b>' + usd(amount) + '</b></div><dl class="res">'
    + [['Время на объекте', hm((b - a) / 60000), start > a ? 'считая от аппойнтмента: ' + hm(mins) : ''], ['Free time', hm(num('free') * 60), ''],
       ['Оплачиваемое время', hm(billMins), 'шагами по ' + step + ' мин'], ['Ставка', usd(num('rate')) + ' /ч', '']]
      .map(function (r) { return '<div><dt>' + h(r[0]) + '</dt><dd>' + r[1] + (r[2] ? '<small>' + h(r[2]) + '</small>' : '') + '</dd></div>'; }).join('') + '</dl>'
    + '<p class="hint">Сообщите брокеру, пока вы ещё ждёте, и сохраните время заезда и выезда, подписанное на BOL, — большинство брокеров платит детеншн только при наличии подтверждения и своевременного уведомления.</p>';
});`,
    faq: [
      ['Как считается детеншн?', 'Детеншн = (время на объекте − free time) × почасовая ставка. При 2 часах free time и $50 в час ожидание в 5½ часов оплачивается за 3½ часа = $175. Берите free time и ставку из вашего рейт-кона.'],
      ['Сколько free time обычно дают шипперы?', 'Чаще всего — два часа на каждой погрузке и выгрузке, но решает рейт-кон: где-то дают час, где-то три.'],
      ['Как получить оплату за детеншн?', 'Сообщите брокеру, как только free time подходит к концу, получите время заезда и выезда, подписанное на BOL (или возьмите его из ELD), и добавьте детеншн в инвойс с этим подтверждением.'],
    ],
    upsell: 'В HaulPanel детеншн, лейовер, TONU и лампер хранятся в самом грузе и автоматически попадают в инвойс, а подписанный BOL прикладывается как подтверждение.',
    partners: ['motive', 'otr'],
  },

  '/freight-invoice-template': {
    kind: 'tool', name: 'Шаблон инвойса за перевозку',
    title: 'Бесплатный шаблон инвойса для траковой компании — заполните и скачайте PDF',
    description: 'Бесплатный шаблон инвойса для перевозчиков и диспетчеров: брокер, номер груза, маршрут, linehaul и доплаты (accessorials) — скачайте аккуратный инвойс в PDF. Без регистрации.',
    h1: 'Шаблон инвойса за перевозку',
    lead: 'Заполните данные груза и скачайте аккуратный PDF-инвойс для брокера: linehaul, детеншн, лампер и другие начисления, условия оплаты и реквизиты. Инвойс формируется на английском — так его ждут брокеры в США.',
    body: `<div class="tool doc-tool">
<form class="tool-form" onsubmit="return false">
${group('Ваша компания', field('co', 'Название компании', 'Your Trucking LLC') + field('mc', 'MC-номер', 'MC-123456') + area('coaddr', 'Адрес', '100 Main St\nDallas, TX 75201') + field('cophone', 'Телефон', '(214) 555-0100') + field('coemail', 'Email', 'billing@yourtrucking.com'))}
${group('Кому выставлен (Bill to)', field('bill', 'Брокер / клиент', 'ABC Logistics') + area('billaddr', 'Адрес или email для счетов', 'ap@abclogistics.com'))}
${group('Инвойс', field('num', 'Номер инвойса', '1001') + field('date', 'Дата инвойса', '', 'date') + field('terms', 'Условия оплаты (terms)', 'Net 30') + field('load', 'Номер груза / PRO #', 'ABC-778812'))}
${group('Груз', field('from', 'Погрузка (город, штат)', 'Dallas, TX') + field('pdate', 'Дата погрузки', '', 'date') + field('to', 'Выгрузка (город, штат)', 'Atlanta, GA') + field('ddate', 'Дата выгрузки', '', 'date'))}
${group('Начисления', field('line', 'Linehaul, $', '2400', 'number') + field('fsc', 'Топливная надбавка (fuel surcharge), $', '0', 'number') + field('det', 'Детеншн, $', '0', 'number') + field('lump', 'Лампер (возмещение), $', '0', 'number') + field('oth', 'Другое, $', '0', 'number') + field('othname', 'Другое — за что (по-английски)', ''))}
${group('Оплата', area('remit', 'Куда платить (банк, факторинговая компания или адрес для чека)', 'Pay by ACH to Your Trucking LLC.\nQuestions: billing@yourtrucking.com') + area('notes', 'Примечания', 'Signed BOL/POD and rate confirmation attached.'))}
</form>
<div class="tool-out">${DOC_TOOLS}<article class="doc" id="doc"></article></div>
</div>`,
    script: `${BASE_JS}
var today = new Date().toISOString().slice(0, 10);
document.querySelectorAll('input[type=date]').forEach(function (el) { if (!el.value) el.value = today; });
function d(k) { var v = val(k); if (!v) return ''; var p = v.split('-'); return p[1] + '/' + p[2] + '/' + p[0]; }
on(function () {
  var items = [['Linehaul', num('line')], ['Fuel surcharge', num('fsc')], ['Detention', num('det')], ['Lumper (reimbursement)', num('lump')], [val('othname') || 'Other', num('oth')]]
    .filter(function (x) { return x[1]; });
  var total = items.reduce(function (s, x) { return s + x[1]; }, 0);
  $('#doc').innerHTML = '<header class="doc-h"><div><h2>' + h(val('co')) + '</h2><p>' + h(val('mc')) + '<br>' + br(val('coaddr')) + '<br>' + h(val('cophone')) + ' · ' + h(val('coemail')) + '</p></div>'
    + '<div class="doc-t"><h1>INVOICE</h1><p><b>#' + h(val('num')) + '</b><br>Date: ' + d('date') + '<br>Terms: ' + h(val('terms')) + '</p></div></header>'
    + '<div class="doc-2"><div><small>BILL TO</small><p><b>' + h(val('bill')) + '</b><br>' + br(val('billaddr')) + '</p></div>'
    + '<div><small>LOAD</small><p>Load #: <b>' + h(val('load')) + '</b><br>Pickup: ' + h(val('from')) + ' — ' + d('pdate') + '<br>Delivery: ' + h(val('to')) + ' — ' + d('ddate') + '</p></div></div>'
    + '<table class="doc-tb"><thead><tr><th>Description</th><th>Amount</th></tr></thead><tbody>'
    + items.map(function (x) { return '<tr><td>' + h(x[0]) + '</td><td>' + usd(x[1]) + '</td></tr>'; }).join('')
    + '</tbody><tfoot><tr><td>Total due</td><td>' + usd(total) + '</td></tr></tfoot></table>'
    + '<div class="doc-2"><div><small>REMIT TO</small><p>' + br(val('remit')) + '</p></div><div><small>NOTES</small><p>' + br(val('notes')) + '</p></div></div>';
});`,
    faq: [
      ['Что должно быть в инвойсе траковой компании?', 'Название вашей компании, MC-номер и контакты; название брокера и его адрес или email для счетов; номер и дата инвойса; номер груза у брокера; города и даты погрузки и выгрузки; linehaul и каждая доплата (детеншн, лампер, TONU, лейовер) отдельной строкой; итоговая сумма; условия оплаты и куда платить. Приложите рейт-кон и подписанный BOL/POD.'],
      ['Какие документы прикладывают к инвойсу?', 'Большинство брокеров платит только при наличии рейт-кона и подписанного коносамента (BOL) или подтверждения доставки (POD). Для соответствующих начислений добавьте чеки за лампера и взвешивание.'],
      ['Когда брокеры оплачивают инвойс?', 'Стандартный срок — обычно 30 дней (Net 30), иногда 15–45. Квик-пэй или факторинг дают деньги за день-два, но за комиссию.'],
      ['Что, если я работаю с факторинговой компанией?', 'Укажите факторинговую компанию в поле «Куда платить» точно так, как написано в вашем notice of assignment, или отправьте инвойс фактору — он сам выставит счёт брокеру.'],
    ],
    upsell: 'HaulPanel создаёт инвойс прямо из груза и в один клик отправляет его брокеру вместе с рейт-коном, BOL и POD в одном PDF — или отправляет пакет документов в вашу факторинговую компанию.',
    partners: ['otr', 'ecapital', 'quickbooks'],
  },

  '/rate-confirmation-template': {
    kind: 'tool', name: 'Шаблон рейт-кона',
    title: 'Бесплатный шаблон рейт-кона (rate confirmation) для фрейт-брокеров — PDF',
    description: 'Бесплатный шаблон rate confirmation для фрейт-брокеров и диспетчеров: данные брокера и перевозчика, погрузка и выгрузка, тип трейлера, ставка и доплаты, условия и подписи. Заполните и скачайте PDF.',
    h1: 'Шаблон рейт-кона (rate confirmation)',
    lead: 'Заполните данные груза и получите аккуратный рейт-кон для перевозчика: кто, что, откуда, куда, когда и за сколько — и условия, которые подписывают обе стороны. Документ формируется на английском.',
    body: `<div class="tool doc-tool">
<form class="tool-form" onsubmit="return false">
${group('Брокер', field('bro', 'Брокерская компания', 'Your Brokerage LLC') + field('bmc', 'MC брокера', 'MC-654321') + field('bcontact', 'Контакт, телефон, email', 'Jane Doe · (312) 555-0100 · ops@yourbrokerage.com') + field('load', 'Номер груза', 'YB-10452'))}
${group('Перевозчик', field('car', 'Перевозчик', 'Fast Lane Trucking LLC') + field('cmc', 'MC / USDOT перевозчика', 'MC-123456 / 3456789') + field('driver', 'Водитель, телефон, номер трака', 'Mike · (555) 010-2000 · #101') + field('equip', 'Тип трейлера', "53' Dry Van"))}
${group('Погрузка', area('pu', 'Шиппер и адрес', 'Acme Foods\n1200 Industrial Rd, Dallas, TX 75212') + field('pudt', 'Дата и время', '', 'datetime-local') + field('puref', 'PU #', ''))}
${group('Выгрузка', area('del', 'Ресивер и адрес', 'Southeast DC\n55 Logistics Pkwy, Atlanta, GA 30336') + field('deldt', 'Дата и время', '', 'datetime-local') + field('delref', 'Номер выгрузки / PO #', ''))}
${group('Груз', field('com', 'Товар (commodity)', 'Packaged food') + field('wt', 'Вес, фунты (lbs)', '42000') + field('pcs', 'Места / паллеты', '24 pallets') + field('temp', 'Температура (реф)', ''))}
${group('Оплата', field('rate', 'Linehaul, $', '2100', 'number') + field('acc', 'Согласованные доплаты, $', '0', 'number') + field('accn', 'Доплаты — за что (по-английски)', '') + field('pay', 'Условия оплаты', 'Net 30 from receipt of invoice and signed POD; quick pay 2%'))}
${group('Условия', area('terms', 'Условия и положения (terms and conditions)', 'Carrier must not re-broker, co-broker, or assign this load. Detention $50/h after 2 hours free with notice to broker. Tracking updates required. Signed BOL/POD required for payment.'))}
</form>
<div class="tool-out">${DOC_TOOLS}<article class="doc" id="doc"></article></div>
</div>`,
    script: `${BASE_JS}
function dt(k) { var v = val(k); if (!v) return 'TBD'; var x = new Date(v); return x.toLocaleString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
on(function () {
  var total = num('rate') + num('acc');
  $('#doc').innerHTML = '<header class="doc-h"><div><h2>' + h(val('bro')) + '</h2><p>' + h(val('bmc')) + '<br>' + h(val('bcontact')) + '</p></div><div class="doc-t"><h1>RATE CONFIRMATION</h1><p>Load #: <b>' + h(val('load')) + '</b></p></div></header>'
    + '<div class="doc-2"><div><small>CARRIER</small><p><b>' + h(val('car')) + '</b><br>' + h(val('cmc')) + '<br>' + h(val('driver')) + '</p></div><div><small>EQUIPMENT & FREIGHT</small><p>' + h(val('equip')) + '<br>' + h(val('com')) + (val('wt') ? ' · ' + h(val('wt')) + ' lbs' : '') + (val('pcs') ? ' · ' + h(val('pcs')) : '') + (val('temp') ? '<br>Temp: ' + h(val('temp')) : '') + '</p></div></div>'
    + '<div class="doc-2"><div><small>PICKUP</small><p>' + br(val('pu')) + '<br><b>' + dt('pudt') + '</b>' + (val('puref') ? '<br>PU #: ' + h(val('puref')) : '') + '</p></div><div><small>DELIVERY</small><p>' + br(val('del')) + '<br><b>' + dt('deldt') + '</b>' + (val('delref') ? '<br>Ref #: ' + h(val('delref')) : '') + '</p></div></div>'
    + '<table class="doc-tb"><thead><tr><th>Pay to carrier</th><th>Amount</th></tr></thead><tbody><tr><td>Linehaul (all-in unless listed below)</td><td>' + usd(num('rate')) + '</td></tr>'
    + (num('acc') ? '<tr><td>' + h(val('accn') || 'Accessorials') + '</td><td>' + usd(num('acc')) + '</td></tr>' : '')
    + '</tbody><tfoot><tr><td>Total</td><td>' + usd(total) + '</td></tr></tfoot></table>'
    + '<p><small>PAYMENT</small><br>' + h(val('pay')) + '</p><p><small>TERMS</small><br>' + br(val('terms')) + '</p>'
    + '<div class="doc-2 sign"><div>Broker signature / date<span></span></div><div>Carrier signature / date<span></span></div></div>';
});`,
    faq: [
      ['Что такое рейт-кон в траковом бизнесе?', 'Rate confirmation (рейт-кон) — договор между брокером и перевозчиком на один груз: погрузка и выгрузка, даты и время, тип трейлера, ставка и доплаты, условия. Обе стороны подписывают его до отправки трака, и без него перевозчику не заплатят.'],
      ['Что обязательно должно быть в рейт-коне?', 'Названия брокера и перевозчика с MC-номерами, номер груза, адреса шиппера и ресивера, даты и время погрузки и выгрузки, товар, вес и тип трейлера, ставка и согласованные доплаты, условия оплаты и правила, которые принимают обе стороны (запрет переброкеривания, детеншн, трекинг, документы для оплаты).'],
      ['Кто отправляет рейт-кон?', 'Брокер отправляет его перевозчику (или диспетчеру перевозчика). Перевозчик подписывает и возвращает его до погрузки.'],
    ],
    upsell: 'В брокерском режиме HaulPanel рейт-кон создаётся из груза и отправляется перевозчику в один клик; диспетчерам AI превращает входящие рейт-коны в грузы.',
    partners: ['truckstop', 'dat'],
  },

  '/dispatch-agreement-template': {
    kind: 'tool', name: 'Договор диспетчера с перевозчиком',
    title: 'Шаблон договора диспетчера с перевозчиком (dispatch agreement) — бесплатно, заполнить и распечатать',
    description: 'Бесплатный шаблон договора на диспетчерские услуги между диспетчером и перевозчиком: услуги, комиссия диспетчера, оплата, авторити, никакой принудительной диспетчеризации (no forced dispatch), расторжение. Заполните и скачайте PDF.',
    h1: 'Шаблон договора диспетчера с перевозчиком',
    lead: 'Договор, который диспетчерская служба подписывает с каждым перевозчиком: что вы делаете, ваша комиссия, когда вам платят и кто за что отвечает. Документ формируется на английском.',
    body: `<div class="tool doc-tool">
<form class="tool-form" onsubmit="return false">
${group('Диспетчер', field('dis', 'Диспетчерская компания', 'Your Dispatch LLC') + field('disaddr', 'Адрес', '100 Main St, Dallas, TX 75201') + field('disname', 'Подписант: имя и должность', 'Alex Carter, Owner'))}
${group('Перевозчик', field('car', 'Перевозчик', 'Fast Lane Trucking LLC') + field('cmc', 'MC / USDOT', 'MC-123456 / USDOT 3456789') + field('caraddr', 'Адрес', '200 Oak St, Houston, TX 77002') + field('carname', 'Подписант: имя и должность', 'Mike Brown, Owner'))}
${group('Условия', field('fee', 'Комиссия диспетчера, % от гросса', '8', 'number') + field('flat', 'Или фиксированная плата в неделю, $ (0 = считать в %)', '0', 'number') + field('payday', 'Когда платится комиссия (по-английски)', 'weekly, every Friday, for loads delivered the week before') + field('notice', 'Уведомление о расторжении, дней', '7', 'number') + field('start', 'Дата начала', '', 'date') + field('law', 'Право какого штата применяется', 'Texas'))}
</form>
<div class="tool-out">${DOC_TOOLS}<article class="doc" id="doc"></article></div>
</div>`,
    script: `${BASE_JS}
var today = new Date().toISOString().slice(0, 10);
document.querySelectorAll('input[type=date]').forEach(function (el) { if (!el.value) el.value = today; });
on(function () {
  var fee = num('flat') > 0 ? 'a flat fee of ' + usd(num('flat')) + ' per week' : num('fee') + '% of the gross amount paid for each load the Dispatcher arranges (linehaul and accessorials; lumper reimbursements excluded)';
  var s = val('start').split('-'), start = s.length === 3 ? s[1] + '/' + s[2] + '/' + s[0] : '';
  var cl = [
    ['Parties', 'This Dispatch Service Agreement is made on ' + start + ' between <b>' + h(val('dis')) + '</b>, ' + h(val('disaddr')) + ' (the “Dispatcher”), and <b>' + h(val('car')) + '</b>, ' + h(val('cmc')) + ', ' + h(val('caraddr')) + ' (the “Carrier”).'],
    ['Services', 'The Dispatcher acts as the Carrier’s agent to find loads from freight brokers and shippers, negotiate rates, handle rate confirmations and paperwork, communicate with brokers during transit, and prepare invoices on the Carrier’s behalf. The Dispatcher does not take possession of freight and does not act as a broker or a motor carrier.'],
    ['Carrier’s authority and choice', 'All loads move under the Carrier’s own operating authority, insurance and responsibility. The Carrier may accept or refuse any load (no forced dispatch). The Carrier is responsible for its drivers, equipment, hours of service, safety and compliance with FMCSA and state rules.'],
    ['Fee', 'The Carrier pays the Dispatcher ' + fee + ', ' + h(val('payday')) + '. The fee is earned when a load arranged by the Dispatcher is delivered. Freight charges are paid by brokers to the Carrier (or its factoring company), not to the Dispatcher, unless the Carrier agrees otherwise in writing.'],
    ['Documents and limited authority', 'The Carrier authorizes the Dispatcher to sign rate confirmations and carrier setup packets on its behalf for loads the Carrier accepts. The Carrier will provide its operating authority, certificate of insurance, W-9 and, if used, its factoring notice of assignment.'],
    ['Independence', 'The Dispatcher and the Carrier are independent businesses. Nothing here makes either an employee, partner or joint venturer of the other. The Dispatcher may work for other carriers.'],
    ['Liability', 'The Dispatcher is not liable for cargo loss or damage, accidents, fines, or a broker’s failure to pay. The Carrier is not liable for the Dispatcher’s own business costs.'],
    ['Confidentiality and non-solicitation', 'Each side keeps the other’s rates, customers and business information confidential, during this agreement and for one year after it ends.'],
    ['Term and termination', 'This agreement starts on the date above and continues until either side ends it with ' + num('notice') + ' days’ written notice. Fees for loads delivered before the end remain due.'],
    ['Governing law', 'This agreement is governed by the laws of the State of ' + h(val('law')) + '.'],
  ];
  $('#doc').innerHTML = '<h1 class="doc-c">DISPATCH SERVICE AGREEMENT</h1><ol class="doc-cl">' + cl.map(function (c) { return '<li><b>' + c[0] + '.</b> ' + c[1] + '</li>'; }).join('') + '</ol>'
    + '<div class="doc-2 sign"><div>Dispatcher: ' + h(val('disname')) + '<span></span>Signature / date</div><div>Carrier: ' + h(val('carname')) + '<span></span>Signature / date</div></div>';
});`,
    faq: [
      ['Нужен ли диспетчеру договор с перевозчиком?', 'Да — письменный договор с каждым перевозчиком это норма. В нём прописаны комиссия, что диспетчер может подписывать от имени перевозчика и то, что грузы едут под авторити самого перевозчика. Брокеры часто просят его, прежде чем работать с диспетчером.'],
      ['Сколько берут диспетчеры траков?', 'Большинство берёт 5–10% от гросса груза; некоторые — фиксированную плату в неделю за трак. В договоре должно быть указано, какой вариант выбран и когда платится комиссия.'],
      ['Этот шаблон — юридическая консультация?', 'Нет. Это простая отправная точка. Правила отличаются от штата к штату и зависят от того, как вы работаете (например, получаете ли вы когда-либо оплату от шипперов), поэтому покажите окончательный договор юристу по транспортному праву.'],
    ],
    upsell: 'HaulPanel хранит комиссию диспетчера для каждого перевозчика (в процентах или фиксированную в неделю) и формирует еженедельные выписки для перевозчиков с комиссией, рассчитанной по каждому доставленному грузу.',
    partners: ['zenbusiness', 'northwest', 'nextins'],
  },

  '/carrier-packet-template': {
    kind: 'tool', name: 'Шаблон carrier packet',
    title: 'Шаблон carrier packet — форма регистрации перевозчика для брокеров и диспетчеров',
    description: 'Бесплатный carrier packet / форма регистрации перевозчика (carrier setup): компания, MC и USDOT, контакты, страховка, факторинг и платёжные данные, техника и лейны, плюс список документов для приложения. Заполните и скачайте PDF.',
    h1: 'Шаблон пакета перевозчика (carrier packet)',
    lead: 'Форма регистрации перевозчика, которую брокеры просят перед первым грузом: заполните один раз, сохраните PDF (на английском) и отправляйте вместе с авторити, страховым сертификатом и W-9.',
    body: `<div class="tool doc-tool">
<form class="tool-form" onsubmit="return false">
${group('Компания', field('car', 'Юридическое название', 'Fast Lane Trucking LLC') + field('dba', 'DBA (если есть)', '') + field('mc', 'MC #', '123456') + field('dot', 'USDOT #', '3456789') + field('ein', 'EIN (из вашей W-9)', '') + area('addr', 'Фактический адрес', '200 Oak St, Houston, TX 77002'))}
${group('Контакты', field('owner', 'Владелец / контактное лицо', 'Mike Brown') + field('phone', 'Телефон', '(713) 555-0100') + field('email', 'Email', 'dispatch@fastlane.com') + field('disp', 'Диспетчер (если есть)', 'Your Dispatch LLC · (214) 555-0100'))}
${group('Страховка', field('ins', 'Страховая компания / агент', '') + field('auto', 'Лимит auto liability', '$1,000,000') + field('cargo', 'Лимит cargo', '$100,000') + field('exp', 'Полис действует до', '', 'date'))}
${group('Оплата', field('fact', 'Факторинговая компания (если есть)', '') + area('pay', 'Куда платить (банк / реквизиты факторинга / квик-пэй)', 'ACH — bank details on request by phone'))}
${group('Техника и лейны', field('trucks', 'Количество траков', '3') + field('equip', 'Тип трейлеров', "53' Dry Van, Reefer") + area('lanes', 'Предпочтительные лейны / штаты', 'TX ↔ GA, TN, FL'))}
</form>
<div class="tool-out">${DOC_TOOLS}<article class="doc" id="doc"></article></div>
</div>`,
    script: `${BASE_JS}
on(function () {
  function row(a, b) { return '<tr><th>' + a + '</th><td>' + (b || '&nbsp;') + '</td></tr>'; }
  var e = val('exp').split('-'), exp = e.length === 3 ? e[1] + '/' + e[2] + '/' + e[0] : '';
  $('#doc').innerHTML = '<h1 class="doc-c">CARRIER PROFILE</h1><table class="doc-kv">'
    + row('Legal name', h(val('car'))) + row('DBA', h(val('dba'))) + row('MC # / USDOT #', h(val('mc')) + ' / ' + h(val('dot'))) + row('EIN', h(val('ein'))) + row('Address', br(val('addr')))
    + row('Owner / contact', h(val('owner'))) + row('Phone / email', h(val('phone')) + ' · ' + h(val('email'))) + row('Dispatcher', h(val('disp')))
    + row('Insurance', h(val('ins'))) + row('Auto liability / cargo', h(val('auto')) + ' / ' + h(val('cargo'))) + row('Policy expires', exp)
    + row('Factoring', h(val('fact'))) + row('Pay to', br(val('pay'))) + row('Trucks / equipment', h(val('trucks')) + ' · ' + h(val('equip'))) + row('Lanes', br(val('lanes')))
    + '</table><p><small>ATTACHED</small><br>☐ MC operating authority letter &nbsp; ☐ Certificate of insurance (broker as certificate holder) &nbsp; ☐ W-9 &nbsp; ☐ Factoring notice of assignment (if factoring) &nbsp; ☐ Signed broker–carrier agreement</p>'
    + '<div class="doc-2 sign"><div>Signed for the carrier<span></span>Name / title / date</div><div></div></div>';
});`,
    faq: [
      ['Что входит в carrier packet?', 'Форма регистрации перевозчика (компания, MC и USDOT, контакты, платёжные данные), письмо об MC-авторити (operating authority letter), страховой сертификат, в котором брокер указан как certificate holder, W-9, notice of assignment от факторинговой компании, если вы работаете с факторингом, и подписанный договор брокера с перевозчиком.'],
      ['Зачем брокеры просят carrier packet?', 'Чтобы убедиться, что перевозчик настоящий и имеет авторити, что его страховка действует, и знать, куда отправлять оплату, — а также чтобы защитить обе стороны от мошенничества и двойного брокериджа (double brokering).'],
      ['Как брокеры проверяют перевозчика?', 'Ищут MC и USDOT в базе FMCSA (статус и возраст авторити, страховка в реестре, безопасность), сверяют телефон и email с данными FMCSA и часто пользуются сервисом мониторинга. Бесплатная проверка MC от HaulPanel делает эти проверки.'],
    ],
    upsell: 'HaulPanel хранит MC, страховку и данные факторинга каждого перевозчика, проверяет их в FMCSA при добавлении и предупреждает, если меняется авторити или страховка.',
    partners: ['nextins', 'otr'],
  },

  '/how-to-become-a-truck-dispatcher': {
    kind: 'guide', name: 'Как стать диспетчером траков',
    title: 'Как стать диспетчером траков в 2026 году — пошаговое руководство',
    description: 'Как начать работать независимым диспетчером траков: в чём суть работы, нужно ли брокерское авторити, как оформить бизнес, договор с перевозчиком, где найти первых перевозчиков, сколько брать и какие инструменты нужны.',
    h1: 'Как стать диспетчером траков',
    lead: 'Простое пошаговое руководство по запуску независимой диспетчерской службы — от того, в чём на самом деле состоит работа, до подписания первых перевозчиков.',
    body: `<article class="guide">
<h2>Чем занимается диспетчер траков</h2>
<p>Независимый диспетчер работает на перевозчиков — обычно овнер-операторов и небольшие флиты — как их агент. Вы находите грузы на лоадбордах и у брокеров, договариваетесь о ставке, занимаетесь рейт-коном и carrier packet, держите брокера в курсе, пока трак в пути, и следите, чтобы документы (BOL, POD, инвойс) довели дело до оплаты перевозчику. Вы получаете комиссию — чаще всего процент от гросса каждого груза.</p>
<h2>Нужна ли лицензия или брокерское авторити?</h2>
<p>Федеральной лицензии для диспетчеров нет. Но граница между диспетчеризацией и брокериджем важна. В 2023 году FMCSA опубликовала разъяснения о том, кто считается брокером: диспетчер, который работает только как агент перевозчика по письменному договору и получает оплату от перевозчика, как правило, брокером не является. Если вы организуете перевозки для шипперов, получаете оплату от шипперов или брокеров за организацию грузов или принимаете решения за перевозчика, вам может понадобиться брокерское авторити (MC с бондом BMC-84 или BMC-85 на $75,000). Если сомневаетесь, проконсультируйтесь с юристом по транспортному праву до начала работы.</p>
<h2>Шаг за шагом</h2>
<ol class="guide-steps">
<li><b>Изучите основы.</b> Типы трейлеров (dry van, реф, флэтбед, power only), как работают лоадборды, ставка за милю и дедхед, часы работы водителя (hours of service), что такое рейт-кон, BOL и POD и как платят брокеры (Net 30, квик-пэй, факторинг). Хорошее место для практики — <a href="/rate-per-mile-calculator">калькулятор ставки за милю</a>.</li>
<li><b>Оформите бизнес.</b> Зарегистрируйте LLC в своём штате, получите EIN в IRS (бесплатно, онлайн), откройте бизнес-счёт в банке и подумайте о страховке general liability или errors-and-omissions.</li>
<li><b>Подготовьте документы.</b> <a href="/dispatch-agreement-template">Договор диспетчера с перевозчиком</a> для каждого перевозчика, ограниченную доверенность на подписание рейт-конов от их имени и простой способ отправлять инвойсы — попробуйте <a href="/freight-invoice-template">шаблон инвойса</a>.</li>
<li><b>Выберите нишу.</b> Начните с одного типа трейлера и нескольких регионов, которые хорошо изучите: ставки, сезоны и брокеры, которые работают на этих лейнах.</li>
<li><b>Найдите первых перевозчиков.</b> Проще всего выйти на новые авторити: перевозчикам, которые только что получили MC, нужны грузы, и диспетчера у них обычно ещё нет. В разделе <a href="/new-mc-leads">«Новые MC-лиды»</a> каждый день публикуются 150+ таких компаний с телефоном и email. Также работают трак-группы в Facebook и Telegram и рекомендации.</li>
<li><b>Определите комиссию.</b> Большинство диспетчеров берёт 5–10% от гросса за груз; некоторые — фиксированную плату в неделю за трак. Пропишите это в договоре вместе со сроком оплаты.</li>
<li><b>Подберите инструменты.</b> Аккаунт на лоадборде (DAT, Truckstop, 123Loadboard — многие диспетчеры работают в аккаунте перевозчика), телефонная линия, email, <a href="/mc-number-lookup">инструмент проверки брокеров</a> и TMS для учёта грузов, инвойсов и ваших комиссий.</li>
<li><b>Бронируйте, отслеживайте, выставляйте инвойсы — и снова по кругу.</b> Проверяйте каждого брокера перед бронированием, убедитесь, что рейт-кон совпадает с договорённостью, держите брокера в курсе, получите подписанный POD и выставляйте инвойс в тот же день.</li>
</ol>
<h2>Сколько зарабатывают диспетчеры траков?</h2>
<p>Диспетчер получает комиссию с гросса своих перевозчиков. При 8% с трака, который делает $8,000 гросса в неделю, это $640 в неделю с одного трака — значит, доход растёт вместе с числом траков, которые вы обеспечиваете работой и которые довольны сотрудничеством.</p>
</article>`,
    faq: [
      ['Нужна ли лицензия, чтобы работать диспетчером траков?', 'Федеральной лицензии для диспетчеров нет. Если вы действуете только как агент перевозчика по письменному договору и вам платит перевозчик, брокерское авторити, как правило, не требуется; если вы организуете грузы для шипперов или они вам платят — может потребоваться. Изучите разъяснения FMCSA о брокерах или спросите юриста по транспортному праву.'],
      ['Как диспетчеры находят перевозчиков?', 'Большинство начинает с новых авторити — перевозчиков, которые только что получили MC-номер, — а также с рекомендаций и трак-групп в Facebook и Telegram. Новые MC-лиды с телефоном и email публикуются каждый день.'],
      ['Какой процент берут диспетчеры траков?', 'Обычно 5–10% от гросса каждого груза. Некоторые берут фиксированную плату в неделю за трак.'],
      ['Можно ли работать диспетчером из дома?', 'Да. Большинство независимых диспетчеров работают удалённо: нужны компьютер, телефон, доступ к лоадборду и TMS.'],
    ],
    upsell: 'HaulPanel — бесплатная TMS, созданная для диспетчерских служб: каждый груз от бронирования до оплаты, комиссия по каждому перевозчику, еженедельные выписки для перевозчиков и AI-ассистент, который превращает рейт-коны в грузы.',
    partners: ['zenbusiness', 'northwest', '123lb', 'bobtail', 'quickbooks'],
  },

  '/how-to-check-a-freight-broker': {
    kind: 'guide', name: 'Как проверить фрейт-брокера',
    title: 'Как проверить фрейт-брокера перед тем, как брать груз — 7 проверок',
    description: 'Как перевозчику и диспетчеру проверить фрейт-брокера перед бронированием: активное брокерское авторити, бонд на $75,000, возраст авторити, совпадение контактов, кредитный рейтинг и сроки оплаты, а также признаки мошенничества.',
    h1: 'Как проверить фрейт-брокера перед бронированием груза',
    lead: 'Из-за двойного брокериджа и фейковых брокеров перевозчики возят грузы, за которые им так и не платят. Эти семь проверок занимают две минуты и отсекают большую часть таких случаев.',
    body: `<article class="guide">
<ol class="guide-steps">
<li><b>Активное брокерское авторити.</b> Найдите MC-номер брокера: брокерское авторити должно быть активным (не pending, не revoked и не inactive). Воспользуйтесь <a href="/mc-number-lookup">бесплатной проверкой MC от HaulPanel</a> или реестром самой FMCSA.</li>
<li><b>Бонд или траст на $75,000 в реестре.</b> Каждый брокер обязан держать сюрити-бонд BMC-84 или трастовый фонд BMC-85 на $75,000. Если он отменён или в процессе отмены — не возите для этого брокера.</li>
<li><b>Как давно у брокера авторити.</b> Совсем новое авторити само по себе не плохо, но вместе с другими тревожными признаками — повод не спешить.</li>
<li><b>Контакты совпадают с FMCSA.</b> Позвоните по телефону, указанному в FMCSA, — а не по номеру из письма — и подтвердите человека и груз. Проверьте, что домен email принадлежит компании. Мошенники копируют названия и MC-номера настоящих брокеров и используют похожие email-адреса.</li>
<li><b>Другие компании с тем же телефоном или email.</b> Один телефон или email на много MC-номеров — классический признак мошенничества. Проверка в HaulPanel показывает такие совпадения.</li>
<li><b>Кредитный рейтинг и сроки оплаты.</b> Кредитные оценки и days-to-pay на лоадбордах (DAT, Truckstop) и кредитная проверка вашей факторинговой компании покажут, платит ли брокер на самом деле и как быстро.</li>
<li><b>Рейт-кон совпадает с договорённостью.</b> То же название брокера и тот же MC, что вы проверили, ставка и доплаты, о которых договорились, реальные адреса. Рейт-кон от другой компании, а не той, с которой вы говорили, — сигнал остановиться.</li>
</ol>
<h2>Тревожные признаки двойного брокериджа</h2>
<ul>
<li>Брокер просит отправлять BOL на другой email или назвать на погрузке другую компанию.</li>
<li>Ставка заметно выше рынка на простом лейне и давление «решайте прямо сейчас».</li>
<li>Бесплатные почтовые адреса (gmail, outlook) или домены, отличающиеся на одну букву от известного брокера.</li>
<li>До брокера невозможно дозвониться по номеру из FMCSA.</li>
</ul>
</article>`,
    faq: [
      ['Как проверить MC-номер фрейт-брокера?', 'Найдите MC-номер в реестре FMCSA (или в бесплатной проверке MC от HaulPanel): убедитесь, что брокерское авторити активно, бонд на $75,000 в реестре, а название и адрес совпадают с тем, что сообщил брокер.'],
      ['Что такое бонд BMC-84?', 'Сюрити-бонд на $75,000, который каждый фрейт-брокер обязан держать в FMCSA (BMC-85 — вариант в виде трастового фонда). Он нужен, чтобы перевозчики и шипперы могли предъявить требование, если брокер не платит.'],
      ['Как понять, что груз перепродан (double brokering)?', 'Обратите внимание на рейт-кон от другой компании, а не той, у которой вы бронировали груз, просьбу назваться на погрузке другим именем, похожие email-адреса и контакты, которые не совпадают с FMCSA. Позвоните брокеру по телефону, указанному в FMCSA.'],
    ],
    upsell: 'HaulPanel проверяет каждого брокера и перевозчика на вашей доске в FMCSA — авторити, бонд и страховку, возраст авторити, общие телефон и email — и предупреждает, когда что-то меняется.',
    partners: ['truckstop', '123lb', 'otr'],
  },

  '/factoring-vs-quick-pay': {
    kind: 'guide', name: 'Факторинг или квик-пэй',
    title: 'Факторинг или квик-пэй — что выгоднее перевозчику?',
    description: 'Сравнение факторинга и квик-пэй от брокера: как работает каждый вариант, типичные комиссии, контракты, recourse, кредитные проверки, топливные авансы — и когда что подходит овнер-операторам и небольшим флитам.',
    h1: 'Факторинг или квик-пэй',
    lead: 'Оба варианта дают деньги за несколько дней вместо 30+. Но работают они по-разному, стоят по-разному и подходят разным перевозчикам.',
    body: `<article class="guide">
<h2>Как это работает</h2>
<p><b>Квик-пэй</b> предлагает брокер: вы просите оплатить конкретный груз раньше, и брокер платит в течение одного–нескольких дней за вычетом комиссии — часто 1–5% от суммы груза. Это разовая услуга по каждому грузу, без контракта.</p>
<p><b>Факторинг</b> — отдельная компания, которая выкупает ваши инвойсы. Вы отправляете ей инвойс и документы; она в течение дня выплачивает большую часть суммы (часто 90–97%), сама получает деньги с брокера и оставляет себе комиссию. Брокеры получают notice of assignment — уведомление, что платить нужно фактору.</p>
<table class="cmp"><thead><tr><th></th><th>Квик-пэй</th><th>Факторинг</th></tr></thead><tbody>
<tr><th>Кто вам платит</th><td>Брокер, досрочно</td><td>Факторинговая компания, а потом она получает деньги с брокера</td></tr>
<tr><th>Типичная стоимость</th><td>Около 1–5% за груз</td><td>Около 1–5% за инвойс, иногда плюс дополнительные сборы</td></tr>
<tr><th>Контракт</th><td>Нет, по каждому грузу отдельно</td><td>Обычно есть; проверьте срок, минимумы и порядок выхода</td></tr>
<tr><th>С кем работает</th><td>Только с брокерами, которые его предлагают</td><td>Почти с любым брокером</td></tr>
<tr><th>Кредитная проверка брокеров</th><td>Нет</td><td>Да — фактор проверяет брокеров до того, как вы возьмёте груз</td></tr>
<tr><th>Если брокер не заплатит</th><td>Досрочной оплаты не будет, но вы выставляете счёт как обычно</td><td>Recourse: вы возвращаете деньги. Non-recourse: риск берёт фактор (при неплатёжеспособности брокера — читайте условия)</td></tr>
<tr><th>Дополнительно</th><td>—</td><td>Топливные авансы, скидки по топливным картам, взыскание долгов</td></tr>
</tbody></table>
<h2>Что подходит именно вам</h2>
<ul>
<li><b>Квик-пэй</b> подходит перевозчикам, у которых достаточно денег, чтобы ждать оплаты по большинству грузов, которым нужна досрочная оплата лишь по части грузов и которые в основном работают с несколькими брокерами, предлагающими квик-пэй.</li>
<li><b>Факторинг</b> подходит новым авторити и небольшим флитам, которым каждую неделю нужны деньги на топливо и зарплату, которые работают со многими брокерами и ценят кредитные проверки и взыскание долгов.</li>
</ul>
<h2>Прежде чем подписать договор с фактором</h2>
<p>Прочитайте срок договора и порядок расторжения, ежемесячные минимумы, дополнительные сборы (ACH, wire, обработка инвойса, no-buy), recourse это или non-recourse и что на самом деле покрывает non-recourse, а также как быстро они платят. Держите инвойсы в порядке — рейт-кон, подписанный BOL/POD и чеки, — и факторинг пойдёт быстрее.</p>
</article>`,
    faq: [
      ['Факторинг лучше квик-пэй?', 'Ни один вариант не лучше всегда. Квик-пэй проще и без контракта, но работает только с брокерами, которые его предлагают. Факторинг работает почти со всеми брокерами и добавляет кредитные проверки и топливные авансы, но обычно требует контракта.'],
      ['Сколько стоит факторинг?', 'Часто около 1–5% от каждого инвойса — в зависимости от объёма, recourse или non-recourse и кредитного рейтинга брокеров. Перед подписанием спросите о каждом дополнительном сборе.'],
      ['Что такое notice of assignment?', 'Письмо от вашей факторинговой компании каждому брокеру с указанием платить по вашим инвойсам фактору, а не вам.'],
      ['Можно ли пользоваться квик-пэй, если я работаю с факторингом?', 'По грузам, переданным в факторинг, обычно нет: эти инвойсы принадлежат фактору. Некоторые контракты позволяют выбирать, какие грузы отдавать в факторинг, — прочитайте свой.'],
    ],
    upsell: 'HaulPanel отправляет пакет документов прямо в вашу факторинговую компанию — инвойс, рейт-кон, BOL и POD в одном PDF — или инвойс брокеру для квик-пэй.',
    partners: ['otr', 'ecapital', 'bobtail'],
  },
};

/** The free pages' own words (free.ts render: hub, services, "Services that help"…): English → translation. */
export const UI_RU: Dict['ru'] = {
  // tool and guide pages
  'Services that help': 'Сервисы, которые помогут',
  'Some links are referral links: HaulPanel may earn a fee if you sign up, at no cost to you. We only list services that are useful to truckers.':
    'Некоторые ссылки — реферальные: HaulPanel может получить вознаграждение, если вы зарегистрируетесь, — для вас это бесплатно. Мы показываем только сервисы, которые действительно полезны траковикам.',
  'All trucking services →': 'Все сервисы для траковых компаний →',
  Overview: 'Обзор',
  Visit: 'Перейти',
  'Do this automatically': 'Делайте это автоматически',
  'More free tools': 'Другие бесплатные инструменты',

  // /trucking-services
  'Trucking Services for Carriers & Dispatchers — Factoring, Load Boards, ELD, Fuel Cards':
    'Сервисы для перевозчиков и диспетчеров — факторинг, лоадборды, ELD, топливные карты',
  'Services for owner-operators, small fleets and dispatchers: freight factoring, load boards, ELD, fuel cards, insurance, LLC formation and bookkeeping — honest overviews from each company’s own site.':
    'Сервисы для овнер-операторов, небольших флитов и диспетчеров: факторинг, лоадборды, ELD, топливные карты, страхование, регистрация LLC и бухгалтерия — честные обзоры по данным с сайта каждой компании.',
  '{services} services · {categories} categories': 'Сервисов: {services} · категорий: {categories}',
  'Updated {date}': 'Обновлено: {date}',
  'Trucking services, checked for you': 'Сервисы для траковых компаний, проверенные за вас',
  'Factoring, load boards, ELDs, fuel cards, insurance and the paperwork to start a trucking or dispatch business — each with an honest overview built from the company’s own site.':
    'Факторинг, лоадборды, ELD, топливные карты, страхование и оформление документов для запуска траковой или диспетчерской компании — к каждому сервису честный обзор по данным с сайта самой компании.',
  'Prices and terms from official sites': 'Цены и условия — с официальных сайтов',
  'What each one is not for': 'Для чего каждый сервис не подходит',
  'No paid rankings': 'Без платных рейтингов',
  Compare: 'Сравнение',
  'Compare before you choose': 'Сравните, прежде чем выбрать',
  'Side-by-side tables from each company’s own pricing and terms.': 'Сравнительные таблицы по ценам и условиям самих компаний.',
  Open: 'Открыть',
  'Run it all from one board': 'Управляйте всем с одной доски',
  'HaulPanel sends invoices to your factoring company, connects your ELD and keeps every load, carrier and payment in one place — free during beta.':
    'HaulPanel отправляет инвойсы в вашу факторинговую компанию, подключает ваш ELD и хранит все грузы, перевозчиков и платежи в одном месте — бесплатно на время беты.',
  'Also free:': 'Также бесплатно:',
  'calculators, templates and guides': 'калькуляторы, шаблоны и руководства',

  // /free-trucking-tools
  'Free Trucking Tools — Calculators, Templates & Guides for Dispatchers': 'Бесплатные инструменты для траков — калькуляторы, шаблоны и руководства для диспетчеров',
  'Free tools for truck dispatchers, carriers and brokers: rate per mile, fuel cost and detention calculators, invoice, rate confirmation, dispatch agreement and carrier packet templates, and practical guides.':
    'Бесплатные инструменты для диспетчеров траков, перевозчиков и брокеров: калькуляторы ставки за милю, топлива и детеншна, шаблоны инвойса, рейт-кона, договора диспетчера и carrier packet, а также практические руководства.',
  'Calculators, document templates and guides for truck dispatchers, owner-operators and freight brokers. Free, no sign-up — everything you type stays in your browser.':
    'Калькуляторы, шаблоны документов и руководства для диспетчеров траков, овнер-операторов и фрейт-брокеров. Бесплатно и без регистрации — всё, что вы вводите, остаётся в вашем браузере.',
  'Calculators and templates': 'Калькуляторы и шаблоны',
  'Check any carrier or broker by MC, USDOT, phone or email: authority, insurance, fraud signs.':
    'Проверьте любого перевозчика или брокера по MC, USDOT, телефону или email: авторити, страховка, признаки мошенничества.',
  'Carriers and brokers that just got their authority, with phone and email, every day.':
    'Перевозчики и брокеры, которые только что получили авторити, — с телефоном и email, каждый день.',
  'Trucking company directory': 'Каталог траковых компаний',
  'Every active carrier and broker by state and city.': 'Все активные перевозчики и брокеры по штатам и городам.',
  Guides: 'Руководства',
  'Trucking services we recommend': 'Сервисы, которые мы рекомендуем',
  'Factoring, load boards, ELD, fuel cards, insurance and LLC setup in one list.': 'Факторинг, лоадборды, ELD, топливные карты, страхование и регистрация LLC в одном списке.',
  'All of this in one TMS': 'Всё это — в одной TMS',
  'HaulPanel: loads, rate cons read by AI, invoices with documents, carrier statements and FMCSA checks — free during beta.':
    'HaulPanel: грузы, рейт-коны, которые читает AI, инвойсы с документами, выписки для перевозчиков и проверки FMCSA — бесплатно на время беты.',
};
