import { NotFoundException } from '@nestjs/common';
import { sendMail } from '../mail/mailer.js';
import { forInvoice, type CrmStore } from './crm.store.js';
import { codPart, isBrokerage, type CrmUser, type Load } from './crm.types.js';
import { buildInvoicePdf, invoiceTotal, type InvoiceData } from './invoice.js';

// Building and emailing a load's invoice: used by the board's "Email invoice" button, by Ask AI, and by the
// Billing agent when it runs on its own.

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export const PAY_TERMS_DAYS = 30;

/**
 * Which charges an invoice bills: the whole load, or only the accessorials (TONU, detention, winch, storage…) billed
 * on their own right when they happen ("-A" invoice). Once the accessorials went out on their own, the load's main
 * invoice bills the linehaul only.
 */
export type InvoicePart = 'all' | 'extras';

/** The invoice of one load: number, dates (net 30 from the invoice date), parties and charges. */
export function invoiceData(load: Load, o: { from: InvoiceData['from']; remitTo?: string; truck?: string; driver?: string; billEmail?: string }, today = new Date(), part: InvoicePart = 'all'): InvoiceData {
  const date = part === 'extras' ? today.toISOString().slice(0, 10) : load.invoicedOn ?? today.toISOString().slice(0, 10);
  const due = new Date(date + 'T12:00:00Z');
  due.setUTCDate(due.getUTCDate() + PAY_TERMS_DAYS);
  const extras = [
    { label: 'Detention', amount: load.detention },
    { label: 'Layover', amount: load.layover },
    { label: 'Truck order not used (TONU)', amount: load.tonu },
    ...(load.charges ?? []).map((c) => ({ label: c.label, amount: c.amount })),
    { label: 'Other charges', amount: load.other },
    { label: 'Lumper (reimbursement, receipt attached)', amount: load.lumper },
  ];
  const billedApart = part === 'all' && !!load.extrasInvoicedOn;
  const lines = (part === 'extras' ? extras : [{ label: 'Linehaul', amount: load.rate }, ...(billedApart ? [] : extras)]).filter((l) => l.amount > 0);
  // Money the driver already collected at pickup / delivery comes off the main invoice.
  const cod = part === 'all' ? codPart(load) : 0;
  if (cod > 0) lines.push({ label: load.payMethod === 'cod' ? 'Paid at delivery (COD), collected by driver' : 'Less COD collected by driver', amount: -cod });
  const notes = billedApart ? `Accessorials for this load were billed separately on INV-${String(load.id).padStart(5, '0')}-A.` : undefined;
  return {
    number: `INV-${String(load.id).padStart(5, '0')}${part === 'extras' ? '-A' : ''}`, date, due: due.toISOString().slice(0, 10), termsDays: PAY_TERMS_DAYS,
    from: o.from, remitTo: o.remitTo, billTo: { name: load.broker, mc: load.brokerMc || undefined, email: o.billEmail },
    load: { pro: load.pro, pickupDate: load.date, origin: load.origin, destination: load.destination, miles: load.loadedMiles, truck: o.truck, driver: o.driver },
    lines: lines.length ? lines : [{ label: 'Linehaul', amount: 0 }],
    ...(notes ? { notes } : {}),
  };
}

/** What's still billed to the broker for a load (after COD and anything invoiced on its own). */
export const amountDue = (load: Load) => invoiceTotal(invoiceData(load, { from: { name: '' } }));

/**
 * What goes on a load's invoice. On a dispatch board the carrier (or this company) bills the broker and the carrier's
 * factoring gets paid; on a brokerage board the brokerage itself bills its customer.
 */
export async function invoiceParts(store: CrmStore, ws: number, user: CrmUser, id: number, attach: number[], part: InvoicePart = 'all') {
  const state = await store.state(ws, user);
  const load = state.loads.find((l) => l.id === id);
  if (!load) throw new NotFoundException();
  const broker = isBrokerage(state.company);
  const carrier = broker ? undefined : state.carriers.find((c) => c.id === load.carrierId);
  const truck = state.trucks.find((t) => t.id === load.truckId);
  const data = invoiceData(load, {
    from: carrier
      ? { name: carrier.name, mc: carrier.mc.replace(/\D/g, ''), phone: carrier.phone, email: carrier.email }
      : { name: state.company.name || user.name, mc: state.company.mc, phone: state.company.phone, email: user.email },
    remitTo: carrier?.factoring || undefined, truck: broker ? undefined : truck?.unit, driver: broker ? undefined : truck?.driver,
    billEmail: state.brokerEmails[load.broker.trim().toLowerCase()],
  }, new Date(), part);
  // The carrier's rate con (with its pay) never goes on a customer's or factor's invoice, whatever was picked.
  const files = (await store.filesOf(ws, id, attach)).filter((f) => forInvoice(f.kind));
  return { load, data, files };
}

/** Emails the invoice PDF (with the chosen documents) to the broker; replies go to `user`. Marks the load invoiced. */
export async function sendLoadInvoice(store: CrmStore, ws: number, user: CrmUser, id: number, to: string, cc: string[], attach: number[], remind: boolean, note: string, part: InvoicePart = 'all') {
  const { load, data, files } = await invoiceParts(store, ws, user, id, attach, part);
  const pdf = await buildInvoicePdf(data, files);
  const lane = `${data.load.origin || '—'} → ${data.load.destination || '—'}`;
  const total = invoiceTotal(data).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  const docs = files.map((f) => f.kind === 'pod' ? 'POD' : f.kind === 'bol' ? 'BOL' : f.kind === 'ratecon' ? 'rate confirmation' : f.name);
  await sendMail({
    to, cc, fromName: `${data.from.name} via HaulPanel`, replyTo: user.email,
    subject: `${part === 'extras' ? 'Accessorials invoice' : 'Invoice'} ${data.number} · Load ${load.pro || load.id} · ${data.from.name}`,
    text: `Hello,\n\nPlease find attached ${part === 'extras' ? `an invoice for the accessorial charges (${data.lines.map((l) => l.label.replace(/ \(.*/, '')).join(', ')}) of` : 'invoice ' + data.number + ' for'} load ${load.pro || load.id} (${lane}), ${total}, due ${data.due}.${docs.length ? `\nAttached in the same PDF: ${docs.join(', ')}.` : ''}${note ? `\n\n${note}` : ''}${data.remitTo ? `\n\nPlease remit payment to ${data.remitTo}.` : ''}\n\nThank you,\n${user.name || data.from.name}\n${data.from.name}${data.from.phone ? ` · ${data.from.phone}` : ''}`,
    html: `<p>Hello,</p><p>Please find attached ${part === 'extras' ? `an invoice for the accessorial charges (${esc(data.lines.map((l) => l.label.replace(/ \(.*/, '')).join(', '))}),` : 'invoice'} <b>${esc(data.number)}</b> for load <b>${esc(load.pro || String(load.id))}</b> (${esc(lane)}), <b>${total}</b>, due ${esc(data.due)}.${docs.length ? `<br>Attached in the same PDF: ${esc(docs.join(', '))}.` : ''}</p>${note ? `<p>${esc(note).replace(/\n/g, '<br>')}</p>` : ''}${data.remitTo ? `<p>Please remit payment to <b>${esc(data.remitTo)}</b>.</p>` : ''}<p>Thank you,<br>${esc(user.name || data.from.name)}<br>${esc(data.from.name)}${data.from.phone ? ` · ${esc(data.from.phone)}` : ''}</p>`,
    attachments: [{ filename: `Invoice-${data.number}.pdf`, content: pdf }],
  });
  if (part === 'extras') await store.setExtrasInvoiced(ws, load.id, data.date);
  else await store.invoiceSent(ws, load as Load, data.number, to, remind, new Date().toISOString().slice(0, 10));
  return { number: data.number, to };
}

/**
 * "Send to factoring": the carrier's invoice packet (invoice made out with the factoring company as remit-to, then the
 * rate con, BOL and POD in the same PDF) goes to the factoring company's submission email. Every factor takes email,
 * so this works with all of them. The factor collects from the broker, so no broker reminders are sent.
 */
export async function sendToFactoring(store: CrmStore, ws: number, user: CrmUser, id: number, to: string, cc: string[], attach: number[], note: string, part: InvoicePart = 'all') {
  const { load, data, files } = await invoiceParts(store, ws, user, id, attach, part);
  const pdf = await buildInvoicePdf(data, files);
  const total = invoiceTotal(data).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  const docs = files.map((f) => f.kind === 'pod' ? 'POD' : f.kind === 'bol' ? 'BOL' : f.kind === 'ratecon' ? 'rate confirmation' : f.name);
  const facts: [string, string][] = [
    ['Carrier', `${data.from.name}${data.from.mc ? ` · MC ${data.from.mc}` : ''}`],
    ['Broker (debtor)', `${data.billTo.name || '—'}${data.billTo.mc ? ` · MC ${data.billTo.mc}` : ''}`],
    ['Load / PRO #', load.pro || String(load.id)],
    ['Invoice', `${data.number} · ${data.date}`],
    ['Lane', `${data.load.origin || '—'} → ${data.load.destination || '—'}`],
    ['Pickup date', data.load.pickupDate],
    ['Amount', total],
    ['Documents', ['invoice', ...docs].join(', ')],
  ];
  const sign = `${user.name || data.from.name}\n${data.from.name}${data.from.phone ? ` · ${data.from.phone}` : ''}`;
  await sendMail({
    to, cc, fromName: `${data.from.name} via HaulPanel`, replyTo: user.email,
    subject: `Invoice for factoring · ${data.from.name}${data.from.mc ? ` MC ${data.from.mc}` : ''} · Load ${load.pro || load.id} · ${data.billTo.name} · ${total}`,
    text: `Hello,\n\nPlease find attached an invoice for factoring.\n\n${facts.map(([k, v]) => `${k}: ${v}`).join('\n')}${note ? `\n\n${note}` : ''}\n\nThank you,\n${sign}`,
    html: `<p>Hello,</p><p>Please find attached an invoice for factoring.</p><table cellpadding="3" style="border-collapse:collapse">${facts.map(([k, v]) => `<tr><td style="color:#64748b">${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`).join('')}</table>${note ? `<p>${esc(note).replace(/\n/g, '<br>')}</p>` : ''}<p>Thank you,<br>${esc(sign).replace(/\n/g, '<br>')}</p>`,
    attachments: [{ filename: `Invoice-${data.number}-${(load.pro || String(load.id)).replace(/[^\w-]/g, '')}.pdf`, content: pdf }],
  });
  if (part === 'extras') await store.setExtrasInvoiced(ws, load.id, data.date);
  else await store.invoiceSent(ws, load as Load, data.number, to, false, new Date().toISOString().slice(0, 10));
  return { number: data.number, to };
}

/**
 * A signed POD just landed on a load: if its carrier asked for it (factoringAuto) and the load is paid through
 * factoring and not invoiced yet, the invoice packet (invoice + rate con, BOL, POD) goes to the factoring company by
 * itself. The carrier and the board owner get a copy, so everyone sees what went out. Null when nothing was sent.
 */
export async function autoFactorOnPod(store: CrmStore, ws: number, loadId: number): Promise<{ number: string; to: string } | null> {
  const load = await store.loadById(ws, loadId);
  if (!load || load.invoicedOn || load.status === 'paid' || load.carrierId == null) return null;
  if (load.payMethod && load.payMethod !== 'factoring') return null;
  if (await store.invoiced(ws, loadId)) return null;
  const owner = await store.owner(ws);
  if (!owner) return null;
  const state = await store.state(ws, owner);
  if (isBrokerage(state.company)) return null;
  const carrier = state.carriers.find((c) => c.id === load.carrierId);
  if (!carrier?.factoringAuto || !carrier.factoring || !carrier.factoringEmail) return null;
  const files = state.files.filter((f) => f.loadId === loadId && forInvoice(f.kind));
  if (!files.some((f) => f.kind === 'pod')) return null;
  const cc = [carrier.email, owner.email].map((e) => (e ?? '').trim().toLowerCase()).filter((e, i, a) => /^\S+@\S+\.\S{2,}$/.test(e) && a.indexOf(e) === i && e !== carrier.factoringEmail);
  return sendToFactoring(store, ws, owner, loadId, carrier.factoringEmail, cc, files.map((f) => f.id), 'Sent automatically when the signed POD was added.');
}
