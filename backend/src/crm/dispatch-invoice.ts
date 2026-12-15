import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import { sendMail } from '../mail/mailer.js';
import type { CrmStore } from './crm.store.js';
import { isBrokerage, loadGross, type CrmCarrier, type CrmState, type CrmUser, type Load } from './crm.types.js';
import { fmtDate, safe, usd, wrap } from './invoice.js';

// The dispatch service's own invoice: what a carrier owes it for one week (Monday–Sunday) of loads — a percent of the
// gross (or of the linehaul only), or the flat weekly fee. The board's Statements page, its "Email to carrier" button
// and Ask AI all build it here, so the PDF the carrier gets is the one the dispatcher saw.

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Days the carrier has to pay the dispatch fee. */
export const DISPATCH_TERMS_DAYS = 7;

export interface DispatchInvoice {
  number: string;
  /** YYYY-MM-DD */
  date: string;
  due: string;
  termsDays: number;
  /** Monday and Sunday of the week billed. */
  week: { from: string; to: string };
  from: { name: string; mc: string; phone: string; email: string; contact: string };
  billTo: { name: string; mc: string; dot: string; email: string };
  loads: { date: string; pro: string; broker: string; lane: string; gross: number; base: number }[];
  gross: number;
  /** The fee as words, e.g. "Dispatch fee (3% of gross)". */
  feeLine: string;
  fee: number;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (day: string, n: number) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
/** Monday of the week a day falls in. */
export const mondayOf = (day: string) => { const d = new Date(day + 'T12:00:00Z'); return addDays(day, -((d.getUTCDay() + 6) % 7)); };
const cents = (n: number) => Math.round(n * 100) / 100;
const place = (s: string) => s.replace(/,\s*(USA|United States)$/i, '').trim();

/** What a percent fee is taken from on a load: the whole gross, or the linehaul rate only. */
export const feeBaseOf = (l: Load, c: Pick<CrmCarrier, 'feeBase'>) => (c.feeBase === 'linehaul' ? l.rate : loadGross(l));

/** What a carrier owes for a set of loads: percent of gross (or linehaul), or the flat weekly fee. */
export function carrierFee(c: Pick<CrmCarrier, 'feeType' | 'fee' | 'feeBase'>, loads: Load[]): number {
  if (!loads.length || !c.fee) return 0;
  if (c.feeType === 'flat') return c.fee;
  return cents((loads.reduce((s, l) => s + feeBaseOf(l, c), 0) * c.fee) / 100);
}

/** The carrier's loads in the week starting `monday`, oldest first. */
export const weekLoads = (st: Pick<CrmState, 'loads'>, carrierId: number, monday: string) =>
  st.loads.filter((l) => l.carrierId === carrierId && l.date >= monday && l.date <= addDays(monday, 6)).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);

/** The week's invoice for one carrier. Throws a plain-words error when there is nothing to bill. */
export function dispatchInvoiceData(st: CrmState, user: CrmUser, carrierId: number, weekDay: string, today = new Date()): DispatchInvoice {
  if (isBrokerage(st.company)) throw new BadRequestException('Dispatch fee invoices are for dispatch boards');
  const carrier = st.carriers.find((c) => c.id === carrierId);
  if (!carrier) throw new NotFoundException('Carrier not found');
  const monday = mondayOf(weekDay);
  const loads = weekLoads(st, carrierId, monday);
  if (!loads.length) throw new BadRequestException(`${carrier.name} has no loads in the week of ${fmtDate(monday)}`);
  if (!carrier.fee) throw new BadRequestException(`Set ${carrier.name}’s dispatch fee first (percent of gross or a flat weekly amount)`);
  const date = iso(today);
  const gross = cents(loads.reduce((s, l) => s + loadGross(l), 0));
  const base = cents(loads.reduce((s, l) => s + feeBaseOf(l, carrier), 0));
  const feeLine = carrier.feeType === 'flat'
    ? `Flat weekly dispatch fee`
    : carrier.feeBase === 'linehaul' ? `Dispatch fee (${carrier.fee}% of linehaul ${usd(base)})` : `Dispatch fee (${carrier.fee}% of gross)`;
  return {
    number: `DF-${monday.slice(2).replace(/-/g, '')}-${String(carrier.id).padStart(3, '0')}`,
    date, due: addDays(date, DISPATCH_TERMS_DAYS), termsDays: DISPATCH_TERMS_DAYS,
    week: { from: monday, to: addDays(monday, 6) },
    from: { name: st.company.name || user.name, mc: st.company.mc.replace(/\D/g, ''), phone: st.company.phone, email: user.email.endsWith('@leadhaul') ? '' : user.email, contact: user.name },
    billTo: { name: carrier.name, mc: carrier.mc.replace(/\D/g, ''), dot: carrier.dot.replace(/\D/g, ''), email: carrier.email },
    loads: loads.map((l) => ({ date: l.date, pro: l.pro, broker: l.broker, lane: `${place(l.origin) || '-'} -> ${place(l.destination) || '-'}`, gross: cents(loadGross(l)), base: cents(feeBaseOf(l, carrier)) })),
    gross, feeLine, fee: carrierFee(carrier, loads),
  };
}

export async function buildDispatchInvoicePdf(d: DispatchInvoice): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Dispatch fee invoice ${d.number}`);
  pdf.setAuthor(d.from.name);
  pdf.setCreator('HaulPanel');
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.07, 0.09, 0.16), muted = rgb(0.4, 0.45, 0.53), line = rgb(0.86, 0.88, 0.91), accent = rgb(0.15, 0.39, 0.92);

  let page: PDFPage = pdf.addPage([612, 792]);
  const text = (s: string, x: number, y: number, o: { size?: number; f?: PDFFont; color?: typeof ink; right?: boolean; max?: number } = {}) => {
    let t = safe(s);
    const size = o.size ?? 10, f = o.f ?? font;
    // Too long for its column: cut it and end with "..." (Helvetica has no ellipsis character).
    if (o.max && f.widthOfTextAtSize(t, size) > o.max) {
      while (t.length > 1 && f.widthOfTextAtSize(t + '...', size) > o.max) t = t.slice(0, -1);
      t = t.trimEnd() + '...';
    }
    page.drawText(t, { x: o.right ? x - f.widthOfTextAtSize(t, size) : x, y, size, font: f, color: o.color ?? ink });
  };
  const rule = (y: number, thick = 0.8) => page.drawLine({ start: { x: 48, y }, end: { x: 564, y }, thickness: thick, color: thick > 1 ? ink : line });

  // Header: the dispatch service, and the invoice number and dates.
  text(d.from.name, 48, 730, { size: 18, f: bold, max: 300 });
  let y = 712;
  for (const s of [d.from.mc && `MC ${d.from.mc}`, d.from.phone, d.from.email].filter(Boolean) as string[]) { text(s, 48, y, { color: muted }); y -= 14; }
  text('DISPATCH FEE INVOICE', 564, 730, { size: 17, f: bold, color: accent, right: true });
  text(`# ${d.number}`, 564, 710, { size: 11, f: bold, right: true });
  text(`Date: ${fmtDate(d.date)}`, 564, 694, { color: muted, right: true });
  text(`Due: ${fmtDate(d.due)} (net ${d.termsDays})`, 564, 680, { color: muted, right: true });
  rule(650);

  text('BILL TO', 48, 628, { size: 8.5, f: bold, color: muted });
  text(d.billTo.name, 48, 612, { size: 12, f: bold, max: 260 });
  y = 597;
  for (const s of [[d.billTo.mc && `MC ${d.billTo.mc}`, d.billTo.dot && `USDOT ${d.billTo.dot}`].filter(Boolean).join(' - '), d.billTo.email].filter(Boolean)) { text(s, 48, y, { color: muted }); y -= 14; }
  text('FOR DISPATCH SERVICES', 330, 628, { size: 8.5, f: bold, color: muted });
  text(`Week of ${fmtDate(d.week.from)} - ${fmtDate(d.week.to)}`, 330, 612, { size: 12, f: bold });
  text(`${d.loads.length} load${d.loads.length === 1 ? '' : 's'} - gross ${usd(d.gross)}`, 330, 597, { color: muted });

  // The loads of the week.
  const cols = { date: 48, pro: 112, broker: 196, lane: 330, gross: 564 };
  const head = (yy: number) => {
    text('DATE', cols.date, yy, { size: 8.5, f: bold, color: muted });
    text('LOAD #', cols.pro, yy, { size: 8.5, f: bold, color: muted });
    text('BROKER', cols.broker, yy, { size: 8.5, f: bold, color: muted });
    text('LANE', cols.lane, yy, { size: 8.5, f: bold, color: muted });
    text('GROSS', cols.gross, yy, { size: 8.5, f: bold, color: muted, right: true });
    rule(yy - 8);
    return yy - 24;
  };
  y = head(556);
  for (const l of d.loads) {
    if (y < 150) { page = pdf.addPage([612, 792]); y = head(740); }
    text(fmtDate(l.date).replace(/, \d{4}$/, ''), cols.date, y);
    text(l.pro || '-', cols.pro, y, { max: 78 });
    text(l.broker || '-', cols.broker, y, { max: 128 });
    text(l.lane, cols.lane, y, { max: 160 });
    text(usd(l.gross), cols.gross, y, { right: true });
    y -= 19;
  }
  rule(y + 9);

  // Totals.
  if (y < 130) { page = pdf.addPage([612, 792]); y = 740; }
  y -= 12;
  text('Gross of the week', 330, y);
  text(usd(d.gross), 564, y, { right: true });
  y -= 20;
  text(d.feeLine, 330, y, { max: 165 });
  text(usd(d.fee), 564, y, { right: true });
  y -= 12;
  page.drawLine({ start: { x: 330, y }, end: { x: 564, y }, thickness: 1.4, color: ink });
  y -= 22;
  text('AMOUNT DUE', 330, y, { size: 11, f: bold });
  text(usd(d.fee), 564, y - 2, { size: 16, f: bold, color: accent, right: true });

  const note = `Dispatch fee for the loads above, payable to ${d.from.name}. Gross = linehaul rate + detention, layover, TONU and other charges; lumper reimbursements are not included.`;
  let ny = Math.min(y - 44, 110);
  if (ny < 64) { page = pdf.addPage([612, 792]); ny = 740; }
  for (const chunk of wrap(safe(note), font, 9.5, 516).slice(0, 4)) { text(chunk, 48, ny, { size: 9.5, color: muted }); ny -= 13; }
  text('Thank you for your business.', 48, 50, { size: 9, color: muted });
  return pdf.save();
}

/** The week's invoice built from the board as it is now. */
export async function dispatchInvoiceParts(store: CrmStore, ws: number, user: CrmUser, carrierId: number, weekDay: string) {
  const st = await store.state(ws, user);
  return { carrier: st.carriers.find((c) => c.id === carrierId)!, data: dispatchInvoiceData(st, user, carrierId, weekDay) };
}

/** Emails the dispatch fee invoice PDF to the carrier; replies go to the dispatcher. */
export async function sendDispatchInvoice(store: CrmStore, ws: number, user: CrmUser, carrierId: number, weekDay: string, to: string, note = '') {
  const { data } = await dispatchInvoiceParts(store, ws, user, carrierId, weekDay);
  const pdf = await buildDispatchInvoicePdf(data);
  const total = usd(data.fee);
  const period = `${fmtDate(data.week.from)} – ${fmtDate(data.week.to)}`;
  const sign = [user.name, [data.from.name, data.from.phone].filter(Boolean).join(' · ')].filter((s, i, a) => s && a.indexOf(s) === i).join('\n');
  await sendMail({
    to, fromName: `${data.from.name} via HaulPanel`, replyTo: user.email,
    subject: `Dispatch fee invoice ${data.number} · week of ${fmtDate(data.week.from)} · ${total}`,
    text: `Hello,\n\nPlease find attached dispatch fee invoice ${data.number} for the week of ${period}: ${data.loads.length} load${data.loads.length === 1 ? '' : 's'}, gross ${usd(data.gross)}.\n${data.feeLine}.\nAmount due: ${total}, by ${fmtDate(data.due)}.${note ? `\n\n${note}` : ''}\n\nThank you,\n${sign}`,
    html: `<p>Hello,</p><p>Please find attached dispatch fee invoice <b>${esc(data.number)}</b> for the week of ${esc(period)}: ${data.loads.length} load${data.loads.length === 1 ? '' : 's'}, gross ${esc(usd(data.gross))}.<br>${esc(data.feeLine)}.</p><p>Amount due: <b>${esc(total)}</b>, by ${esc(fmtDate(data.due))}.</p>${note ? `<p>${esc(note).replace(/\n/g, '<br>')}</p>` : ''}<p>Thank you,<br>${esc(sign).replace(/\n/g, '<br>')}</p>`,
    attachments: [{ filename: `Dispatch-fee-invoice-${data.number}.pdf`, content: pdf }],
  });
  return { number: data.number, to, amount: data.fee, loads: data.loads.length, week: data.week.from };
}
