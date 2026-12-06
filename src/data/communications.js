// Communications (mock), as on the live Backoffice:
// - Notifications go out as push to every workspace, one plan or a single workspace. No email.
// - The maintenance banner shows across the app between its start and end, in an Info or Warning tone.
import { WORKSPACES } from './customers'
import { TODAY, addDays } from './subscriptions'

export const SCOPES = [
  ['all', 'All workspaces', 'Every workspace that is not cancelled.'],
  ['plan', 'By plan', 'Workspaces on one plan.'],
  ['single', 'Single workspace', 'Everyone in one workspace.']
]
export const scopeLabel = id => (SCOPES.find(s => s[0] === id) || [])[1] || id
export const TONES = [
  { id: 'Info', tone: 'info', help: 'Blue. For planned work and news.' },
  { id: 'Warning', tone: 'warn', help: 'Amber. For downtime or anything that blocks work.' }
]
export const toneOf = id => (TONES.find(t => t.id === id) || TONES[0]).tone
export const SUBJECT_MAX = 80
export const BODY_MAX = 500

const OPS = ['Ops Admin', 'Mina Magdy', 'Sara Nabil']
let seed = 4127
const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 }
const pick = a => a[Math.floor(rnd() * a.length)]
const at = (d, h, m) => `${addDays(TODAY, d)}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`

const MESSAGES = [
  ['all', null, 'Scheduled maintenance on Sunday', 'ListaCRM will be unavailable Sunday from 1:00 to 2:00 AM ET while we upgrade our servers.'],
  ['all', null, 'New: Smart lead routing', 'Route new leads to the right agent automatically. Open Settings > Lead routing to set it up.'],
  ['plan', 'Brokerage', 'Office reports are ready', 'Broker Admins can now compare offices side by side in Reports.'],
  ['plan', 'Growth', 'Team calendar update', 'Shared team calendars now show every member’s showings in one view.'],
  ['single', null, 'Your IDX feed is live', 'Stellar MLS approved your feed. You can publish your microsite from Site Builder.'],
  ['plan', 'Starter', 'Add a teammate', 'Growing? Move to the Growth plan to invite teammates and share leads.'],
  ['all', null, 'Mobile app update', 'Update the ListaCRM app to get faster search and offline notes.'],
  ['single', null, 'Payment failed', 'We could not charge your card. Update it in Settings > Billing to keep your access.'],
  ['plan', 'Brokerage', 'Seat review reminder', 'Review unused seats before your renewal in Settings > Seats.'],
  ['all', null, 'Holiday support hours', 'Support is open 9 AM to 5 PM ET on Thanksgiving Day.'],
  ['plan', 'Growth', 'New drip templates', 'Ten new buyer and seller drip templates are ready in Drip campaigns.'],
  ['single', null, 'Domain verified', 'Your custom domain passed DNS and SSL checks.'],
  ['all', null, 'Meta Ads reporting', 'Meta Ads results now appear in Insights for connected accounts.']
]

function build() {
  const live = WORKSPACES.filter(w => w.status !== 'Cancelled')
  const out = []
  for (let i = 0; i < 29; i++) {
    const [scope, target, subject, body] = MESSAGES[i % MESSAGES.length]
    const ws = scope === 'single' ? pick(live) : null
    out.push({
      id: `N-${1000 + i}`, channel: 'Push', scope, target: ws ? ws.name : target, wsId: ws ? ws.id : null,
      subject, body, by: pick(OPS), at: at(-2 - i * 4 - Math.floor(rnd() * 3), 9 + Math.floor(rnd() * 8), Math.floor(rnd() * 60))
    })
  }
  return out.sort((a, b) => (a.at < b.at ? 1 : -1))
}
export const NOTIFICATIONS = build()

const BANNER_MSGS = [
  ['Scheduled maintenance tonight 11 PM–12 AM ET. You may be signed out briefly.', 'Warning'],
  ['MLS listings may sync slowly this morning while Stellar MLS runs updates.', 'Info'],
  ['Reports are delayed. New numbers will show within the hour.', 'Warning'],
  ['ListaCRM will be read-only Sunday 1:00–1:30 AM ET for a database upgrade.', 'Info'],
  ['Push notifications on Android are delayed. We are working on a fix.', 'Warning']
]
export const BANNERS = Array.from({ length: 15 }, (_, i) => {
  const [message, tone] = BANNER_MSGS[i % BANNER_MSGS.length]
  const d = -6 - i * 7, h = 20 + (i % 3)
  return { id: `B-${200 + i}`, message, tone, start: at(d, h, 0), end: at(d + 1, (h + 3) % 24, 0), by: OPS[i % 3], at: at(d - 1, 15, 10 + i) }
})

export { TODAY }
