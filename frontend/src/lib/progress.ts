// First steps a new account has taken in this browser that the server doesn't hold as data: getting New MC leads,
// checking a company. (A first load or carrier is simply on the board.) Shown as ticks in "First steps".

export type Step = 'leads' | 'lookup'

const KEY = 'hp.firstSteps'
/** Fired on window when a step is done, so an open checklist ticks it at once. */
export const PROGRESS_EVENT = 'hp-progress'
/** Fired on window to make the New MC leads tool load leads now (if AUTO_LEADS_KEY is set). */
export const AUTO_LEADS_EVENT = 'hp-auto-leads'
/** Fired on window when a lead is saved to the sales pipeline: the board's sidebar counts it and lights up. */
export const PIPELINE_SAVED_EVENT = 'hp-pipeline-saved'
/** Fired on window to open the sales pipeline on the board (from New MC leads inside the board). */
export const OPEN_PIPELINE_EVENT = 'hp-open-pipeline'

/** Today as YYYY-MM-DD in the person's own time zone (call-back days are local days). */
export function localDay(plus = 0) {
  const d = new Date()
  d.setDate(d.getDate() + plus)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function doneSteps(): Step[] {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]') as Step[] } catch { return [] }
}

export function markDone(s: Step) {
  const d = doneSteps()
  if (d.includes(s)) return
  try { localStorage.setItem(KEY, JSON.stringify([...d, s])) } catch { /* not remembered */ }
  dispatchEvent(new Event(PROGRESS_EVENT))
}

const hiddenKey = (uid: number) => `hp.firstSteps.hidden.${uid}`
/** The person hid "First steps" on this browser. */
export function firstStepsHidden(uid: number) {
  try { return !!localStorage.getItem(hiddenKey(uid)) } catch { return false }
}
export function hideFirstSteps(uid: number) {
  try { localStorage.setItem(hiddenKey(uid), '1') } catch { /* this session only */ }
}
