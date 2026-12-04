import { useRef, useState } from 'react'
import { CARRIER_FILE_KINDS, CREDIT_PROVIDERS, creditProviderFor, daysBetween, shortDate, today, type CreditProvider, type CrmCarrier, type CrmFile, type CrmState, type FileKind } from '../../lib/crm'
import { t, tn } from '../../i18n'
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

const kindName = (k: string) => CARRIER_FILE_KINDS.find(([id]) => id === k)?.[1] ?? t('Other')
const PACKET: FileKind[] = ['w9', 'coi', 'authority', 'agreement']

/** "COI till Mar 3", red when it runs out within a week. */
export function coiStatus(c: CrmCarrier): { text: string; tone: '' | 'warn' | 'bad' } {
  if (!c.insuranceExpires) return { text: t('No COI date'), tone: '' }
  const left = daysBetween(today(), c.insuranceExpires)
  if (left < 0) return { text: t('COI expired {date}', { date: shortDate(c.insuranceExpires) }), tone: 'bad' }
  if (left <= 7) return { text: tn(left, 'COI ends in {n} day', 'COI ends in {n} days'), tone: 'bad' }
  if (left <= 30) return { text: t('COI ends {date}', { date: shortDate(c.insuranceExpires) }), tone: 'warn' }
  return { text: t('COI till {date}', { date: shortDate(c.insuranceExpires) }), tone: '' }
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
    if (!api) return toast(t('Sign in to keep carrier documents'))
    const kind = kindRef.current
    setBusy(kind)
    try {
      const p = await prepare(f)
      const r = await api.upload(carrier.id, p.blob, p.name, kind)
      toast(kind === 'coi'
        ? (r.insuranceExpires ? t('COI saved — insurance runs till {date}; we’ll email you before it ends', { date: shortDate(r.insuranceExpires) }) : t('COI saved — enter its expiry date so we can remind you'))
        : t('{kind} saved', { kind: kindName(kind) }))
      changed()
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setBusy('')
    }
  }
  const send = async () => {
    if (!api) return
    if (!/^\S+@\S+\.\S{2,}$/.test(to.trim())) return toast(t('Enter the broker’s email for carrier setup'))
    setBusy('send')
    try { await api.sendPacket(carrier.id, to.trim()); toast(t('Setup packet sent to {email}', { email: to.trim() })); setSendOpen(false); setTo('') } catch (e) { toast((e as Error).message) } finally { setBusy('') }
  }
  const st = coiStatus(carrier)
  const others = files.filter((f) => !PACKET.includes(f.kind))

  return (
    <div className="cd">
      <div className="cd-card">
        <div className="cd-head"><b>{t('Papers')}</b><HelpLink topic="carrier-documents" /></div>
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
                      <a href={api?.fileUrl(f.id)} target="_blank" rel="noopener" title={t('{name} · added {date}', { name: f.name, date: shortDate(f.createdAt.slice(0, 10)) })}>{f.name}</a>
                      {api && <button className="x-btn" aria-label={t('Delete {name}', { name: f.name })} onClick={() => confirm(t('Delete {name}?', { name: f.name })) && void api.remove(f.id).then(changed)}><Icon name="x" size={12} /></button>}
                    </span>
                  ))}
                </span>
                {k !== 'other' && <button className="btn-sm ghost" disabled={!!busy} onClick={() => pick(k)}>{busy === k ? t('Uploading…') : have.length ? t('Replace') : t('Upload')}</button>}
              </li>
            )
          })}
        </ul>
        <input ref={picker} type="file" hidden accept="application/pdf,image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = '' }} />
        <div className="cd-foot">
          <a className={`btn btn-xs ${files.length && api ? '' : 'disabled'}`} href={files.length && api ? api.packetUrl(carrier.id) : undefined} target="_blank" rel="noopener"><Icon name="download" size={13} />{t('Setup packet PDF')}</a>
          <button className="btn-sm" disabled={!files.length || !api} onClick={() => setSendOpen((x) => !x)}><Icon name="mail" size={13} />{t('Email to a broker')}</button>
        </div>
        {sendOpen && (
          <div className="cd-send">
            <div className="ld-input"><input type="email" aria-label={t('Broker email')} placeholder="carriers@broker.com" value={to} onChange={(e) => setTo(e.target.value)} autoFocus
              onKeyDown={(e) => { if (e.key === 'Enter') void send() }} /></div>
            <button className="primary" disabled={busy === 'send'} onClick={() => void send()}>{busy === 'send' ? t('Sending…') : t('Send')}</button>
          </div>
        )}
      </div>

      <div className="cd-card">
        <div className="cd-head"><b>{broker ? t('Insurance') : t('Insurance & fee')}</b></div>
        <label className="ld-field">
          <span>{t('COI expires on')}</span>
          <div className="ld-input"><input type="date" value={carrier.insuranceExpires ?? ''} onChange={(e) => save({ insuranceExpires: e.target.value || null })} /></div>
          <small className={st.tone}>{carrier.insuranceExpires ? t('You get an email 30, 7 and 1 day before it runs out') : t('Upload the COI (AI reads the date) or type it')}</small>
        </label>
        {!broker && (
          <label className="ld-field">
            <span>{t('Dispatch fee is taken from')}</span>
            <div className="ld-input">
              <select value={carrier.feeBase ?? 'gross'} onChange={(e) => save({ feeBase: e.target.value as 'gross' | 'linehaul' })}>
                <option value="gross">{t('Whole gross (rate + accessorials)')}</option>
                <option value="linehaul">{t('Linehaul rate only')}</option>
              </select>
            </div>
            <small>{carrier.feeBase === 'linehaul' ? t('TONU, detention, winch, storage and other charges don’t count toward the fee.') : t('Every charge on the load counts toward the fee.')}</small>
          </label>
        )}
      </div>

      {!broker && (
        <div className="cd-card">
          <div className="cd-head"><b>{t('Factoring')}{carrier.factoring ? ` · ${carrier.factoring}` : ''}</b><HelpLink topic="factoring" /></div>
          <label className={`cd-toggle ${!carrier.factoring || !carrier.factoringEmail ? 'off' : ''}`}>
            <input type="checkbox" checked={!!carrier.factoringAuto} disabled={!carrier.factoring || !carrier.factoringEmail} onChange={(e) => save({ factoringAuto: e.target.checked })} />
            <span>
              <b>{t('Send invoices by themselves')}</b>
              <small>{carrier.factoring && carrier.factoringEmail
                ? t('The packet goes to {email} as soon as the signed POD is added. Off: the button on the load.', { email: carrier.factoringEmail })
                : t('Send one packet to the factoring company from a load first — it saves their email.')}</small>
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
    if (!api?.setCreditLink) return toast(t('Sign in to connect factoring'))
    setBusy(true)
    try {
      const r = await api.setCreditLink(carrier.id, provider === 'otr' ? { provider, username: user.trim(), password: pass } : { provider, apiKey: key.trim() })
      toast(r.ready ? t('{name} connected — broker credit is checked on each load', { name: name(provider) }) : t('{name} saved — checks start once {name} turns on HaulPanel’s access', { name: name(provider) }))
      setOpen(false); setKey(''); setPass(''); changed()
    } catch (e) { toast((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="cd-credit">
      <div className="cd-sub"><b>{t('Broker credit checks')}</b><HelpLink topic="broker-credit-checks" label={t('Setup guide')} /></div>
      {link ? (
        <div className={`cd-status ${link.status === 'error' ? 'bad' : 'ok'}`}>
          <Icon name={link.status === 'error' ? 'alert' : 'check'} size={14} />
          <span>{link.status === 'error' ? link.error : t('Connected to {name}. Each load’s broker is checked by itself.', { name: name(link.provider) })}{link.checkedAt ? <small> {t('Last check {date}.', { date: shortDate(link.checkedAt.slice(0, 10)) })}</small> : null}</span>
          <span className="cd-status-act">
            <button className="link-btn" onClick={() => setOpen((x) => !x)}>{t('Change')}</button>
            <button className="link-btn" onClick={() => api?.removeCreditLink && confirm(t('Disconnect?')) && void api.removeCreditLink(carrier.id).then(changed)}>{t('Disconnect')}</button>
          </span>
        </div>
      ) : !open && (
        <p className="cd-note">{t('OTR Solutions, Denim and HaulPay answer by themselves. With other factors, save their answer on the load.')} <button className="link-btn" onClick={() => setOpen(true)}>{t('Connect')}</button></p>
      )}
      {open && (
        <div className="cd-form">
          <label className="ld-field"><span>{t('Factoring company')}</span>
            <div className="ld-input"><select value={provider} onChange={(e) => setProvider(e.target.value as CreditProvider)}>{CREDIT_PROVIDERS.map(([p, n]) => <option key={p} value={p}>{n}</option>)}</select></div>
          </label>
          {provider === 'otr' ? (
            <div className="ld-grid">
              <label className="ld-field"><span>{t('OTR username')}</span><div className="ld-input"><input autoComplete="off" value={user} onChange={(e) => setUser(e.target.value)} /></div></label>
              <label className="ld-field"><span>{t('OTR password')}</span><div className="ld-input"><input type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} /></div></label>
            </div>
          ) : (
            <label className="ld-field"><span>{t('API key')}</span><div className="ld-input"><input autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} /></div></label>
          )}
          <small className="cd-note">{t('{hint}. Stored encrypted, used only to ask about brokers.', { hint: CREDIT_PROVIDERS.find(([p]) => p === provider)![2] })}</small>
          <div className="cd-form-foot">
            <button className="ghost" onClick={() => setOpen(false)}>{t('Cancel')}</button>
            <button className="primary" disabled={busy} onClick={() => void connect()}>{busy ? t('Checking…') : t('Connect')}</button>
          </div>
        </div>
      )}
    </div>
  )
}
