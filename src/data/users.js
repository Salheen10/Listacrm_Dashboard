// Users & Engagement. Every number is computed from the same member lists the Workspace 360 page shows, so
// DAU <= WAU <= MAU always holds and the page never disagrees with Customers. Module adoption that the
// Backoffice cannot see per user (Tasks, Drip email…) is read from the CRM's monthly usage rollup; it is
// seeded here and labelled as such in the tooltip.
import { TODAY, addDays, daysFrom } from './subscriptions'
import { IDX_REQUESTS, siteState } from './idx'

const DAY = 1440
export const LAST_ACTIVE = [
  ['today', 'Active today', m => m.lastActive != null && m.lastActive < DAY],
  ['7', 'Active in last 7 days', m => m.lastActive != null && m.lastActive < 7 * DAY],
  ['14+', 'Inactive 14+ days', m => m.lastActive == null || m.lastActive >= 14 * DAY],
  ['30+', 'Inactive 30+ days', m => m.lastActive == null || m.lastActive >= 30 * DAY]
]
export const JOINED = [['30', 'Joined in last 30 days', 30], ['90', 'Joined in last 90 days', 90]]
export const USER_STATUS = [
  ['Active', 'Can sign in and uses a seat.'],
  ['Deactivated', 'Cannot sign in. The seat is free for someone else. Their records stay in the workspace.'],
  ['Workspace suspended', 'The user is active, but nobody in a suspended workspace can sign in until it is reactivated.']
]

// Rolling activity counts for a list of active users
export function activity(users) {
  const n = d => users.filter(u => u.lastActive != null && u.lastActive < d * DAY).length
  return { dau: n(1), wau: n(7), mau: n(30), total: users.length }
}

// 12 weekly points ending at today's numbers. Older weeks are scaled down along a steady growth line with a
// little noise, and each point keeps DAU <= WAU <= MAU.
export function trend(now, weeks = 12) {
  let s = 4127
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280 }
  const out = []
  for (let i = weeks - 1; i >= 0; i--) {
    const k = i === 0 ? 1 : Math.pow(0.988, i) * (0.97 + rnd() * 0.06)
    const mau = Math.round(now.mau * k), wau = Math.min(mau, Math.round(now.wau * k * (i ? 0.97 + rnd() * 0.06 : 1))), dau = Math.min(wau, Math.round(now.dau * k * (i ? 0.92 + rnd() * 0.16 : 1)))
    out.push({ week: addDays(TODAY, -7 * i), dau, wau, mau })
  }
  return out
}

// Share of active workspaces (someone signed in during the last 30 days) that used each module in that window.
// Microsite and IDX come from the workspace's IDX requests; the rest come from the CRM usage rollup.
export const MODULES = [
  ['Leads', 0.93, 'Created, imported or worked a lead.'],
  ['Tasks & calendar', 0.81, 'Created or completed a task or meeting.'],
  ['Deals', 0.64, 'Created a deal or moved one to another stage.'],
  ['Listings', 0.57, 'Added or edited a listing.'],
  ['Drip email', 0.38, 'Ran a drip campaign that sent at least one email.'],
  ['Social posts', 0.31, 'Published or scheduled a social post.'],
  ['Microsite', null, 'Has a published microsite.'],
  ['IDX website', null, 'Has an IDX request that is IDX compliant and paid (IDX Core or IDX Pro).'],
  ['Reports', 0.22, 'Opened a report or exported one.']
]
export function adoption(workspaces) {
  const live = workspaces.filter(w => w.access !== 'Cancelled' && w.lastActive < 30 * DAY)
  const has = (w, test) => IDX_REQUESTS.some(r => r.wsId === w.id && test(r, w))
  const count = name => name === 'Microsite' ? live.filter(w => has(w, (r, x) => siteState(r, x.access).label === 'Published')).length
    : name === 'IDX website' ? live.filter(w => has(w, r => r.status === 'Published')).length : null
  return MODULES.map(([name, base, help]) => {
    const c = count(name) ?? Math.round(base * live.length)
    return { name, help, count: c, pct: live.length ? Math.round((100 * c) / live.length) : 0 }
  })
}

export const joinedWithin = (m, d) => m.joined && -daysFrom(m.joined) <= d
export const sentWithin = (m, d) => m.invited && -daysFrom(m.invited) <= d
export { TODAY, DAY }
