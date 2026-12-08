<script setup>
// Workspace 360: one workspace's subscription, members, billing and operator notes, plus the R1 actions.
// Built from the Figma page "Customers" (screens 02–04). Invitations and password resets are sent by the CRM.
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useCustomersStore } from '../store/customers'
import { money, fmtDate, fmtDateTime } from '../utils/format'
import InfoTip from '../components/InfoTip.vue'
import BoDialog from '../components/BoDialog.vue'
import RowMenu from '../components/RowMenu.vue'
import PhoneInput from '../components/PhoneInput.vue'
import { COUNTRIES, countryByCode } from '../data/enterprise'
import { planById } from '../data/catalog'
import { subTone, subNote, ago, seatLevel, entitlements, daysFrom, addDays, TODAY, SUB_EVENTS, RENEWALS, renewalOf, renewalLabel } from '../data/subscriptions'
import { SUSPEND_REASONS, CANCEL_REASONS, ROLES, ROLE_HELP } from '../data/customers'
import { useIdxStore } from '../store/idx'
import { siteState, statusOf, isPaid, MLS } from '../data/idx'
import { usageOf, systemEvents, milestones, MILESTONES, CATEGORIES, LEVELS, LEVEL_TONE, ACTORS, OPERATOR_EVENTS, SUB_EVENT_NAMES } from '../data/usage'

const cs = useCustomersStore()
const idx = useIdxStore()
const route = useRoute()
const router = useRouter()
const w = computed(() => cs.byId(route.params.id))
const planColor = id => planById(id)?.color || '#94a3b8'
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0)
const short = n => (n >= 1e6 ? '$' + (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? '$' + Math.round(n / 1e3) + 'K' : money(n))
const tone = computed(() => (w.value.access === 'Suspended' ? 'bad' : subTone(w.value.access)))
const members = computed(() => (w.value ? cs.membersOf(w.value.id) : []))
const invoices = computed(() => (w.value ? cs.invoicesOf(w.value.id) : []))
// Nobody can sign in to a suspended workspace, so member activity stops at the suspension (same rule as Users & Engagement)
const suspendedFor = computed(() => (w.value?.suspension ? Math.max(0, Math.round((Date.parse(TODAY + 'T23:59') - Date.parse(w.value.suspension.at)) / 60000)) : 0))
const failNote = computed(() => (w.value?.status === 'Grace period' ? (w.value.nextRetry ? `Card declined · retry ${fmtDate(w.value.nextRetry)}` : `Retries done · access until ${fmtDate(w.value.endsAt)}`) : 'Card declined'))
const activeMembers = computed(() => members.value.filter(m => m.status === 'Active'))
const freeSeats = computed(() => Math.max(0, w.value.seats.paid - activeMembers.value.length))

/* ---------- KPIs ---------- */
const kpis = computed(() => {
  const x = w.value
  const plan = planById(x.plan)
  const base = x.interval === 'Annual' ? Math.round(plan.annualPrice / 12) : plan.price
  return [
    { label: 'MRR', value: money(x.mrr), sub: x.mrr ? `${money(base)} plan${x.listMrr - base > 0 ? ' + ' + money(x.listMrr - base) + ' add-ons and seats' : ''}` : 'Not billed', help: 'Monthly recurring revenue from this workspace: plan price plus paid add-ons and extra seats. Annual plans count as one twelfth. Cancelled workspaces are $0.' },
    { label: 'Lifetime revenue', value: money(x.lifetime), sub: `Since ${fmtDate(x.since)}`, help: 'Everything this workspace has paid since it joined. Payments are not refundable. The Billing tab lists the latest invoices.' },
    { label: 'Seats', value: `${activeMembers.value.length} / ${x.seats.paid}`, sub: `${x.seats.included} included${x.extra ? ' + ' + x.extra + ' extra' : ''} · ${freeSeats.value} free`, help: 'Members using a seat out of seats paid for. Invitations that are not accepted yet do not use a seat.' },
    { label: 'Leads', value: x.crm.leads.toLocaleString(), sub: `${x.crm.deals} active deals`, help: 'Leads and active deals in this workspace’s CRM. Read from the CRM; operators cannot change them here.' },
    { label: 'Closed deal value', value: short(x.crm.closedValue), sub: `${x.crm.listings} listings`, help: 'Total sale price of deals marked Closed in this workspace’s CRM, and its listings count.' }
  ]
})

/* ---------- Tabs ---------- */
const TABS = [['overview', 'Overview'], ['usage', 'Usage'], ['members', 'Members'], ['invites', 'Invitations'], ['websites', 'Websites'], ['billing', 'Billing'], ['audit', 'Audit log'], ['notes', 'Notes']]
const tab = ref(TABS.some(t => t[0] === route.query.tab) ? route.query.tab : 'overview')
watch(tab, t => router.replace({ query: { ...route.query, tab: t } }))
const onTabKey = (e, i) => {
  const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
  if (!d) return
  const next = TABS[(i + d + TABS.length) % TABS.length][0]
  tab.value = next
  nextTick(() => document.getElementById(`ws-tab-${next}`)?.focus())
}
const tabCount = id => ({ members: users.value.length, invites: invites.value.length, websites: sites.value.length, billing: invoices.value.length, audit: auditAll.value.length, notes: notes.value.length })[id] ?? null

/* ---------- Overview ---------- */
const banner = computed(() => {
  const x = w.value
  if (x.access === 'Suspended') return { tone: 'bad', text: `Suspended on ${fmtDate(x.suspension.at)} by ${x.suspension.by} · ${x.suspension.reason}. Members cannot sign in. ${x.suspension.note}` }
  if (x.cancellation) return { tone: 'warn', text: `Cancellation scheduled for ${fmtDate(x.renews)} · ${x.cancellation.reason}. Full access until then.` }
  if (x.status === 'Grace period') return { tone: 'warn', text: x.nextRetry ? `Payment failed, so the workspace is in its grace period. Next retry ${fmtDate(x.nextRetry)}; full access until ${fmtDate(x.endsAt)}, then it is suspended.` : `Payment failed and every retry was declined. Full access until ${fmtDate(x.endsAt)}, then the workspace is suspended.` }
  return null
})
const subRows = computed(() => {
  const x = w.value
  return [
    ['Plan', `${x.plan} · ${x.interval} · ${money(planById(x.plan).price)}/mo list`],
    ['Renewal', `${renewalLabel(x, x.access)} · ${RENEWALS.find(r => r[0] === renewalOf(x, x.access))[2]}`],
    ['Billing status', `${x.status}${subNote(x) ? ' · ' + subNote(x) : ''}`],
    [x.status === 'Cancelled' ? 'Ended' : x.renews && daysFrom(x.renews) < 0 ? 'Renewal failed' : 'Next renewal', fmtDate(x.status === 'Cancelled' ? x.endsAt : x.renews)],
    ['Add-ons', x.addons.length || x.extra ? [...x.addons.map(a => a.id), x.extra ? `Extra seat ×${x.extra}` : null].filter(Boolean).join(' · ') : 'None'],
    ['Entitlements', entitlements(x).filter(e => !['Seats', 'Leads, deals and listings'].includes(e[0])).map(([k, v]) => `${k}: ${v}`).join(' · ')],
    ['Payment method', x.pm],
    ['Member since', fmtDate(x.since)]
  ]
})

/* ---------- Websites: one microsite per IDX request ---------- */
// A microsite can be published only when its IDX request is IDX compliant and paid (status Published) and its domain is verified
const sites = computed(() => (w.value ? idx.ofWorkspace(w.value.id).map(r => ({ r, site: siteState(r, w.value.access) })) : []))
const siteCounts = computed(() => {
  const a = sites.value
  return {
    total: a.length,
    approval: a.filter(x => x.r.status === 'Admin approval').length,
    paid: a.filter(x => isPaid(x.r)).length,
    published: a.filter(x => x.site.label === 'Published').length,
    notPublished: a.filter(x => x.site.label !== 'Published').length
  }
})
const siteFilter = ref('all')
const SITE_KPIS = computed(() => [
  { id: 'all', label: 'Microsites', value: siteCounts.value.total, sub: 'One IDX request each', help: 'Every microsite in this workspace. Each one starts with its own IDX request.' },
  { id: 'approval', label: 'Waiting for admin approval', value: siteCounts.value.approval, sub: 'The workspace owner accepts or rejects', help: 'IDX requests in Admin approval. The workspace owner accepts or rejects them in Settings > IDX Settings.' },
  { id: 'paid', label: 'Paid', value: siteCounts.value.paid, sub: 'IDX compliant and paid', help: 'IDX requests that are IDX compliant and paid (status Published). Only these microsites can be published.' },
  { id: 'published', label: 'Published', value: siteCounts.value.published, sub: 'Live microsites', help: 'Microsites the agent published from Site Builder.' },
  { id: 'unpublished', label: 'Not published yet', value: siteCounts.value.notPublished, sub: 'Waiting on IDX, payment or domain', help: 'Microsites that are not live. The Microsite column says what is missing.' }
])
const siteRows = computed(() => sites.value.filter(({ r, site }) => siteFilter.value === 'all' || (siteFilter.value === 'approval' && r.status === 'Admin approval') ||
  (siteFilter.value === 'paid' && isPaid(r)) || (siteFilter.value === 'published' && site.label === 'Published') || (siteFilter.value === 'unpublished' && site.label !== 'Published')))
// Operators can take a live microsite offline (reason required, then confirm) and restore it later
const siteAct = site => (site.label === 'Published' ? { key: 'siteDisable', label: 'Disable' } : site.label === 'Disabled' ? { key: 'siteRestore', label: 'Restore' } : null)
const SITE_REASONS = ['Compliance issue', 'MLS or broker request', 'Copyright or content complaint', 'Security issue', 'Customer request']
const webRows = computed(() => [
  ['Microsites', siteCounts.value.total ? `${siteCounts.value.total} · ${siteCounts.value.published} published · ${siteCounts.value.notPublished} not published` : 'None yet'],
  ['IDX requests', siteCounts.value.total ? `${siteCounts.value.approval} waiting for admin approval · ${siteCounts.value.paid} paid` : 'None yet'],
  ['MLS', `${MLS} · ${w.value.crm.verifiedPct}% agents verified`],
  ['Email domain', w.value.web.emailDomain]
])

/* ---------- Members ---------- */
const mq = ref(''), mRole = ref('all'), mStatus = ref('all')
// Members = people who accepted (rows of ⋮). Invitations have their own tab (rows of buttons).
const MSTATUS = ['Active', 'Deactivated']
const users = computed(() => members.value.filter(m => !m.status.startsWith('Invite')))
const invites = computed(() => members.value.filter(m => m.status.startsWith('Invite')))
const mFiltered = computed(() => {
  const t = mq.value.trim().toLowerCase()
  return users.value.filter(m => (!t || m.name.toLowerCase().includes(t) || m.email.toLowerCase().includes(t)) &&
    (mRole.value === 'all' || m.role === mRole.value) && (mStatus.value === 'all' || m.status === mStatus.value))
})
const mTone = s => ({ Active: 'ok', Deactivated: 'neutral', Invited: 'info', 'Invite expired': 'warn' })[s]
// Last active: nobody can sign in to a suspended workspace, so activity stops at the suspension
const lastSeen = m => (m.lastActive == null ? 'Never signed in' : ago(Math.max(m.lastActive, suspendedFor.value)))
const ROLE_TIP = Object.entries(ROLE_HELP).map(([k, v]) => `${k}: ${v}`).join('\n')
// Row actions (three dots).
const memberItems = m => [
  { key: 'email', label: 'Change email', hint: 'Changes the email they sign in with' },
  { key: 'reset', label: 'Reset password', hint: m.status === 'Active' ? 'The CRM emails a reset link' : 'Reactivate the user first', disabled: m.status !== 'Active' },
  { key: 'sessions', label: 'Sign out all sessions', hint: m.status === 'Active' ? 'Ends every session · password stays the same' : 'Reactivate the user first', disabled: m.status !== 'Active' },
  m.status === 'Active'
    ? { key: 'deactivate', label: 'Deactivate', hint: m.owner ? 'The workspace owner cannot be deactivated' : 'Signs them out and frees the seat', danger: true, disabled: m.owner, sep: true }
    : { key: 'reactivate', label: 'Reactivate', hint: openSeats.value < 1 ? 'No available seat' : 'Uses 1 available seat', disabled: openSeats.value < 1, sep: true }
]
// Invitations tab: Invited can be cancelled; expired can only be resent. Accepted ones are members.
const resendBlock = computed(() => inviteBlock.value)
const iq = ref(''), iStatus = ref('all'), iRole = ref('all'), iSent = ref('all')
const I_STATUS = [['Invited', 'Sent and waiting. The link works for 7 days and holds a seat.'], ['Invite expired', 'Not accepted within 7 days. The link no longer works and the seat is free. Resend sends a new 7-day link.']]
const SENT = [['7', 'Last 7 days', 7], ['30', 'Last 30 days', 30]]
const sentWithin = (m, d) => m.invited && -daysFrom(m.invited) <= d
const addDaysIso = (iso, d) => { const x = new Date(iso + 'T12:00:00'); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10) }
const shortDate = iso => fmtDate(iso).replace(/, \d{4}$/, '')
const inviteNote = m => {
  if (!m.invited) return ''
  if (m.status === 'Invite expired') return `Expired ${shortDate(addDaysIso(m.invited, 7))}`
  const d = daysFrom(m.invited) + 7
  return d <= 0 ? 'Expires today' : d === 1 ? 'Expires tomorrow' : `Expires ${shortDate(addDaysIso(m.invited, 7))}`
}
const iSorted = computed(() => [...invites.value].reverse().sort((a, b) => ((a.invited || '') < (b.invited || '') ? 1 : (a.invited || '') > (b.invited || '') ? -1 : 0)))
const iFiltered = computed(() => {
  const t = iq.value.trim().toLowerCase(), s = SENT.find(x => x[0] === iSent.value)
  return iSorted.value.filter(m => (!t || m.email.toLowerCase().includes(t) || (m.name || '').toLowerCase().includes(t)) &&
    (iStatus.value === 'all' || m.status === iStatus.value) && (iRole.value === 'all' || m.role === iRole.value) && (!s || sentWithin(m, s[2])))
})
const iHas = computed(() => !!iq.value || [iStatus, iRole, iSent].some(r => r.value !== 'all'))
const iClear = () => { iq.value = ''; iStatus.value = iRole.value = iSent.value = 'all' }
const I_ROLES = computed(() => [...new Set(invites.value.map(m => m.role))].sort())
// Funnel: invitations sent in the last 30 days → accepted (joined) → active this week
const funnel = computed(() => {
  const accepted = users.value.filter(m => !m.owner && m.joined && -daysFrom(m.joined) <= 30)
  const sent = accepted.length + invites.value.filter(m => sentWithin(m, 30)).length
  return { sent, accepted: accepted.length, activeWeek: accepted.filter(m => m.lastActive != null && m.lastActive < 7 * 1440).length }
})
const fpct = (a, b) => (b ? Math.round((a / b) * 100) : 0)
const rowAct = (k, m) => { if (k === 'reactivate') reactivateMember(m); else openDlg(k, { member: m, newEmail: '', note: '', reason: '' }) }

/* ---------- Usage (BRD Usage Tracking: counters for the last 30 days, never one row per action) ---------- */
const usage = computed(() => (w.value ? usageOf(w.value, members.value) : null))
const UNPAID = ['Failed']
const outstanding = computed(() => invoices.value.filter(i => UNPAID.includes(i.status)).reduce((t, i) => t + i.total, 0))
// IDX tokens last a year from the first paid request; SSL certificates renew every 90 days from going live
const nextCycle = (from, days) => { let d = addDays(from, days); while (daysFrom(d) < 0) d = addDays(d, days); return d }
const idxToken = computed(() => { const p = sites.value.filter(x => isPaid(x.r)).map(x => x.r.submitted).sort()[0]; return p ? nextCycle(p, 365) : null })
const customSites = computed(() => sites.value.filter(x => x.r.customDomain && isPaid(x.r)))
const sslNext = computed(() => customSites.value.filter(x => x.r.microsite.domainState === 'Live' && x.r.microsite.publishedAt).map(x => nextCycle(x.r.microsite.publishedAt.slice(0, 10), 90)).sort()[0] || null)
const ms = computed(() => (w.value ? milestones(w.value, members.value) : {}))
const nn = x => (x ?? 0).toLocaleString('en-US')
// One tile for both connections: shows the one that needs attention first
const connections = u => {
  const meta = u.social.reconnect ? 'Reconnect required' : u.social.campaigns || u.social.posts ? 'Connected' : 'Not connected'
  return u.signals.calendarFailed ? { label: 'Connections', value: 'Calendar sync failed', sub: 'Meta and Google Calendar', tone: 'bad' }
    : u.social.reconnect ? { label: 'Connections', value: 'Meta reconnect required', sub: 'Meta and Google Calendar', tone: 'warn' }
    : { label: 'Connections', value: meta === 'Connected' ? 'All connected' : 'Meta not connected', sub: 'Meta and Google Calendar' }
}
const usageGroups = computed(() => {
  const u = usage.value, x = w.value
  if (!u) return []
  const hasMls = x.addons.some(a => a.id.startsWith('IDX'))
  return [
    { title: 'Engagement', help: 'Active means someone signed in and did something in the CRM.', tiles: [
      { label: 'Active users', value: nn(u.activeUsers.month), sub: `of ${u.activeUsers.seats} seats this month · ${u.activeUsers.week} this week · ${u.activeUsers.day} today` },
      { label: 'Last active', value: u.lastActive == null ? 'Never' : ago(u.lastActive), sub: 'Most recent action by anyone in the workspace' },
      { label: 'Seat utilization', value: `${u.activeUsers.seats ? Math.round((100 * u.activeUsers.users) / u.activeUsers.seats) : 0}%`, sub: `${u.activeUsers.users} active users / ${u.activeUsers.seats} paid seats` },
      { label: 'Pending invitations', value: nn(pendingInvites.value), sub: `${invites.value.length - pendingInvites.value} expired · 0 delivery failed` }] },
    { title: 'Billing & add-ons', help: 'Invoice Status, Grace Period Status, Add-on Purchase and Add-on Assigned, summed up.', tiles: [
      { label: 'Payment health', value: outstanding.value ? 'Grace period' : 'Paid up', sub: outstanding.value ? failNote.value : 'No unpaid invoices', tone: outstanding.value ? 'warn' : '' },
      { label: 'Outstanding amount', value: money(outstanding.value), sub: outstanding.value ? `${invoices.value.filter(i => UNPAID.includes(i.status)).length} unpaid invoice` : 'All invoices paid', tone: outstanding.value ? 'warn' : '' },
      { label: 'Add-ons in use', value: x.addons.length ? `${x.addons.filter(a => !a.unassigned).length} of ${x.addons.length}` : 'None', sub: x.addons.some(a => a.unassigned) ? 'Bought but not assigned to an agent' : x.addons.length ? x.addons.map(a => a.id).join(' · ') : 'No add-ons bought', tone: x.addons.some(a => a.unassigned) ? 'warn' : '' },
      { label: 'Next renewal', value: x.status === 'Cancelled' ? 'Ended' : fmtDate(x.renews), sub: x.cancellation || x.status === 'Cancelling' ? 'Will not renew · cancellation scheduled' : `${x.plan} · ${x.interval}` }] },
    { title: 'Websites & IDX', help: 'Microsite Publish Status, IDX Connection Status, Domain DNS Status and SSL Certificate Status, summed up.', tiles: [
      { label: 'Microsites live', value: `${siteCounts.value.published} of ${siteCounts.value.total}`, sub: siteCounts.value.total ? 'Published microsites' : 'No microsites yet' },
      { label: 'IDX connection', value: !hasMls ? 'No IDX add-on' : u.listings.mlsHealthy ? 'Active' : 'Failed', sub: !hasMls || !idxToken.value ? 'Nothing to connect yet' : `Token expires ${fmtDate(idxToken.value)}`, tone: hasMls && !u.listings.mlsHealthy ? 'bad' : idxToken.value && daysFrom(idxToken.value) <= 14 ? 'warn' : '' },
      { label: 'Custom domain DNS', value: customSites.value.length ? `${customSites.value.filter(c => c.r.microsite.domainState === 'Live').length} of ${customSites.value.length} verified` : 'None', sub: customSites.value.length ? 'Own domains with DNS verified' : 'Microsites use ListaCRM addresses' },
      { label: 'SSL certificate', value: sslNext.value ? `Renews ${fmtDate(sslNext.value)}` : 'Managed by ListaCRM', sub: sslNext.value ? 'Soonest expiry · renews on its own' : 'No custom domain live', tone: sslNext.value && daysFrom(sslNext.value) <= 14 ? 'warn' : '' }] },
    { title: 'First value', help: 'Milestones from the audit log: Workspace Created, First Login, First Lead Created, First Deal Created.', tiles: MILESTONES.map(([k, l]) => ({ label: l, value: ms.value[k] ? fmtDate(ms.value[k]) : 'Not yet', sub: ms.value[k] ? `${-daysFrom(ms.value[k]) === 0 ? 'Today' : `${-daysFrom(ms.value[k])} days ago`}` : k === 'firstLead' ? 'Offer help importing leads' : k === 'firstDeal' ? 'Pipeline not used yet' : 'No first login yet', tone: ms.value[k] ? '' : 'warn' })) },
    { title: 'Leads & routing', help: 'Lead Created, Lead Assignment Changed, Buyer Profile and Buyer Match Result, counted.', tiles: [
      { label: 'Leads created', value: nn(u.leads.created), sub: 'New leads in the last 30 days' },
      { label: 'Lead assignments', value: nn(u.leads.assigned), sub: `assigned · ${u.leads.unassigned} unassigned${u.leads.routing ? ` · ${u.leads.autoAssigned} by routing` : ''}`, tone: u.leads.unassigned ? 'warn' : '' },
      { label: 'Buyer profiles created', value: nn(u.leads.buyerProfiles), sub: 'Buyer workflow adoption' },
      { label: 'Buyer matches found', value: nn(u.leads.buyerMatches), sub: 'Qualifying matches' }] },
    { title: 'Deals & contacts', help: 'Deal Status Changed, Deal Relationship Changed and External Contact Lifecycle, counted.', tiles: [
      { label: 'Deals created', value: nn(u.deals.created), sub: 'Pipeline adoption' },
      { label: 'Closed won', value: nn(u.deals.closedWon), sub: `${money(u.deals.value)} deal value` },
      { label: 'External contacts created', value: nn(u.contacts.created), sub: 'Lenders, title agents, inspectors…' },
      { label: 'Contacts linked to deals', value: nn(u.contacts.linked), sub: `${u.contacts.dealPct}% of active deals have one` }] },
    { title: 'Activities & listings', help: 'CRM Activity Logged, Task Status, Manual Listing Lifecycle and MLS Listing Sync Status.', tiles: [
      { label: 'Activities logged', value: nn(u.activities.logged), sub: 'Calls, notes, meetings, showings' },
      { label: 'Tasks completed', value: nn(u.activities.tasksDone), sub: `${u.activities.tasksOverdue} overdue`, tone: u.activities.tasksOverdue > 10 ? 'warn' : '' },
      { label: 'Manual listings created', value: nn(u.listings.manual), sub: 'Separate from MLS-synced listings' },
      { label: 'MLS sync health', value: !hasMls ? 'No MLS feed' : u.listings.mlsHealthy ? 'Healthy' : 'Failing', sub: !hasMls ? 'No IDX add-on' : u.listings.mlsHealthy ? `Last sync ${u.listings.mlsMinutes} min ago` : 'Last sync failed today', tone: hasMls && !u.listings.mlsHealthy ? 'bad' : '' }] },
    { title: 'Email', help: 'Direct Email, Email Delivery Result and Email Domain Setup, counted. Every delivered email is a counter here, not an audit row.', tiles: [
      { label: 'Emails sent', value: nn(u.email.direct + u.email.drip), sub: `${nn(u.email.direct)} Direct · ${nn(u.email.drip)} Drip` },
      { label: 'Delivery health', value: u.email.delivered ? `${u.email.delivered}%` : '—', sub: u.email.delivered ? `Bounce ${u.email.bounce}% · Complaints ${u.email.complaints}%` : 'No email sent' },
      { label: 'Direct emails', value: nn(u.email.direct), sub: `${nn(u.email.directLeads)} from leads · ${nn(u.email.directContacts)} from contacts` },
      { label: 'Email domain', value: x.web.emailDomain, sub: x.web.emailDomain === 'Verified' ? 'SPF, DKIM and DMARC pass' : 'Branded sending not set up', tone: x.web.emailDomain === 'Verified' ? '' : 'warn' }] },
    { title: 'Drip campaigns', help: 'Drip Campaign Status plus enrollment and message counters.', tiles: [
      { label: 'Active campaigns', value: nn(u.drip.active), sub: `${u.drip.created} created in the last 30 days` },
      { label: 'Enrollments', value: nn(u.drip.enrollments), sub: `${nn(u.drip.enrolledNow)} still enrolled` },
      { label: 'Messages sent', value: nn(u.drip.email + u.drip.sms), sub: `${nn(u.drip.email)} Email · ${nn(u.drip.sms)} SMS` },
      { label: 'Plan limit', value: x.plan === 'Starter' ? '3' : x.plan === 'Growth' ? '10' : 'Unlimited', sub: 'Active drip campaigns allowed' }] },
    { title: 'Social & ads', help: 'Social Campaign Status, Organic Post Status and Google Ads campaigns, counted. Connections: Social Account Connection (Meta) and Calendar Connection (Google Calendar).', tiles: [
      { label: 'Social campaigns · Meta', value: nn(u.social.campaigns), sub: 'Facebook and Instagram' },
      { label: 'Posts published', value: nn(u.social.posts), sub: 'Organic posts' },
      { label: 'Google Ads campaigns', value: nn(u.ads.google), sub: 'Created from ListaCRM' },
      connections(u)] }
  ]
})

/* ---------- Audit log (BRD: Category · Event · Status · Details · Actor · Follow-up · Reference) ---------- */
const log = computed(() => cs.log.filter(e => e.ws === w.value?.id))
// Status changes use the sheet's template ("… changed from {Old} to {New}."); the reason has its own column
const opDetail = (e, m) => {
  const who = (e.detail || '').split(' · ')[0]
  if (e.action.endsWith('workspace') && e.from && e.to) return `Workspace status changed from ${e.from} to ${e.to}.${e.detail ? ' ' + e.detail : ''}`
  if (e.action.endsWith(' user') && e.from && e.to) return `${who} status changed from ${e.from} to ${e.to}.`
  if (e.action.endsWith('microsite')) return `${e.detail} is now ${m[2]}.`
  if (e.action.endsWith('seat')) return `Seat ${m[2].toLowerCase()} · ${who}.`
  return e.detail
}
const opEvents = computed(() => log.value.map(e => {
  const m = OPERATOR_EVENTS[e.action] || ['Workspace & Onboarding', e.action, 'Done', 'Success']
  return { at: e.at, category: m[0], event: m[1], status: m[2], level: m[3], followUp: m[4] || null, actor: e.actor, actorType: 'Operator', detail: opDetail(e, m), reason: e.reason || null, ref: e.ref || null }
}))
// IDX requests use the sheet's request statuses; the detailed step stays in the details
const idxStatus = h => (h.kind === 'submitted' ? ['Submitted', 'Pending'] : h.kind === 'rejected' || h.to === 'Revoked' ? ['Cancelled', 'Failed'] : h.to === 'Published' ? ['Completed', 'Success'] : h.to === 'On hold' ? ['In Progress', 'Warning'] : ['In Progress', 'Pending'])
const idxActor = by => (by === 'System' ? 'System' : by.endsWith('(workspace owner)') || members.value.some(m => m.name === by) ? 'User' : 'Operator')
const idxEvents = computed(() => (w.value ? idx.ofWorkspace(w.value.id).flatMap(r => r.history.map(h => {
  const [status, level] = idxStatus(h)
  return {
    at: h.at, category: 'IDX / MLS & Verification', event: 'IDX Request Status', status, level,
    actor: h.by.replace(' (workspace owner)', ''), actorType: idxActor(h.by),
    detail: h.kind === 'submitted' ? `IDX request for ${r.domain} is Submitted.` : `IDX request for ${r.domain} is ${status}. Step: ${h.from ? h.from + ' → ' : ''}${h.kind === 'rejected' ? 'Rejected' : h.to}${h.kind === 'undo' ? ' (undo)' : ''}.`,
    reason: h.kind !== 'submitted' && h.note ? h.note : null,
    ref: r.id, followUp: status === 'Cancelled' ? 'Cancelled request — CS to review' : h.to === 'On hold' ? 'On hold — check what is missing' : null
  }
})) : []))
const siteEvents = computed(() => sites.value.filter(x => x.r.microsite.published && x.r.microsite.publishedAt).map(x => ({
  at: x.r.microsite.publishedAt.length > 10 ? x.r.microsite.publishedAt : x.r.microsite.publishedAt + 'T10:00', category: 'Microsite, Domain & SSL', event: 'Microsite Publish Status', status: 'Published', level: 'Success',
  actor: w.value.owner || 'Owner', actorType: 'User', detail: `Microsite ${x.r.domain} is now Published.`, ref: x.r.id, followUp: null
})))
// Subscription and add-on events from Subscriptions, with the sheet's names. Invoice and grace-period events and
// scheduled downgrades already come from systemEvents, so they are left out here.
const SUB_SKIP = e => e.type === 'Invoice status' || e.type === 'Grace period' || (e.type === 'Plan change' && e.result === 'Downgrade scheduled')
const subEvents = computed(() => (w.value ? SUB_EVENTS.filter(e => e.ws === w.value.id && !SUB_SKIP(e)).map(e => ({
  at: e.at, category: e.type.startsWith('Seat') ? 'Users, Roles & Seats' : 'Subscription, Billing & Add-ons', event: SUB_EVENT_NAMES[e.type] || e.type,
  status: e.result.replace(/\b\w/g, c => c.toUpperCase()), level: e.tone === 'bad' ? 'Failed' : e.tone === 'warn' || e.tone === 'purple' ? 'Warning' : 'Success',
  actor: e.actor, actorType: e.actor === 'Stripe' ? 'Provider' : e.actor === 'System' ? 'System' : 'User', detail: e.details.split(' · Reason: ')[0] + '.',
  reason: e.details.includes(' · Reason: ') ? e.details.split(' · Reason: ')[1] : null, ref: e.id, followUp: e.follow ? 'Billing or retention follow-up' : null
})) : []))
// Source: where the event came from (sheet column)
const SOURCE = { Operator: 'Backoffice', User: 'CRM', System: 'ListaCRM' }
const auditAll = computed(() => (w.value ? [...systemEvents(w.value, members.value, invoices.value, usage.value), ...opEvents.value, ...idxEvents.value, ...siteEvents.value, ...subEvents.value] : [])
  .map(e => ({ reason: null, ...e, source: e.source || (e.actorType === 'Provider' ? e.actor : SOURCE[e.actorType] || 'ListaCRM') })).sort((a, b) => (a.at < b.at ? 1 : -1)))
const aFrom = ref(''), aTo = ref('')
const aq = ref(''), aWhen = ref('all'), aCat = ref('all'), aLevel = ref('all'), aActor = ref('all'), aFollow = ref(route.query.follow === 'yes' ? 'yes' : 'all'), aMore = ref(aFollow.value !== 'all')
const AWHEN = [['today', 'Today'], ['7', 'Last 7 days'], ['mtd', 'Month to date'], ['30', 'Last 30 days'], ['custom', 'Custom range']]
const aRangeErr = computed(() => (aWhen.value === 'custom' && aFrom.value && aTo.value && aTo.value < aFrom.value ? 'The end date is before the start date.' : ''))
const inWhen = e => {
  if (aWhen.value === 'all') return true
  if (aWhen.value === 'custom') { const d = e.at.slice(0, 10); return !!aRangeErr.value || ((!aFrom.value || d >= aFrom.value) && (!aTo.value || d <= aTo.value)) }
  if (aWhen.value === 'mtd') return e.at.slice(0, 7) === TODAY.slice(0, 7)
  const d = -daysFrom(e.at.slice(0, 10))
  return aWhen.value === 'today' ? d === 0 : d <= +aWhen.value
}
const auditRows = computed(() => {
  const t = aq.value.trim().toLowerCase()
  return auditAll.value.filter(e => (!t || `${e.event} ${e.status} ${e.detail} ${e.actor} ${e.reason || ''} ${e.source} ${e.ref || ''}`.toLowerCase().includes(t)) && inWhen(e) &&
    (aCat.value === 'all' || e.category === aCat.value) && (aLevel.value === 'all' || e.level === aLevel.value) &&
    (aActor.value === 'all' || e.actorType === aActor.value) && (aFollow.value === 'all' || (aFollow.value === 'yes') === !!e.followUp))
})
const aMoreCount = computed(() => [aActor, aFollow].filter(r => r.value !== 'all').length)
const aHas = computed(() => !!aq.value || [aWhen, aCat, aLevel, aActor, aFollow].some(r => r.value !== 'all'))
const aClear = () => { aq.value = aFrom.value = aTo.value = ''; aWhen.value = aCat.value = aLevel.value = aActor.value = aFollow.value = 'all' }
const followUps = computed(() => auditAll.value.filter(e => e.followUp))
const openFollowUps = () => { aClear(); aFollow.value = 'yes'; aMore.value = true; tab.value = 'audit' }
const LEVEL_TIP = LEVELS.map(([l, h]) => `${l}: ${h}`).join('\n')
const ACTOR_TIP = ACTORS.map(([l, h]) => `${l}: ${h}`).join('\n')
const aPage = ref(1), A_PER = 15
watch([aq, aWhen, aFrom, aTo, aCat, aLevel, aActor, aFollow], () => (aPage.value = 1))
const aPages = computed(() => Math.max(1, Math.ceil(auditRows.value.length / A_PER)))
const auditPage = computed(() => auditRows.value.slice((aPage.value - 1) * A_PER, aPage.value * A_PER))
const latest = computed(() => auditAll.value.slice(0, 4))

/* ---------- Notes ---------- */
const noteText = ref('')
const notes = computed(() => log.value.filter(e => e.action === 'Added internal note'))
const addNote = () => { const t = noteText.value.trim(); if (!t) return; cs.addNote(w.value.id, t); noteText.value = ''; flash('Note added', 'Visible to operators only.') }
const actTone = e => ({ bad: 'bad', ok: 'ok', warn: 'warn', info: 'info' })[e.tone] || 'neutral'

/* ---------- Toast with Undo ---------- */
const toast = ref(null)
let tt = null
const flash = (title, msg, undo) => { clearTimeout(tt); toast.value = { title, msg, action: undo ? { label: 'Undo', run: () => { undo(); toast.value = null } } : null }; tt = setTimeout(() => (toast.value = null), 8000) }

/* ---------- More actions menu ---------- */
const menu = ref(false)
const onDoc = e => { if (!e.target.closest('.bo-menuwrap')) { menu.value = false } }
onMounted(() => document.addEventListener('click', onDoc))
// Row actions from the Customers list arrive as ?do=… and open the same confirmation here
onMounted(async () => {
  const k = route.query.do
  if (!k || !w.value) return
  router.replace({ query: { ...route.query, do: undefined } })
  await nextTick()
  if (k === 'suspend' && w.value.access !== 'Cancelled' && w.value.access !== 'Suspended') openDlg('suspend')
  else if (k === 'reactivate' && w.value.access === 'Suspended') openDlg('reactivate')
  else if (k === 'cancel' && w.value.status !== 'Cancelled' && !w.value.cancellation) openDlg('cancel')
  else if (k === 'withdraw' && w.value.cancellation) { cs.undoCancel(w.value.id); flash('Cancellation withdrawn', 'The subscription continues.') }
})
onBeforeUnmount(() => { document.removeEventListener('click', onDoc); clearTimeout(tt) })

/* ---------- Dialogs ---------- */
const dlg = ref(null) // 'suspend' | 'reactivate' | 'cancel' | 'edit' | 'invite' | 'email' | 'reset' | 'sessions' | 'deactivate' | 'siteDisable' | 'siteRestore'
const form = ref({})
const tried = ref(false)
// Suspend, cancel, invite and change email have a second step that shows what will happen before it is done
const NEEDS_CONFIRM = ['suspend', 'cancel', 'invite', 'email', 'siteDisable']
const step = ref('form')
const openDlg = (k, extra = {}) => {
  menu.value = false; tried.value = false; step.value = 'form'
  if (k === 'email') cs.seedAll() // the new email must be unique across every workspace
  const x = w.value
  form.value = k === 'edit' ? { name: x.name, email: x.email, city: x.city, tags: (x.tags || []).join(', '), logo: x.logo, logoErr: '', country: x.country, timezone: x.timezone, phone: x.phone || '', phoneCountry: x.phoneCountry }
    : k === 'invite' ? { email: '', role: w.value.type === 'Solo agent' ? 'Solo Agent' : 'Team Member', team: members.value[0]?.team || '' }
    : k === 'cancel' ? { reason: '', details: '', when: 'end' }
    : k === 'suspend' ? { reason: '', note: '' } : { ...extra }
  dlg.value = k
}
const emailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)
const errors = computed(() => {
  const f = form.value, e = {}
  if (dlg.value === 'suspend') { if (!f.reason) e.reason = 'Choose a reason.'; if (!f.note?.trim()) e.note = 'Add a note so the next operator knows what to fix.' }
  if (dlg.value === 'cancel' && !f.reason) e.reason = 'Choose a reason.'
  if (dlg.value === 'edit') {
    if (!f.name?.trim()) e.name = 'Enter the workspace name.'
    if (!emailOk(f.email || '')) e.email = 'Enter a valid email.'
    if (f.phone && f.phone.replace(/\D/g, '').length < 7) e.phone = 'Enter a full phone number, or leave it empty.'
  }
  if (dlg.value === 'siteDisable' && !f.reason) e.reason = 'Choose a reason.'
  if (dlg.value === 'invite') {
    if (openSeats.value < 1) e.seats = 'No available seats. The owner buys a seat or frees one first.'
    if (!emailOk(f.email || '')) e.email = 'Enter a valid email.'
    else if (members.value.some(m => m.email.toLowerCase() === f.email.toLowerCase())) e.email = 'This person is already a member or invited.'
  }
  if (dlg.value === 'email') {
    const n = (f.newEmail || '').trim().toLowerCase()
    if (!emailOk(n)) e.newEmail = 'Enter a valid email.'
    else if (n === f.member.email.toLowerCase()) e.newEmail = 'This is already their email.'
    else if (cs.users.some(u => u.email.toLowerCase() === n) || members.value.some(m => m.email.toLowerCase() === n)) e.newEmail = 'Another ListaCRM user already signs in with this email.'
    if (!f.note?.trim()) e.note = 'Say who asked for the change and how you checked it was them.'
  }
  return e
})
// A pending invitation holds a seat, so every invitation sent can be accepted
const pendingInvites = computed(() => members.value.filter(m => m.status === 'Invited').length)
const openSeats = computed(() => Math.max(0, freeSeats.value - pendingInvites.value))
const inviteBlock = computed(() => w.value.access === 'Suspended' ? 'The workspace is suspended. Reactivate it first.' : w.value.access === 'Cancelled' ? 'The workspace is cancelled.' : w.value.plan === 'Starter' ? 'Starter has one seat. The owner upgrades to Growth to add members.' : openSeats.value < 1 ? 'No available seats. The owner buys a seat or frees one first.' : '')
const inviteSeatNote = computed(() => `${openSeats.value} of ${w.value.seats.paid} seats available (${activeMembers.value.length} used, ${pendingInvites.value} held by pending invitations). This invitation holds 1 seat.`)
const submit = () => {
  tried.value = true
  if (Object.keys(errors.value).length) return
  if (NEEDS_CONFIRM.includes(dlg.value) && step.value === 'form') { step.value = 'confirm'; return }
  const x = w.value, f = form.value, k = dlg.value
  dlg.value = null
  if (k === 'suspend') { cs.suspend(x.id, f.reason, f.note.trim()); flash('Workspace suspended', `${x.name} · members are signed out.`) }
  if (k === 'reactivate') { const s = cs.reactivate(x.id); flash('Workspace reactivated', 'Members can sign in again.', () => cs.restoreSuspension(s)) }
  if (k === 'cancel') { cs.cancel(x.id, f.reason, f.details.trim(), f.when); flash('Cancellation scheduled', `Renewal is off. Access ends ${fmtDate(x.renews)}.`, () => cs.undoCancel(x.id)) }
  if (k === 'edit') { const tags = f.tags.split(',').map(t => t.trim()).filter(Boolean); const ok = cs.editProfile(x.id, { name: f.name.trim(), email: f.email.trim(), city: f.city.trim(), tags, logo: f.logo, country: f.country, timezone: f.timezone, phone: f.phone.trim(), phoneCountry: f.phoneCountry }); flash(ok ? 'Profile saved' : 'Nothing changed', ok ? 'Written to the audit log.' : '') }
  if (k === 'invite') { cs.invite(x.id, f.email.trim(), f.role, f.team); flash('Invitation requested', `The CRM emails ${f.email.trim()}. The link expires in 7 days.`) }
  if (k === 'email') { const undo = cs.changeEmail(x.id, f.member.id, f.newEmail.trim(), f.note.trim()); flash('Email changed', `${f.member.name} now signs in with ${f.newEmail.trim()}. The CRM emails both addresses.`, undo) }
  if (k === 'resend') { cs.resendInvite(x.id, f.member.id); flash('Invitation resent', `The CRM emails ${f.member.email} a new link. It expires in 7 days.`) }
  if (k === 'reset') { cs.resetPassword(x.id, f.member.id); flash('Reset link requested', `The CRM emails ${f.member.email}.`) }
  if (k === 'deactivate') { cs.setMemberStatus(x.id, f.member.id, 'Deactivated', f.reason.trim()); flash('Member deactivated', `${f.member.name} can no longer sign in. Their seat is free.`, () => cs.setMemberStatus(x.id, f.member.id, 'Active', 'Undo of deactivation')) }
  if (k === 'sessions') { cs.signOutSessions(x.id, f.member.id, f.reason.trim()); flash('Signed out everywhere', `${f.member.name} must sign in again on every device. Their password did not change.`) }
  if (k === 'siteDisable') {
    const why = f.note.trim() ? `${f.reason} · ${f.note.trim()}` : f.reason, undo = idx.setSiteDisabled(f.r.id, true, why)
    cs.microsite(x.id, f.r.id, f.r.domain, true, why)
    flash('Microsite disabled', `${f.r.domain} is offline for visitors. Restore it from this tab.`, () => { undo(); cs.microsite(x.id, f.r.id, f.r.domain, false, 'Undo of disable') })
  }
  if (k === 'siteRestore') {
    const before = f.r.microsite.disabled, why = f.reason.trim() || 'Issue resolved'
    idx.setSiteDisabled(f.r.id, false)
    cs.microsite(x.id, f.r.id, f.r.domain, false, why)
    flash('Microsite restored', `${f.r.domain} is live again.`, () => { idx.setSiteDisabled(f.r.id, true, before.reason); cs.microsite(x.id, f.r.id, f.r.domain, true, 'Undo of restore') })
  }
}
const reactivateMember = m => { cs.setMemberStatus(w.value.id, m.id, 'Active'); flash('Member reactivated', `${m.name} uses a seat again.`, () => cs.setMemberStatus(w.value.id, m.id, 'Deactivated')) }
// Profile: timezone list and logo upload (PNG, JPG or SVG up to 1 MB, kept as a data URL in this prototype)
const TIMEZONES = [['America/New_York', 'Eastern (ET)'], ['America/Chicago', 'Central (CT)'], ['America/Denver', 'Mountain (MT)'], ['America/Phoenix', 'Arizona (MST)'], ['America/Los_Angeles', 'Pacific (PT)'], ['America/Anchorage', 'Alaska (AKT)'], ['Pacific/Honolulu', 'Hawaii (HT)'], ['Europe/London', 'London (GMT/BST)'], ['Asia/Dubai', 'Dubai (GST)'], ['Africa/Cairo', 'Cairo (EET)']]
const tzLabel = id => (TIMEZONES.find(t => t[0] === id) || [id, id])[1]
const initials = n => (n || '').split(/\s+/).filter(Boolean).map(x => x[0]).slice(0, 2).join('').toUpperCase()
const onLogo = ev => {
  const file = ev.target.files?.[0]; ev.target.value = ''
  if (!file) return
  if (!/^image\/(png|jpeg|svg\+xml)$/.test(file.type)) { form.value.logoErr = 'Use a PNG, JPG or SVG file.'; return }
  if (file.size > 1024 * 1024) { form.value.logoErr = 'The logo must be 1 MB or smaller.'; return }
  const rd = new FileReader(); rd.onload = () => { form.value.logo = rd.result; form.value.logoErr = '' }; rd.readAsDataURL(file)
}
const cancelInvite = m => { const r = cs.cancelInvite(w.value.id, m.id); flash('Invitation cancelled', m.email, () => cs.restoreInvite(w.value.id, r)) }
</script>

<template>
  <div v-if="!w" class="bo-page">
    <div class="bo-card bo-empty">
      <div style="font-weight: 600; color: var(--bo-text)">This workspace was not found.</div>
      <div style="margin: 4px 0 12px">It may have been removed, or the link is wrong.</div>
      <RouterLink class="bo-btn" :to="{ name: 'customers' }">Back to customers</RouterLink>
    </div>
  </div>

  <div v-else class="bo-page">
    <!-- Header -->
    <div class="bo-between" style="align-items: flex-end">
      <div style="flex: 1 1 360px" class="bo-stack">
        <div class="bo-crumbs"><RouterLink :to="{ name: 'customers' }">← All customers</RouterLink></div>
        <div class="bo-rowflex" style="gap: 12px; flex-wrap: nowrap">
          <span class="ws-logo" aria-hidden="true"><img v-if="w.logo" :src="w.logo" alt="" /><template v-else>{{ initials(w.name) }}</template></span>
          <h1 class="bo-h1" style="margin: 0">{{ w.name }}</h1>
        </div>
        <div class="bo-rowflex" style="gap: 10px">
          <span style="font-weight: 600"><i class="bo-dot" :style="{ background: planColor(w.plan) }"></i>{{ w.plan }}</span><span class="bo-hint">· {{ w.interval }}</span>
          <span class="bo-pill" :class="tone">{{ w.access }}</span>
          <span v-for="t in w.tags" :key="t" class="bo-tag sm">{{ t }}</span>
        </div>
        <div class="bo-sub">{{ w.type }} · {{ w.city }}, {{ countryByCode(w.country)?.name || w.country }} · {{ tzLabel(w.timezone) }} · Owner {{ w.owner }} · {{ w.email }}<template v-if="w.phone"> · {{ countryByCode(w.phoneCountry)?.dial }} {{ w.phone }}</template> · Joined {{ fmtDate(w.since) }} · ID {{ w.id }}</div>
      </div>
      <div class="bo-rowflex">
        <button class="bo-btn" @click="openDlg('edit')">Edit profile</button>
        <button class="bo-btn" :disabled="!!inviteBlock" :title="inviteBlock" @click="openDlg('invite')">Invite user</button>
        <div class="bo-menuwrap">
          <button class="bo-btn" :aria-expanded="menu" aria-haspopup="menu" @click.stop="menu = !menu">More actions ▾</button>
          <div v-if="menu" class="bo-menu" role="menu">
            <button v-if="w.access === 'Suspended'" role="menuitem" @click="openDlg('reactivate')"><span><strong>Reactivate workspace</strong><span class="bo-hint">Members can sign in again</span></span></button>
            <button v-else role="menuitem" :disabled="w.access === 'Cancelled'" @click="openDlg('suspend')"><span><strong class="bo-dangertext">Suspend workspace</strong><span class="bo-hint">Signs everyone out · Admin only</span></span></button>
            <button v-if="w.cancellation" role="menuitem" @click="cs.undoCancel(w.id); menu = false; flash('Cancellation withdrawn', 'The subscription continues.')"><span><strong>Withdraw cancellation</strong><span class="bo-hint">Keeps the subscription running</span></span></button>
            <button v-else role="menuitem" :disabled="w.status === 'Cancelled'" @click="openDlg('cancel')"><span><strong class="bo-dangertext">Cancel workspace</strong><span class="bo-hint">Ends billing · nothing is deleted · Admin only</span></span></button>
          </div>
        </div>
      </div>
    </div>

    <section class="bo-grid-5" aria-label="Workspace KPIs">
      <div v-for="k in kpis" :key="k.label" class="bo-card bo-kpi">
        <div class="bo-kpi-head">
          <div class="bo-kpi-label">{{ k.label }}</div>
          <InfoTip :text="k.help" :label="`How ${k.label} is calculated`" align="right" />
        </div>
        <div class="bo-kpi-value">{{ k.value }}</div>
        <div class="bo-hint">{{ k.sub }}</div>
      </div>
    </section>

    <div class="bo-tabs" role="tablist" aria-label="Workspace sections">
      <button v-for="([id, label], i) in TABS" :id="`ws-tab-${id}`" :key="id" class="bo-tab" :class="{ on: tab === id }" role="tab"
        :aria-selected="tab === id" :aria-controls="`ws-panel-${id}`" :tabindex="tab === id ? 0 : -1" @click="tab = id" @keydown="onTabKey($event, i)">
        {{ label }}<span v-if="tabCount(id) !== null" class="n">{{ tabCount(id) }}</span>
      </button>
    </div>

    <!-- ================= Overview ================= -->
    <div v-if="tab === 'overview'" id="ws-panel-overview" role="tabpanel" aria-labelledby="ws-tab-overview" class="bo-grid-2" style="align-items: start">
      <div class="bo-stack" style="gap: 16px">
        <div v-if="banner" class="bo-banner" :class="banner.tone === 'bad' ? 'err' : banner.tone === 'info' ? 'note' : 'warn'" role="status">{{ banner.text }}</div>
        <section class="bo-card bo-pad bo-stack">
          <div class="bo-between">
            <h2 class="bo-h2">Subscription</h2>
            <RouterLink class="bo-link" :to="{ name: 'subscriptions', query: { tab: 'list' } }">Open in Subscriptions</RouterLink>
          </div>
          <div class="bo-kv" v-for="[k, v] in subRows" :key="k"><span>{{ k }}</span><strong>{{ v }}</strong></div>
        </section>
      </div>
      <div class="bo-stack" style="gap: 16px">
        <section class="bo-card bo-pad bo-stack">
          <div class="bo-between">
            <h2 class="bo-h2 bo-thtip">Websites <InfoTip text="Microsites and their IDX requests. A microsite can be published only when its IDX request is IDX compliant and paid, and its domain is verified." label="About websites" align="right" /></h2>
            <button class="bo-link" @click="tab = 'websites'">See websites</button>
          </div>
          <div class="bo-kv" v-for="[k, v] in webRows" :key="k"><span>{{ k }}</span><strong>{{ v }}</strong></div>
        </section>
        <section class="bo-card bo-pad bo-stack">
          <div class="bo-between">
            <h2 class="bo-h2">Latest activity</h2>
            <button class="bo-link" @click="tab = 'audit'">Open audit log</button>
          </div>
          <div v-if="!latest.length" class="bo-hint">No activity yet.</div>
          <div class="bo-tl">
            <div v-for="(e, i) in latest" :key="i" class="bo-tl-item">
              <i class="bo-tl-dot" :class="LEVEL_TONE[e.level]"></i>
              <div class="bo-between" style="flex: 1; gap: 12px"><span><strong>{{ e.event }}</strong> · {{ e.detail }}</span><span class="bo-hint nowrap">{{ fmtDate(e.at) }} · {{ e.actor }}</span></div>
            </div>
          </div>
        </section>
      </div>
    </div>

    <!-- ================= Usage ================= -->
    <section v-if="tab === 'usage'" id="ws-panel-usage" role="tabpanel" aria-labelledby="ws-tab-usage" class="bo-stack" style="gap: 16px">
      <div class="bo-hint">Last 30 days · counters from the CRM, as of {{ fmtDate(TODAY) }} · important status changes are in the audit log</div>
      <div class="ws-usage-grid">
        <section v-for="g in usageGroups" :key="g.title" class="bo-card bo-pad bo-stack">
          <h2 class="bo-h2 bo-thtip">{{ g.title }} <InfoTip :text="g.help" :label="`About ${g.title}`" /></h2>
          <div class="ws-tiles">
            <div v-for="t in g.tiles" :key="t.label" class="ws-tile">
              <div class="bo-hint">{{ t.label }}</div>
              <div class="ws-tile-v" :class="t.tone">{{ t.value }}</div>
              <div class="bo-hint">{{ t.sub }}</div>
            </div>
          </div>
        </section>
      </div>
      <section class="bo-card bo-pad bo-stack">
        <div class="bo-between">
          <h2 class="bo-h2 bo-thtip">Open follow-ups · {{ followUps.length }} <InfoTip text="Audit log events that Customer Success or Ops should act on, for example a failed payment, an expired invitation or a stalled onboarding." label="About follow-ups" /></h2>
          <button class="bo-btn" :disabled="!followUps.length" @click="openFollowUps">Open in audit log</button>
        </div>
        <div v-if="!followUps.length" class="bo-hint">Nothing to follow up.</div>
        <div class="bo-tl">
          <div v-for="(e, i) in followUps.slice(0, 5)" :key="i" class="bo-tl-item">
            <i class="bo-tl-dot" :class="LEVEL_TONE[e.level]"></i>
            <div class="bo-between" style="flex: 1; gap: 12px"><span><strong>{{ e.followUp }}</strong> · {{ e.event }}: {{ e.status }}</span><span class="bo-hint nowrap">{{ fmtDate(e.at) }}</span></div>
          </div>
        </div>
      </section>
    </section>

    <!-- ================= Members ================= -->
    <section v-if="tab === 'members'" id="ws-panel-members" role="tabpanel" aria-labelledby="ws-tab-members" class="bo-card">
      <div class="bo-pad bo-stack" style="padding-bottom: 14px">
        <div class="bo-between">
          <div>
            <h2 class="bo-h2">Members <span class="bo-hint" style="font-weight: 400">· {{ mFiltered.length }} of {{ users.length }}</span></h2>
            <div class="bo-hint">{{ activeMembers.length }} of {{ w.seats.paid }} seats used · {{ pendingInvites }} held by pending invitations</div>
          </div>
          <button class="bo-btn" :disabled="!!inviteBlock" :title="inviteBlock" @click="openDlg('invite')">Invite user</button>
        </div>
        <div class="bo-filters">
          <div class="bo-fsearch">
            <label class="bo-flabel" for="ws-mq">Search</label>
            <input id="ws-mq" v-model="mq" class="bo-in" type="search" placeholder="Name or email" />
          </div>
          <div>
            <div class="bo-flabel bo-thtip"><label for="ws-role">Role</label><InfoTip :text="ROLE_TIP" label="What each role can do" /></div>
            <select id="ws-role" v-model="mRole" class="bo-in"><option value="all">All roles</option><option v-for="r in [...ROLES, 'Solo Agent']" :key="r" :value="r">{{ r }}</option></select>
          </div>
          <div>
            <label class="bo-flabel" for="ws-ms">Status</label>
            <select id="ws-ms" v-model="mStatus" class="bo-in"><option value="all">All statuses</option><option v-for="s in MSTATUS" :key="s" :value="s">{{ s }}</option></select>
          </div>
          <div class="bo-factions">
            <button class="bo-btn" :disabled="!mq && mRole === 'all' && mStatus === 'all'" @click="mq = ''; mRole = mStatus = 'all'">Clear filters</button>
          </div>
        </div>
      </div>
      <div class="bo-tablewrap">
        <table class="bo-table roomy dense">
          <thead><tr><th>Member</th><th><span class="bo-thtip">Role <InfoTip :text="ROLE_TIP" label="What each role can do" /></span></th><th>Status</th><th>Seat</th><th>Team</th><th>Joined</th><th>Last active</th><th class="bo-act">Actions</th></tr></thead>
          <tbody>
            <tr v-for="m in mFiltered" :key="m.id">
              <td style="min-width: 180px"><div style="font-weight: 600">{{ m.name }}</div><div class="bo-sub2">{{ m.email }}</div></td>
              <td class="nowrap">{{ m.role }}<div v-if="m.owner" class="bo-sub2">Owner</div></td>
              <td class="nowrap"><span class="bo-pill" :class="mTone(m.status)">{{ m.status }}</span></td>
              <td>{{ m.seat ? 'Yes' : 'No' }}</td>
              <td class="nowrap">{{ m.team }}</td>
              <td class="nowrap">{{ m.joined ? fmtDate(m.joined) : '—' }}</td>
              <td class="nowrap">{{ lastSeen(m) }}</td>
              <td class="bo-act">
                <RowMenu :label="`Actions for ${m.name}`" :title="m.owner ? `${m.name} · Owner` : m.name" :items="memberItems(m)" @select="k => rowAct(k, m)" />
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="!mFiltered.length" class="bo-empty"><div style="font-weight: 600; color: var(--bo-text)">No members match these filters.</div></div>
      </div>
    </section>
    <!-- ================= Invitations ================= -->
    <section v-if="tab === 'invites'" id="ws-panel-invites" role="tabpanel" aria-labelledby="ws-tab-invites" class="bo-stack" style="gap: 16px">
      <div class="bo-card bo-pad bo-stack">
        <div>
          <h2 class="bo-h2 bo-thtip">Invitation funnel <InfoTip text="Sent: invitations sent in the last 30 days. Accepted: people who joined this workspace in that time. Active this week: of those who joined, how many were active in the last 7 days." label="About the invitation funnel" /></h2>
          <div class="bo-hint">Invitations sent in the last 30 days · an invitation expires after 7 days</div>
        </div>
        <div class="ws-funnel">
          <div v-for="s in [['Sent', funnel.sent, 100, '100%'], ['Accepted', funnel.accepted, fpct(funnel.accepted, funnel.sent), `${fpct(funnel.accepted, funnel.sent)}% of sent`], ['Active this week', funnel.activeWeek, fpct(funnel.activeWeek, funnel.sent), `${fpct(funnel.activeWeek, funnel.accepted)}% of accepted`]]" :key="s[0]" class="ws-fstep">
            <div class="bo-between"><strong style="font-size: 13.5px">{{ s[0] }}</strong><span><strong>{{ s[1] }}</strong> <span class="bo-hint">{{ s[3] }}</span></span></div>
            <div class="bo-bar"><div :style="{ width: s[2] + '%' }"></div></div>
          </div>
        </div>
      </div>

      <div class="bo-card">
        <div class="bo-pad bo-stack" style="padding-bottom: 14px">
          <div class="bo-between">
            <div>
              <h2 class="bo-h2">Pending invitations <span class="bo-hint" style="font-weight: 400">· {{ iFiltered.length }} of {{ invites.length }}</span></h2>
              <div class="bo-hint">{{ pendingInvites }} waiting and holding a seat · newest first · the CRM sends the invitation email</div>
            </div>
            <button class="bo-btn" :disabled="!!inviteBlock" :title="inviteBlock" @click="openDlg('invite')">Invite user</button>
          </div>
          <div class="bo-filters">
            <div class="bo-fsearch">
              <label class="bo-flabel" for="ws-iq">Search</label>
              <input id="ws-iq" v-model="iq" class="bo-in" type="search" placeholder="Email or name" />
            </div>
            <div>
              <div class="bo-flabel bo-thtip"><label for="ws-istatus">Status</label><InfoTip :text="I_STATUS.map(([s, h]) => `${s}: ${h}`).join('\n')" label="What each status means" /></div>
              <select id="ws-istatus" v-model="iStatus" class="bo-in"><option value="all">All statuses</option><option v-for="[s] in I_STATUS" :key="s" :value="s">{{ s }} ({{ invites.filter(m => m.status === s).length }})</option></select>
            </div>
            <div>
              <label class="bo-flabel" for="ws-irole">Role</label>
              <select id="ws-irole" v-model="iRole" class="bo-in"><option value="all">All roles</option><option v-for="r in I_ROLES" :key="r" :value="r">{{ r }}</option></select>
            </div>
            <div>
              <label class="bo-flabel" for="ws-isent">Sent</label>
              <select id="ws-isent" v-model="iSent" class="bo-in"><option value="all">Any time</option><option v-for="s in SENT" :key="s[0]" :value="s[0]">{{ s[1] }}</option></select>
            </div>
            <div class="bo-factions"><button class="bo-btn" :disabled="!iHas" @click="iClear">Clear filters</button></div>
          </div>
        </div>
        <div class="bo-tablewrap">
          <table class="bo-table roomy dense">
            <thead><tr><th>Invitation</th><th>Role</th><th>Team</th><th>Status</th><th>Sent</th><th class="bo-act">Actions</th></tr></thead>
            <tbody>
              <tr v-for="m in iFiltered" :key="m.id">
                <td style="min-width: 200px"><div style="font-weight: 600">{{ m.email }}</div><div class="bo-sub2">{{ m.name }}</div></td>
                <td class="nowrap">{{ m.role }}</td>
                <td class="nowrap">{{ m.team }}</td>
                <td class="nowrap"><span class="bo-pill" :class="mTone(m.status)">{{ m.status }}</span><div class="bo-sub2">{{ inviteNote(m) }}</div></td>
                <td class="nowrap bo-hint">{{ m.invited ? fmtDate(m.invited) : '—' }}</td>
                <td class="bo-act">
                  <button v-if="m.status === 'Invited'" class="bo-btn sm" @click="cancelInvite(m)">Cancel invitation</button>
                  <button v-else class="bo-btn sm" :disabled="!!resendBlock" :title="resendBlock" @click="openDlg('resend', { member: m })">Resend invitation</button>
                </td>
              </tr>
            </tbody>
          </table>
          <div v-if="!iFiltered.length" class="bo-empty">
            <div style="font-weight: 600; color: var(--bo-text)">{{ invites.length ? 'No invitations match these filters.' : 'No pending invitations.' }}</div>
            <div v-if="!invites.length">{{ inviteBlock || 'Invite a user to add them to this workspace.' }}</div>
            <button v-if="iHas" class="bo-btn" style="margin-top: 12px" @click="iClear">Clear filters</button>
            <button v-else-if="!invites.length && !inviteBlock" class="bo-btn" style="margin-top: 12px" @click="openDlg('invite')">Invite user</button>
          </div>
        </div>
      </div>
    </section>

    <!-- ================= Websites ================= -->
    <template v-if="tab === 'websites'">
      <section id="ws-panel-websites" role="tabpanel" aria-labelledby="ws-tab-websites" class="bo-stack" style="gap: 16px">
        <div class="bo-grid-5" aria-label="Website KPIs">
          <div v-for="k in SITE_KPIS" :key="k.id" class="bo-card bo-kpi click" :style="siteFilter === k.id ? 'border-color: var(--bo-primary)' : ''" tabindex="0" role="button"
            :aria-pressed="siteFilter === k.id" :aria-label="`${k.label}: ${k.value}. Show these microsites`" @click="siteFilter = k.id" @keydown.enter="siteFilter = k.id">
            <div class="bo-kpi-head">
              <div class="bo-kpi-label">{{ k.label }}</div>
              <InfoTip :text="k.help" :label="`About ${k.label}`" align="right" />
            </div>
            <div class="bo-kpi-value">{{ k.value }}</div>
            <div class="bo-hint">{{ k.sub }}</div>
          </div>
        </div>
        <section class="bo-card">
          <div class="bo-pad bo-between" style="padding-bottom: 14px">
            <div>
              <h2 class="bo-h2">Microsites <span class="bo-hint" style="font-weight: 400">· {{ siteRows.length }} of {{ sites.length }}</span></h2>
              <div class="bo-hint">Publishing needs the IDX request IDX compliant and paid, and the domain verified. The agent publishes from Site Builder. Operators can disable a live microsite, with a reason, and restore it.</div>
            </div>
            <div class="bo-rowflex">
              <button class="bo-btn" :disabled="siteFilter === 'all'" @click="siteFilter = 'all'">Show all</button>
              <RouterLink class="bo-btn" :to="{ name: 'compliance', query: { view: 'all', q: w.name } }">Open in IDX Requests</RouterLink>
            </div>
          </div>
          <div class="bo-tablewrap">
            <table class="bo-table roomy dense">
              <thead><tr>
                <th>Microsite</th>
                <th><span class="bo-thtip">IDX request <InfoTip text="The request that licenses MLS listings for this microsite. Open it to see every status change." label="About IDX requests" /></span></th>
                <th>Add-on</th>
                <th><span class="bo-thtip">Paid <InfoTip text="Yes when the request is IDX compliant and paid (status Published)." label="About paid" /></span></th>
                <th><span class="bo-thtip">Domain <InfoTip text="IDX Core uses a ListaCRM address. IDX Pro needs the agent's own domain with DNS and SSL verified." label="About domains" /></span></th>
                <th>Microsite</th>
                <th>Submitted</th>
                <th class="bo-num">Last change</th>
                <th class="bo-act">Actions</th>
              </tr></thead>
              <tbody>
                <tr v-for="{ r, site } in siteRows" :key="r.id">
                  <td style="min-width: 200px"><div style="font-weight: 600">{{ r.domain }}</div><div class="bo-sub2">{{ r.microsite.template }} template · {{ r.type }} · {{ r.requester }}</div></td>
                  <td class="nowrap">
                    <RouterLink class="bo-link bo-mono" :to="{ name: 'compliance', query: { view: 'all', id: r.id.slice(1), panel: 'log' } }">{{ r.id }}</RouterLink>
                    <div><span class="bo-pill" :class="statusOf(r.status).tone" :title="statusOf(r.status).help">{{ r.status }}</span></div>
                  </td>
                  <td class="nowrap">{{ r.product }}<div v-if="r.agreement" class="bo-sub2">{{ r.agreement }} agreement</div></td>
                  <td>{{ isPaid(r) ? 'Yes' : 'No' }}</td>
                  <td class="nowrap">{{ r.customDomain ? 'Own domain' : 'ListaCRM address' }}<div class="bo-sub2">{{ isPaid(r) ? r.microsite.domainState : '—' }}</div></td>
                  <td style="min-width: 200px"><span class="bo-pill" :class="site.tone">{{ site.label }}</span><div class="bo-sub2">{{ site.why }}</div></td>
                  <td class="nowrap">{{ fmtDate(r.submitted) }}</td>
                  <td class="bo-num nowrap">{{ fmtDateTime(r.updated) }}<div class="bo-sub2">{{ r.history[r.history.length - 1].by }}</div></td>
                  <td class="bo-act">
                    <button v-if="siteAct(site)" class="bo-btn sm" @click="openDlg(siteAct(site).key, { r, reason: '', note: '' })">{{ siteAct(site).label }}</button>
                    <span v-else class="bo-hint">—</span>
                  </td>
                </tr>
              </tbody>
            </table>
            <div v-if="!sites.length" class="bo-empty"><div style="font-weight: 600; color: var(--bo-text)">No microsites yet.</div><div>A microsite starts when an agent sends an IDX request from the CRM.</div></div>
            <div v-else-if="!siteRows.length" class="bo-empty"><div style="font-weight: 600; color: var(--bo-text)">No microsites in this group.</div></div>
          </div>
        </section>
      </section>
    </template>

    <!-- ================= Billing ================= -->
    <section v-if="tab === 'billing'" id="ws-panel-billing" role="tabpanel" aria-labelledby="ws-tab-billing" class="bo-card">
      <div class="bo-pad bo-between" style="padding-bottom: 14px">
        <div>
          <h2 class="bo-h2">Billing history <span class="bo-hint" style="font-weight: 400">· {{ invoices.length }}</span></h2>
          <div class="bo-hint">Latest invoices for this workspace · payments are managed in Financials</div>
        </div>
        <RouterLink class="bo-btn" :to="{ name: 'billing', query: { q: w.name } }">Open in Financials</RouterLink>
      </div>
      <div class="bo-tablewrap">
        <table class="bo-table roomy dense">
          <thead><tr><th>Invoice</th><th>Period</th><th>Plan</th><th>Issued</th><th>Due</th><th>Status</th><th><span class="bo-thtip">Paid on <InfoTip text="The date the card payment went through. Failed invoices have no paid date." label="About paid on" /></span></th><th class="bo-num">Total</th></tr></thead>
          <tbody>
            <tr v-for="i in invoices" :key="i.id">
              <td class="bo-mono nowrap">{{ i.id }}</td>
              <td class="nowrap">{{ fmtDate(i.period[0]) }} – {{ fmtDate(i.period[1]) }}</td>
              <td class="nowrap">{{ i.plan }}</td>
              <td class="nowrap">{{ fmtDate(i.issued) }}</td>
              <td class="nowrap">{{ fmtDate(i.due) }}</td>
              <td><span class="bo-pill" :class="i.status === 'Paid' ? 'ok' : i.status === 'Void' ? 'neutral' : 'bad'">{{ i.status }}</span><div v-if="UNPAID.includes(i.status)" class="bo-sub2">{{ failNote }}</div><div v-else-if="i.type && i.type !== 'Renewal'" class="bo-sub2">{{ i.type }}</div></td>
              <td class="nowrap">{{ i.paidAt ? fmtDate(i.paidAt) : '—' }}</td>
              <td class="bo-num nowrap" style="font-weight: 600">{{ money(i.total) }}</td>
            </tr>
          </tbody>
        </table>
        <div v-if="!invoices.length" class="bo-empty"><div style="font-weight: 600; color: var(--bo-text)">No invoices yet.</div><div>The first invoice is created when the workspace pays for its plan.</div></div>
      </div>
    </section>

    <!-- ================= Audit log ================= -->
    <section v-if="tab === 'audit'" id="ws-panel-audit" role="tabpanel" aria-labelledby="ws-tab-audit" class="bo-card">
      <div class="bo-pad bo-stack" style="padding-bottom: 14px">
        <div>
          <h2 class="bo-h2 bo-thtip">Audit log <span class="bo-hint" style="font-weight: 400">· {{ auditRows.length }} of {{ auditAll.length }}</span> <InfoTip text="Lifecycle and status events for this workspace: what the customer did, what ListaCRM and providers (Stripe, email, MLS) reported, and what Backoffice operators did. High-volume usage such as every email or page view is not listed here; it is counted in Usage. Entries cannot be edited or deleted." label="About the audit log" /></h2>
          <div class="bo-hint">Newest first · {{ followUps.length }} need follow-up</div>
        </div>
        <div class="bo-filters">
          <div class="bo-fsearch">
            <label class="bo-flabel" for="ws-aq">Search</label>
            <input id="ws-aq" v-model="aq" class="bo-in" type="search" placeholder="Event, details, reason, person or reference" />
          </div>
          <div>
            <label class="bo-flabel" for="ws-aw">Date range</label>
            <select id="ws-aw" v-model="aWhen" class="bo-in"><option value="all">All time</option><option v-for="[v, l] in AWHEN" :key="v" :value="v">{{ l }}</option></select>
          </div>
          <template v-if="aWhen === 'custom'">
            <div>
              <label class="bo-flabel" for="ws-afrom">From</label>
              <input id="ws-afrom" v-model="aFrom" class="bo-in" type="date" :max="TODAY" />
            </div>
            <div>
              <label class="bo-flabel" for="ws-ato">To</label>
              <input id="ws-ato" v-model="aTo" class="bo-in" :class="{ err: aRangeErr }" type="date" :min="aFrom || undefined" :max="TODAY" />
              <div v-if="aRangeErr" class="bo-err">{{ aRangeErr }}</div>
            </div>
          </template>
          <div>
            <label class="bo-flabel" for="ws-ac">Category</label>
            <select id="ws-ac" v-model="aCat" class="bo-in"><option value="all">All categories</option><option v-for="c in CATEGORIES.filter(c => auditAll.some(e => e.category === c))" :key="c" :value="c">{{ c }} ({{ auditAll.filter(e => e.category === c).length }})</option></select>
          </div>
          <div>
            <div class="bo-flabel bo-thtip"><label for="ws-al">Status</label><InfoTip :text="LEVEL_TIP" label="What each status means" /></div>
            <select id="ws-al" v-model="aLevel" class="bo-in"><option value="all">All statuses</option><option v-for="[l] in LEVELS" :key="l" :value="l">{{ l }} ({{ auditAll.filter(e => e.level === l).length }})</option></select>
          </div>
          <template v-if="aMore">
            <div>
              <div class="bo-flabel bo-thtip"><label for="ws-aa">Actor</label><InfoTip :text="ACTOR_TIP" label="Who can trigger an event" /></div>
              <select id="ws-aa" v-model="aActor" class="bo-in"><option value="all">Everyone</option><option v-for="[a] in ACTORS" :key="a" :value="a">{{ a }}</option></select>
            </div>
            <div>
              <label class="bo-flabel" for="ws-af">Follow-up</label>
              <select id="ws-af" v-model="aFollow" class="bo-in"><option value="all">All</option><option value="yes">Needs follow-up ({{ followUps.length }})</option><option value="no">No follow-up</option></select>
            </div>
          </template>
          <div class="bo-factions">
            <button class="bo-btn" :aria-expanded="aMore" @click="aMore = !aMore">{{ aMore ? 'Fewer filters' : 'More filters' }}<span v-if="!aMore && aMoreCount" class="bo-count">{{ aMoreCount }}</span></button>
            <button class="bo-btn" :disabled="!aHas" @click="aClear">Clear filters</button>
          </div>
        </div>
      </div>
      <div class="bo-tablewrap">
        <table class="bo-table roomy dense">
          <thead><tr><th>Date &amp; time</th><th>Event</th><th>Status</th><th>Details</th><th><span class="bo-thtip">Reason <InfoTip text="Why it happened. Always kept for high-risk changes such as suspension, cancellation, deactivation and microsite takedown." label="About reason" /></span></th><th>Actor</th><th><span class="bo-thtip">Source <InfoTip text="Where the event came from: Backoffice, CRM, ListaCRM (automatic) or a provider such as Stripe or the MLS." label="About source" /></span></th><th>Follow-up</th></tr></thead>
          <tbody>
            <tr v-for="(e, i) in auditPage" :key="i">
              <td style="min-width: 110px">{{ fmtDateTime(e.at) }}</td>
              <td style="min-width: 160px"><div style="font-weight: 600">{{ e.event }}</div><div class="bo-sub2">{{ e.category }}</div></td>
              <td class="nowrap"><span class="bo-pill" :class="LEVEL_TONE[e.level]" :title="e.level">{{ e.status }}</span></td>
              <td style="min-width: 220px">
                <div>{{ e.detail }}</div>
                <div v-if="e.ref" class="bo-sub2">
                  <RouterLink v-if="e.ref.startsWith('#') && (e.category.startsWith('IDX') || e.category.startsWith('Microsite'))" class="bo-link bo-mono" :to="{ name: 'compliance', query: { view: 'all', id: e.ref.slice(1), panel: 'log' } }">{{ e.ref }}</RouterLink>
                  <span v-else class="bo-mono">{{ e.ref }}</span>
                </div>
              </td>
              <td style="min-width: 140px"><span v-if="e.reason">{{ e.reason }}</span><span v-else class="bo-hint">—</span></td>
              <td style="min-width: 110px"><div>{{ e.actor }}</div><div class="bo-sub2">{{ e.actorType }}</div></td>
              <td class="nowrap">{{ e.source }}</td>
              <td style="min-width: 150px"><span v-if="e.followUp" class="bo-pill warn">Follow up</span><div v-if="e.followUp" class="bo-sub2">{{ e.followUp }}</div><span v-else class="bo-hint">—</span></td>
            </tr>
          </tbody>
        </table>
        <div v-if="!auditRows.length" class="bo-empty">
          <div style="font-weight: 600; color: var(--bo-text)">{{ auditAll.length ? 'No entries match these filters.' : 'No activity yet.' }}</div>
          <button v-if="aHas" class="bo-btn" style="margin-top: 12px" @click="aClear">Clear filters</button>
        </div>
      </div>
      <div v-if="aPages > 1" class="bo-pager">
        <span class="bo-hint">{{ (aPage - 1) * A_PER + 1 }}–{{ Math.min(aPage * A_PER, auditRows.length) }} of {{ auditRows.length }}</span>
        <div class="bo-rowflex">
          <button class="bo-btn sm" :disabled="aPage === 1" @click="aPage--">Previous</button>
          <button class="bo-btn sm" :disabled="aPage === aPages" @click="aPage++">Next</button>
        </div>
      </div>
    </section>

    <!-- ================= Notes ================= -->
    <div v-if="tab === 'notes'" id="ws-panel-notes" role="tabpanel" aria-labelledby="ws-tab-notes" class="bo-split">
      <section class="bo-card bo-pad bo-stack bo-col-main">
        <h2 class="bo-h2 bo-thtip">Internal notes <InfoTip text="Notes operators wrote about this workspace. Members never see them. Notes cannot be edited or deleted, and each one is also in the audit log." label="About notes" /></h2>
        <div v-if="!notes.length" class="bo-hint">No notes yet.</div>
        <div class="bo-tl">
          <div v-for="(e, i) in notes" :key="i" class="bo-tl-item">
            <i class="bo-tl-dot info"></i>
            <div style="flex: 1">
              <div class="bo-hint">{{ fmtDateTime(e.at) }} · {{ e.actor }}</div>
              <div style="white-space: pre-wrap">{{ e.detail }}</div>
            </div>
          </div>
        </div>
      </section>
      <section class="bo-card bo-pad bo-stack bo-col-side">
        <h2 class="bo-h2">Add an internal note</h2>
        <label class="bo-flabel" for="ws-note">Note</label>
        <textarea id="ws-note" v-model="noteText" class="bo-in" maxlength="1000" placeholder="What happened, what was agreed, what to check next."></textarea>
        <div class="bo-hint">Visible to operators only · {{ noteText.length }}/1000</div>
        <button class="bo-btn pri" :disabled="!noteText.trim()" @click="addNote">Add note</button>
      </section>
    </div>

    <!-- ================= Dialogs ================= -->
    <BoDialog v-if="dlg === 'suspend'" destructive :title="`Suspend ${w.name}?`" :description="`Its ${activeMembers.length} active ${activeMembers.length === 1 ? 'member' : 'members'} will be signed out and cannot sign in until you reactivate it.`" @close="dlg = null">
      <div v-if="step === 'confirm'" class="bo-stack">
        <div class="bo-warnmsg">Everyone in {{ w.name }} is signed out now and can’t sign in until you reactivate it.</div>
        <div class="bo-kv"><span>Members signed out</span><span>{{ activeMembers.length }}</span></div>
        <div class="bo-kv"><span>Reason</span><span>{{ form.reason }}</span></div>
        <div class="bo-kv"><span>Note</span><span>{{ form.note }}</span></div>
        <div class="bo-hint">Billing keeps its schedule. The change is written to the audit log.</div>
      </div>
      <div v-else class="bo-stack">
        <div>
          <label class="bo-flabel" for="d-sr">Reason *</label>
          <select id="d-sr" v-model="form.reason" class="bo-in" :class="{ err: tried && errors.reason }"><option value="" disabled>Choose a reason</option><option v-for="r in SUSPEND_REASONS" :key="r">{{ r }}</option></select>
          <div v-if="tried && errors.reason" class="bo-err">{{ errors.reason }}</div>
        </div>
        <div>
          <label class="bo-flabel" for="d-sn">Note for operators *</label>
          <textarea id="d-sn" v-model="form.note" class="bo-in" :class="{ err: tried && errors.note }" placeholder="What happened and what is needed to reactivate. Members do not see this."></textarea>
          <div v-if="tried && errors.note" class="bo-err">{{ errors.note }}</div>
        </div>
        <div class="bo-hint">Their data stays as it is and billing keeps its schedule. You can reactivate at any time. The change is written to the audit log.</div>
      </div>
      <template #footer>
        <template v-if="step === 'confirm'"><button class="bo-btn" @click="step = 'form'">Back</button><button class="bo-btn destructive" @click="submit">Yes, suspend workspace</button></template>
        <template v-else><button class="bo-btn" @click="dlg = null">Cancel</button><button class="bo-btn destructive" @click="submit">Continue</button></template>
      </template>
    </BoDialog>

    <BoDialog v-if="dlg === 'reactivate'" :title="`Reactivate ${w.name}?`" :description="`Suspended on ${fmtDate(w.suspension.at)} · ${w.suspension.reason}. Members can sign in again right away.`" @close="dlg = null">
      <div class="bo-hint">Note from the suspension: {{ w.suspension.note }}</div>
      <template #footer><button class="bo-btn" @click="dlg = null">Cancel</button><button class="bo-btn pri" @click="submit">Reactivate</button></template>
    </BoDialog>

    <BoDialog v-if="dlg === 'cancel'" destructive :title="`Cancel ${w.name}?`" :description="step === 'confirm' ? 'Check what happens before you cancel.' : 'Choose a reason. The cancellation can be withdrawn until the period ends.'" @close="dlg = null">
      <div v-if="step === 'confirm'" class="bo-stack">
        <div class="bo-warnmsg">Renewal turns off now. The {{ w.plan }} plan ends on {{ fmtDate(w.renews) }} and won’t renew.</div>
        <div class="bo-kv"><span>Plan</span><span>{{ w.plan }} · {{ w.interval }}</span></div>
        <div class="bo-kv"><span>Renewal</span><span>Off</span></div>
        <div class="bo-kv"><span>Full access until</span><span>{{ fmtDate(w.renews) }}</span></div>
        <div class="bo-kv"><span>Billing</span><span>Stops after {{ fmtDate(w.renews) }} · no refund</span></div>
        <div class="bo-kv"><span>Reason</span><span>{{ form.reason }}<template v-if="form.details.trim()"> · {{ form.details.trim() }}</template></span></div>
        <div class="bo-hint">You can withdraw the cancellation until {{ fmtDate(w.renews) }}. Nothing is deleted.</div>
      </div>
      <div v-else class="bo-stack">
        <div>
          <label class="bo-flabel" for="d-cr">Reason *</label>
          <select id="d-cr" v-model="form.reason" class="bo-in" :class="{ err: tried && errors.reason }"><option value="" disabled>Choose a reason</option><option v-for="r in CANCEL_REASONS" :key="r">{{ r }}</option></select>
          <div v-if="tried && errors.reason" class="bo-err">{{ errors.reason }}</div>
        </div>
        <div>
          <label class="bo-flabel" for="d-cd">Details</label>
          <textarea id="d-cd" v-model="form.details" class="bo-in" placeholder="Optional. What did the customer say?"></textarea>
        </div>
        <div class="bo-warnmsg">Access ends at the end of the paid period · {{ fmtDate(w.renews) }}. Full access until then, then billing stops. Payments are not refunded.</div>
        <div class="bo-hint">Nothing is deleted. The workspace and its data stay for 90 days.</div>
      </div>
      <template #footer>
        <template v-if="step === 'confirm'"><button class="bo-btn" @click="step = 'form'">Back</button><button class="bo-btn destructive" @click="submit">Yes, cancel workspace</button></template>
        <template v-else><button class="bo-btn" @click="dlg = null">Keep workspace</button><button class="bo-btn destructive" @click="submit">Continue</button></template>
      </template>
    </BoDialog>

    <BoDialog v-if="dlg === 'edit'" title="Edit workspace profile" description="Changes are saved to the workspace and written to the audit log." @close="dlg = null">
      <div class="bo-stack">
        <div><label class="bo-flabel" for="d-en">Workspace name *</label><input id="d-en" v-model="form.name" class="bo-in" :class="{ err: tried && errors.name }" /><div v-if="tried && errors.name" class="bo-err">{{ errors.name }}</div></div>
        <div><label class="bo-flabel" for="d-ee">Owner email *</label><input id="d-ee" v-model="form.email" class="bo-in" type="email" :class="{ err: tried && errors.email }" /><div v-if="tried && errors.email" class="bo-err">{{ errors.email }}</div></div>
        <div>
          <span class="bo-flabel">Logo</span>
          <div class="bo-rowflex" style="gap: 12px; flex-wrap: nowrap">
            <span class="ws-logo lg" aria-hidden="true"><img v-if="form.logo" :src="form.logo" alt="" /><template v-else>{{ initials(form.name) }}</template></span>
            <label class="bo-btn sm" for="d-el">{{ form.logo ? 'Replace logo' : 'Upload logo' }}</label>
            <input id="d-el" class="ws-file" type="file" accept="image/png,image/jpeg,image/svg+xml" @change="onLogo" />
            <button v-if="form.logo" class="bo-link" @click="form.logo = null">Remove</button>
          </div>
          <div v-if="form.logoErr" class="bo-err">{{ form.logoErr }}</div>
          <div v-else class="bo-hint" style="margin-top: 4px">PNG, JPG or SVG, up to 1 MB.</div>
        </div>
        <div class="ws-2col">
          <div><label class="bo-flabel" for="d-ec">City</label><input id="d-ec" v-model="form.city" class="bo-in" /></div>
          <div><label class="bo-flabel" for="d-eco">Country</label><select id="d-eco" v-model="form.country" class="bo-in"><option v-for="c in COUNTRIES" :key="c.code" :value="c.code">{{ c.name }}</option></select></div>
        </div>
        <div>
          <label class="bo-flabel" for="d-etz">Timezone</label>
          <select id="d-etz" v-model="form.timezone" class="bo-in"><option v-for="[id, l] in TIMEZONES" :key="id" :value="id">{{ l }}</option></select>
          <div class="bo-hint" style="margin-top: 4px">Dates, reports and reminders in the CRM use this timezone.</div>
        </div>
        <div>
          <label class="bo-flabel" for="d-eph">Phone number</label>
          <PhoneInput id="d-eph" v-model="form.phone" v-model:country="form.phoneCountry" :invalid="!!(tried && errors.phone)" />
          <div v-if="tried && errors.phone" class="bo-err">{{ errors.phone }}</div>
        </div>
        <div><label class="bo-flabel" for="d-et">Tags</label><input id="d-et" v-model="form.tags" class="bo-in" placeholder="Separate with commas, for example: Key account, Annual candidate" /></div>
        <div class="bo-hint">Only these profile fields change. Plan, seats, access and billing stay as they are.</div>
      </div>
      <template #footer><button class="bo-btn" @click="dlg = null">Cancel</button><button class="bo-btn pri" @click="submit">Save changes</button></template>
    </BoDialog>

    <BoDialog v-if="dlg === 'invite'" :title="`Invite a user to ${w.name}`" description="The person gets an email from ListaCRM with a link to join." @close="dlg = null">
      <div v-if="step === 'confirm'" class="bo-stack">
        <div class="bo-kv"><span>Email</span><span>{{ form.email.trim() }}</span></div>
        <div class="bo-kv"><span>Role</span><span>{{ form.role }}</span></div>
        <div v-if="w.type !== 'Solo agent'" class="bo-kv"><span>Team</span><span>{{ form.team }}</span></div>
        <div class="bo-kv"><span>Seat</span><span>Holds 1 of {{ openSeats }} available</span></div>
        <div class="bo-hint">The CRM emails the invitation. The link expires in 7 days.</div>
      </div>
      <div v-else class="bo-stack">
        <div v-if="tried && errors.seats" class="bo-err">{{ errors.seats }}</div>
        <div><label class="bo-flabel" for="d-ie">Email *</label><input id="d-ie" v-model="form.email" class="bo-in" type="email" placeholder="name@company.com" :class="{ err: tried && errors.email }" /><div v-if="tried && errors.email" class="bo-err">{{ errors.email }}</div></div>
        <div>
          <div class="bo-flabel bo-thtip"><label for="d-ir">Role *</label><InfoTip :text="ROLE_TIP" label="What each role can do" /></div>
          <select id="d-ir" v-model="form.role" class="bo-in"><option v-for="r in (w.type === 'Solo agent' ? ['Solo Agent'] : ROLES)" :key="r">{{ r }}</option></select>
        </div>
        <div v-if="w.type !== 'Solo agent'"><label class="bo-flabel" for="d-it">Team</label><select id="d-it" v-model="form.team" class="bo-in"><option v-for="t in [...new Set(members.map(m => m.team))]" :key="t">{{ t }}</option></select></div>
        <div :class="openSeats > 0 ? 'bo-hint' : 'bo-warnmsg'">{{ inviteSeatNote }}</div>
      </div>
      <template #footer>
        <template v-if="step === 'confirm'"><button class="bo-btn" @click="step = 'form'">Back</button><button class="bo-btn pri" @click="submit">Yes, send invitation</button></template>
        <template v-else><button class="bo-btn" @click="dlg = null">Cancel</button><button class="bo-btn pri" :disabled="openSeats < 1" @click="submit">Continue</button></template>
      </template>
    </BoDialog>

    <BoDialog v-if="dlg === 'email'" :title="`Change email for ${form.member.name}`" :description="`They sign in with ${form.member.email} today. Their leads, deals and history stay the same.`" @close="dlg = null">
      <div v-if="step === 'confirm'" class="bo-stack">
        <div class="bo-kv"><span>From</span><span>{{ form.member.email }}</span></div>
        <div class="bo-kv"><span>To</span><span>{{ form.newEmail.trim() }}</span></div>
        <div class="bo-kv"><span>Reason</span><span>{{ form.note.trim() }}</span></div>
        <div v-if="form.member.owner" class="bo-warnmsg">This is the workspace owner. The owner email on the profile changes too.</div>
        <div class="bo-hint">{{ form.member.name }} signs in with the new email from now on. The CRM emails both addresses.</div>
      </div>
      <div v-else class="bo-stack">
        <div><label class="bo-flabel" for="d-ne">New email *</label><input id="d-ne" v-model="form.newEmail" class="bo-in" type="email" placeholder="name@company.com" :class="{ err: tried && errors.newEmail }" /><div v-if="tried && errors.newEmail" class="bo-err">{{ errors.newEmail }}</div></div>
        <div><label class="bo-flabel" for="d-nn">Reason *</label><textarea id="d-nn" v-model="form.note" class="bo-in" :class="{ err: tried && errors.note }" placeholder="Who asked for the change and how you confirmed it was them."></textarea><div v-if="tried && errors.note" class="bo-err">{{ errors.note }}</div></div>
        <div v-if="form.member.owner" class="bo-warnmsg">This is the workspace owner. The owner email on the profile changes too.</div>
        <div class="bo-hint">The CRM emails the new address and tells the old one. The change is written to the audit log and can be undone.</div>
      </div>
      <template #footer>
        <template v-if="step === 'confirm'"><button class="bo-btn" @click="step = 'form'">Back</button><button class="bo-btn pri" @click="submit">Yes, change email</button></template>
        <template v-else><button class="bo-btn" @click="dlg = null">Cancel</button><button class="bo-btn pri" @click="submit">Continue</button></template>
      </template>
    </BoDialog>

    <BoDialog v-if="dlg === 'resend'" :title="`Resend the invitation to ${form.member.email}?`" description="The CRM emails a new link that works for 7 days. The old link stays expired." @close="dlg = null">
      <div class="bo-stack" style="gap: 8px">
        <div class="bo-kv"><span>Role</span><span>{{ form.member.role }}</span></div>
        <div class="bo-kv"><span>Team</span><span>{{ form.member.team }}</span></div>
        <div class="bo-kv"><span>Seat</span><span>Holds 1 of {{ openSeats }} available</span></div>
      </div>
      <template #footer><button class="bo-btn" @click="dlg = null">Cancel</button><button class="bo-btn pri" :disabled="openSeats < 1" @click="submit">Resend invitation</button></template>
    </BoDialog>

    <BoDialog v-if="dlg === 'reset'" :title="`Reset password for ${form.member.name}?`" :description="`ListaCRM emails ${form.member.email} a link to set a new password. To end their sessions without a new password, use Sign out all sessions.`" @close="dlg = null">
      <template #footer><button class="bo-btn" @click="dlg = null">Cancel</button><button class="bo-btn pri" @click="submit">Send reset link</button></template>
    </BoDialog>

    <BoDialog v-if="dlg === 'sessions'" :title="`Sign ${form.member.name} out everywhere?`" :description="`Every session on every device ends now. ${form.member.name} signs in again with the same password.`" @close="dlg = null">
      <div>
        <label class="bo-flabel" for="d-sor">Reason <span class="bo-hint" style="font-weight: 400">(optional)</span></label>
        <textarea id="d-sor" v-model="form.reason" class="bo-in" rows="2" maxlength="300" placeholder="For example: lost phone or shared device"></textarea>
        <div class="bo-hint" style="margin-top: 4px">Saved in the audit log.</div>
      </div>
      <template #footer><button class="bo-btn" @click="dlg = null">Cancel</button><button class="bo-btn pri" @click="submit">Sign out all sessions</button></template>
    </BoDialog>

    <BoDialog v-if="dlg === 'siteDisable'" destructive :title="`Disable ${form.r.domain}?`" :description="step === 'confirm' ? 'Check what happens before you disable it.' : 'Visitors see an unavailable page until you restore it. The IDX request and the domain stay as they are.'" @close="dlg = null">
      <div v-if="step === 'confirm'" class="bo-stack">
        <div class="bo-warnmsg">{{ form.r.domain }} goes offline for visitors now. The agent can’t publish it again until you restore it.</div>
        <div class="bo-kv"><span>Microsite</span><span>{{ form.r.domain }}</span></div>
        <div class="bo-kv"><span>IDX request</span><span>{{ form.r.id }} · stays {{ form.r.status }}</span></div>
        <div class="bo-kv"><span>Reason</span><span>{{ form.reason }}<template v-if="form.note.trim()"> · {{ form.note.trim() }}</template></span></div>
        <div class="bo-hint">Written to the audit log with a follow-up. You can undo right after, or restore it later from this tab.</div>
      </div>
      <div v-else class="bo-stack">
        <div>
          <label class="bo-flabel" for="d-mr">Reason *</label>
          <select id="d-mr" v-model="form.reason" class="bo-in" :class="{ err: tried && errors.reason }"><option value="" disabled>Choose a reason</option><option v-for="r in SITE_REASONS" :key="r">{{ r }}</option></select>
          <div v-if="tried && errors.reason" class="bo-err">{{ errors.reason }}</div>
        </div>
        <div>
          <label class="bo-flabel" for="d-mn">Details <span class="bo-hint" style="font-weight: 400">(optional)</span></label>
          <textarea id="d-mn" v-model="form.note" class="bo-in" rows="2" maxlength="300" placeholder="What is wrong and what the agent needs to fix"></textarea>
        </div>
      </div>
      <template #footer>
        <template v-if="step === 'confirm'"><button class="bo-btn" @click="step = 'form'">Back</button><button class="bo-btn destructive" @click="submit">Yes, disable microsite</button></template>
        <template v-else><button class="bo-btn" @click="dlg = null">Cancel</button><button class="bo-btn destructive" @click="submit">Continue</button></template>
      </template>
    </BoDialog>

    <BoDialog v-if="dlg === 'siteRestore'" :title="`Restore ${form.r.domain}?`" :description="`Disabled on ${fmtDate(form.r.microsite.disabled.at)} · ${form.r.microsite.disabled.reason}. It goes live again right away.`" @close="dlg = null">
      <div>
        <label class="bo-flabel" for="d-mrr">Reason <span class="bo-hint" style="font-weight: 400">(optional)</span></label>
        <textarea id="d-mrr" v-model="form.reason" class="bo-in" rows="2" maxlength="300" placeholder="For example: the agent fixed the listing photos"></textarea>
      </div>
      <template #footer><button class="bo-btn" @click="dlg = null">Cancel</button><button class="bo-btn pri" @click="submit">Restore microsite</button></template>
    </BoDialog>

    <BoDialog v-if="dlg === 'deactivate'" destructive :title="`Deactivate ${form.member.name}?`" description="They are signed out and cannot sign in. Their leads and deals stay in the workspace, and their seat becomes free." @close="dlg = null">
      <div>
        <label class="bo-flabel" for="d-dr">Reason <span class="bo-hint" style="font-weight: 400">(optional)</span></label>
        <textarea id="d-dr" v-model="form.reason" class="bo-in" rows="2" maxlength="300" placeholder="For example: left the brokerage"></textarea>
        <div class="bo-hint" style="margin-top: 4px">Saved in the audit log.</div>
      </div>
      <template #footer><button class="bo-btn" @click="dlg = null">Cancel</button><button class="bo-btn destructive" @click="submit">Deactivate</button></template>
    </BoDialog>

    <div class="bo-toastwrap" aria-live="polite">
      <div v-if="toast" class="bo-toast"><strong>{{ toast.title }}</strong><span>{{ toast.msg }}</span><button v-if="toast.action" class="bo-link" style="margin-left: 4px" @click="toast.action.run()">{{ toast.action.label }}</button><button class="bo-iconbtn sm" aria-label="Dismiss" @click="toast = null">×</button></div>
    </div>
  </div>
</template>

<style scoped>
.ws-funnel { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; }
.ws-fstep { display: flex; flex-direction: column; gap: 6px; padding: 4px 0; }
.ws-usage-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; align-items: stretch; }
.ws-tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; flex: 1; }
.ws-tile { background: var(--bo-bg); border-radius: var(--bo-radius-md); padding: 12px 14px; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.ws-tile-v { font-size: 17px; font-weight: 600; color: var(--bo-text); font-variant-numeric: tabular-nums; line-height: 1.3; }
.ws-tile-v.warn { color: var(--bo-warn); }
.ws-tile-v.bad { color: var(--bo-bad); }
.ws-logo { width: 40px; height: 40px; border-radius: var(--bo-radius-md); background: var(--bo-primary-soft); color: var(--bo-primary); display: inline-flex; align-items: center; justify-content: center; font-weight: 600; font-size: 14px; overflow: hidden; flex: none; border: 1px solid var(--bo-line); }
.ws-logo.lg { width: 56px; height: 56px; font-size: 18px; }
.ws-logo img { width: 100%; height: 100%; object-fit: contain; background: #fff; }
.ws-file { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
.ws-2col { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
@media (max-width: 1100px) { .ws-usage-grid { grid-template-columns: 1fr; } }
@media (max-width: 900px) { .ws-funnel { grid-template-columns: 1fr; } }
</style>
