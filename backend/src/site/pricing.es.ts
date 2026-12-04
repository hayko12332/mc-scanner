import { fullDate, type Dict } from './i18n.js';
import { EXTRA_TRUCK, PAID_FROM_DAY, type PricingCopy } from './pricing.kit.js';

// The pricing page in Latin-American Spanish: plans, feature table and FAQ, the same shape and order as
// PLANS / TABLE / FAQ in pricing.ts (prices and plan ids unchanged). null = not translated yet (English is shown).

/** "1 de febrero de 2027" */
const PAID_FROM_ES = fullDate('es', PAID_FROM_DAY);

export const PRICING_ES: PricingCopy | null = {
  plans: [
    {
      id: 'free', name: 'Gratis', monthly: 0, yearly: 0, who: 'Para un despachador que empieza o un propietario-operador.', cta: 'Empieza gratis',
      features: ['Hasta 2 camiones, 1 usuario', '20 cargas al mes', 'Asistente de IA — 50 mensajes al mes', 'Rate con → carga con IA', 'Facturas con rate con, BOL y POD', 'Búsqueda de MC / USDOT y verificación de brókers', 'Ubicación del conductor desde el bot de Telegram'],
    },
    {
      id: 'pro', name: 'Pro', monthly: 49, yearly: 39, who: 'Para un despachador que maneja unos cuantos camiones.', cta: 'Pruébalo gratis',
      features: ['Hasta 5 camiones, 3 usuarios', 'Cargas ilimitadas', 'Asistente de IA sin límite mensual*', 'Estados de cuenta de transportistas y pago de despachadores', 'Recordatorios de facturas y paquetes de factoring', 'Bandeja de alertas de cargas y enlaces de seguimiento para brókers', 'ELD: Samsara (Motive muy pronto)', 'QuickBooks Online'],
    },
    {
      id: 'team', name: 'Team', monthly: 129, yearly: 103, who: 'Para una empresa de despacho con equipo y muchos transportistas.', cta: 'Pruébalo gratis', popular: true,
      features: ['Hasta 20 camiones, usuarios ilimitados', `$${EXTRA_TRUCK} al mes por cada camión después de 20`, 'Todo lo de Pro', 'Roles y permisos', 'Ayuda para mover tus datos desde otro TMS', 'Soporte prioritario'],
    },
    {
      id: 'broker', name: 'Broker', monthly: 199, yearly: 159, who: 'Para un bróker de carga pequeño.', cta: 'Pruébalo gratis',
      features: ['Usuarios y transportistas ilimitados', 'Todo lo de Team', 'Clientes, pago al transportista y margen en cada carga', 'Rate confirmations a transportistas', 'Facturas a clientes a nombre de tu empresa', 'Pago de agentes según el margen', 'Verificación de transportistas antes de reservar'],
    },
  ],
  table: [
    ['Camiones', '2', '5', `20, luego $${EXTRA_TRUCK} cada uno`, 'Ilimitados'],
    ['Usuarios', '1', '3', 'Ilimitados', 'Ilimitados'],
    ['Cargas al mes', '20', 'Ilimitadas', 'Ilimitadas', 'Ilimitadas'],
    ['Mensajes al asistente de IA', '50 al mes', 'Sin límite mensual*', 'Sin límite mensual*', 'Sin límite mensual*'],
    ['Lectura de rate con, BOL y POD con IA', true, true, true, true],
    ['Importación desde Excel, Google Sheets u otro TMS', true, true, true, true],
    ['Facturas con documentos adjuntos', true, true, true, true],
    ['Búsqueda de MC / USDOT, verificación de brókers y transportistas', true, true, true, true],
    ['Nuevos leads MC', true, true, true, true],
    ['Recordatorios de facturas', false, true, true, true],
    ['Paquetes de factoring', false, true, true, true],
    ['Estados de cuenta de transportistas y pago de despachadores', false, true, true, true],
    ['Bandeja de alertas de cargas', false, true, true, true],
    ['ELD: Samsara (Motive muy pronto)', false, true, true, true],
    ['QuickBooks Online', false, true, true, true],
    ['Roles y permisos', false, false, true, true],
    ['Ayuda para migrar desde otro TMS', false, false, true, true],
    ['Modo bróker de carga: clientes, pago al transportista, margen', false, false, false, true],
    ['Rate confirmations a transportistas', false, false, false, true],
    ['Soporte', 'Email', 'Email', 'Prioritario', 'Prioritario'],
  ],
  faq: [
    ['¿HaulPanel es gratis ahora?', `Sí. Durante la beta, todas las cuentas tienen todas las funciones sin límites y sin tarjeta de crédito. Los planes de pago empiezan el ${PAID_FROM_ES}; te enviaremos un email con bastante anticipación.`],
    ['¿Qué pasa con mi cuenta cuando empiecen los planes de pago?', 'No se cobra nada automáticamente. Tu cuenta pasa al plan Gratis a menos que elijas un plan de pago, y todas tus cargas, transportistas y documentos se conservan. Puedes exportar tus datos en cualquier momento.'],
    ['¿Qué es el precio de fundador?', `Todos los que creen una cuenta antes del ${PAID_FROM_ES} obtienen cualquier plan de pago a mitad de precio mientras la suscripción siga activa.`],
    ['¿Pago por usuario o por camión?', `No por usuario: Team y Broker tienen usuarios ilimitados, así que agregar un despachador no cuesta nada. Cada plan incluye cierta cantidad de camiones; en Team, cada camión después de 20 cuesta $${EXTRA_TRUCK} al mes.`],
    ['¿Hay una prueba de los planes de pago?', 'Sí. Después de la beta, cada cuenta nueva recibe 14 días de Team gratis, sin tarjeta de crédito. Durante la beta todo es gratis de todos modos.'],
    ['¿Qué significa “sin límite mensual” en la IA?', '*El uso normal del asistente está incluido: leer rate cons, crear cargas, facturas y verificaciones. Solo intervenimos ante un volumen automatizado o fuera de lo común, y antes hablaremos contigo.'],
    ['¿Puedo cambiar de plan o cancelar?', 'Sí, en cualquier momento desde la configuración de la cuenta. Subir de plan se aplica de inmediato; si cancelas, conservas tu plan hasta el final del periodo pagado.'],
    ['¿Cómo puedo pagar?', 'Visa, Mastercard, American Express y otras tarjetas principales. Los precios están en dólares estadounidenses; se agrega el impuesto sobre las ventas (sales tax) donde corresponda.'],
  ],
};

/** The pricing page's own words (English → translation). */
export const UI_ES: Dict['es'] = {
  '{total} billed yearly': '{total} facturados al año',
  'Most popular': 'Más popular',
  '/ month': '/ mes',
  '/month': '/mes',
  'Billed monthly': 'Facturado mensualmente',
  'Free forever': 'Gratis para siempre',
  'Founding price: {price} for accounts created before {date}': 'Precio de fundador: {price} para cuentas creadas antes del {date}',
  Included: 'Incluido',
  'Not included': 'No incluido',
  'Simple pricing for dispatchers and brokers': 'Precios simples para despachadores y brókers',
  'A flat price for your company, with the AI included. Start free, and upgrade when your board gets busy.':
    'Un precio fijo para tu empresa, con la IA incluida. Empieza gratis y sube de plan cuando tu tablero tenga más movimiento.',
  '{b}Free during beta.{/b} Every feature is free with no limits until {date}. Sign up before then to keep half price on any paid plan.':
    '{b}Gratis durante la beta.{/b} Todas las funciones son gratis y sin límites hasta el {date}. Regístrate antes de esa fecha para quedarte con la mitad de precio en cualquier plan de pago.',
  'Billing period': 'Periodo de facturación',
  Monthly: 'Mensual',
  Yearly: 'Anual',
  'save 20%': 'ahorra 20%',
  'Prices in US dollars. Sales tax added where it applies. Cancel any time.':
    'Precios en dólares estadounidenses. Se agrega el impuesto sobre las ventas donde corresponda. Cancela cuando quieras.',
  'Compare plans': 'Compara los planes',
  Feature: 'Función',
  '* Normal use of the assistant is included. We only step in for automated or unusual volume, and we talk to you first.':
    '* El uso normal del asistente está incluido. Solo intervenimos ante un volumen automatizado o fuera de lo común, y antes hablamos contigo.',
  Questions: 'Preguntas frecuentes',
  'Try every feature free during beta': 'Prueba todas las funciones gratis durante la beta',
  'No credit card. Bring your loads in from a spreadsheet or rate cons in minutes.': 'Sin tarjeta de crédito. Trae tus cargas desde una hoja de cálculo o desde tus rate cons en minutos.',
  'Create your free account': 'Crea tu cuenta gratis',
  'HaulPanel Pricing — Plans for Dispatch Companies and Freight Brokers': 'Precios de HaulPanel — Planes para empresas de despacho y brókers de carga',
  'HaulPanel pricing for dispatch companies and freight brokers: Free, Pro {pro}, Team {team} and Broker {broker} a month, with the AI included. Free during beta until {date}.':
    'Precios de HaulPanel para empresas de despacho y brókers de carga: Gratis, Pro {pro}, Team {team} y Broker {broker} al mes, con la IA incluida. Gratis durante la beta hasta el {date}.',
};
