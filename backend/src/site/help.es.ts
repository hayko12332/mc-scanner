import type { Dict } from './i18n.js';
import type { Article } from './help.js';

// Help articles in Latin-American Spanish: the same keys and shape as HELP in help.ts.
// null = not translated yet (the English article is shown).

export const HELP_ES: Record<string, Article> | null = {
  'broker-credit-checks': {
    title: 'Verifica el crédito de un bróker con la empresa de factoring del transportista',
    summary: 'Conecta un transportista a OTR Solutions, Denim o HaulPay una sola vez — desde ahí, el bróker de cada carga se verifica solo.',
    where: 'Transportistas → Documentos (en la fila del transportista) → Verificación de crédito de brókers',
    intro: 'Antes de reservar una carga, la empresa de factoring del transportista tiene que aprobar al bróker, o no le comprará la factura. HaulPanel puede consultarle a la empresa de factoring por ti y mostrar la respuesta en la carga: aprobado, llamar a la oficina o rechazado — con el límite de crédito cuando el factor lo indica.',
    need: [
      'La empresa de factoring del transportista, anotada en el transportista (Transportistas → columna Factoring).',
      'OTR Solutions: el usuario y la contraseña del portal de OTR del transportista.',
      'Denim: una clave de API que el transportista crea en Denim (Settings → API Access → Generate API Key). Si esa pestaña no aparece, el soporte de Denim la activa.',
      'HaulPay: un token de API. El transportista le pide una vez a HaulPay que active el acceso de integración y luego crea el token en app.haulpay.io.',
    ],
    steps: [
      { title: 'Abre los documentos del transportista', text: 'Ve a Transportistas y haz clic en la etiqueta Documentos en la fila del transportista.' },
      { title: 'Conecta la empresa de factoring', text: 'En Verificación de crédito de brókers haz clic en Conectar, elige OTR Solutions, Denim o HaulPay y pega la clave (o el usuario de OTR). Haz clic en Conectar.' },
      { title: 'HaulPanel la prueba', text: 'HaulPanel le consulta a la empresa de factoring por un bróker muy conocido. Una clave incorrecta no se guarda — ves el error de inmediato.' },
      { title: 'Abre cualquier carga de este transportista', text: 'Asegúrate de que la carga tenga el MC del bróker. La respuesta aparece arriba en la carga en unos segundos y se guarda para todo el equipo. Se vuelve a consultar después de 24 horas.' },
    ],
    more: [
      ['Empresas de factoring sin conexión', 'RTS Financial, Triumph, Apex, TAFS, eCapital y la mayoría de las demás no permiten que otro software consulte por brókers. Para ellas, HaulPanel muestra un recordatorio en la carga: verifica al bróker en la app de tu factoring y luego haz clic en Aprobado o Rechazado (con el límite, si te lo dieron). Todos en tu tablero ven esa respuesta en cada carga con ese bróker.'],
      ['¿La clave está segura?', 'La clave o el usuario se guarda cifrado y solo se usa para consultar por brókers. Nunca se vuelve a mostrar, ni siquiera a ti. Al desconectar, se elimina.'],
      ['OTR Solutions', 'OTR también necesita una clave emitida para HaulPanel. Hasta que OTR la emita, la conexión con OTR queda guardada pero las verificaciones todavía no se hacen; mientras tanto, la carga muestra los botones manuales Aprobado / Rechazado.'],
    ],
    faq: [
      ['¿Quién ingresa la clave: el transportista o el despachador?', 'El despachador, una vez por transportista. La clave pertenece a la cuenta de factoring del transportista, así que el transportista la crea (o da el usuario de OTR) y se la envía al despachador.'],
      ['La carga dice “Agrega el MC del bróker”.', 'Las empresas de factoring buscan a los brókers por su MC. Escríbelo en el campo MC del bróker de la carga.'],
    ],
  },

  factoring: {
    title: 'Envía facturas a factoring — con un clic o automáticamente',
    summary: 'Un solo PDF con la factura, la rate con, el BOL y el POD se va al factor. Activa el envío automático y sale en cuanto se agrega el POD firmado.',
    where: 'Carga → Factura → Enviar a factoring; Transportistas → Documentos → envío automático',
    intro: 'Las empresas de factoring quieren la factura, la rate confirmation (confirmación de tarifa) y el BOL / POD firmado, todo junto. HaulPanel los pone en un solo PDF a nombre del factor (“remitir el pago a …”) y lo envía por email a la dirección donde el factor recibe facturas.',
    need: ['El nombre de la empresa de factoring y el email donde recibe facturas (está en su portal o en su email de bienvenida, muchas veces como “submit invoices to …”).'],
    steps: [
      { title: 'Agrega los documentos a la carga', text: 'Suelta la rate con, el BOL y el POD firmado en Documentos de la carga (o el conductor envía las fotos por Telegram).' },
      { title: 'Envía una vez a mano', text: 'En Factura haz clic en Enviar a factoring, revisa el nombre y el email del factor y los documentos, y envía. El nombre y el email quedan guardados en el transportista.' },
      { title: 'O deja que salga solo', text: 'Marca “De ahora en adelante, enviar solos los paquetes de este transportista cuando se agregue el POD firmado” (en el mismo formulario, o en Transportistas → Documentos).' },
    ],
    more: [
      ['Cuándo se envía solo', '- El transportista de la carga tiene el interruptor activado y un email de factoring.\n- La carga se paga por factoring (no COD, QuickPay ni pago directo).\n- Se acaba de agregar un POD firmado — al subirlo, desde el Telegram del conductor, con Pregúntale a la IA o al cambiar el tipo de un documento a POD.\n- La carga todavía no se había facturado.\nEl transportista y el dueño del tablero reciben una copia del email. La carga se marca como facturada.'],
      ['COD en la carga', 'Si el conductor cobró parte del dinero (COD), la factura lo descuenta y cobra solo el resto.'],
    ],
  },

  'carrier-documents': {
    title: 'Documentos del transportista: W-9, seguro (COI), autoridad y el paquete de alta',
    summary: 'Ten los documentos de cada transportista en un solo lugar, envía el paquete de alta a un bróker en un clic y recibe un email antes de que venza el seguro.',
    where: 'Transportistas → Documentos',
    intro: 'Los brókers piden los mismos documentos cada vez que das de alta a un transportista con ellos. Guárdalos en el transportista una sola vez.',
    steps: [
      { title: 'Agrega los archivos', text: 'Transportistas → Documentos → elige el tipo (W-9, Seguro (COI), Carta de autoridad MC, Contrato de despacho) → Agregar archivo. PDF o una foto.' },
      { title: 'Fecha del seguro', text: 'Cuando agregas un COI, HaulPanel lee su fecha de vencimiento. Revísala en Seguro, o escríbela si no se pudo leer.' },
      { title: 'Envía el paquete de alta', text: 'Descargar PDF te da todos los documentos en un solo archivo (el W-9 primero). Enviar por email a un bróker lo envía desde HaulPanel; la respuesta del bróker te llega a ti.' },
    ],
    more: [
      ['Recordatorios del seguro', 'El dueño del tablero recibe un email 30, 7 y 1 día antes de que venza el COI de un transportista, para que pidas el renovado antes de que los brókers frenen las cargas. La etiqueta Documentos se pone ámbar y luego roja.'],
      ['Revisión diaria en FMCSA', 'Aparte, la autoridad operativa y el seguro registrados en FMCSA de cada transportista se vuelven a revisar todos los días; recibes un email si algo empeora.'],
    ],
  },

  'driver-pay-and-trips': {
    title: 'Pago de conductores, viajes y la hoja de viaje',
    summary: 'Define cómo se le paga a cada conductor, agrupa en un viaje las cargas que van juntas e imprime una sola hoja de viaje para el conductor.',
    where: 'Camiones → Pago del conductor; Carga → Viaje',
    intro: 'Los car haulers (transportistas de autos) muchas veces llevan 3–4 autos de distintos brókers en una sola corrida. Cada bróker recibe igual su propia factura; el conductor recibe una sola hoja de viaje con cada parada y su pago.',
    steps: [
      { title: 'Define el pago del conductor', text: 'Camiones → columna Pago del conductor. Escribe “25%” (del bruto), “$0.65/mi” (por milla cargada), “$0.55/mi all” (por milla, incluidas las vacías) o “$300/load” (por carga).' },
      { title: 'Agrupa las cargas', text: 'Abre una carga → Viaje → Nuevo viaje (queda como T-1, T-2…). Abre las otras cargas de la corrida y elige el mismo viaje.' },
      { title: 'Imprime la hoja de viaje', text: 'En el recuadro Viaje haz clic en “Hoja de viaje para el conductor”: cada parada, los autos con sus VIN, los gate passes, lo que hay que cobrar COD y el pago del conductor por el viaje.' },
    ],
    more: [
      ['Cómo se calcula el pago del viaje', 'El pago por porcentaje y por carga se suma carga por carga. El pago por milla cuenta el recorrido una sola vez para todo el viaje (las millas de la carga más larga, más las millas vacías cuando se paga por todas las millas), porque los autos van en el mismo camión.'],
      ['Un monto distinto en una carga', 'Escríbelo en Pago del conductor en la carga; reemplaza el monto calculado para esa carga.'],
    ],
  },

  'cod-and-accessorials': {
    title: 'COD, QuickPay, cargos accesorios y la comisión de despacho',
    summary: 'Cómo se paga una carga, el COD que cobra el conductor, cargos con nombre como winche o almacenaje, facturar los accesorios de inmediato y una comisión solo sobre la tarifa base (linehaul).',
    where: 'Carga → Pago; Transportistas → Documentos → La comisión de despacho se calcula sobre',
    intro: 'Algunos autos de un mismo tráiler se cobran por factoring y otros se pagan en efectivo al entregar. HaulPanel los mantiene separados en facturas y estados de cuenta.',
    steps: [
      { title: 'Elige cómo se paga la carga', text: 'Carga → Pago → Pagado por: Factoring, QuickPay, Directo o COD (el conductor cobra todo). Deja “Lo habitual del transportista” para seguir lo que usa el transportista.' },
      { title: 'Una parte pagada COD', text: 'Escribe el monto en “COD que cobra el conductor”. La factura al bróker lo descuenta; la hoja de viaje le dice al conductor cuánto cobrar.' },
      { title: 'Cargos con nombre', text: 'Debajo de la tarifa: + Winche, + Almacenaje, + Dry run, + Cargo por inop… Cada uno es su propia línea en la factura y forma parte del bruto.' },
      { title: 'Factura los accesorios de inmediato', text: 'En Factura marca “Facturar solo los accesorios ahora”. TONU, detention (tiempo de espera), winche, almacenaje y los demás van en su propia factura (INV-…-A); la factura principal cobra después la tarifa base.' },
      { title: 'Comisión solo sobre la tarifa base', text: 'Transportistas → Documentos → “La comisión de despacho se calcula sobre: Solo la tarifa base (linehaul)”. Así, TONU, detention y otros cargos no cuentan para tu comisión.' },
    ],
    more: [['Estados de cuenta', 'El estado de cuenta semanal separa el dinero de cada transportista según cómo se pagó — factoring, QuickPay, directo y COD cobrado por el conductor — y muestra la comisión sobre la base correcta.']],
  },

  'vehicles-and-auctions': {
    title: 'Autos en una carga: VIN, inop y recogidas en subastas',
    summary: 'Pregúntale a la IA lee año, marca, modelo, VIN, inop y los datos de Copart / IAAI de la hoja de despacho; los días de almacenaje gratis se cuentan solos.',
    where: 'Carga → Vehículos; Pregúntale a la IA',
    intro: 'En el transporte de autos, la carga guarda cada auto y la recogida en la subasta, así el conductor y el equipo ven los mismos datos.',
    steps: [
      { title: 'Desde la hoja de despacho', text: 'Suelta la hoja de despacho (dispatch sheet) o la rate con en Pregúntale a la IA o en Nueva carga → Completar desde la rate con. La IA completa los autos (año, marca, modelo, VIN, inop), la subasta (lote, gate pass, último día de almacenaje gratis), el COD y cómo se paga.' },
      { title: 'A mano', text: 'Carga → Vehículos → + Vehículo. Un VIN que no tenga 17 caracteres (sin I, O ni Q) se resalta.' },
      { title: 'Recogida en subasta', text: '+ Recogida en subasta → nombre, lote, gate pass, almacenaje gratis hasta. Cuando el almacenaje gratis termina en uno o dos días, la fecha se pone roja.' },
    ],
  },

  'broker-and-lane-notes': {
    title: 'Notas del equipo sobre brókers y rutas (“no reservar”)',
    summary: 'Marca un bróker o una ruta como “Cuidado” o “No reservar” una sola vez — todos los despachadores lo ven en cada carga.',
    where: 'Pestaña Brókers; la parte de arriba de cada carga',
    intro: 'Guarda la experiencia del equipo en un solo lugar: brókers que pagan tarde o hacen double brokering, rutas con peajes o sin estacionamiento para camiones.',
    steps: [
      { title: 'Nota sobre un bróker', text: 'Brókers → ⚑ Nota en la fila del bróker, o ⚑ Nota sobre <bróker> arriba en una carga. Elige Cuidado o No reservar y escribe por qué.' },
      { title: 'Nota sobre una ruta', text: 'Brókers → Agregar nota de ruta, o ⚑ Nota sobre esta ruta en una carga. Usa un estado (NY) o una ciudad (Brooklyn, NY) para cualquiera de los dos extremos.' },
      { title: 'Dónde aparece', text: 'Arriba en cada carga que coincida, mientras escribes una carga nueva, como bandera ⚑ en la lista de cargas y en las respuestas de Pregúntale a la IA.' },
    ],
  },

  'car-hauler-leads': {
    title: 'Nuevos car haulers: tráiler abierto o cerrado',
    summary: 'Filtra los Nuevos leads MC para ver solo car haulers, luego solo tráileres abiertos o cerrados — y etiqueta los que ya conoces.',
    where: 'Nuevos leads MC → Transporta: Car haulers → Abierto o cerrado',
    intro: 'FMCSA registra que un transportista lleva vehículos de motor, pero no si su tráiler es abierto o cerrado. HaulPanel lo averigua donde puede.',
    steps: [
      { title: 'Solo car haulers', text: 'Nuevos leads MC → Transporta → Car haulers (transporte de autos).' },
      { title: 'Abierto o cerrado', text: 'La segunda lista: Solo abiertos, Solo cerrados o Todavía no se sabe. Cada car hauler recibe una etiqueta.' },
      { title: 'Etiqueta lo que sabes', text: 'Haz clic en una etiqueta y elige Abierto, Cerrado o Ambos después de hablar con el transportista. Tu etiqueta se guarda para tu tablero y tiene prioridad sobre todo lo demás.' },
    ],
    more: [
      ['De dónde sale la respuesta', '- El tráiler visto en una inspección en carretera (su VIN decodificado con NHTSA): lo más confiable.\n- Palabras en el nombre o el email de la empresa, como “enclosed” o “exotic” — marcado con “?”.\n- El sitio web de la propia empresa, cuando su email está en su propio dominio — marcado con “?”.\n- Tu propia etiqueta.'],
      ['Por qué casi todos los transportistas nuevos muestran “¿Tráiler?”', 'Un transportista que obtuvo su autoridad hace pocos días normalmente todavía no ha tenido una inspección, y la mayoría no tiene sitio web. La etiqueta se completa después de la primera inspección — o cuando tú la etiquetas.'],
    ],
  },
};

/** The help pages' own words (English → translation). */
export const UI_ES: Dict['es'] = {
  'Help articles': 'Artículos de ayuda',
  Help: 'Ayuda',
  'All articles': 'Todos los artículos',
  'Stuck? Write to {email} — the HaulPanel team answers within a day.': '¿Necesitas ayuda? Escribe a {email} — el equipo de HaulPanel responde en menos de un día.',
  'HaulPanel help': 'Ayuda de HaulPanel',
  'Step-by-step guides: what to set up, where it is, and what you need from your carrier or factoring company.':
    'Guías paso a paso: qué configurar, dónde está y qué necesitas de tu transportista o de tu empresa de factoring.',
  'HaulPanel Help — Setup Guides for Dispatchers': 'Ayuda de HaulPanel — Guías de configuración para despachadores',
  'How to set up HaulPanel: broker credit checks with your factoring company, sending invoices to factoring, carrier papers, driver pay and trips, COD and accessorials, car hauler leads.':
    'Cómo configurar HaulPanel: verificación de crédito de brókers con tu empresa de factoring, envío de facturas a factoring, documentos de transportistas, pago de conductores y viajes, COD y cargos accesorios, leads de car haulers.',
  'Where:': 'Dónde:',
  'What you need': 'Qué necesitas',
  'HaulPanel Help': 'Ayuda de HaulPanel',
};
