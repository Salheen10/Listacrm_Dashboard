// One date-range model for every list in the Backoffice: a preset (or 'all') plus a custom From–To.
// Presets: 'today', 'mtd', a number of days back ('7', '30', '90') or ahead ('n7', 'n30'), 'later' (more than 30 days ahead), 'custom'.
const DAY = 864e5
const diff = (a, b) => Math.round((Date.parse(a.slice(0, 10)) - Date.parse(b.slice(0, 10))) / DAY)

export const PAST_PRESETS = [['today', 'Today'], ['7', 'Last 7 days'], ['mtd', 'Month to date'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['custom', 'Custom range']]
export const FUTURE_PRESETS = [['n7', 'Next 7 days'], ['n30', 'Next 30 days'], ['later', 'Later than 30 days'], ['custom', 'Custom range']]

export const rangeError = (when, from, to) => (when === 'custom' && from && to && to < from ? 'The end date is before the start date.' : '')

// Is this date inside the chosen range? A broken custom range filters nothing out (the error shows instead).
export function inRange(iso, when, from, to, today) {
  if (!when || when === 'all') return true
  if (!iso) return false
  const d = iso.slice(0, 10)
  if (when === 'custom') return !!rangeError(when, from, to) || ((!from || d >= from) && (!to || d <= to))
  if (when === 'today') return d === today
  if (when === 'mtd') return d.slice(0, 7) === today.slice(0, 7) && d <= today
  if (when === 'later') return diff(d, today) > 30
  if (when[0] === 'n') { const n = diff(d, today); return n >= 0 && n <= +when.slice(1) }
  const back = diff(today, d)
  return back >= 0 && back <= +when
}
