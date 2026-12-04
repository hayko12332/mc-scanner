import { Fragment, useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { Icon } from '../Icon'
import { lp, t, tn } from '../../i18n'
import { billed, codPart, extras, FILE_KINDS, isBroker, payOf, shortDate, usd, type CrmCarrier, type CrmFile, type CrmState, type FileKind, type InvoiceSend, type Load } from '../../lib/crm'

export interface DocsApi {
  uploadFile: (loadId: number, file: Blob, name: string, kind: FileKind) => Promise<CrmFile>
  fileUrl: (id: number) => string
  setFileKind: (id: number, kind: FileKind) => Promise<unknown>
  removeFile: (id: number) => Promise<unknown>
  invoicePdfUrl: (loadId: number, attach: number[], part?: 'all' | 'extras') => string
  sendInvoice: (loadId: number, v: InvoiceSend) => Promise<{ number: string }>
  setInvoiceReminders: (loadId: number, remind: boolean) => Promise<unknown>
  /** Sends the invoice packet to the carrier's factoring company (not in the demo). */
  sendFactoring?: (loadId: number, v: Omit<InvoiceSend, 'remind'> & { factoring?: string }) => Promise<{ number: string }>
  /** Turns on / off sending this carrier's packets to factoring by themselves after the POD (not in the demo). */
  setFactoringAuto?: (c: CrmCarrier, on: boolean) => Promise<unknown>
  /** Brokerage boards: the carrier's rate con (not in the demo). */
  carrierRcUrl?: (loadId: number) => string
  sendCarrierRc?: (loadId: number, to: string, note?: string) => Promise<{ number: string; to: string }>
}
/** Documents that go with an invoice: never the invoice itself, other files, or the carrier's rate con (it shows the carrier's pay). */
const forInvoice = (f: CrmFile) => f.kind !== 'invoice' && f.kind !== 'other' && f.kind !== 'carrier_rc'

const kindLabel = (k: FileKind) => t(FILE_KINDS.find(([id]) => id === k)?.[1] ?? 'Other')
/** A translated sentence with some parts as elements: {sum} in the text becomes parts.sum (e.g. a <b>). */
function rich(s: string, parts: Record<string, ReactNode>): ReactNode[] {
  return s.split(/(\{\w+\})/).map((x, i) => { const k = /^\{(\w+)\}$/.exec(x)?.[1]; return k && k in parts ? <Fragment key={i}>{parts[k]}</Fragment> : x })
}
const size = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

/** Guess what a document is from its file name. */
export function guessKind(name: string): FileKind {
  if (/\bpod\b|proof|deliver|signed/i.test(name)) return 'pod'
  if (/\bbol\b|lading|\bb\.o\.l/i.test(name)) return 'bol'
  if (/rate|confirm|\brc\b|tender/i.test(name)) return 'ratecon'
  if (/lumper|receipt/i.test(name)) return 'other'
  return 'other'
}

/** PDFs as they are; photos made small enough to email (JPEG, longest side 2200 px). */
export async function prepare(file: File): Promise<{ blob: Blob; name: string }> {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return { blob: file, name: file.name }
  if (!file.type.startsWith('image/')) throw new Error(t('Attach a PDF or a photo (JPEG or PNG)'))
  if ((file.type === 'image/jpeg' || file.type === 'image/png') && file.size < 2_500_000) return { blob: file, name: file.name }
  const bmp = await createImageBitmap(file).catch(() => { throw new Error(t('This photo format can’t be read here — save it as JPEG or PDF')) })
  const scale = Math.min(1, 2200 / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob>((ok, bad) => canvas.toBlob((b) => (b ? ok(b) : bad(new Error(t('Could not read the photo')))), 'image/jpeg', 0.82))
  return { blob, name: file.name.replace(/\.[^.]+$/, '') + '.jpg' }
}

/**
 * Documents of a load — rate con, BOL, POD — kept with the load; and its invoice: preview the PDF, email it to the
 * broker with the documents in the same PDF, and let the board remind the broker while it stays unpaid.
 */
export function LoadDocs({ load, state, api, toast, changed, demo, onPod }: {
  load: Load; state: CrmState; api: DocsApi; toast: (m: string) => void; changed: () => void; demo: boolean
  /** A POD was added to a load not delivered yet: the panel marks it delivered. */
  onPod?: () => void
}) {
  const files = (state.files ?? []).filter((f) => f.loadId === load.id)
  const sent = state.invoices?.find((i) => i.loadId === load.id)
  const [busy, setBusy] = useState('')
  const [drag, setDrag] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const nextKind = useRef<FileKind | null>(null)

  const add = async (list: FileList | File[], kind: FileKind | null) => {
    let pod = false
    for (const f of [...list]) {
      setBusy(t('Uploading {name}…', { name: f.name }))
      try {
        const { blob, name } = await prepare(f)
        if (blob.size > 10 * 1024 * 1024) throw new Error(t('{name} is over 10 MB', { name: f.name }))
        const k = kind ?? guessKind(f.name)
        await api.uploadFile(load.id, blob, name, k)
        if (k === 'pod') pod = true
      } catch (e) {
        toast((e as Error).message)
      }
    }
    setBusy('')
    if (pod && onPod) onPod()
    changed()
  }
  const pick = (kind: FileKind | null) => { nextKind.current = kind; picker.current?.click() }
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files.length) void add(e.dataTransfer.files, null) }

  return (
    <>
      <section>
        <h3>{t('Documents')}</h3>
        <div className={`dc-drop ${drag ? 'on' : ''}`} onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={onDrop}>
          {files.length > 0 && (
            <ul className="dc-list">
              {files.map((f) => (
                <li key={f.id}>
                  <span className={`dc-ico ${f.mime === 'application/pdf' ? 'pdf' : 'img'}`}>{f.mime === 'application/pdf' ? 'PDF' : 'IMG'}</span>
                  <a href={api.fileUrl(f.id)} target="_blank" rel="noopener" className="dc-name" title={f.name}>{f.name}</a>
                  <small>{size(f.size)} · {shortDate(f.createdAt.slice(0, 10))}</small>
                  <select aria-label={t('Document type')} value={f.kind} onChange={(e) => void api.setFileKind(f.id, e.target.value as FileKind).then(changed)}>
                    {FILE_KINDS.map(([id, label]) => <option key={id} value={id}>{t(label)}</option>)}
                  </select>
                  <button className="dc-x" title={t('Delete')} aria-label={t('Delete {name}', { name: f.name })}
                    onClick={() => { if (confirm(t('Delete {name}?', { name: f.name }))) void api.removeFile(f.id).then(changed) }}>×</button>
                </li>
              ))}
            </ul>
          )}
          <div className="dc-add">
            {(['ratecon', 'bol', 'pod'] as FileKind[]).map((k) => (
              <button key={k} type="button" disabled={!!busy} onClick={() => pick(k)}>+ {kindLabel(k)}{files.some((f) => f.kind === k) ? ' ✓' : ''}</button>
            ))}
            <span className="dc-hint">{busy || (demo ? t('Sign in to keep documents with your loads') : t('or drop PDFs and photos here'))}</span>
          </div>
          <input ref={picker} type="file" hidden multiple accept="application/pdf,image/*"
            onChange={(e) => { if (e.target.files?.length) void add(e.target.files, nextKind.current); e.target.value = '' }} />
        </div>
      </section>
      {isBroker(state) && <CarrierRcBox load={load} state={state} files={files} api={api} toast={toast} changed={changed} demo={demo} />}
      <InvoiceBox load={load} state={state} files={files} sent={sent} api={api} toast={toast} changed={changed} demo={demo} />
    </>
  )
}

function InvoiceBox({ load, state, files, sent, api, toast, changed, demo }: {
  load: Load; state: CrmState; files: CrmFile[]; sent: NonNullable<CrmState['invoices']>[number] | undefined
  api: DocsApi; toast: (m: string) => void; changed: () => void; demo: boolean
}) {
  const broker = isBroker(state)
  const carrier = state.carriers.find((c) => c.id === load.carrierId)
  // A brokerage bills its customer itself; the carrier's factoring company is the carrier's business. A load can be
  // paid its own way (QuickPay, direct, COD) whatever the carrier usually does.
  const pay = payOf(load, carrier)
  const factors = !broker && (load.payMethod ? pay === 'factoring' : !!carrier?.factoring || !!carrier?.factoringEmail)
  const acc = extras(load) + load.lumper
  /** Accessorials can be billed on their own invoice (-A) right when they happen, before the load is invoiced. */
  const [part, setPart] = useState<'all' | 'extras'>('all')
  const canSplit = !broker && acc > 0 && !load.extrasInvoicedOn && !load.invoicedOn
  /** Which form is open: the broker's invoice email, or the packet for the carrier's factoring company. */
  const [open, setOpen] = useState<'broker' | 'factor' | null>(null)
  const [to, setTo] = useState(() => sent?.sentTo ?? state.brokerEmails?.[load.broker.trim().toLowerCase()] ?? '')
  const [factor, setFactor] = useState(() => carrier?.factoring ?? '')
  const [factorTo, setFactorTo] = useState(() => carrier?.factoringEmail ?? '')
  const [copyCarrier, setCopyCarrier] = useState(true)
  const [attach, setAttach] = useState<Set<number>>(() => new Set(files.filter(forInvoice).map((f) => f.id)))
  const [remind, setRemind] = useState(true)
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  // Newly added rate con, BOL and POD are attached by default.
  const known = useRef(new Set(files.map((f) => f.id)))
  useEffect(() => {
    const fresh = files.filter((f) => !known.current.has(f.id))
    fresh.forEach((f) => known.current.add(f.id))
    if (fresh.length) setAttach((s) => new Set([...s, ...fresh.filter(forInvoice).map((f) => f.id)]))
  }, [files])
  const chosen = files.filter((f) => attach.has(f.id)).map((f) => f.id)
  const missing = !files.some((f) => f.kind === 'pod')
  const email = (v: string) => /^\S+@\S+\.\S{2,}$/.test(v.trim())

  const run = async (fn: () => Promise<{ number: string }>, done: (n: string) => string) => {
    setSending(true)
    try {
      const r = await fn()
      toast(done(r.number))
      setOpen(null)
      changed()
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setSending(false)
    }
  }
  const send = () => {
    if (!email(to)) return toast(broker ? t('Enter the customer’s billing email') : t('Enter the broker’s billing email'))
    void run(() => api.sendInvoice(load.id, { to: to.trim(), attach: chosen, remind, note: note.trim() || undefined, part }), (n) => t('Invoice {n} sent to {to}', { n, to: to.trim() }))
  }
  const sendFactor = () => {
    if (!factor.trim()) return toast(t('Enter the factoring company’s name'))
    if (!email(factorTo)) return toast(t('Enter the factoring company’s email for invoices'))
    const cc = copyCarrier && carrier?.email && email(carrier.email) ? [carrier.email] : []
    void run(() => api.sendFactoring!(load.id, { to: factorTo.trim(), factoring: factor.trim(), cc, attach: chosen, note: note.trim() || undefined, part }),
      (n) => t('Invoice {n} sent to {to}', { n, to: factor.trim() }))
  }
  const toggle = (which: 'broker' | 'factor') => {
    if (demo) return toast(which === 'factor' ? t('Sign in to send invoices to factoring') : broker ? t('Sign in to email invoices to customers') : t('Sign in to email invoices to brokers'))
    if (which === 'factor' && !carrier) return toast(t('Choose the carrier of this load first'))
    setOpen((x) => (x === which ? null : which))
  }

  const docsPicker = (
    <div className="iv-attach">
      <span>{t('Attach in the same PDF')}</span>
      {files.filter((f) => f.kind !== 'carrier_rc').length ? files.filter((f) => f.kind !== 'carrier_rc').map((f) => (
        <label key={f.id}>
          <input type="checkbox" checked={attach.has(f.id)} onChange={(e) => setAttach((s) => { const n = new Set(s); if (e.target.checked) n.add(f.id); else n.delete(f.id); return n })} />
          {kindLabel(f.kind)} · {f.name}
        </label>
      )) : <small>{t('No documents yet — add the rate con and POD above, they’re needed to get paid.')}</small>}
      {files.length > 0 && missing && <small className="warn">{open === 'factor' ? t('No POD among the documents — most factoring companies won’t pay without it.') : broker ? t('No POD among the documents — most customers won’t pay without it.') : t('No POD among the documents — most brokers won’t pay without it.')}</small>}
    </div>
  )
  const noteField = (
    <label className="ld-field">
      <span>{t('Note (optional)')}</span>
      <textarea className="ld-notes" rows={2} value={note} placeholder={open === 'factor' ? t('Anything for the factoring company') : broker ? t('Anything for the customer’s accounting') : t('Anything for the broker’s accounting')} onChange={(e) => setNote(e.target.value)} />
    </label>
  )
  const factorBtn = !broker && (api.sendFactoring || demo) ? (
    <button className={factors ? 'primary' : ''} onClick={() => toggle('factor')}>
      {factors && carrier?.factoring ? t('Send to {name}', { name: carrier.factoring }) : t('Send to factoring')}
    </button>
  ) : null

  return (
    <section>
      <h3>{t('Invoice')}</h3>
      {pay === 'cod' && !broker && <p className="iv-note"><Icon name="cash" size={15} /><span>{rich(t('Paid COD — the driver collects {sum} at delivery. No invoice to the broker is needed.'), { sum: <b>{usd(codPart(load))}</b> })}</span></p>}
      {pay !== 'cod' && codPart(load) > 0 && <p className="iv-note"><Icon name="cash" size={15} /><span>{rich(t('The driver collects {cod} COD; the invoice bills the rest: {rest}.'), { cod: <b>{usd(codPart(load))}</b>, rest: <b>{usd(billed(load))}</b> })}</span></p>}
      {factors && carrier?.factoringAuto && !sent && <p className="iv-note"><Icon name="zap" size={15} /><span>{t('Goes to {name} by itself as soon as the signed POD is added.', { name: carrier.factoring ?? '' })} <a className="help-link" href={lp('/help/factoring')} target="_blank" rel="noopener">{t('How it works')}</a></span></p>}
      {load.extrasInvoicedOn && <p className="iv-note ok"><Icon name="check" size={15} /><span>{t('Accessorials billed on their own invoice ({number}) on {date}. The main invoice bills the linehaul.', { number: `INV-${String(load.id).padStart(5, '0')}-A`, date: shortDate(load.extrasInvoicedOn) })}</span></p>}
      {canSplit && (
        <label className="iv-remind iv-part">
          <input type="checkbox" checked={part === 'extras'} onChange={(e) => setPart(e.target.checked ? 'extras' : 'all')} />
          {t('Bill only the accessorials now ({sum}: TONU, detention, winch, storage…) on a separate invoice — the linehaul goes later', { sum: usd(acc) })}
        </label>
      )}
      {sent && (
        <p className="iv-sent">
          {rich(t('✓ {number} sent to {to} on {date}'), { number: <b>{sent.number}</b>, to: sent.sentTo, date: shortDate(sent.sentAt.slice(0, 10)) })}
          {sent.reminders > 0 && ` · ${tn(sent.reminders, '{n} reminder sent', '{n} reminders sent')}`}
          {sent.sentTo !== carrier?.factoringEmail && (
            <label className="iv-remind">
              <input type="checkbox" checked={sent.remind} onChange={(e) => void api.setInvoiceReminders(load.id, e.target.checked).then(changed)} />
              {broker ? t('Remind the customer while unpaid') : t('Remind the broker while unpaid')}
            </label>
          )}
        </p>
      )}
      <div className="iv-actions">
        <a className={`btn ${demo ? 'disabled' : ''}`} href={demo ? undefined : api.invoicePdfUrl(load.id, chosen, part)} target="_blank" rel="noopener"
          onClick={(e) => { if (demo) { e.preventDefault(); toast(t('Sign in to make invoices')) } }}>{t('Preview PDF')}</a>
        {factors && factorBtn}
        <button className={factors ? '' : 'primary'} onClick={() => toggle('broker')}>
          {part === 'extras' ? (broker ? t('Email accessorials invoice to customer') : t('Email accessorials invoice to broker'))
            : sent && !factors ? t('Send again') : broker ? t('Email invoice to customer') : t('Email invoice to broker')}
        </button>
        {!factors && factorBtn}
      </div>
      {open === 'broker' && (
        <div className="iv-form">
          <label className="ld-field">
            <span>{broker ? t('Customer billing email') : t('Broker billing email')}</span>
            <div className="ld-input"><input type="email" value={to} placeholder="ap@broker.com" onChange={(e) => setTo(e.target.value)} autoFocus /></div>
          </label>
          {docsPicker}
          {noteField}
          <label className="iv-remind">
            <input type="checkbox" checked={remind} onChange={(e) => setRemind(e.target.checked)} />
            {broker ? t('Remind the customer if unpaid after 30 days (up to 3 polite emails, a week apart; replies come to you)') : t('Remind the broker if unpaid after 30 days (up to 3 polite emails, a week apart; replies come to you)')}
          </label>
          <div className="iv-actions">
            <button className="ghost" onClick={() => setOpen(null)}>{t('Cancel')}</button>
            <button className="primary" disabled={sending} onClick={send}>{sending ? t('Sending…') : t('Send invoice')}</button>
          </div>
          <small className="iv-small">{broker
            ? t('Sent from HaulPanel in {company}’s name; the customer’s replies go to {email}.', { company: state.company?.name || t('your company'), email: state.user.email })
            : t('Sent from HaulPanel in {company}’s name; the broker’s replies go to {email}.', { company: carrier?.name || t('your company'), email: state.user.email })} {part === 'extras' ? t('The load stays as it is; its main invoice will bill the linehaul.') : t('The load is marked invoiced.')}</small>
        </div>
      )}
      {open === 'factor' && (
        <div className="iv-form">
          <div className="iv-row">
            <label className="ld-field">
              <span>{t('Factoring company')}</span>
              <div className="ld-input"><input value={factor} placeholder="RTS Financial" onChange={(e) => setFactor(e.target.value)} autoFocus={!factor} /></div>
            </label>
            <label className="ld-field">
              <span>{t('Their email for invoices')}</span>
              <div className="ld-input"><input type="email" value={factorTo} placeholder="invoices@factor.com" onChange={(e) => setFactorTo(e.target.value)} autoFocus={!!factor} /></div>
            </label>
          </div>
          {!carrier?.factoringEmail && <small className="iv-small">{carrier ? t('It’s in the carrier’s factoring portal or welcome email (often “submit invoices to …”). Saved on {name} for next time.', { name: carrier.name }) : t('It’s in the carrier’s factoring portal or welcome email (often “submit invoices to …”). Saved on the carrier for next time.')}</small>}
          {docsPicker}
          {noteField}
          {carrier?.email && (
            <label className="iv-remind">
              <input type="checkbox" checked={copyCarrier} onChange={(e) => setCopyCarrier(e.target.checked)} />
              {t('Copy the carrier ({email})', { email: carrier.email })}
            </label>
          )}
          {carrier && api.setFactoringAuto && (
            <label className="iv-remind">
              <input type="checkbox" checked={!!carrier.factoringAuto} onChange={(e) => void api.setFactoringAuto!(carrier, e.target.checked).then(changed)} />
              {t('From now on, send {name}’s packets by themselves when the signed POD is added', { name: carrier.name })}
            </label>
          )}
          <div className="iv-actions">
            <button className="ghost" onClick={() => setOpen(null)}>{t('Cancel')}</button>
            <button className="primary" disabled={sending} onClick={sendFactor}>{sending ? t('Sending…') : factor.trim() ? t('Send to {name}', { name: factor.trim() }) : t('Send to factoring')}</button>
          </div>
          <small className="iv-small">{t('One PDF: the invoice (“Remit payment to {name}”), then the documents you picked. The load is marked invoiced; the factoring company collects from the broker, so no reminders go to the broker.', { name: factor.trim() || 'the factoring company' })}</small>
        </div>
      )}
    </section>
  )
}

/**
 * Brokerage boards: the rate confirmation for the carrier booked on the load — preview the PDF, email it to the
 * carrier (a copy is kept with the load). It needs the carrier and the carrier pay.
 */
function CarrierRcBox({ load, state, files, api, toast, changed, demo }: {
  load: Load; state: CrmState; files: CrmFile[]; api: DocsApi; toast: (m: string) => void; changed: () => void; demo: boolean
}) {
  const carrier = state.carriers.find((c) => c.id === load.carrierId)
  const sent = files.filter((f) => f.kind === 'carrier_rc').sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  const [open, setOpen] = useState(false)
  const [to, setTo] = useState(carrier?.email ?? '')
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  useEffect(() => { setTo(carrier?.email ?? '') }, [carrier?.id, carrier?.email])
  const missing = !carrier ? t('Pick the carrier above first') : !(load.carrierPay && load.carrierPay > 0) ? t('Enter the carrier pay first') : ''
  const send = async () => {
    if (!api.sendCarrierRc) return
    if (!/^\S+@\S+\.\S{2,}$/.test(to.trim())) return toast(t('Enter the carrier’s email'))
    setSending(true)
    try {
      const r = await api.sendCarrierRc(load.id, to.trim(), note.trim() || undefined)
      toast(t('Rate con {n} sent to {to}', { n: r.number, to: r.to }))
      setOpen(false)
      changed()
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setSending(false)
    }
  }
  return (
    <section>
      <h3>{t('Rate con to the carrier')}</h3>
      {sent && <p className="iv-sent">{t('✓ Sent {date}', { date: shortDate(sent.createdAt.slice(0, 10)) })} · <a href={api.fileUrl(sent.id)} target="_blank" rel="noopener">{sent.name}</a></p>}
      <div className="iv-actions">
        <a className={`btn ${demo || missing ? 'disabled' : ''}`} href={demo || missing || !api.carrierRcUrl ? undefined : api.carrierRcUrl(load.id)} target="_blank" rel="noopener"
          onClick={(e) => { if (demo || missing) { e.preventDefault(); toast(demo ? t('Sign in to make rate cons') : missing) } }}>{t('Preview PDF')}</a>
        <button className={sent ? '' : 'primary'} onClick={() => { if (demo) return toast(t('Sign in to send rate cons')); if (missing) return toast(missing); setOpen((x) => !x) }}>
          {sent ? t('Send again') : carrier ? t('Email to {name}', { name: carrier.name }) : t('Email to the carrier')}
        </button>
      </div>
      {!sent && <small className="iv-small">{missing || `${carrier!.name} · ${usd(load.carrierPay ?? 0)} · ${t('the customer never sees this document')}`}</small>}
      {open && (
        <div className="iv-form">
          <label className="ld-field">
            <span>{t('Carrier email')}</span>
            <div className="ld-input"><input type="email" value={to} placeholder="dispatch@carrier.com" onChange={(e) => setTo(e.target.value)} autoFocus /></div>
          </label>
          <label className="ld-field">
            <span>{t('Note (optional)')}</span>
            <textarea className="ld-notes" rows={2} value={note} placeholder={t('Appointment, contact at pickup…')} onChange={(e) => setNote(e.target.value)} />
          </label>
          <div className="iv-actions">
            <button className="ghost" onClick={() => setOpen(false)}>{t('Cancel')}</button>
            <button className="primary" disabled={sending} onClick={() => void send()}>{sending ? t('Sending…') : t('Send rate con')}</button>
          </div>
          <small className="iv-small">{t('One PDF with the lane, dates, carrier pay and the load notes as instructions, and a line for the carrier to sign. Replies go to {email}; a copy is kept with the load.', { email: state.user.email })}</small>
        </div>
      )}
    </section>
  )
}
