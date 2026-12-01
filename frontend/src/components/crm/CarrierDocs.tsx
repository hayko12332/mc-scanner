import { useRef, useState } from 'react'
import { CARRIER_FILE_KINDS, CREDIT_PROVIDERS, creditProviderFor, daysBetween, shortDate, today, type CreditProvider, type CrmCarrier, type CrmFile, type CrmState, type FileKind } from '../../lib/crm'
import { Icon } from '../Icon'
import { HelpLink } from './LoadExtras'
import { prepare } from './LoadDocs'

// A carrier's paperwork and money settings in one place: W-9, certificate of insurance (COI) with its expiry date,
// MC authority letter, dispatch agreement; the setup packet for brokers (all of them in one PDF); the factoring
// company (send packets by themselves after the POD, broker credit checks); and what the dispatch fee is taken from.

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
const PACKET: FileKind[] = ['w9', 'coi', 'authority', 'agreement']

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
  const [busy, setBusy] = useState('')
  const [to, setTo] = useState('')
  const [sendOpen, setSendOpen] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const kindRef = useRef<FileKind>('w9')
  const pick = (k: FileKind) => { kindRef.current = k; picker.current?.click() }

  const upload = async (f: File) => {
    if (!api) return toast('Sign in to keep carrier documents')
    const kind = kindRef.current
    setBusy(kind)
    try {
      const p = await prepare(f)
      const r = await api.upload(carrier.id, p.blob, p.name, kind)
      toast(kind === 'coi' ? (r.insuranceExpires ? `COI saved — insurance runs till ${shortDate(r.insuranceExpires)}; we’ll email you before it ends` : 'COI saved — enter its expiry date so we can remind you') : `${kindName(kind)} saved`)
      changed()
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
    try { await api.sendPacket(carrier.id, to.trim()); toast(`Setup packet sent to ${to.trim()}`); setSendOpen(false); setTo('') } catch (e) { toast((e as Error).message) } finally { setBusy('') }
  }
  const st = coiStatus(carrier)
  const others = files.filter((f) => !PACKET.includes(f.kind))

  return (
    <div className="cd">
      <div className="cd-card">
        <div className="cd-head"><b>Papers</b><HelpLink topic="carrier-documents" /></div>
        <ul className="cd-check">
          {[...PACKET, ...(others.length ? ['other' as FileKind] : [])].map((k) => {
            const have = files.filter((f) => f.kind === k)
            return (
              <li key={k} className={have.length ? 'done' : ''}>
                <span className="cd-dot">{have.length ? <Icon name="check" size={12} /> : null}</span>
                <span className="cd-name">{kindName(k)}</span>
                <span className="cd-files">
                  {have.map((f) => (
                    <span key={f.id} className="cd-file">
                      <a href={api?.fileUrl(f.id)} target="_blank" rel="noopener" title={`${f.name} · added ${shortDate(f.createdAt.slice(0, 10))}`}>{f.name}</a>
                      {api && <button className="x-btn" aria-label={`Delete ${f.name}`} onClick={() => confirm(`Delete ${f.name}?`) && void api.remove(f.id).then(changed)}><Icon name="x" size={12} /></button>}
                    </span>
                  ))}
                </span>
                {k !== 'other' && <button className="btn-sm ghost" disabled={!!busy} onClick={() => pick(k)}>{busy === k ? 'Uploading…' : have.length ? 'Replace' : 'Upload'}</button>}
              </li>
            )
          })}
        </ul>
        <input ref={picker} type="file" hidden accept="application/pdf,image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = '' }} />
        <div className="cd-foot">
          <a className={`btn btn-xs ${files.length && api ? '' : 'disabled'}`} href={files.length && api ? api.packetUrl(carrier.id) : undefined} target="_blank" rel="noopener"><Icon name="download" size={13} />Setup packet PDF</a>
          <button className="btn-sm" disabled={!files.length || !api} onClick={() => setSendOpen((x) => !x)}><Icon name="mail" size={13} />Email to a broker</button>
        </div>
        {sendOpen && (
          <div className="cd-send">
            <div className="ld-input"><input type="email" aria-label="Broker email" placeholder="carriers@broker.com" value={to} onChange={(e) => setTo(e.target.value)} autoFocus
              onKeyDown={(e) => { if (e.key === 'Enter') void send() }} /></div>
            <button className="primary" disabled={busy === 'send'} onClick={() => void send()}>{busy === 'send' ? 'Sending…' : 'Send'}</button>
          </div>
        )}
      </div>

      <div className="cd-card">
        <div className="cd-head"><b>Insurance{!broker ? ' & fee' : ''}</b></div>
        <label className="ld-field">
          <span>COI expires on</span>
          <div className="ld-input"><input type="date" value={carrier.insuranceExpires ?? ''} onChange={(e) => save({ insuranceExpires: e.target.value || null })} /></div>
          <small className={st.tone}>{carrier.insuranceExpires ? 'You get an email 30, 7 and 1 day before it runs out' : 'Upload the COI (AI reads the date) or type it'}</small>
        </label>
        {!broker && (
          <label className="ld-field">
            <span>Dispatch fee is taken from</span>
            <div className="ld-input">
              <select value={carrier.feeBase ?? 'gross'} onChange={(e) => save({ feeBase: e.target.value as 'gross' | 'linehaul' })}>
                <option value="gross">Whole gross (rate + accessorials)</option>
                <option value="linehaul">Linehaul rate only</option>
              </select>
            </div>
            <small>{carrier.feeBase === 'linehaul' ? 'TONU, detention, winch, storage and other charges don’t count toward the fee.' : 'Every charge on the load counts toward the fee.'}</small>
          </label>
        )}
      </div>

      {!broker && (
        <div className="cd-card">
          <div className="cd-head"><b>Factoring{carrier.factoring ? ` · ${carrier.factoring}` : ''}</b><HelpLink topic="factoring" /></div>
          <label className={`cd-toggle ${!carrier.factoring || !carrier.factoringEmail ? 'off' : ''}`}>
            <input type="checkbox" checked={!!carrier.factoringAuto} disabled={!carrier.factoring || !carrier.factoringEmail} onChange={(e) => save({ factoringAuto: e.target.checked })} />
            <span>
              <b>Send invoices by themselves</b>
              <small>{carrier.factoring && carrier.factoringEmail
                ? `The packet goes to ${carrier.factoringEmail} as soon as the signed POD is added. Off: the button on the load.`
                : 'Send one packet to the factoring company from a load first — it saves their email.'}</small>
            </span>
          </label>
          <CreditLinkBox carrier={carrier} state={state} api={api} toast={toast} changed={changed} />
        </div>
      )}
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
  const name = (p: CreditProvider) => CREDIT_PROVIDERS.find(([x]) => x === p)![1]
  const connect = async () => {
    if (!api?.setCreditLink) return toast('Sign in to connect factoring')
    setBusy(true)
    try {
      const r = await api.setCreditLink(carrier.id, provider === 'otr' ? { provider, username: user.trim(), password: pass } : { provider, apiKey: key.trim() })
      toast(r.ready ? `${name(provider)} connected — broker credit is checked on each load` : `${name(provider)} saved — checks start once ${name(provider)} turns on HaulPanel’s access`)
      setOpen(false); setKey(''); setPass(''); changed()
    } catch (e) { toast((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="cd-credit">
      <div className="cd-sub"><b>Broker credit checks</b><HelpLink topic="broker-credit-checks" label="Setup guide" /></div>
      {link ? (
        <div className={`cd-status ${link.status === 'error' ? 'bad' : 'ok'}`}>
          <Icon name={link.status === 'error' ? 'alert' : 'check'} size={14} />
          <span>{link.status === 'error' ? link.error : `Connected to ${name(link.provider)}. Each load’s broker is checked by itself.`}{link.checkedAt ? <small> Last check {shortDate(link.checkedAt.slice(0, 10))}.</small> : null}</span>
          <span className="cd-status-act">
            <button className="link-btn" onClick={() => setOpen((x) => !x)}>Change</button>
            <button className="link-btn" onClick={() => api?.removeCreditLink && confirm('Disconnect?') && void api.removeCreditLink(carrier.id).then(changed)}>Disconnect</button>
          </span>
        </div>
      ) : !open && (
        <p className="cd-note">OTR Solutions, Denim and HaulPay answer by themselves. With other factors, save their answer on the load. <button className="link-btn" onClick={() => setOpen(true)}>Connect</button></p>
      )}
      {open && (
        <div className="cd-form">
          <label className="ld-field"><span>Factoring company</span>
            <div className="ld-input"><select value={provider} onChange={(e) => setProvider(e.target.value as CreditProvider)}>{CREDIT_PROVIDERS.map(([p, n]) => <option key={p} value={p}>{n}</option>)}</select></div>
          </label>
          {provider === 'otr' ? (
            <div className="ld-grid">
              <label className="ld-field"><span>OTR username</span><div className="ld-input"><input autoComplete="off" value={user} onChange={(e) => setUser(e.target.value)} /></div></label>
              <label className="ld-field"><span>OTR password</span><div className="ld-input"><input type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} /></div></label>
            </div>
          ) : (
            <label className="ld-field"><span>API key</span><div className="ld-input"><input autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} /></div></label>
          )}
          <small className="cd-note">{CREDIT_PROVIDERS.find(([p]) => p === provider)![2]}. Stored encrypted, used only to ask about brokers.</small>
          <div className="cd-form-foot">
            <button className="ghost" onClick={() => setOpen(false)}>Cancel</button>
            <button className="primary" disabled={busy} onClick={() => void connect()}>{busy ? 'Checking…' : 'Connect'}</button>
          </div>
        </div>
      )}
    </div>
  )
}
