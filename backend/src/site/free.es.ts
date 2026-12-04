import type { Dict } from './i18n.js';
import { area, BASE_JS, docToolsIn, field, group, type FreePage } from './free.kit.js';

// The free tools and guides (FREE in free.ts) in Latin-American Spanish: the same paths as keys, the same shape, the same form
// field keys (data-k) and script logic — only the words change. Document templates print in English (they go to US brokers
// and shippers): only the form and the page copy are translated.

const docTools = docToolsIn(
  'Descargar PDF / Imprimir',
  'En la ventana de impresión elige “Guardar como PDF”. El documento se genera en inglés, como lo esperan los brókers y clientes en EE. UU. Nada de lo que escribes sale de tu navegador.',
);

export const FREE_ES: Record<string, FreePage> | null = {
  '/rate-per-mile-calculator': {
    kind: 'tool', name: 'Calculadora de tarifa por milla',
    title: 'Calculadora de tarifa por milla (RPM) para camiones — con millas vacías, diésel y comisión de despacho',
    description: 'Calculadora gratis de tarifa por milla para camioneros y despachadores: RPM cargado y total (all-in) con millas vacías, costo de combustible, comisión de despacho y cuánto deja realmente la carga por milla. También calcula la tarifa que necesitas para llegar a tu RPM meta.',
    h1: 'Calculadora de tarifa por milla',
    lead: '¿Vale la pena esta carga? Ingresa la tarifa y las millas: ve la tarifa por milla cargada y total, el combustible, la comisión de despacho y lo que queda por milla.',
    body: `<div class="tool">
<form class="tool-form" onsubmit="return false">
${group('La carga', field('rate', 'Tarifa del flete (linehaul), $', '2400', 'number') + field('extra', 'Detention, lumper y otros pagos, $', '0', 'number') + field('loaded', 'Millas cargadas', '920', 'number') + field('dead', 'Millas vacías (deadhead)', '80', 'number'))}
${group('Tus costos', field('fuel', 'Precio del diésel, $/galón', '3.75', 'number') + field('mpg', 'MPG del camión', '6.5', 'number') + field('fee', 'Comisión de despacho, % del bruto', '8', 'number') + field('tolls', 'Peajes y otros gastos del viaje, $', '0', 'number'))}
${group('Meta', field('target', 'Tu RPM total meta, $', '2.50', 'number'))}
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
    ['RPM cargado', loaded ? usd(gross / loaded) + ' /mi' : '—', 'bruto ÷ millas cargadas'],
    ['RPM total (all-in)', total ? usd(gross / total) + ' /mi' : '—', 'bruto ÷ (cargadas + vacías)'],
    ['Millas vacías', total ? Math.round(dead / total * 100) + '%' : '—', dead.toLocaleString('en-US') + ' vacías de ' + total.toLocaleString('en-US') + ' millas en total'],
    ['Combustible', usd(fuel), gal ? Math.round(gal).toLocaleString('en-US') + ' gal' : ''],
    ['Comisión de despacho', usd(fee), num('fee') + '% de ' + usd(gross)],
    ['Queda tras combustible, comisión y peajes', usd(net), total ? usd(net / total) + ' por milla recorrida' : ''],
  ];
  $('#out').innerHTML = '<div class="big-num"><small>Tarifa por milla total (all-in)</small><b>' + (total ? usd(gross / total) : '—') + '</b></div>'
    + '<dl class="res">' + rows.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + (r[2] ? '<small>' + h(r[2]) + '</small>' : '') + '</dd></div>'; }).join('') + '</dl>'
    + (num('target') && total ? '<p class="hint">' + (gross >= need ? '✓ Cumple tu meta de ' + usd(num('target')) + '/mi.' : '✗ Por debajo de tu meta de ' + usd(num('target')) + '/mi: pide ' + usd(need - num('extra')) + ' de linehaul (' + usd(need - gross) + ' más).') + '</p>' : '');
});`,
    faq: [
      ['¿Cuál es una buena tarifa por milla en el transporte de carga?', 'Depende del equipo, la ruta y la temporada. Compara la carga con las tarifas actuales del mercado para esa ruta (las herramientas de tarifas de DAT o Truckstop) y con tu propio costo por milla: combustible, pago del camión, seguro, mantenimiento y el chofer. Una carga solo es buena si la tarifa por milla total, con las millas vacías incluidas, está por encima de tu costo por milla.'],
      ['¿Cuál es la diferencia entre la tarifa por milla cargada y la total (all-in)?', 'El RPM cargado divide el pago entre las millas con mercancía a bordo. El RPM total lo divide entre todas las millas que el camión recorre por esa carga, incluidas las millas vacías hasta el punto de recogida. El total es el número honesto: las millas vacías también cuestan combustible y tiempo.'],
      ['¿Cómo calculo el porcentaje de millas vacías (deadhead)?', '% de millas vacías = millas vacías ÷ (millas cargadas + vacías) × 100. Muchos transportistas intentan mantenerlo por debajo del 10–15%.'],
      ['¿Cuánto cuesta el combustible por milla de un tractocamión?', 'El precio del diésel dividido entre las MPG. A $3.75 el galón y 6.5 MPG son unos $0.58 por milla.'],
    ],
    upsell: 'HaulPanel muestra la tarifa por milla de cada carga en tu tablero, cargada y total, y la suma por semana, bróker y camión; la IA completa las millas a partir del rate con.',
    partners: ['123lb', 'truckstop', 'dat'],
  },

  '/fuel-cost-calculator': {
    kind: 'tool', name: 'Calculadora de costo de combustible',
    title: 'Calculadora de costo de combustible para camiones — costo de diésel por viaje y por milla',
    description: 'Calculadora gratis de costo de combustible para tractocamiones: galones y costo de diésel de un viaje, costo de combustible por milla y cuánto te ahorra al año un mejor MPG o un diésel más barato.',
    h1: 'Calculadora de costo de combustible para camiones',
    lead: 'El combustible es el mayor costo por milla después del chofer. Ve cuánto cuesta un viaje en diésel y cuánto valen al año un mejor MPG o el descuento de una tarjeta de combustible.',
    body: `<div class="tool">
<form class="tool-form" onsubmit="return false">
${group('El viaje', field('miles', 'Millas del viaje (cargadas + vacías)', '1000', 'number') + field('mpg', 'MPG del camión', '6.5', 'number') + field('price', 'Precio del diésel, $/galón', '3.75', 'number') + field('reefer', 'Combustible del reefer, gal (si aplica)', '0', 'number'))}
${group('En un año', field('year', 'Millas por año', '110000', 'number') + field('mpg2', 'Con mejor MPG', '7.2', 'number') + field('disc', 'Descuento de tarjeta de combustible, ¢ por galón', '30', 'number'))}
</form>
<div class="tool-out" id="out" aria-live="polite"></div>
</div>`,
    script: `${BASE_JS}
on(function () {
  var mpg = num('mpg'), price = num('price'), miles = num('miles');
  var gal = (mpg > 0 ? miles / mpg : 0) + num('reefer'), cost = gal * price, perMile = miles ? cost / miles : 0;
  var yGal = mpg > 0 ? num('year') / mpg : 0, yCost = yGal * price;
  var yGal2 = num('mpg2') > 0 ? num('year') / num('mpg2') : yGal, saveMpg = (yGal - yGal2) * price, saveCard = yGal * num('disc') / 100;
  $('#out').innerHTML = '<div class="big-num"><small>Combustible de este viaje</small><b>' + usd(cost) + '</b></div><dl class="res">'
    + [['Galones', Math.round(gal).toLocaleString('en-US') + ' gal', ''], ['Costo de combustible por milla', usd(perMile) + ' /mi', 'precio ÷ MPG'],
       ['Combustible al año', usd(yCost), Math.round(yGal).toLocaleString('en-US') + ' gal'], ['Ahorro con ' + num('mpg2') + ' MPG', usd(saveMpg) + ' /año', ''],
       ['Ahorro con la tarjeta de combustible', usd(saveCard) + ' /año', num('disc') + '¢ menos en cada galón']]
      .map(function (r) { return '<div><dt>' + h(r[0]) + '</dt><dd>' + r[1] + (r[2] ? '<small>' + h(r[2]) + '</small>' : '') + '</dd></div>'; }).join('') + '</dl>';
});`,
    faq: [
      ['¿Cómo calculo el costo de combustible de un viaje en camión?', 'Galones = millas ÷ MPG. Costo de combustible = galones × precio del diésel por galón. Un viaje de 1,000 millas a 6.5 MPG usa unos 154 galones: unos $577 a $3.75.'],
      ['¿Cuántas MPG rinde un tractocamión?', 'La mayoría de los tractocamiones cargados rinden aproximadamente de 6 a 8 MPG, según el camión, el peso de la carga, la velocidad, el terreno y el tiempo en ralentí.'],
      ['¿De verdad ahorran dinero las tarjetas de combustible?', 'Las tarjetas de combustible para transporte (AtoB, Mudflap, TCS, WEX, Comdata y otras) dan descuentos en paradas de camiones asociadas, a menudo de decenas de centavos por galón. Con más de 15,000 galones al año, eso suma miles de dólares.'],
    ],
    upsell: 'HaulPanel guarda las millas cargadas y vacías de cada carga y muestra la tarifa por milla y las millas vacías por camión, para que veas qué camiones y rutas dejan ganancia después del combustible.',
    partners: ['coast', 'motive'],
  },

  '/detention-calculator': {
    kind: 'tool', name: 'Calculadora de pago por detention',
    title: 'Calculadora de pago por tiempo de espera (detention) para camioneros — horas después del tiempo libre',
    description: 'Calculadora gratis de detention: ingresa la hora de llegada y de salida, el tiempo libre y la tarifa por hora del rate con, y obtén las horas de tiempo de espera facturables y el monto para la factura.',
    h1: 'Calculadora de pago por tiempo de espera (detention)',
    lead: '¿Esperaste en el shipper o el receiver? Ingresa las horas de entrada y salida del BOL: ve cuántas horas son facturables después del tiempo libre y cuánto agregar a la factura.',
    body: `<div class="tool">
<form class="tool-form" onsubmit="return false">
${group('En la instalación', field('in', 'Llegada (check-in)', '2026-11-26T08:00', 'datetime-local') + field('out', 'Salida (check-out)', '2026-11-26T13:30', 'datetime-local') + field('appt', 'Hora de la cita (opcional)', '', 'datetime-local'))}
${group('Del rate con', field('free', 'Tiempo libre, horas', '2', 'number') + field('rate', 'Tarifa de detention, $ por hora', '50', 'number') + field('round', 'Facturar en bloques de, minutos', '15', 'number') + field('cap', 'Tope diario, $ (0 = sin tope)', '0', 'number'))}
</form>
<div class="tool-out" id="out" aria-live="polite"></div>
</div>`,
    script: `${BASE_JS}
on(function () {
  var a = Date.parse(val('in')), b = Date.parse(val('out')), ap = Date.parse(val('appt'));
  if (!isFinite(a) || !isFinite(b) || b <= a) { $('#out').innerHTML = '<p class="hint">Ingresa la hora de llegada y la de salida.</p>'; return; }
  // Free time usually counts from the appointment when the truck was early.
  var start = isFinite(ap) && ap > a ? ap : a;
  var mins = Math.max(0, (b - start) / 60000), billMins = Math.max(0, mins - num('free') * 60), step = num('round') > 0 ? num('round') : 1;
  billMins = Math.floor(billMins / step) * step;
  var amount = billMins / 60 * num('rate');
  if (num('cap') > 0) amount = Math.min(amount, num('cap') * Math.ceil(mins / 1440));
  function hm(m) { return Math.floor(m / 60) + ' h ' + Math.round(m % 60) + ' min'; }
  $('#out').innerHTML = '<div class="big-num"><small>Detention a facturar</small><b>' + usd(amount) + '</b></div><dl class="res">'
    + [['Tiempo en la instalación', hm((b - a) / 60000), start > a ? 'contado desde la cita: ' + hm(mins) : ''], ['Tiempo libre', hm(num('free') * 60), ''],
       ['Facturable', hm(billMins), 'en bloques de ' + step + ' minutos'], ['Tarifa', usd(num('rate')) + ' /h', '']]
      .map(function (r) { return '<div><dt>' + h(r[0]) + '</dt><dd>' + r[1] + (r[2] ? '<small>' + h(r[2]) + '</small>' : '') + '</dd></div>'; }).join('') + '</dl>'
    + '<p class="hint">Avísale al bróker mientras todavía estás esperando y conserva las horas de entrada y salida firmadas en el BOL: la mayoría de los brókers solo paga detention con prueba y aviso.</p>';
});`,
    faq: [
      ['¿Cómo se calcula el detention de un camión?', 'Detention = (tiempo en la instalación − tiempo libre) × tarifa por hora. Con 2 horas libres y $50 por hora, una espera de 5½ horas paga 3½ horas = $175. Usa el tiempo libre y la tarifa que aparecen en tu rate confirmation.'],
      ['¿Cuánto tiempo libre suelen dar los shippers?', 'Lo más común son dos horas en cada recogida y cada entrega, pero lo decide el rate con: algunos dan una, otros tres.'],
      ['¿Cómo cobro el detention?', 'Avísale al bróker en cuanto se esté acabando el tiempo libre, consigue las horas de entrada y salida firmadas en el BOL (o tómalas del ELD) y agrega el detention a tu factura con esa prueba.'],
    ],
    upsell: 'En HaulPanel el detention, el layover, el TONU y el lumper quedan registrados en la carga y pasan a la factura automáticamente, con el BOL firmado adjunto como prueba.',
    partners: ['motive', 'otr'],
  },

  '/freight-invoice-template': {
    kind: 'tool', name: 'Plantilla de factura de flete',
    title: 'Plantilla gratis de factura de flete para transporte — llénala y descarga el PDF',
    description: 'Plantilla gratis de factura de transporte para transportistas y despachadores: completa el bróker, el número de carga, la ruta, el linehaul y los cargos adicionales, y descarga una factura en PDF limpia. Sin registro.',
    h1: 'Plantilla de factura de flete',
    lead: 'Completa los datos de la carga y descarga una factura en PDF limpia para el bróker: linehaul, detention, lumper y otros cargos, condiciones de pago y a quién pagar. La factura sale en inglés, lista para enviar.',
    body: `<div class="tool doc-tool">
<form class="tool-form" onsubmit="return false">
${group('Tu empresa', field('co', 'Nombre de la empresa', 'Your Trucking LLC') + field('mc', 'Número MC', 'MC-123456') + area('coaddr', 'Dirección', '100 Main St\nDallas, TX 75201') + field('cophone', 'Teléfono', '(214) 555-0100') + field('coemail', 'Correo electrónico', 'billing@yourtrucking.com'))}
${group('Facturar a', field('bill', 'Bróker / cliente', 'ABC Logistics') + area('billaddr', 'Dirección o correo de facturación', 'ap@abclogistics.com'))}
${group('Factura', field('num', 'N.º de factura', '1001') + field('date', 'Fecha de la factura', '', 'date') + field('terms', 'Condiciones de pago', 'Net 30') + field('load', 'N.º de carga / PRO', 'ABC-778812'))}
${group('La carga', field('from', 'Recogida (ciudad, estado)', 'Dallas, TX') + field('pdate', 'Fecha de recogida', '', 'date') + field('to', 'Entrega (ciudad, estado)', 'Atlanta, GA') + field('ddate', 'Fecha de entrega', '', 'date'))}
${group('Cargos', field('line', 'Linehaul, $', '2400', 'number') + field('fsc', 'Recargo por combustible, $', '0', 'number') + field('det', 'Detention, $', '0', 'number') + field('lump', 'Lumper (reembolso), $', '0', 'number') + field('oth', 'Otro, $', '0', 'number') + field('othname', 'Otro: concepto (en inglés)', ''))}
${group('Pago', area('remit', 'Pagar a (banco, empresa de factoring o dirección para cheques)', 'Pay by ACH to Your Trucking LLC.\nQuestions: billing@yourtrucking.com') + area('notes', 'Notas', 'Signed BOL/POD and rate confirmation attached.'))}
</form>
<div class="tool-out">${docTools}<article class="doc" id="doc"></article></div>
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
      ['¿Qué debe incluir una factura de transporte?', 'El nombre de tu empresa, número MC y datos de contacto; el nombre del bróker y su dirección o correo de facturación; número y fecha de la factura; el número de carga del bróker; ciudades y fechas de recogida y entrega; el linehaul y cada cargo adicional (detention, lumper, TONU, layover) en líneas separadas; el total; las condiciones de pago; y a dónde pagar. Adjunta el rate confirmation y el BOL/POD firmado.'],
      ['¿Qué documentos van con una factura de flete?', 'La mayoría de los brókers solo paga con el rate confirmation y el conocimiento de embarque (BOL) firmado o la prueba de entrega (POD). Agrega los recibos de lumper y de báscula para esos cargos.'],
      ['¿Cuándo pagan los brókers una factura de flete?', 'Lo habitual es a 30 días (Net 30), a veces de 15 a 45. El quick pay (pago rápido) o el factoring te pagan en uno o dos días a cambio de una comisión.'],
      ['¿Y si uso una empresa de factoring?', 'Pon a la empresa de factoring en “Pagar a” exactamente como lo indica tu notice of assignment (aviso de cesión), o envía la factura al factor y deja que él le cobre al bróker.'],
    ],
    upsell: 'HaulPanel genera la factura a partir de la propia carga y se la envía al bróker por correo con un clic, con el rate con, el BOL y el POD en un solo PDF, o manda el paquete a tu empresa de factoring.',
    partners: ['otr', 'ecapital', 'quickbooks'],
  },

  '/rate-confirmation-template': {
    kind: 'tool', name: 'Plantilla de rate confirmation',
    title: 'Plantilla gratis de rate confirmation (confirmación de tarifa) para brókers de carga — PDF',
    description: 'Plantilla gratis de rate confirmation para brókers de carga y despachadores: datos del bróker y del transportista, recogida y entrega, equipo, tarifa y cargos adicionales, condiciones y firmas. Llénala y descarga un PDF.',
    h1: 'Plantilla de rate confirmation',
    lead: 'Completa los datos de la carga y obtén un rate confirmation limpio para enviar al transportista: quién, qué, dónde, cuándo y cuánto, más las condiciones que firman ambas partes. El documento sale en inglés.',
    body: `<div class="tool doc-tool">
<form class="tool-form" onsubmit="return false">
${group('Bróker', field('bro', 'Correduría (brokerage)', 'Your Brokerage LLC') + field('bmc', 'MC del bróker', 'MC-654321') + field('bcontact', 'Contacto, teléfono, correo', 'Jane Doe · (312) 555-0100 · ops@yourbrokerage.com') + field('load', 'N.º de carga', 'YB-10452'))}
${group('Transportista', field('car', 'Transportista', 'Fast Lane Trucking LLC') + field('cmc', 'MC / USDOT del transportista', 'MC-123456 / 3456789') + field('driver', 'Chofer, teléfono, n.º de camión', 'Mike · (555) 010-2000 · #101') + field('equip', 'Equipo', "53' Dry Van"))}
${group('Recogida', area('pu', 'Shipper y dirección', 'Acme Foods\n1200 Industrial Rd, Dallas, TX 75212') + field('pudt', 'Fecha y hora', '', 'datetime-local') + field('puref', 'N.º de recogida (PU #)', ''))}
${group('Entrega', area('del', 'Receiver y dirección', 'Southeast DC\n55 Logistics Pkwy, Atlanta, GA 30336') + field('deldt', 'Fecha y hora', '', 'datetime-local') + field('delref', 'N.º de entrega / PO', ''))}
${group('Mercancía', field('com', 'Tipo de mercancía', 'Packaged food') + field('wt', 'Peso, lbs', '42000') + field('pcs', 'Piezas / pallets', '24 pallets') + field('temp', 'Temperatura (reefer)', ''))}
${group('Pago', field('rate', 'Linehaul, $', '2100', 'number') + field('acc', 'Cargos adicionales acordados, $', '0', 'number') + field('accn', 'Cargos adicionales: concepto', '') + field('pay', 'Condiciones de pago', 'Net 30 from receipt of invoice and signed POD; quick pay 2%'))}
${group('Condiciones', area('terms', 'Términos y condiciones (en inglés)', 'Carrier must not re-broker, co-broker, or assign this load. Detention $50/h after 2 hours free with notice to broker. Tracking updates required. Signed BOL/POD required for payment.'))}
</form>
<div class="tool-out">${docTools}<article class="doc" id="doc"></article></div>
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
      ['¿Qué es un rate confirmation en el transporte de carga?', 'El rate confirmation (rate con) es el acuerdo entre un bróker y un transportista para una carga: la recogida y la entrega, fechas y horas, el equipo, la tarifa y los cargos adicionales, y las condiciones. Ambas partes lo firman antes de despachar el camión, y el transportista lo necesita para cobrar.'],
      ['¿Qué debe incluir un rate confirmation?', 'Los nombres del bróker y del transportista con sus números MC, el número de carga, las direcciones del shipper y del receiver, fechas y horas de recogida y entrega, tipo de mercancía, peso y equipo, la tarifa y los cargos adicionales acordados, las condiciones de pago y las condiciones que aceptan ambas partes (prohibido re-brokerear, detention, rastreo, documentos para el pago).'],
      ['¿Quién envía el rate confirmation?', 'El bróker se lo envía al transportista (o a su despachador). El transportista lo firma y lo devuelve antes de la recogida.'],
    ],
    upsell: 'En el modo bróker de HaulPanel el rate confirmation se genera a partir de la carga y se envía al transportista por correo con un clic; para los despachadores, la IA convierte los rate cons que llegan en cargas.',
    partners: ['truckstop', 'dat'],
  },

  '/dispatch-agreement-template': {
    kind: 'tool', name: 'Contrato despachador–transportista',
    title: 'Plantilla de contrato entre despachador y transportista — gratis, llénala e imprímela',
    description: 'Plantilla gratis de contrato de servicio de despacho de camiones entre un despachador y un transportista: servicios, comisión de despacho, pago, autoridad, sin despacho forzado, terminación. Llénala y descarga un PDF.',
    h1: 'Plantilla de contrato despachador–transportista',
    lead: 'El contrato que un servicio de despacho firma con cada transportista para el que trabaja: qué haces, tu comisión, cuándo te pagan y quién responde por qué. El contrato sale en inglés.',
    body: `<div class="tool doc-tool">
<form class="tool-form" onsubmit="return false">
${group('Despachador', field('dis', 'Empresa de despacho', 'Your Dispatch LLC') + field('disaddr', 'Dirección', '100 Main St, Dallas, TX 75201') + field('disname', 'Nombre y cargo de quien firma', 'Alex Carter, Owner'))}
${group('Transportista', field('car', 'Transportista', 'Fast Lane Trucking LLC') + field('cmc', 'MC / USDOT', 'MC-123456 / USDOT 3456789') + field('caraddr', 'Dirección', '200 Oak St, Houston, TX 77002') + field('carname', 'Nombre y cargo de quien firma', 'Mike Brown, Owner'))}
${group('Condiciones', field('fee', 'Comisión de despacho, % del bruto', '8', 'number') + field('flat', 'O tarifa fija por semana, $ (0 = usar %)', '0', 'number') + field('payday', 'Cuándo se paga la comisión (en inglés)', 'weekly, every Friday, for loads delivered the week before') + field('notice', 'Aviso para terminar el contrato, días', '7', 'number') + field('start', 'Fecha de inicio', '', 'date') + field('law', 'Estado cuya ley rige', 'Texas'))}
</form>
<div class="tool-out">${docTools}<article class="doc" id="doc"></article></div>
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
      ['¿Los despachadores de camiones necesitan un contrato con los transportistas?', 'Sí: lo normal es tener un contrato de despacho por escrito con cada transportista. Define la comisión, qué puede firmar el despachador y que las cargas se mueven bajo la autoridad propia del transportista. Los brókers a menudo lo piden antes de tratar con un despachador.'],
      ['¿Cuánto cobran los despachadores de camiones?', 'La mayoría cobra del 5 al 10% del pago bruto de la carga; algunos cobran una tarifa fija semanal por camión. El contrato debe decir cuál y cuándo se paga.'],
      ['¿Esta plantilla es asesoría legal?', 'No. Es un punto de partida sencillo. Las reglas cambian según el estado y según cómo trabajas (por ejemplo, si alguna vez recibes pagos de shippers), así que haz que un abogado de transporte revise tu contrato final.'],
    ],
    upsell: 'HaulPanel guarda la comisión de despacho de cada transportista (porcentaje o semanal) y genera estados de cuenta semanales para los transportistas con la comisión calculada en cada carga entregada.',
    partners: ['zenbusiness', 'northwest', 'nextins'],
  },

  '/carrier-packet-template': {
    kind: 'tool', name: 'Plantilla de carrier packet',
    title: 'Plantilla de carrier packet — formulario de alta de transportista para brókers y despachadores',
    description: 'Carrier packet / formulario de alta de transportista gratis: empresa, MC y USDOT, contactos, seguro, factoring y datos de pago, equipo y rutas, más los documentos que debes adjuntar. Llénalo y descarga un PDF.',
    h1: 'Plantilla de carrier packet',
    lead: 'El formulario de alta de transportista que piden los brókers antes de la primera carga: llénalo una vez, guarda el PDF (sale en inglés) y envíalo con tu autoridad, certificado de seguro y W-9.',
    body: `<div class="tool doc-tool">
<form class="tool-form" onsubmit="return false">
${group('Empresa', field('car', 'Razón social', 'Fast Lane Trucking LLC') + field('dba', 'DBA (nombre comercial, si aplica)', '') + field('mc', 'N.º MC', '123456') + field('dot', 'N.º USDOT', '3456789') + field('ein', 'EIN (de tu W-9)', '') + area('addr', 'Dirección física', '200 Oak St, Houston, TX 77002'))}
${group('Contactos', field('owner', 'Dueño / contacto', 'Mike Brown') + field('phone', 'Teléfono', '(713) 555-0100') + field('email', 'Correo electrónico', 'dispatch@fastlane.com') + field('disp', 'Despachador (si aplica)', 'Your Dispatch LLC · (214) 555-0100'))}
${group('Seguro', field('ins', 'Aseguradora / agente', '') + field('auto', 'Límite de responsabilidad civil (auto liability)', '$1,000,000') + field('cargo', 'Límite de carga (cargo)', '$100,000') + field('exp', 'Vencimiento de la póliza', '', 'date'))}
${group('Pago', field('fact', 'Empresa de factoring (si aplica)', '') + area('pay', 'Pagar a (banco / remit del factoring / quick pay)', 'ACH — bank details on request by phone'))}
${group('Equipo y rutas', field('trucks', 'Camiones', '3') + field('equip', 'Equipo', "53' Dry Van, Reefer") + area('lanes', 'Rutas / estados preferidos', 'TX ↔ GA, TN, FL'))}
</form>
<div class="tool-out">${docTools}<article class="doc" id="doc"></article></div>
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
      ['¿Qué incluye un carrier packet?', 'Un formulario de alta del transportista (empresa, MC y USDOT, contactos, datos de pago), la carta de autoridad operativa MC, un certificado de seguro con el bróker como titular del certificado (certificate holder), un W-9, el notice of assignment del factoring si usas factoring, y el contrato bróker–transportista firmado.'],
      ['¿Por qué los brókers piden un carrier packet?', 'Para verificar que el transportista es real y está autorizado, que tiene el seguro vigente, y para saber a dónde enviar el pago; además protege a ambas partes del fraude y del double brokering.'],
      ['¿Cómo verifican los brókers a un transportista?', 'Buscan el MC y el USDOT en los registros de la FMCSA (estado y antigüedad de la autoridad, seguro registrado, seguridad), comparan el teléfono y el correo con los de la FMCSA y a menudo usan un servicio de monitoreo. La búsqueda de MC gratis de HaulPanel hace esas verificaciones.'],
    ],
    upsell: 'HaulPanel guarda el MC, el seguro y los datos de factoring de cada transportista, los verifica en la FMCSA cuando los agregas y te avisa si cambia su autoridad o su seguro.',
    partners: ['nextins', 'otr'],
  },

  '/how-to-become-a-truck-dispatcher': {
    kind: 'guide', name: 'Cómo ser despachador de camiones',
    title: 'Cómo ser despachador de camiones (truck dispatcher) en 2026 — guía paso a paso',
    description: 'Cómo empezar como despachador de camiones independiente: en qué consiste el trabajo, si necesitas autoridad de bróker, cómo armar el negocio, el contrato con el transportista, cómo conseguir tus primeros transportistas, cuánto cobrar y las herramientas que necesitas.',
    h1: 'Cómo ser despachador de camiones',
    lead: 'Una guía sencilla, paso a paso, para iniciar un servicio independiente de despacho de camiones: desde en qué consiste realmente el trabajo hasta firmar con tus primeros transportistas.',
    body: `<article class="guide">
<h2>Qué hace un despachador de camiones</h2>
<p>Un despachador independiente trabaja para transportistas —normalmente propietarios-operadores y flotas pequeñas— como su agente. Buscas cargas en tableros de cargas y con brókers, negocias la tarifa, te encargas del rate confirmation y del carrier packet, mantienes al bróker informado mientras el camión está en ruta y te aseguras de que los papeles (BOL, POD, factura) hagan que el transportista cobre. Recibes una comisión, casi siempre un porcentaje del bruto de cada carga.</p>
<h2>¿Necesitas licencia o autoridad de bróker?</h2>
<p>No existe una licencia federal para despachadores. Pero la línea entre despachar y hacer de bróker importa. En 2023 la FMCSA publicó una guía sobre quién es bróker: un despachador que trabaja solo como agente del transportista bajo un contrato por escrito, y al que le paga el transportista, por lo general no es bróker. Si organizas transporte para shippers, recibes pagos de shippers o brókers por conseguir cargas, o controlas las decisiones del transportista, podrías necesitar autoridad de bróker (un MC con una fianza BMC-84 o BMC-85 de $75,000). Si tienes dudas, consulta a un abogado de transporte antes de empezar.</p>
<h2>Paso a paso</h2>
<ol class="guide-steps">
<li><b>Aprende lo básico.</b> Tipos de equipo (dry van, reefer, plataforma o flatbed, power only), cómo funcionan los tableros de cargas, la tarifa por milla y las millas vacías, las horas de servicio, qué son el rate con, el BOL y el POD, y cómo pagan los brókers (Net 30, quick pay, factoring). La <a href="/rate-per-mile-calculator">calculadora de tarifa por milla</a> es un buen lugar para practicar.</li>
<li><b>Arma el negocio.</b> Forma una LLC en tu estado, obtén un EIN del IRS (gratis, en línea), abre una cuenta bancaria de empresa y considera un seguro de responsabilidad general o de errores y omisiones.</li>
<li><b>Prepara tus documentos.</b> Un <a href="/dispatch-agreement-template">contrato despachador–transportista</a> para cada transportista, una autorización limitada para firmar rate cons en su nombre y una forma sencilla de enviar facturas: prueba la <a href="/freight-invoice-template">plantilla de factura de flete</a>.</li>
<li><b>Elige tu nicho.</b> Empieza con un tipo de equipo y unas pocas regiones que llegues a conocer bien: tarifas, temporadas y los brókers que mueven esas rutas.</li>
<li><b>Consigue tus primeros transportistas.</b> Las autoridades nuevas son las más fáciles de contactar: los transportistas que acaban de obtener su MC necesitan cargas y casi nunca tienen despachador todavía. <a href="/new-mc-leads">Nuevos leads MC</a> publica más de 150 cada día con teléfono y correo. Los grupos de transporte en Facebook y Telegram y las recomendaciones también funcionan.</li>
<li><b>Define tu comisión.</b> La mayoría de los despachadores cobra del 5 al 10% del bruto por carga; algunos cobran una tarifa fija semanal por camión. Escríbelo en el contrato, junto con cuándo se paga.</li>
<li><b>Consigue las herramientas.</b> Una cuenta en un tablero de cargas (DAT, Truckstop, 123Loadboard; muchos despachadores trabajan en la cuenta del transportista), una línea telefónica, correo, una <a href="/mc-number-lookup">herramienta para verificar brókers</a> y un TMS para llevar las cargas, las facturas y tus comisiones.</li>
<li><b>Reserva, da seguimiento, factura y repite.</b> Verifica a cada bróker antes de reservar, confirma que el rate con coincide con lo acordado, mantén informado al bróker, recoge el POD firmado y factura el mismo día.</li>
</ol>
<h2>¿Cuánto gana un despachador de camiones?</h2>
<p>Un despachador gana su comisión sobre lo que facturan sus transportistas. Al 8% sobre un camión que factura $8,000 a la semana, son $640 a la semana por camión: tus ingresos crecen con la cantidad de camiones que mantienes ocupados y contentos.</p>
</article>`,
    faq: [
      ['¿Necesito licencia para ser despachador de camiones?', 'No existe una licencia federal de despachador. Si actúas solo como agente del transportista bajo un contrato por escrito y te paga el transportista, por lo general no necesitas autoridad de bróker; si organizas fletes para shippers o ellos te pagan, podrías necesitarla. Revisa la guía de la FMCSA sobre brókers o consulta a un abogado de transporte.'],
      ['¿Cómo consiguen transportistas los despachadores?', 'La mayoría empieza con autoridades nuevas —transportistas que acaban de obtener su número MC—, además de recomendaciones y grupos de transporte en Facebook y Telegram. Cada día se publican nuevos leads MC con teléfono y correo.'],
      ['¿Qué porcentaje cobran los despachadores de camiones?', 'Normalmente del 5 al 10% del pago bruto de cada carga. Algunos cobran una tarifa fija semanal por camión.'],
      ['¿Puedo despachar camiones desde casa?', 'Sí. La mayoría de los despachadores independientes trabaja a distancia con una computadora, un teléfono, acceso a tableros de cargas y un TMS.'],
    ],
    upsell: 'HaulPanel es un TMS gratis hecho para servicios de despacho: cada carga de la reserva al pago, la comisión de cada transportista, estados de cuenta semanales para transportistas y un asistente de IA que convierte los rate cons en cargas.',
    partners: ['zenbusiness', 'northwest', '123lb', 'bobtail', 'quickbooks'],
  },

  '/how-to-check-a-freight-broker': {
    kind: 'guide', name: 'Cómo verificar a un bróker de carga',
    title: 'Cómo verificar a un bróker de carga antes de reservar una carga — 7 verificaciones',
    description: 'Cómo pueden los transportistas y despachadores verificar a un bróker de carga antes de reservar: autoridad de bróker activa, la fianza de $75,000, antigüedad de la autoridad, datos de contacto que coinciden, crédito y días de pago, y las señales de fraude a vigilar.',
    h1: 'Cómo verificar a un bróker de carga antes de reservar',
    lead: 'El double brokering y los brókers falsos dejan a los transportistas con cargas que nunca cobran. Estas siete verificaciones toman dos minutos y detectan la mayoría de los casos.',
    body: `<article class="guide">
<ol class="guide-steps">
<li><b>Autoridad de bróker activa.</b> Busca el número MC del bróker: la autoridad de bróker debe estar activa (no pendiente, revocada ni inactiva). Usa la <a href="/mc-number-lookup">búsqueda de MC gratis de HaulPanel</a> o los registros de la propia FMCSA.</li>
<li><b>La fianza o el fideicomiso de $75,000 está registrado.</b> Todo bróker debe mantener una fianza BMC-84 o un fondo fiduciario BMC-85 de $75,000. Si está cancelado o en proceso de cancelación, no transportes para él.</li>
<li><b>Cuánto tiempo lleva con autoridad.</b> Una autoridad recién emitida no es mala por sí sola, pero junto con otras señales de alerta es motivo para ir con calma.</li>
<li><b>Los datos de contacto coinciden con la FMCSA.</b> Llama al teléfono registrado en la FMCSA —no al del correo— y confirma la persona y la carga. Verifica que el dominio del correo pertenezca a la empresa. Los estafadores copian el nombre y el MC de brókers reales con correos casi idénticos.</li>
<li><b>Otras empresas con el mismo teléfono o correo.</b> Un mismo teléfono o correo compartido por muchos números MC es una señal clásica de fraude. La búsqueda de HaulPanel muestra esas coincidencias.</li>
<li><b>Crédito y días de pago.</b> Los puntajes de crédito y los días de pago de los tableros de cargas (DAT, Truckstop) y la verificación de crédito de tu empresa de factoring te dicen si realmente pagan y qué tan rápido.</li>
<li><b>El rate con coincide con el trato.</b> El mismo nombre de bróker y MC que verificaste, la tarifa y los cargos adicionales acordados, direcciones reales. Un rate con de una empresa distinta a la que te contactó es señal de alto.</li>
</ol>
<h2>Señales de alerta de double brokering</h2>
<ul>
<li>El bróker te pide enviar los BOL a otro correo o usar el nombre de otra empresa en la recogida.</li>
<li>Tarifas muy por encima del mercado en una ruta fácil, y presión para decidir ya mismo.</li>
<li>Correos gratuitos (gmail, outlook) o dominios con una letra de diferencia respecto a un bróker conocido.</li>
<li>No se le puede localizar en el teléfono registrado en la FMCSA.</li>
</ul>
</article>`,
    faq: [
      ['¿Cómo verifico el número MC de un bróker de carga?', 'Busca el número MC en los registros de la FMCSA (o en la búsqueda de MC gratis de HaulPanel): confirma que la autoridad de bróker esté activa, que la fianza de $75,000 esté registrada y que el nombre y la dirección coincidan con lo que te dijo el bróker.'],
      ['¿Qué es una fianza BMC-84?', 'Una fianza (surety bond) de $75,000 que todo bróker de carga debe tener registrada ante la FMCSA (la BMC-85 es la versión de fondo fiduciario). Existe para que transportistas y shippers puedan reclamar si un bróker no paga.'],
      ['¿Cómo sé si una carga es double brokering?', 'Fíjate en un rate con de una empresa distinta a la que te reservó la carga, instrucciones de usar otro nombre en la recogida, correos casi idénticos y datos de contacto que no coinciden con la FMCSA. Llama al bróker al teléfono que tiene registrado la FMCSA.'],
    ],
    upsell: 'HaulPanel verifica en la FMCSA a cada bróker y transportista de tu tablero —autoridad, fianza y seguro, antigüedad de la autoridad y teléfono o correo compartidos— y te avisa cuando algo cambia.',
    partners: ['truckstop', '123lb', 'otr'],
  },

  '/factoring-vs-quick-pay': {
    kind: 'guide', name: 'Factoring vs. quick pay',
    title: 'Factoring de fletes vs. quick pay — ¿qué conviene más a los transportistas?',
    description: 'Factoring de fletes vs. quick pay del bróker comparados: cómo funciona cada uno, comisiones típicas, contratos, recurso, verificaciones de crédito, adelantos para combustible, y cuándo conviene cada uno a propietarios-operadores y flotas pequeñas.',
    h1: 'Factoring de fletes vs. quick pay',
    lead: 'Los dos te pagan en días en lugar de 30 o más. Funcionan distinto, cuestan distinto y les convienen a transportistas distintos.',
    body: `<article class="guide">
<h2>Cómo funcionan</h2>
<p>El <b>quick pay</b> (pago rápido) lo ofrece el bróker: pides que te paguen antes una carga y el bróker paga en uno o pocos días, menos una comisión, a menudo del 1 al 5% de la carga. Es por carga y sin contrato.</p>
<p>El <b>factoring</b> lo hace una empresa aparte que compra tus facturas. Le envías la factura y los documentos; te adelanta la mayor parte del monto (a menudo del 90 al 97%) en un día, le cobra al bróker y se queda con una comisión. Los brókers reciben un notice of assignment (aviso de cesión) que les indica pagarle al factor.</p>
<table class="cmp"><thead><tr><th></th><th>Quick pay</th><th>Factoring</th></tr></thead><tbody>
<tr><th>Quién te paga</th><td>El bróker, por adelantado</td><td>La empresa de factoring, que luego cobra</td></tr>
<tr><th>Costo típico</th><td>Alrededor del 1–5% por carga</td><td>Alrededor del 1–5% por factura, a veces más otros cargos</td></tr>
<tr><th>Contrato</th><td>Ninguno, carga por carga</td><td>Normalmente hay contrato; revisa el plazo, los mínimos y cómo salir</td></tr>
<tr><th>Funciona con</th><td>Solo los brókers que lo ofrecen</td><td>Casi cualquier bróker</td></tr>
<tr><th>Verificación de crédito de brókers</th><td>No</td><td>Sí: el factor verifica a los brókers antes de que reserves</td></tr>
<tr><th>Si el bróker no paga</th><td>No cobraste antes, pero sigues facturando normalmente</td><td>Con recurso: tú lo devuelves. Sin recurso: el factor asume el riesgo (en caso de insolvencia; lee las condiciones)</td></tr>
<tr><th>Extras</th><td>—</td><td>Adelantos para combustible, descuentos en tarjetas de combustible, cobranza</td></tr>
</tbody></table>
<h2>Cuál te conviene</h2>
<ul>
<li>El <b>quick pay</b> conviene a transportistas con suficiente efectivo para esperar el pago de la mayoría de las cargas, que solo quieren cobrar antes algunas, y que trabajan sobre todo con unos pocos brókers que lo ofrecen.</li>
<li>El <b>factoring</b> conviene a autoridades nuevas y flotas pequeñas que necesitan efectivo cada semana para combustible y nómina, trabajan con muchos brókers y valoran las verificaciones de crédito y la cobranza.</li>
</ul>
<h2>Antes de firmar con un factor</h2>
<p>Lee el plazo del contrato y los pasos para cancelarlo, los mínimos mensuales, los cargos extra (ACH, transferencia bancaria, procesamiento de facturas, facturas no compradas), si es con recurso o sin recurso y qué cubre realmente el sin recurso, y qué tan rápido pagan. Mantén tus facturas en orden —rate con, BOL/POD firmado y recibos— y el factoring irá más rápido.</p>
</article>`,
    faq: [
      ['¿Es mejor el factoring que el quick pay?', 'Ninguno es siempre mejor. El quick pay es más simple y sin contrato, pero solo funciona con los brókers que lo ofrecen. El factoring funciona con casi todos los brókers y suma verificaciones de crédito y adelantos para combustible, pero normalmente viene con contrato.'],
      ['¿Cuánto cuesta el factoring de fletes?', 'A menudo alrededor del 1–5% de cada factura, según el volumen, si es con recurso o sin recurso, y el crédito de los brókers. Pregunta por cada cargo extra antes de firmar.'],
      ['¿Qué es un notice of assignment?', 'Una carta de tu empresa de factoring a cada bróker en la que les indica que, por tus facturas, le paguen al factor en lugar de a ti.'],
      ['¿Puedo usar quick pay si uso factoring?', 'Normalmente no en las cargas que factorizas: esas facturas le pertenecen al factor. Algunos contratos te dejan elegir qué cargas factorizar; lee el tuyo.'],
    ],
    upsell: 'HaulPanel envía el paquete de la factura directamente a tu empresa de factoring —factura, rate con, BOL y POD en un solo PDF— o la factura al bróker para quick pay.',
    partners: ['otr', 'ecapital', 'bobtail'],
  },
};

/** The free pages' own words (free.ts render: hub, services, "Services that help"…): English → translation. */
export const UI_ES: Dict['es'] = {
  // A tool or guide page
  'Overview': 'Reseña',
  'Visit': 'Visitar',
  'Services that help': 'Servicios que ayudan',
  'Some links are referral links: HaulPanel may earn a fee if you sign up, at no cost to you. We only list services that are useful to truckers.':
    'Algunos enlaces son de referido: HaulPanel puede recibir una comisión si te registras, sin costo para ti. Solo incluimos servicios útiles para transportistas.',
  'All trucking services →': 'Todos los servicios para transportistas →',
  'Do this automatically': 'Hazlo automáticamente',
  'More free tools': 'Más herramientas gratis',

  // /trucking-services
  'Trucking Services for Carriers & Dispatchers — Factoring, Load Boards, ELD, Fuel Cards':
    'Servicios para transportistas y despachadores — factoring, tableros de cargas, ELD, tarjetas de combustible',
  'Services for owner-operators, small fleets and dispatchers: freight factoring, load boards, ELD, fuel cards, insurance, LLC formation and bookkeeping — honest overviews from each company’s own site.':
    'Servicios para propietarios-operadores, flotas pequeñas y despachadores: factoring de fletes, tableros de cargas, ELD, tarjetas de combustible, seguros, formación de LLC y contabilidad, con reseñas honestas basadas en el sitio de cada empresa.',
  '{services} services · {categories} categories': '{services} servicios · {categories} categorías',
  'Updated {date}': 'Actualizado: {date}',
  'Trucking services, checked for you': 'Servicios para transportistas, revisados para ti',
  'Factoring, load boards, ELDs, fuel cards, insurance and the paperwork to start a trucking or dispatch business — each with an honest overview built from the company’s own site.':
    'Factoring, tableros de cargas, ELD, tarjetas de combustible, seguros y los trámites para iniciar una empresa de transporte o de despacho, cada uno con una reseña honesta basada en el sitio de la propia empresa.',
  'Prices and terms from official sites': 'Precios y condiciones de los sitios oficiales',
  'What each one is not for': 'Para qué no sirve cada uno',
  'No paid rankings': 'Sin rankings pagados',
  'Compare': 'Comparar',
  'Compare before you choose': 'Compara antes de elegir',
  'Side-by-side tables from each company’s own pricing and terms.': 'Tablas lado a lado con los precios y condiciones de cada empresa.',
  'Open': 'Abrir',
  'Run it all from one board': 'Maneja todo desde un solo tablero',
  'HaulPanel sends invoices to your factoring company, connects your ELD and keeps every load, carrier and payment in one place — free during beta.':
    'HaulPanel envía las facturas a tu empresa de factoring, conecta tu ELD y reúne cada carga, transportista y pago en un solo lugar, gratis durante la beta.',
  'Also free:': 'También gratis:',
  'calculators, templates and guides': 'calculadoras, plantillas y guías',

  // /free-trucking-tools
  'Free Trucking Tools — Calculators, Templates & Guides for Dispatchers':
    'Herramientas gratis para transporte de carga — calculadoras, plantillas y guías para despachadores',
  'Free tools for truck dispatchers, carriers and brokers: rate per mile, fuel cost and detention calculators, invoice, rate confirmation, dispatch agreement and carrier packet templates, and practical guides.':
    'Herramientas gratis para despachadores de camiones, transportistas y brókers: calculadoras de tarifa por milla, costo de combustible y detention; plantillas de factura, rate confirmation, contrato de despacho y carrier packet; y guías prácticas.',
  'Calculators, document templates and guides for truck dispatchers, owner-operators and freight brokers. Free, no sign-up — everything you type stays in your browser.':
    'Calculadoras, plantillas de documentos y guías para despachadores de camiones, propietarios-operadores y brókers de carga. Gratis y sin registro: todo lo que escribes se queda en tu navegador.',
  'Calculators and templates': 'Calculadoras y plantillas',
  'Check any carrier or broker by MC, USDOT, phone or email: authority, insurance, fraud signs.':
    'Verifica cualquier transportista o bróker por MC, USDOT, teléfono o correo: autoridad, seguro, señales de fraude.',
  'Carriers and brokers that just got their authority, with phone and email, every day.':
    'Transportistas y brókers que acaban de obtener su autoridad, con teléfono y correo, todos los días.',
  'Trucking company directory': 'Directorio de empresas de transporte',
  'Every active carrier and broker by state and city.': 'Todos los transportistas y brókers activos por estado y ciudad.',
  'Guides': 'Guías',
  'Trucking services we recommend': 'Servicios para transportistas que recomendamos',
  'Factoring, load boards, ELD, fuel cards, insurance and LLC setup in one list.':
    'Factoring, tableros de cargas, ELD, tarjetas de combustible, seguros y formación de LLC en una sola lista.',
  'All of this in one TMS': 'Todo esto en un solo TMS',
  'HaulPanel: loads, rate cons read by AI, invoices with documents, carrier statements and FMCSA checks — free during beta.':
    'HaulPanel: cargas, rate cons leídos por IA, facturas con documentos, estados de cuenta para transportistas y verificaciones en la FMCSA, gratis durante la beta.',
};
