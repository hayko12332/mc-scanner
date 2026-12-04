import type { PartnerCategory } from './partners.js';

// The recommended services (partners.ts) in Latin-American Spanish: each partner's one-line blurb and who it is for, and each
// category's name and why it matters. null = not translated yet (English is shown).

export const PARTNERS_ES: Record<string, { blurb: string; for: string }> | null = {
  otr: { blurb: 'Factoring de fletes con fondeo rápido, verificación de crédito de brókers y anticipos para combustible.', for: 'Propietarios-operadores y flotas pequeñas' },
  ecapital: { blurb: 'Factoring y financiamiento de fletes para transportistas y brókers de cualquier tamaño.', for: 'Transportistas y brókers de carga' },
  bobtail: { blurb: 'Factoring de fletes para transportistas pequeños, con un programa para despachadores.', for: 'Autoridades nuevas y despachadores' },
  truckstop: { blurb: 'Tablero de cargas con crédito y días de pago de brókers, datos de tarifas y publicación de camiones.', for: 'Transportistas, despachadores y brókers' },
  '123lb': { blurb: 'Tablero de cargas económico con búsqueda de cargas, crédito de brókers y herramientas de millaje.', for: 'Propietarios-operadores y despachadores' },
  dat: { blurb: 'Tablero de cargas con crédito de brókers en todos los planes y datos de tarifas por ruta desde Enhanced.', for: 'Transportistas, despachadores y brókers' },
  motive: { blurb: 'ELD, rastreo GPS, cámaras de tablero (dash cams) y gestión de flota.', for: 'Flotas de cualquier tamaño' },
  coast: { blurb: 'Tarjeta de combustible y de flota con controles de gasto por conductor y por camión.', for: 'Flotas pequeñas y medianas' },
  nextins: { blurb: 'Seguro empresarial que se compra en línea: responsabilidad civil general y más para pequeños negocios.', for: 'Servicios de despacho y pequeños negocios' },
  zenbusiness: { blurb: 'Forma una LLC en línea, con registered agent y ayuda con el cumplimiento.', for: 'Transportistas nuevos y servicios de despacho' },
  northwest: { blurb: 'Formación de LLC y servicio de registered agent en todos los estados.', for: 'Transportistas nuevos y servicios de despacho' },
  quickbooks: { blurb: 'Contabilidad, facturas e impuestos para pequeños negocios; se conecta con HaulPanel.', for: 'Todo negocio de transporte' },
};

export const CATEGORIES_ES: Record<PartnerCategory, { name: string; why: string }> | null = {
  factoring: { name: 'Factoring', why: 'Cobra en un día en lugar de esperar más de 30 días a los brókers.' },
  loadboards: { name: 'Tableros de cargas', why: 'Encuentra cargas y revisa el crédito del bróker antes de reservar.' },
  eld: { name: 'ELD y flota', why: 'Horas de servicio, GPS y datos de la flota en un solo lugar.' },
  fuel: { name: 'Tarjetas de combustible', why: 'Descuentos en la bomba y control sobre cada galón.' },
  insurance: { name: 'Seguros', why: 'La cobertura que necesitas para tu autoridad y tus clientes.' },
  business: { name: 'Crear y administrar el negocio', why: 'LLC, registered agent y contabilidad para transportistas y despachadores nuevos.' },
};
