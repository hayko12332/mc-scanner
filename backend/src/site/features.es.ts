import type { Dict } from './i18n.js';
import type { Feature } from './features.js';

// Feature pages in Latin-American Spanish: the same keys and shape as FEATURES in features.ts.
// null = not translated yet (the English page is shown).

export const FEATURES_ES: Record<string, Feature> | null = {
  '/truck-dispatch-software': {
    title: 'Software de despacho de camiones gratis con asistente de IA | HaulPanel',
    description: 'Software de despacho de camiones para empresas de despacho: cargas, camiones y conductores, tarifa por milla, estados de cuenta de transportistas, facturas y factoring — con un asistente de IA que hace el papeleo. Gratis durante la beta.',
    kicker: 'Para empresas de despacho de camiones',
    h1: 'Software de despacho de camiones que hace el papeleo por ti',
    lead: 'Cada carga, de la reserva al pago, en un solo tablero — y un asistente de IA que convierte las rate cons en cargas, archiva los BOL y POD y prepara las facturas para que tú las apruebes.',
    image: '/auth-board.jpg',
    imageAlt: 'Tablero de despacho de HaulPanel: cargas por semana con ruta, millas, tarifa por milla, transportista, camión y estado',
    cards: [
      { icon: '▦', h: 'Un tablero para todas tus cargas', p: 'Bróker, número de carga, ruta con millas cargadas y vacías, camión y conductor, tarifa por milla y estado — agrupado por semana, con totales brutos y pendientes de pago.' },
      { icon: '$', h: 'Estados de cuenta de transportistas en un clic', p: 'La comisión de despacho de cada transportista como porcentaje del bruto o como monto fijo semanal, estados de cuenta semanales en PDF y el pago de cada despachador según su porcentaje.' },
      { icon: '✉', h: 'Facturas y factoring', p: 'Envía por email la factura con la rate con, el BOL y el POD en un solo PDF, deja que salgan recordatorios amables mientras siga sin pagarse, o manda el paquete a la empresa de factoring del transportista.' },
      { icon: '✦', h: 'Asistente de IA', p: 'Pídelo con tus propias palabras: “factura todo lo entregado esta semana”, “qué camión sirve para esta carga”, “revisa el MC 1188808”. La IA hace el trabajo; los emails esperan tu aprobación.' },
      { icon: '⌖', h: 'Camiones en el mapa', p: 'Ubicación en vivo y horas de servicio desde Samsara, o la ubicación del conductor desde nuestro bot de Telegram — y un enlace de seguimiento para el bróker.' },
      { icon: '⇪', h: 'Trae tu hoja de cálculo', p: 'Sube tu registro de cargas en Excel o Google Sheets, tu lista de transportistas o la exportación de tu TMS anterior: la IA asigna las columnas y tú revisas la vista previa antes de que se guarde nada.' },
    ],
    steps: [['Crea una cuenta gratis', 'Nombre, empresa y número MC — el resto se completa desde FMCSA.'], ['Trae tus cargas', 'Sube rate cons, hojas de cálculo o capturas de pantalla; la IA las pone en el tablero.'], ['Trabaja desde un solo panel', 'Reserva, da seguimiento, factura y paga a tus transportistas — con la IA escribiendo por ti.']],
    faq: [
      ['¿HaulPanel es realmente gratis?', 'Sí — HaulPanel es gratis durante la beta, sin tarjeta de crédito. Si más adelante lanzamos planes de pago, te avisaremos antes de cobrar cualquier cosa.'],
      ['¿Para quién es?', 'Para servicios de despacho de camiones que reservan cargas con brókers para sus transportistas. Los brókers de carga tienen su propio modo — mira la página de TMS para brókers de carga.'],
      ['¿Puedo importar mis cargas actuales?', 'Sí. Funcionan Excel, CSV, Google Sheets y exportaciones o capturas de pantalla de otros TMS. La IA lee las columnas y tú revisas todo antes de que se guarde.'],
      ['¿Funciona con ELD y empresas de factoring?', 'Samsara se conecta con el token de API del transportista para ver la ubicación en vivo y las horas de servicio. Los paquetes de factura se pueden enviar por email a cualquier empresa de factoring.'],
      ['¿La IA envía emails por su cuenta?', 'No. El asistente hace cambios en el tablero que puedes deshacer, pero cada email — facturas, paquetes de factoring, mensajes a brókers — espera tu aprobación.'],
    ],
  },
  '/freight-broker-tms': {
    title: 'TMS para brókers de carga — clientes, pago al transportista y margen, con IA | HaulPanel',
    description: 'Un TMS sencillo para brókers de carga: clientes, pago al transportista y margen en cada carga, rate confirmations enviadas a los transportistas, facturas a clientes, verificación de transportistas y manejo de BOL/POD. Gratis durante la beta.',
    kicker: 'Para brókers de carga',
    h1: 'Un TMS para brókers de carga que mantiene el margen a la vista',
    lead: 'Tarifa del cliente, pago al transportista y margen en cada carga. Rate confirmations a transportistas en un clic, facturas a clientes a nombre de tu empresa y un asistente de IA que se encarga de los documentos.',
    image: '/feature-broker.jpg',
    imageAlt: 'HaulPanel en modo bróker de carga: clientes, transportistas, margen en cada carga y lo que se les debe a los transportistas',
    cards: [
      { icon: '%', h: 'Margen en cada carga', p: 'Ingresa la tarifa del cliente y el pago al transportista; el margen y el % de margen aparecen en la carga, en el tablero y en los reportes. A los agentes se les paga un porcentaje del margen.' },
      { icon: '✍', h: 'Rate cons a transportistas', p: 'Un PDF de rate confirmation (confirmación de tarifa) limpio, con la ruta, las fechas, el pago al transportista, las instrucciones y una línea para la firma — enviado por email al transportista, con una copia guardada en la carga.' },
      { icon: '✉', h: 'Facturas a clientes', p: 'Factura al cliente a nombre de tu empresa con el BOL y el POD adjuntos. La rate con del transportista nunca le llega al cliente.' },
      { icon: '☰', h: 'Clientes en una sola lista', p: 'Ingresos, margen, facturas abiertas y qué tan rápido paga cada cliente, armado a partir de tus cargas — sin un CRM aparte que mantener al día.' },
      { icon: '⇄', h: 'Lo que debes a transportistas', p: 'Ve lo que les debes a los transportistas por cargas entregadas y márcalas como pagadas. Entregado, facturado y pagado se registran por separado para clientes y para transportistas.' },
      { icon: '✓', h: 'Verificación de transportistas', p: 'Verifica cualquier transportista por MC o USDOT antes de reservar: autoridad operativa, seguro registrado y otras empresas que comparten su teléfono o email.' },
    ],
    steps: [['Regístrate como bróker de carga', 'Elige “Bróker de carga” — el tablero cambia a clientes, pago al transportista y margen.'], ['Reserva una carga', 'Cliente, ruta, tarifa del cliente, transportista y pago al transportista — o sube la orden del cliente y deja que la IA la complete.'], ['Envía el papeleo', 'Rate con al transportista, factura con POD al cliente y el pago registrado de ambos lados.']],
    faq: [
      ['¿Es un TMS de brokerage completo de nivel empresarial?', 'No — HaulPanel está hecho para brókers pequeños que quieren resolver lo esencial rápido: cargas, margen, rate cons, facturas, documentos y verificación de transportistas. Es gratis durante la beta.'],
      ['¿Guardan datos de tarjetas o cuentas bancarias?', 'No. HaulPanel registra montos y fechas; los pagos en sí se quedan en tu banco o en tu software de contabilidad.'],
      ['¿Los agentes pueden trabajar en el mismo tablero?', 'Sí. Invita a cada agente por email; los agentes ven sus propias cargas y su pago como porcentaje del margen.'],
      ['¿Puedo cambiarme desde el modo despachador?', 'Sí — haz clic en el nombre de tu empresa en la barra lateral y elige Bróker de carga.'],
    ],
  },
  '/rate-confirmation-ai': {
    title: 'Lector de rate confirmations con IA — convierte rate cons en cargas | HaulPanel',
    description: 'Sube el PDF o una foto de una rate confirmation (confirmación de tarifa) y la IA lee el bróker, el número de carga, la recogida y la entrega, las fechas y la tarifa, y crea una carga nueva en segundos. Parte de HaulPanel, gratis durante la beta.',
    kicker: 'Lector de rate confirmations con IA',
    h1: 'Sube una rate con. La carga ya está en tu tablero.',
    lead: 'La IA de HaulPanel lee rate confirmations — en PDF o fotos del teléfono — y completa el bróker, el MC, el número de carga, la recogida y la entrega, las fechas, la tarifa y las notas. Tú lo revisas y guardas.',
    image: '/haulpanel-demo.jpg',
    imageAlt: 'Formulario de carga nueva de HaulPanel completado a partir de una rate confirmation',
    cards: [
      { icon: '⇪', h: 'PDF o foto', p: 'Funciona con rate cons de brókers en PDF y con fotos tomadas con el teléfono. Varias páginas y paradas adicionales no son problema.' },
      { icon: '✦', h: 'Los campos que importan', p: 'Nombre y MC del bróker, email de facturación, número de carga, primera recogida y última entrega, fechas, pago total, millas y las notas de citas y referencias.' },
      { icon: '📎', h: 'Guardada con la carga', p: 'La rate con queda adjunta a la carga, lista para salir junto con la factura en un solo PDF.' },
      { icon: '✓', h: 'Bróker verificado', p: 'El MC del bróker se verifica con FMCSA en cuanto se lee — autoridad y fianza (bond) registradas.' },
    ],
    steps: [['Abre “Nueva carga”', 'O simplemente suelta el archivo en el chat de IA.'], ['Sube la rate con', 'La IA la lee en unos segundos.'], ['Revisa y guarda', 'Corrige lo que no esté claro; el archivo se queda con la carga.']],
    faq: [
      ['¿Qué rate confirmations puede leer?', 'La rate con de cualquier bróker en PDF, JPEG o PNG de hasta 10 MB, incluidas fotos tomadas con el teléfono. Si algo no viene impreso, el campo queda vacío para que lo completes tú.'],
      ['¿Mi documento se usa para entrenar la IA?', 'No. Los documentos se envían a nuestro proveedor de IA solo para leerlos por ti y no se usan para entrenar modelos.'],
      ['¿También funciona para brókers?', 'Sí — en un tablero de bróker de carga lee la orden o el tender de tu cliente y lo convierte en una carga nueva de la misma manera.'],
    ],
  },
  '/bol-pod-software': {
    title: 'Software de BOL y POD — la IA archiva cada documento en su carga | HaulPanel',
    description: 'Sube una pila de BOL y POD: la IA lee números de carga, rutas y fechas, encuentra la carga correcta, revisa la firma del receptor, anota faltantes y daños, y marca como entregadas las cargas con POD firmado.',
    kicker: 'Procesamiento de BOL y POD',
    h1: 'Sube los BOL y POD. La IA archiva cada uno en su carga.',
    lead: 'Se acabó renombrar fotos y buscar la carga correcta. HaulPanel lee cada bill of lading (BOL) y cada proof of delivery (POD), lo empareja con su carga y marca como entregadas las que tienen POD firmado — listas para facturar.',
    image: '/feature-bol-pod.jpg',
    imageAlt: 'Carga de BOL y POD en HaulPanel: cada POD emparejado con su carga, con la firma del receptor y el faltante anotados',
    cards: [
      { icon: '⧉', h: 'Toda la pila de una vez', p: 'Sube todos los PDF y fotos del teléfono que tengas. Cada uno se lee por separado y se muestra con lo que se encontró.' },
      { icon: '⌕', h: 'Emparejado con la carga correcta', p: 'Los números de carga, PRO, BOL y PO lo resuelven; si no, las ciudades y fechas de recogida y entrega señalan la carga. ¿Hay dudas? Tú eliges.' },
      { icon: '✍', h: 'Firma y excepciones', p: 'Revisa que el receptor haya firmado y anota faltantes, daños o rechazos — y los guarda en las notas de la carga.' },
      { icon: '✓', h: 'Entregada y lista para facturar', p: 'Un POD firmado marca la carga como entregada. La factura sale con la rate con, el BOL y el POD en un solo PDF.' },
      { icon: '✈', h: 'También desde los conductores', p: 'Los conductores pueden enviar la foto del POD a nuestro bot de Telegram; llega a su carga y la marca como entregada.' },
      { icon: '✦', h: 'O simplemente pídeselo a la IA', p: 'Envía un POD en el chat de IA: encuentra la carga, lo adjunta y actualiza el estado — y te avisa si falta una firma.' },
    ],
    steps: [['Haz clic en “BOL / POD”', 'En la página de Cargas.'], ['Sube los documentos', 'PDF o fotos, todos los que tengas.'], ['Revisa y guarda', 'Cada documento va a su carga; los POD firmados marcan las cargas como entregadas.']],
    faq: [
      ['¿Y si un documento se empareja con la carga equivocada?', 'No se guarda nada hasta que presionas Guardar. Cada documento muestra la carga con la que se emparejó y por qué, y puedes elegir otra carga.'],
      ['¿Qué lee de un POD?', 'Números de referencia, remitente y consignatario, ciudades, fechas de recogida y entrega, piezas y peso, si el receptor firmó y cualquier excepción anotada en él.'],
      ['¿Es solo para brókers?', 'No — lo usan tanto empresas de despacho como brókers de carga.'],
    ],
  },
};

/** The page frame's own words (English → translation). */
export const UI_ES: Dict['es'] = {
  'What you get': 'Lo que obtienes',
  'How it works': 'Cómo funciona',
  'The AI TMS for truck dispatchers and freight brokers.': 'El TMS con IA para despachadores de camiones y brókers de carga.',
  'Also:': 'También:',
  'Free during beta': 'Gratis durante la beta',
};
