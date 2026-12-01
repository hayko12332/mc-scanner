import { useRef, useState } from 'react'
import { CARRIER_FILE_KINDS, CREDIT_PROVIDERS, creditProviderFor, daysBetween, shortDate, today, type CreditProvider, type CrmCarrier, type CrmFile, type CrmState, type FileKind } from '../../lib/crm'
import { prepare } from './LoadDocs'

// A carrier's paperwork in one place: W-9, certificate of insurance (COI) with its expiry date, MC authority letter,
// dispatch agreement. Brokers ask for these to set the carrier up; the "setup packet" is all of them in one PDF,
// downloaded or emailed. The owner gets an email 30, 7 and 1 day before the COI runs out.

export interface CarrierDocsApi {
  upload: (carrierId: number, f: Blob, name: string, kind: FileKind, expires?: string) => Promise<CrmFile & { insuranceExpires: string | null }>
  remove: (fileId: number) => Promise<unknown>
  fileUrl: (fileId: number) => string
  packetUrl: (carrierId: number) => string
  sendPacket: (carrierId: number, to: string, note?: string) => Promise<unknown>
  /** Automatic broker credit checks through the carrier's factor. */
  setCreditLink?: (carrierId: number, v: { provider: CreditProvider; apiKey?: string; username?: string; password?: string }) => Promise<{ ready: boolean }>
  removeCreditLink?: (carrierId: number) => Promise<unknown>
}

const kindName = (k: string) => CARRIER_FILE_KINDS.find(([id]) => id === k)?.[1] ?? 'Other'

/** "COI till Mar 3", red when it runs out within a week. */
export function coiStatus(c: CrmCarrier): { text: string; tone: '' | 'warn' | 'bad' } {
  if (!c.insuranceExpires) return { text: 'No COI date', tone: '' }
  const left = daysBetween(today(), c.insuranceExpires)
  if (left < 0) return { text: `COI expired ${shortDate(c.insuranceExpires)}`, tone: 'bad' }
  if (left <= 7) return { text: `COI ends in ${left} ${left === 1 ? 'day' : 'days'}`, tone: 'bad' }
  if (left <= 30) return { text: `COI ends ${shortDate(c.insuranceExpires)}`, tone: 'warn' }
  return { text: `COI till ${shortDate(c.insuranceExpires)}`, tone: '' }
}

export function CarrierDocs({ carrier, state, api, save, toast, changed, broker }: {
  carrier: CrmCarrier; state: CrmState; api?: CarrierDocsApi; save: (patch: Partial<CrmCarrier>) => void
  toast: (m: string) => void; changed: () => void; broker: boolean
}) {
  const files = (state.files ?? []).filter((f) => f.carrierId === carrier.id && f.loadId == null)
  const [kind, setKind] = useState<FileKind>(() => (files.some((f) => f.kind === 'w9') ? 'coi' : 'w9'))
  const [busy, setBusy] = useState('')
  const [to, setTo] = useState('')
  const [sendOpen, setSendOpen] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const missing = (['w9', 'coi', 'authority'] as const).filter((k) => !files.some((f) => f.kind === k))

  const upload = async (f: File) => {
    if (!api) return toast('Sign in to keep carrier documents')
    setBusy('upload')
    try {
      const p = await prepare(f)
      const r = await api.upload(carrier.id, p.blob, p.name, kind)
      toast(kind === 'coi' ? (r.insuranceExpires ? `COI saved — insurance runs till ${shortDate(r.insuranceExpires)}; we’ll email you before it ends` : 'COI saved — enter its expiry date so we can remind you') : `${kindName(kind)} saved`)
      changed()
      const next = (['w9', 'coi', 'authority', 'agreement'] as FileKind[]).find((k) => k !== kind && !files.some((x) => x.kind === k))
      if (next) setKind(next)
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setBusy('')
    }
  }
  const send = async () => {
    if (!api) return
    if (!/^\S+@\S+\.\S{2,}$/.test(to.trim())) return toast('Enter the broker’s email for carrier setup')
    setBusy('send')
    try { await api.sendPacket(carrier.id, to.trim()); toast(`Setup packet sent to ${to.trim()}`); setSendOpen(false) } catch (e) { toast((e as Error).message) } finally { setBusy('') }
  }
  const st = coiStatus(carrier)

  return (
    <div className="cd">
      <div className="cd-col">
        <h4>Documents</h4>
        {files.length ? (
          <ul className="cd-files">
            {files.map((f) => (
              <li key={f.id}>
                <b>{kindName(f.kind)}</b>
                <a href={api?.fileUrl(f.id)} target="_blank" rel="noopener">{f.name}</a>
                <small>{shortDate(f.createdAt.slice(0, 10))}</small>
                {api && <button className="fl-x" aria-label={`Delete ${f.name}`} onClick={() => confirm(`Delete ${f.name}?`) && void api.remove(f.id).then(changed)}>×</button>}
              </li>
            ))}
          </ul>
        ) : <p className="pv-muted">No documents yet.</p>}
        {missing.length > 0 && <p className="ld-hint">Brokers ask for: {missing.map(kindName).join(', ')}.</p>}
        <div className="cd-up">
          <select aria-label="Document type" value={kind} onChange={(e) => setKind(e.target.value as FileKind)}>
            {CARRIER_FILE_KINDS.map(([id, t]) => <option key={id} value={id}>{t}</option>)}
          </select>
          <button disabled={!!busy} onClick={() => picker.current?.click()}>{busy === 'upload' ? 'Uploading…' : '+ Add file'}</button>
          <input ref={picker} type="file" hidden accept="application/pdf,image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = '' }} />
        </div>
      </div>

      <div className="cd-col">
        <h4>Insurance</h4>
        <label className="ld-field">
          <span>COI expires on</span>
          <div className="ld-input"><input type="date" value={carrier.insuranceExpires ?? ''} onChange={(e) => save({ insuranceExpires: e.target.value || null })} /></div>
          <small className={st.tone}>{carrier.insuranceExpires ? `${st.text} · you get an email 30, 7 and 1 day before` : 'Add the COI (AI reads the date) or type it — we email you before it runs out'}</small>
        </label>
        {!broker && (
          <label className="iv-remind">
            <input type="checkbox" checked={!!carrier.factoringAuto} disabled={!carrier.factoring || !carrier.factoringEmail}
              onChange={(e) => save({ factoringAuto: e.target.checked })} />
            {carrier.factoring && carrier.factoringEmail
              ? <>Send the invoice packet to <b>{carrier.factoring}</b> by itself as soon as the signed POD is added (otherwise: the button on the load)</>
              : <>Automatic sending to factoring: send one packet to the factoring company from a load first (it saves their email)</>}
          </label>
        )}
        {!broker && (
          <label className="ld-field">
            <span>Dispatch fee is taken from</span>
            <div className="ld-input">
              <select value={carrier.feeBase ?? 'gross'} onChange={(e) => save({ feeBase: e.target.value as 'gross' | 'linehaul' })}>
                <option value="gross">Whole gross (rate + accessorials)</option>
                <option value="linehaul">Linehaul rate only (no TONU, detention, winch, storage…)</option>
              </select>
            </div>
          </label>
        )}
      </div>

      <div className="cd-col">
        <h4>Setup packet for brokers</h4>
        <p className="pv-muted">{files.length ? `${files.length} ${files.length === 1 ? 'document' : 'documents'} in one PDF — W-9 first, then authority, COI, agreement.` : 'Add the W-9, COI and authority letter first.'}</p>
        <div className="cd-up">
          <a className={`btn ${files.length && api ? '' : 'disabled'}`} href={files.length && api ? api.packetUrl(carrier.id) : undefined} target="_blank" rel="noopener">Download PDF</a>
          <button disabled={!files.length || !api} onClick={() => setSendOpen((x) => !x)}>Email to a broker</button>
        </div>
        {!broker && <CreditLinkBox carrier={carrier} state={state} api={api} toast={toast} changed={changed} />}
        {sendOpen && (
          <div className="cd-up">
            <input type="email" aria-label="Broker email" placeholder="carriers@broker.com" value={to} onChange={(e) => setTo(e.target.value)} autoFocus
              onKeyDown={(e) => { if (e.key === 'Enter') void send() }} />
            <button className="primary" disabled={busy === 'send'} onClick={() => void send()}>{busy === 'send' ? 'Sending…' : 'Send'}</button>
          </div>
        )}
      </div>
    </div>
  )
}

/** The carrier's connection to its factoring company, so a broker's credit is checked by itself on each load. */
function CreditLinkBox({ carrier, state, api, toast, changed }: { carrier: CrmCarrier; state: CrmState; api?: CarrierDocsApi; toast: (m: string) => void; changed: () => void }) {
  const link = state.factorLinks?.find((l) => l.carrierId === carrier.id)
  const [provider, setProvider] = useState<CreditProvider>(() => link?.provider ?? creditProviderFor(carrier.factoring) ?? 'otr')
  const [open, setOpen] = useState(false)
  const [key, setKey] = useState('')
  const [user, setUser] = useState('')
  const [pass, setPass] = useState('')
  const [busy, setBusy] = useState(false)
  const name = CREDIT_PROVIDERS.find(([p]) => p === provider)![1]
  const connect = async () => {
    if (!api?.setCreditLink) return toast('Sign in to connect factoring')
    setBusy(true)
    try {
      const r = await api.setCreditLink(carrier.id, provider === 'otr' ? { provider, username: user.trim(), password: pass } : { provider, apiKey: key.trim() })
      toast(r.ready ? `${name} connected — broker credit is checked on each load` : `${name} saved — checks start once ${name} turns on HaulPanel’s access`)
      setOpen(false); setKey(''); setPass(''); changed()
    } catch (e) { toast((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="cd-credit">
      <h4>Broker credit checks</h4>
      {link ? (
        <p className={link.status === 'error' ? 'bad' : ''}>
          {link.status === 'error' ? `⚠ ${link.error}` : `✓ Connected to ${CREDIT_PROVIDERS.find(([p]) => p === link.provider)?.[1]} — each load’s broker is checked by itself`}
          {link.checkedAt ? ` · last check ${shortDate(link.checkedAt.slice(0, 10))}` : ''}{' '}
          <button className="w-link" onClick={() => setOpen((x) => !x)}>Change</button>{' '}
          <button className="w-link" onClick={() => api?.removeCreditLink && confirm('Disconnect?') && void api.removeCreditLink(carrier.id).then(changed)}>Disconnect</button>
        </p>
      ) : (
        <p className="pv-muted">OTR Solutions, Denim and HaulPay answer automatically. Other factors (RTS, Triumph, Apex…): check in their portal and save the answer on the load.{' '}
          {!open && <button className="w-link" onClick={() => setOpen(true)}>Connect</button>}</p>
      )}
      {open && (
        <div className="cd-up cd-credit-form">
          <select aria-label="Factoring company" value={provider} onChange={(e) => setProvider(e.target.value as CreditProvider)}>
            {CREDIT_PROVIDERS.map(([p, n]) => <option key={p} value={p}>{n}</option>)}
          </select>
          {provider === 'otr' ? <>
            <input aria-label="OTR username" placeholder="OTR username" autoComplete="off" value={user} onChange={(e) => setUser(e.target.value)} />
            <input aria-label="OTR password" type="password" placeholder="OTR password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} />
          </> : <input aria-label="API key" placeholder="API key" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} />}
          <button className="primary" disabled={busy} onClick={() => void connect()}>{busy ? 'Checking…' : 'Connect'}</button>
          <small className="pv-muted">{CREDIT_PROVIDERS.find(([p]) => p === provider)![2]}. Stored encrypted; used only to ask about brokers.</small>
        </div>
      )}
    </div>
  )
}
