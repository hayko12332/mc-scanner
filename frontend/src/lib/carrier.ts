import { t } from '../i18n'
import type { ScannedCarrier } from '../types'

export interface Filters {
  skipCarrierBroker: boolean
  onlyActive: boolean
  onlyWithPhone: boolean
  /** FMCSA cargo class the company hauls ('' = any), e.g. 'Motor Vehicles' for car haulers. */
  cargo?: string
  /** Car haulers only: open / enclosed trailers ('unknown' = not known yet). */
  trailer?: '' | 'open' | 'enclosed' | 'unknown'
}
export type ToggleFilter = Exclude<keyof Filters, 'cargo' | 'trailer'>
export const CAR_HAULERS = 'Motor Vehicles'
/** What we know about a car hauler's trailers (inspections, name, website, the dispatcher's tag). */
export interface TrailerInfo { dot: string; kind: '' | 'open' | 'enclosed' | 'both'; source: string; sure: boolean }
/** Whether a carrier passes the open / enclosed filter ("both" passes either). */
export function trailerPasses(f: Filters, info?: TrailerInfo): boolean {
  if (!f.trailer || f.cargo !== CAR_HAULERS) return true
  const k = info?.kind ?? ''
  return f.trailer === 'unknown' ? !k : k === f.trailer || k === 'both'
}

/** Cargo classes worth filtering new carriers by (FMCSA census names), with what dispatchers call them. */
export const CARGO_CHOICES: [string, string][] = [
  ['Motor Vehicles', t('Car haulers (auto transport)')],
  ['Drive/Tow away', t('Drive / tow away')],
  ['Refrigerated Food', t('Reefer (refrigerated food)')],
  ['Fresh Produce', t('Fresh produce')],
  ['General Freight', t('General freight')],
  ['Building Materials', t('Building materials')],
  ['Machinery, Large Objects', t('Machinery, large objects')],
  ['Metal: sheets, coils, rolls', t('Metal: sheets, coils')],
  ['Logs, Poles, Beams, Lumber', t('Lumber, logs')],
  ['Intermodal Cont.', t('Intermodal containers')],
  ['Household Goods', t('Household goods (movers)')],
  ['Livestock', t('Livestock')],
  ['Grain, Feed, Hay', t('Grain, feed, hay')],
  ['Commodities Dry Bulk', t('Dry bulk')],
  ['Liquids/Gases', t('Liquids / gases (tanker)')],
  ['Oilfield Equipment', t('Oilfield equipment')],
]

export const carrierKey = (c: { mc: number; dot: string }) => `${c.mc}|${c.dot}`

const ENTITY: Record<string, string> = {
  C: t('Carrier'), B: t('Broker'), S: t('Shipper'), F: t('Freight forwarder'), R: t('Registrant'), T: t('Cargo tank'),
  I: t('Intermodal equipment provider'),
}

/** Census entity codes ("C;B") -> "Carrier + Broker". */
export const entityLabel = (codes: string) =>
  codes.split(/[;,\s]+/).filter(Boolean).map((c) => ENTITY[c] ?? c).join(' + ')

export const isBroker = (c: ScannedCarrier) =>
  c.safer ? c.safer.broker : c.authority.broker === 'A' || c.entityTypes.includes('B')

const isActive = (c: ScannedCarrier) => (c.safer ? c.safer.usdotStatus === 'ACTIVE' : c.usdotStatus === 'A')

export function passesFilters(c: ScannedCarrier, f: Filters): boolean {
  if (f.skipCarrierBroker && isBroker(c)) return false
  if (f.onlyActive && !isActive(c)) return false
  if (f.onlyWithPhone && !c.phone && !c.cellPhone) return false
  if (f.cargo && !c.cargo?.includes(f.cargo)) return false
  return true
}

/**
 * "Property + Broker of Property". English by default (exports keep English); `translated` for the screen. The
 * SAFER part names are the ones in the tools dictionary ("Property", "Broker of Household Goods", …).
 */
export function authorityLabel(c: ScannedCarrier, translated = false): string {
  const tr = (s: string) => (translated ? t(s) : s)
  if (c.safer) {
    return c.safer.authorizedFor
      .map((a) => tr(a.replace(/ \(Except Household Goods\)/, '').replace(/^Motor Carrier of /, '')))
      .join(' + ')
  }
  const a = c.authority
  return [a.common === 'A' && 'Common', a.contract === 'A' && 'Contract', a.broker === 'A' && 'Broker']
    .filter((x): x is string => !!x)
    .map(tr)
    .join(' + ')
}
