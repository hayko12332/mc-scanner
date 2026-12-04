import { fmtNum, t } from '../i18n'

interface Props {
  current: string
  checked: number
  found: number
  withPhone: number
  saferRejected: number
  rate: number
}

export function StatsBar(p: Props) {
  const stats: [string, string][] = [
    [t('Carriers found'), fmtNum(p.found)],
    [t('With phone'), fmtNum(p.withPhone)],
    [t('MCs checked'), fmtNum(p.checked)],
    [t('Rejected by SAFER'), fmtNum(p.saferRejected)],
    [t('Speed'), t('{n} MC/s', { n: p.rate })],
    [t('Now at'), p.current.split(' … ')[0]],
  ]
  return (
    <div className="stats panel">
      {stats.map(([label, value]) => (
        <div key={label} className="stat">
          <span>{label}</span>
          <b>{value}</b>
        </div>
      ))}
    </div>
  )
}
