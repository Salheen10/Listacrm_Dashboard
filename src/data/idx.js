// IDX requests and microsites (mock). Facts come from the live Backoffice and ListaCRM's product docs:
// - A microsite is the agent's MLS-powered website. Every microsite starts with one IDX request.
// - The 14 statuses below are the live Backoffice statuses, in the live order. There is no SLA.
// - Only Stellar MLS (Florida) is supported. IDX Core gets a ListaCRM address; IDX Pro needs the agent's own domain.
// - The license is one four-party agreement (ListaCRM, agent, broker, Stellar MLS); the live list shows it on IDX Pro.
// - A microsite can be published only when its IDX request is IDX compliant and paid (status Published here)
//   and its domain's DNS and SSL are verified. The agent publishes it from Site Builder.
import { WORKSPACES } from './customers'
import { TODAY, addDays, daysFrom } from './subscriptions'
import { fmtDate } from '../utils/format'

export const STATUSES = [
  { id: 'Request submitted', tone: 'info', help: 'The agent sent the IDX request form.' },
  { id: 'Admin approval', tone: 'info', help: 'Waiting for the workspace owner to accept or reject the request (Settings > IDX Settings).' },
  { id: 'MLS Grid entry', tone: 'purple', help: 'ListaCRM prepares the MLS Grid license, usually within 24 hours.' },
  { id: 'Request emailed', tone: 'purple', help: 'The license was emailed from notify@mlsgrid.com.' },
  { id: 'Agent signature', tone: 'purple', help: 'Waiting for the agent to sign the license.' },
  { id: 'Broker signature', tone: 'purple', help: 'Waiting for the broker to sign the license (DocuSign).' },
  { id: 'MLS approval', tone: 'purple', help: 'Everyone signed. Waiting for Stellar MLS to approve.' },
  { id: 'IDX compliant', tone: 'warn', help: 'The MLS feed is active.' },
  { id: 'Payment', tone: 'warn', help: 'Waiting for the IDX add-on payment. The microsite can be published only after payment.' },
  { id: 'Published', tone: 'ok', help: 'IDX compliant and paid. The agent can publish the microsite once the domain is verified.' },
  { id: 'Revoked', tone: 'bad', help: 'IDX access was revoked. The microsite is no longer live and a new IDX request is needed.' },
  { id: 'Domain amendment', tone: 'warn', help: 'The domain on the MLS Grid license has to change.' },
  { id: 'Rejected', tone: 'bad', help: 'The request was rejected. The reason is in the activity log.' },
  { id: 'On hold', tone: 'neutral', help: 'Paused. The note in the activity log says why.' }
]
export const statusOf = id => STATUSES.find(s => s.id === id) || {}
export const FLOW = STATUSES.slice(0, 10).map(s => s.id) // the normal order, Request submitted → Published
export const CLOSED = ['Revoked', 'Rejected']
export const isOpen = r => r.status !== 'Published' && !CLOSED.includes(r.status)
export const isPaid = r => r.status === 'Published'
export const MLS = 'Stellar MLS'
export const TEMPLATES = { 'IDX Core': ['Clarity', 'Bright', 'Noble'], 'IDX Pro': ['Sterling', 'Crestline', 'Apex'] }
export const DOMAIN_STATES = ['Waiting for your DNS records', 'Issuing the certificate', 'Ready to activate', 'Live']

let seed = 7349
const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 }
const pick = a => a[Math.floor(rnd() * a.length)]
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1))
const at = (d, h) => `${addDays(TODAY, d)}T${String(h).padStart(2, '0')}:${String(int(0, 59)).padStart(2, '0')}`
const slug = s => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const OPS = ['Ops Admin', 'Mina Magdy', 'Sara Nabil']
const SITE_TYPE = { 'Solo agent': 'Solo', Team: 'Team', Brokerage: 'Office' }

// Status mix for requests that are not tied to a paid IDX add-on (Admin approval is the biggest group, as on live)
const MIX = [['Request submitted', 5], ['Admin approval', 24], ['MLS Grid entry', 5], ['Request emailed', 3], ['Agent signature', 3], ['Broker signature', 2], ['MLS approval', 2],
  ['IDX compliant', 6], ['Payment', 14], ['Published', 18], ['Revoked', 8], ['Domain amendment', 2], ['Rejected', 6], ['On hold', 2]]
const MIX_TOTAL = MIX.reduce((s, m) => s + m[1], 0)
const pickStatus = () => { let x = rnd() * MIX_TOTAL; for (const [s, w] of MIX) { if ((x -= w) < 0) return s } return 'Published' }

// The steps a request went through to reach its status
const pathTo = status => {
  const i = FLOW.indexOf(status)
  if (i >= 0) return FLOW.slice(0, i + 1)
  if (status === 'Revoked') return [...FLOW, 'Revoked']
  if (status === 'Domain amendment') return [...FLOW.slice(0, int(3, 7)), 'Domain amendment']
  if (status === 'On hold') return [...FLOW.slice(0, int(2, 6)), 'On hold']
  return [...FLOW.slice(0, int(2, 3)), 'Rejected'] // Rejected: by the workspace owner at Admin approval, or by ListaCRM
}
const NOTES = {
  'MLS Grid entry': 'Accepted by the workspace owner.',
  'Request emailed': 'License prepared on MLS Grid and emailed.',
  'Agent signature': 'Agent signed the license.',
  'Broker signature': 'Broker signature requested on DocuSign.',
  'MLS approval': 'Broker signed. Sent to Stellar MLS.',
  'IDX compliant': 'Stellar MLS approved. The feed is active.',
  Payment: 'IDX compliant. Waiting for payment.',
  Published: 'Payment received.',
  Revoked: 'MLS membership lapsed.',
  'Domain amendment': 'The domain on the license has to change.',
  'On hold': 'The agent asked to pause the request.'
}
const REJECT_NOTES = ['The agent is not a Stellar MLS member.', 'Duplicate of an earlier request.', 'The broker did not authorize the request.', 'Rejected by the workspace owner.']

function build() {
  const sites = []
  for (const w of WORKSPACES) {
    const idxAddon = w.addons.find(a => a.id.startsWith('IDX'))?.id || null
    const extra = w.addons.filter(a => a.id === 'Extra Microsite').length
    // Workspaces with an IDX add-on have at least one paid request; about 40% of the others have started one
    const n = idxAddon ? 1 + extra + (w.type === 'Brokerage' ? int(0, 2) : w.type === 'Team' ? int(0, 1) : 0) : rnd() < 0.4 ? (w.type === 'Brokerage' ? int(1, 3) : w.type === 'Team' ? int(1, 2) : 1) : 0
    for (let k = 0; k < n; k++) {
      const product = idxAddon || (rnd() < 0.4 ? 'IDX Pro' : 'IDX Core')
      let status = idxAddon && k === 0 ? 'Published' : pickStatus()
      if (status === 'Domain amendment' && product === 'IDX Core') status = 'Admin approval'
      const type = w.type === 'Brokerage' ? (k === 0 ? 'Office' : pick(['Solo', 'Team'])) : SITE_TYPE[w.type]
      const requester = k === 0 ? w.owner : `${pick(['Nora', 'Leo', 'Ivy', 'Omar', 'Kara', 'Ryan', 'Mia', 'Hana'])} ${pick(['Hayes', 'Ortiz', 'Park', 'Chen', 'Wells', 'Reyes'])}`
      const base = slug(k === 0 ? w.name : requester).slice(0, 22)
      sites.push({ w, k, product, status, type, requester, base })
    }
  }
  // Oldest first so request numbers grow with time
  const dated = sites.map(s => ({ ...s, age: s.status === 'Request submitted' ? int(0, 3) : s.status === 'Admin approval' ? int(1, 40) : s.status === 'Published' || s.status === 'Revoked' ? int(30, 300) : int(5, 120) }))
    .sort((a, b) => b.age - a.age)
  return dated.map((s, i) => {
    const { w, product, status, type, requester, base, age } = s
    const path = pathTo(status)
    const history = [{ at: at(-age, 9), by: requester, kind: 'submitted', to: 'Request submitted', note: '' }]
    // Request submitted → Admin approval happens on submission (same minute, by the requester)
    path.slice(1).forEach((st, j) => {
      const day = j === 0 ? -age : Math.round(-age + (age * j) / Math.max(1, path.length - 1))
      const by = j === 0 ? requester : st === 'MLS Grid entry' ? `${w.owner} (workspace owner)` : st === 'Published' ? 'System' : st === 'Rejected' && path[j] === 'Admin approval' ? `${w.owner} (workspace owner)` : pick(OPS)
      history.push({ at: j === 0 ? history[0].at : at(Math.min(0, day), int(9, 17)), by, kind: st === 'Rejected' ? 'rejected' : 'state', from: path[j], to: st, note: st === 'Rejected' ? pick(REJECT_NOTES) : NOTES[st] || '' })
    })
    const custom = product === 'IDX Pro'
    const domain = custom ? `${base.replace(/-/g, '')}.example` : `${base}.listacrm.com`
    const paid = status === 'Published'
    // Domain state only matters once the request is paid. IDX Core addresses are set up by ListaCRM.
    const domainState = !custom ? 'Live' : paid ? (rnd() < 0.8 ? 'Live' : pick(DOMAIN_STATES.slice(0, 3))) : 'Waiting for your DNS records'
    const published = paid && domainState === 'Live' && w.status !== 'Cancelled' && rnd() < 0.72
    const last = history[history.length - 1]
    return {
      id: `#${101 + i}`, wsId: w.id, workspace: w.name, plan: w.plan, wsType: w.type,
      requester, email: `${requester.split(' ')[0].toLowerCase()}@${slug(w.name).replace(/-/g, '').slice(0, 16)}.example`,
      brokerage: w.type === 'Brokerage' ? w.name : `${pick(['Coastal', 'Keystone', 'Harbor', 'Sunrise', 'Bayview'])} Realty`,
      type, product, mls: MLS, domain, customDomain: custom, agreement: custom ? 'Four-party' : null,
      status, submitted: history[0].at.slice(0, 10), updated: last.at, history,
      microsite: { template: pick(TEMPLATES[product]), domainState, published, publishedAt: published ? addDays(TODAY, -int(1, Math.max(2, age - 5))) : null }
    }
  }).sort((a, b) => (a.updated < b.updated ? 1 : -1))
}

export const IDX_REQUESTS = build()

// What the microsite behind a request can do now. wsAccess is the workspace access (Cancelled pauses it).
export function siteState(r, wsAccess) {
  const m = r.microsite
  if (wsAccess === 'Cancelled') return { label: 'Paused', tone: 'neutral', why: 'The subscription was cancelled. It comes back when the workspace renews.' }
  if (r.status === 'Revoked') return { label: 'IDX access revoked', tone: 'bad', why: 'Not live. A new IDX request is needed.' }
  if (r.status === 'Rejected') return { label: 'Not published', tone: 'neutral', why: 'The IDX request was rejected.' }
  if (r.status === 'Payment') return { label: 'Not published', tone: 'warn', why: 'IDX compliant. Can be published after payment.' }
  if (r.status !== 'Published') return { label: 'Not published', tone: 'neutral', why: `IDX request in ${r.status}. Publishing needs it IDX compliant and paid.` }
  if (m.published) return { label: 'Published', tone: 'ok', why: `Live since ${fmtDate(m.publishedAt)}.` }
  if (m.domainState !== 'Live') return { label: 'Not published', tone: 'warn', why: `Paid. Domain: ${m.domainState}. DNS and SSL must be verified first.` }
  return { label: 'Ready to publish', tone: 'info', why: 'Paid and the domain is verified. The agent publishes it from Site Builder.' }
}

export const daysSince = iso => -daysFrom(iso.slice(0, 10))
export { TODAY }
