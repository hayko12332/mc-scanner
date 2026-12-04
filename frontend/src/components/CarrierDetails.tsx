import { api } from '../api'
import { t } from '../i18n'
import { entityLabel } from '../lib/carrier'
import { formatDate, formatMoney, formatNumber, formatPhone } from '../lib/format'
import type { DetailsCarrier } from '../types'
import { InsurancePanel } from './InsurancePanel'
import { DetailBox, KeyValues, Pill, StatusPill } from './ui'

const required = (v: string) => (v === 'Y' ? t('Required') : v === 'N' ? t('Not required') : '—')
const onFile = (v: string) => (v === 'Y' ? t('Yes') : v === 'N' ? t('No') : '—')

export function CarrierDetails({ carrier: c }: { carrier: DetailsCarrier }) {
  const a = c.authority
  const s = c.safer

  return (
    <div className="detail-grid">
      {s && (
        <DetailBox title={t('SAFER (live)')}>
          <KeyValues items={[
            [t('Operating authority'), <><Pill tone={s.authorized ? 'ok' : 'bad'}>{s.authorityStatus.replace(/:$/, '')}</Pill> {s.authorizedFor.join(', ')}</>],
            [t('USDOT status'), <Pill tone={s.usdotStatus === 'ACTIVE' ? 'ok' : 'bad'}>{s.usdotStatus || '—'}</Pill>],
            [t('Out of service'), s.outOfServiceDate],
            [t('Entity type'), s.entityType],
            ['MC/MX/FF', s.mcNumbers.join(', ')],
            [t('Phone (SAFER)'), s.phone],
            [t('Address (SAFER)'), s.physicalAddress],
            ['MCS-150', s.mcs150Date],
            [t('SAFER data as of'), s.asOf],
            [t('Checked'), formatDate(s.checkedAt)],
          ]} />
        </DetailBox>
      )}
      {a ? (
        <>
          <DetailBox title={t('Operating authority (FMCSA files)')}>
            <KeyValues items={[
              [t('Common (L&I)'), a.sources.includes('L&I') && <StatusPill code={a.common} />],
              [t('Contract (L&I)'), a.sources.includes('L&I') && <StatusPill code={a.contract} />],
              [t('Carrier (Motus)'), a.motusCarrier && <StatusPill code={a.motusCarrier} />],
              [t('Broker'), <StatusPill code={a.broker} />],
              [t('Motus authorities'), a.motusAuthorities.join('; ')],
              [t('Pending application'), a.pendingApplications.join(', ') || t('none')],
              [t('Pending revocation'), a.pendingRevocations.join(', ') || t('none')],
              [t('Type'), a.authorityTypes.join(', ')],
              [t('Source'), a.sources.join(' + ')],
              [t('Verify'), <a href={api.saferPageUrl(c.dot)} target="_blank" rel="nofollow noopener">{t('Open on SAFER')}</a>],
            ]} />
          </DetailBox>
          <DetailBox title={t('Insurance on file (FMCSA)')}>
            <KeyValues items={[
              [t('BIPD required'), formatMoney(a.bipdRequired)],
              [t('BIPD on file'), formatMoney(a.bipdOnFile)],
              [t('Cargo'), t('{required} / on file: {onFile}', { required: required(a.cargoRequired), onFile: onFile(a.cargoOnFile) })],
              [t('Bond'), t('{required} / on file: {onFile}', { required: required(a.bondRequired), onFile: onFile(a.bondOnFile) })],
            ]} />
          </DetailBox>
        </>
      ) : (
        <DetailBox title={t('Operating authority (FMCSA files)')}>
          <p className="muted">
            {c.mc ? t('No authority record for MC-{mc} in L&I or Motus.', { mc: c.mc }) : t('No MC number: no for-hire operating authority.')}
          </p>
          <a href={api.saferPageUrl(c.dot)} target="_blank" rel="nofollow noopener">{t('Open on SAFER')}</a>
        </DetailBox>
      )}
      <DetailBox title={t('Company')}>
        <KeyValues items={[
          [t('Legal name'), c.legalName],
          ['DBA', c.dbaName],
          [t('Entity'), entityLabel(c.entityTypes)],
          [t('MC numbers'), (c.mcNumbers?.length ?? 0) > 1 && c.mcNumbers!.map((n) => `MC-${n}`).join(', ')],
          [t('Officers'), c.officers.join('; ')],
          [t('Address'), c.physicalAddress],
          [t('Mailing address'), c.mailingAddress !== c.physicalAddress && c.mailingAddress],
          [t('Fax'), formatPhone(c.fax)],
          [t('USDOT status'), c.usdotStatus && <StatusPill code={c.usdotStatus} />],
          [t('USDOT since'), formatDate(c.addedOn)],
          [t('Operation'), c.operation],
        ]} />
      </DetailBox>
      <DetailBox title={t('Fleet & safety')}>
        <KeyValues items={[
          [t('Power units'), formatNumber(c.powerUnits)],
          [t('Trucks'), formatNumber(c.trucks)],
          [t('Drivers'), formatNumber(c.drivers)],
          [t('CDL drivers'), formatNumber(c.cdlDrivers)],
          [t('Mileage'), c.mileage ? t('{miles} mi ({year})', { miles: formatNumber(c.mileage), year: c.mileageYear }) : ''],
          [t('MCS-150 updated'), formatDate(c.mcs150Date)],
          [t('Safety rating'), c.safetyRating + (c.safetyRatingDate ? ` (${formatDate(c.safetyRatingDate)})` : '')],
          ['Hazmat', c.hazmat ? t('Yes') : t('No')],
        ]} />
      </DetailBox>
      <DetailBox title={t('Cargo')}>
        <div>{c.cargo.join(', ') || '—'}</div>
      </DetailBox>
      {c.mc != null && (
        <DetailBox title={t('Insurance policies (active / pending)')}>
          <InsurancePanel mc={c.mc} />
        </DetailBox>
      )}
    </div>
  )
}
