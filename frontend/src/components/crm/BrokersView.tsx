import { Fragment, useMemo, useState } from 'react'
import { daysBetween, gross, overdueDays, shortDate, usd, type CrmState, type Flag, type FlagInput, type FlagLevel, type Load } from '../../lib/crm'
import { brokerKey, sameBroker } from '../../lib/flags'
import { Icon } from '../Icon'
import { place } from './LoadsTable'
import { HelpLink, type FlagsApi } from './LoadExtras'

// Dispatch boards: the brokers the loads come from (built from the loads), how much each one pays and how fast, and
// the team's own notes — "do not book", "careful", what each factoring company said about its credit — plus notes on
// lanes. Every dispatcher of the board sees the same notes, in this list and on each load.

interface Broker { key: string; name: string; mc: string; loads: Load[]; gross: number; open: number; overdue: number; payDays: number | null; last: string; flags: Flag[] }

const LEVEL: Record<FlagLevel, string> = { block: 'Do not book', warn: 'Careful', ok: 'OK' }

export function BrokersView({ state, openLoad, api, toast, changed }: {
  state: CrmState; openLoad: (id: number) => void; api?: FlagsApi; toast: (m: string) => void; changed: () => void
}) {
  const [q, setQ] = useState('')
  const [shown, setShown] = useState<string | null>(null)
  const [adding, setAdding] = useState<{ broker: string; brokerMc: string } | null>(null)
  const [laneForm, setLaneForm] = useState(false)
  const flags = state.flags ?? []
  const rows = useMemo(() => {
    const m = new Map<string, Load[]>()
    for (const l of state.loads) {
      const k = brokerKey(l.broker)
      if (k) m.set(k, [...(m.get(k) ?? []), l])
    }
    // Brokers with a note but no loads yet (e.g. flagged from a load that was deleted) still show.
    for (const f of flags) if (f.kind !== 'lane' && f.broker && !m.has(brokerKey(f.broker))) m.set(brokerKey(f.broker), [])
    return [...m].map(([key, ls]): Broker => {
      const paid = ls.filter((l) => l.invoicedOn && l.paidOn)
      const name = ls[0]?.broker.trim() || flags.find((f) => brokerKey(f.broker) === key)?.broker || key
      const mc = ls.find((l) => l.brokerMc)?.brokerMc ?? flags.find((f) => brokerKey(f.broker) === key && f.brokerMc)?.brokerMc ?? ''
      return {
        key, name, mc, loads: [...ls].sort((a, b) => b.date.localeCompare(a.date)),
        gross: ls.reduce((s, l) => s + gross(l), 0),
        open: ls.filter((l) => l.status === 'invoiced').reduce((s, l) => s + gross(l) + l.lumper, 0),
        overdue: ls.filter((l) => overdueDays(l) > 0).reduce((s, l) => s + gross(l) + l.lumper, 0),
        payDays: paid.length ? Math.round(paid.reduce((s, l) => s + daysBetween(l.invoicedOn!, l.paidOn!), 0) / paid.length) : null,
        last: ls.reduce((a, l) => (l.date > a ? l.date : a), ''),
        flags: flags.filter((f) => f.kind !== 'lane' && sameBroker(f, name, mc)),
      }
    }).sort((a, b) => (worst(a.flags) - worst(b.flags)) || b.gross - a.gross)
  }, [state.loads, flags])
  const lanes = flags.filter((f) => f.kind === 'lane')
  const needle = q.trim().toLowerCase()
  const list = needle ? rows.filter((r) => r.key.includes(needle) || r.mc.includes(needle)) : rows
  const remove = async (f: Flag) => {
    if (!api || !confirm('Remove this note for everyone?')) return
    await api.remove(f.id).then(changed, (e: Error) => toast(e.message))
  }

  return (
    <div className="lt">
      <div className="lt-filters">
        <label className="lt-search"><Icon name="search" size={14} /><input placeholder="Search brokers or MC…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <span className="pv-muted br-hint">Notes show on every load with that broker, for all your dispatchers.</span>
        <HelpLink topic="broker-and-lane-notes" />
      </div>
      <div className="lt-scroll">
        <table className="lt-table pv-table br-table">
          <colgroup>
            <col style={{ width: '24%' }} /><col style={{ width: '30%' }} /><col style={{ width: '7%' }} /><col style={{ width: '10%' }} /><col style={{ width: '9%' }} />
            <col style={{ width: '8%' }} /><col style={{ width: '9%' }} /><col style={{ width: 90 }} />
          </colgroup>
          <thead>
            <tr><th>Broker</th><th>Team notes</th><th className="num">Loads</th><th className="num">Gross</th><th className="num">Open</th><th className="num">Pays in</th><th className="num">Last load</th><th /></tr>
          </thead>
          <tbody>
            {!list.length && <tr className="lt-empty"><td colSpan={8}>{rows.length ? 'No broker matches.' : 'Brokers appear here from your loads.'}</td></tr>}
            {list.map((r) => (
              <Fragment key={r.key}>
                <tr className="lt-row cu-row" onClick={() => setShown((x) => (x === r.key ? null : r.key))}>
                  <td className="pv-name"><b>{r.name}</b>{r.mc && <small className="pv-muted"> · MC {r.mc}</small>}</td>
                  <td className="br-notes">{r.flags.length ? r.flags.map((f) => <span key={f.id} className={`br-tag ${f.level}`} title={f.note}>{f.kind === 'credit' ? `${f.factor}: ${f.level === 'ok' ? 'approved' : f.level === 'block' ? 'declined' : 'call office'}` : LEVEL[f.level]}</span>) : <span className="pv-muted">—</span>}</td>
                  <td className="num">{r.loads.length}</td>
                  <td className="num strong">{usd(Math.round(r.gross))}</td>
                  <td className={`num ${r.overdue ? 'bad' : ''}`} title={r.overdue ? `${usd(Math.round(r.overdue))} overdue` : undefined}>{r.open ? usd(Math.round(r.open)) : '—'}</td>
                  <td className="num">{r.payDays != null ? `${r.payDays} days` : '—'}</td>
                  <td className="num">{r.last ? shortDate(r.last) : '—'}</td>
                  <td className="st-act"><button className="btn-sm ghost" onClick={(e) => { e.stopPropagation(); setAdding({ broker: r.name, brokerMc: r.mc }); setShown(r.key) }}><Icon name="flag" size={13} />Note</button></td>
                </tr>
                {shown === r.key && (
                  <tr className="cu-loads">
                    <td colSpan={8}>
                      {r.flags.map((f) => (
                        <div key={f.id} className={`fl-item ${f.kind === 'credit' ? '' : f.level}`}>
                          <Icon name={f.kind === 'credit' ? 'shield' : f.level === 'block' ? 'alert' : 'flag'} size={16} />
                          <div className="flx-body">
                            <b>{f.kind === 'credit' ? `Credit with ${f.factor}` : LEVEL[f.level]}</b>
                            <span>{f.kind === 'credit' ? `${f.level === 'ok' ? 'Approved' : f.level === 'block' ? 'Declined' : 'Call the office'}${f.amount ? ` · limit ${usd(f.amount)}` : ''}` : f.note}</span>
                            <small>{f.by} · {shortDate(f.at.slice(0, 10))}</small>
                          </div>
                          {api && <button className="x-btn" aria-label="Remove note" onClick={() => void remove(f)}><Icon name="x" size={14} /></button>}
                        </div>
                      ))}
                      {adding && brokerKey(adding.broker) === r.key && <NoteForm api={api} toast={toast} changed={changed} close={() => setAdding(null)}
                        base={{ kind: 'broker', broker: adding.broker, brokerMc: adding.brokerMc, origin: '', destination: '', factor: '', amount: 0 }} />}
                      <ul>
                        {r.loads.slice(0, 20).map((l) => (
                          <li key={l.id}><button type="button" className="w-link" onClick={() => openLoad(l.id)}>
                            {shortDate(l.date)}{l.pro ? ` · #${l.pro}` : ''} · {place(l.origin) || '—'} → {place(l.destination) || '—'} · {usd(gross(l))} · {l.status.replace('_', ' ')}
                          </button></li>
                        ))}
                        {r.loads.length > 20 && <li className="pv-muted">and {r.loads.length - 20} more on the Loads tab</li>}
                      </ul>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <div className="br-lanes">
        <h3>Lane notes</h3>
        <p className="pv-muted">Hard lanes the team should know about — e.g. “NYC deliveries: tolls, no truck parking”. A state (TX) or a city (Dallas, TX) on either end.</p>
        {lanes.map((f) => (
          <div key={f.id} className={`fl-item ${f.level}`}>
            <Icon name="route" size={16} />
            <div className="flx-body">
              <b>{LEVEL[f.level]} · {f.origin || 'anywhere'} → {f.destination || 'anywhere'}</b>
              <span>{f.note}</span>
              <small>{f.by} · {shortDate(f.at.slice(0, 10))}</small>
            </div>
            {api && <button className="x-btn" aria-label="Remove note" onClick={() => void remove(f)}><Icon name="x" size={14} /></button>}
          </div>
        ))}
        {!lanes.length && !laneForm && <p className="pv-muted">No lane notes yet.</p>}
        {laneForm
          ? <NoteForm lane api={api} toast={toast} changed={changed} close={() => setLaneForm(false)} base={{ kind: 'lane', broker: '', brokerMc: '', origin: '', destination: '', factor: '', amount: 0 }} />
          : <button className="link-btn" onClick={() => setLaneForm(true)}><Icon name="plus" size={13} />Add a lane note</button>}
      </div>
    </div>
  )
}

const worst = (fs: Flag[]) => Math.min(3, ...fs.map((f) => (f.level === 'block' ? 0 : f.level === 'warn' ? 1 : 2)))

function NoteForm({ base, lane, api, toast, changed, close }: {
  base: Omit<FlagInput, 'level' | 'note'>; lane?: boolean; api?: FlagsApi; toast: (m: string) => void; changed: () => void; close: () => void
}) {
  const [level, setLevel] = useState<FlagLevel>('warn')
  const [note, setNote] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    if (!api) return toast('Sign in to keep notes for your team')
    if (!note.trim()) return toast('Write a short note so the other dispatchers know why')
    if (lane && !from.trim() && !to.trim()) return toast('Enter where the lane starts or ends')
    setBusy(true)
    try {
      await api.add({ ...base, level, note: note.trim(), ...(lane ? { origin: from.trim(), destination: to.trim() } : {}) })
      toast('Saved for the team'); close(); changed()
    } catch (e) { toast((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="fl-form br-form">
      {lane && (
        <div className="ld-grid">
          <label className="ld-field"><span>From</span><div className="ld-input"><input aria-label="From" placeholder="NJ or Newark, NJ" value={from} onChange={(e) => setFrom(e.target.value)} autoFocus /></div></label>
          <label className="ld-field"><span>To</span><div className="ld-input"><input aria-label="To" placeholder="NY or Brooklyn, NY" value={to} onChange={(e) => setTo(e.target.value)} /></div></label>
        </div>
      )}
      <div className="fl-level" role="radiogroup" aria-label="How serious">
        {(['warn', 'block'] as const).map((lv) => <button key={lv} role="radio" aria-checked={level === lv} className={`seg ${level === lv ? 'on' : ''} ${lv}`} onClick={() => setLevel(lv)}>{LEVEL[lv]}</button>)}
      </div>
      <label className="ld-field"><span>Why</span>
        <div className="ld-input"><input aria-label="Note" autoFocus={!lane} placeholder={lane ? 'Tolls, no truck parking, appointment only…' : 'Pays 60+ days late, double-brokers, cancels last minute…'}
          value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void save() }} /></div>
      </label>
      <div className="fl-form-foot">
        <button className="ghost" onClick={close}>Cancel</button>
        <button className="primary" disabled={busy} onClick={() => void save()}>Save for the team</button>
      </div>
    </div>
  )
}
