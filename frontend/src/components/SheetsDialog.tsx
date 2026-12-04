import { useEffect } from 'react'
import { telegramApp } from '../lib/telegram'
import { Icon } from './Icon'
import { t, tn } from '../i18n'
import { fillIn } from './LeadsPanel'

const SHEETS_URL = 'https://sheets.new'
const isApple = /Mac|iPhone|iPad/.test(navigator.userAgent)
const isPhone = /Android|iPhone|iPad/.test(navigator.userAgent)

interface Props {
  rows: number
  /** False when the clipboard refused the copy. */
  copied: boolean
  onCopyAgain: () => void
  onDownload: (format: 'xlsx' | 'csv') => void
  onClose: () => void
}

/**
 * Google Sheets export: the table is on the clipboard; this dialog says what to do next and opens a new sheet
 * from a real click, so pop-up blockers don't stop it.
 */
export function SheetsDialog({ rows, copied, onCopyAgain, onDownload, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [onClose])

  const openSheets = (e: React.MouseEvent) => {
    const app = telegramApp()
    if (app) { e.preventDefault(); app.openLink(SHEETS_URL) }
  }
  const paste = isApple ? '⌘V' : 'Ctrl+V'

  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="sheets-title">
        <button className="dialog-close" aria-label={t('Close')} onClick={onClose}>×</button>
        <div className="dialog-icon"><Icon name="database" size={22} /></div>
        <h3 id="sheets-title">{t('Export to Google Sheets')}</h3>
        {copied ? (
          <>
            <p className="dialog-ok"><Icon name="check" size={16} />{tn(rows, '{n} row copied to the clipboard', '{n} rows copied to the clipboard')}</p>
            <ol className="dialog-steps">
              <li><b>{t('Open a new Google Sheet')}</b><span>{t('Sign in to Google if asked.')}</span></li>
              <li><b>{fillIn(t('Click cell A1 and press {key}'), { key: isPhone ? t('Paste') : <kbd>{paste}</kbd> })}</b><span>{t('Every column lands in place, with headers.')}</span></li>
            </ol>
            <div className="dialog-actions">
              <a className="btn primary glow" href={SHEETS_URL} target="_blank" rel="noopener" onClick={openSheets}>
                <Icon name="arrow" size={16} />{t('Open Google Sheets')}
              </a>
              <button onClick={onCopyAgain}><Icon name="copy" size={15} />{t('Copy again')}</button>
            </div>
          </>
        ) : (
          <p className="dialog-warn">{t('Your browser didn’t allow copying. Download the file instead and open it in Google Sheets (File → Import).')}</p>
        )}
        <p className="dialog-alt">
          {fillIn(isPhone && copied
            ? t('On a phone it’s easier to {excel} / {csv} — Google Sheets opens both via File → Import.')
            : t('Or {excel} / {csv} — Google Sheets opens both via File → Import.'), {
            excel: <button className="linkish" onClick={() => onDownload('xlsx')}>{t('download Excel')}</button>,
            csv: <button className="linkish" onClick={() => onDownload('csv')}>CSV</button>,
          })}
        </p>
      </div>
    </div>
  )
}
