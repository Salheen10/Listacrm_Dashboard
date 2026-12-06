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
import { planById } from '../data/catalog'
import { subTone, subNote, ago, seatLevel, entitlements, daysFrom, TODAY } from '../data/subscriptions'
import { ONBOARDING_STEPS, SUSPEND_REASONS, CANCEL_REASONS, ROLES, ROLE_HELP } from '../data/customers'
import { useIdxStore } from '../store/idx'
import { siteState, statusOf, isPaid, MLS } from '../data/idx'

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
const failNote = computed(() => (w.value?.status === 'Past due' ? `Card declined · retry ${fmtDate(w.value.nextRetry)}` : w.value?.status === 'Grace period' ? `Retries exhausted · access until ${fmtDate(w.value.endsAt)}` : 'Card declined'))
const activeMembers = computed(() => members.value.filter(m => m.status === 'Active'))
const freeSeats = computed(() => Math.max(0, w.value.seats.paid - activeMembers.value.length))

/* ---------- KPIs ---------- */
const kpis = computed(() => {
  const x = w.value
  const plan = planById(x.plan)
  const base = x.interval === 'Annual' ? Math.round(plan.annualPrice / 12) : plan.price
  return [
    { label: 'MRR', value: money(x.mrr), sub: x.mrr ? `${money(base)} plan${x.listMrr - base > 0 ? ' + ' + money(x.listMrr - base) + ' add-ons and seats' : ''}` : 'Not billed', help: 'Monthly recurring revenue from this workspace: plan price plus paid add-ons and extra seats. Annual plans count as one twelfth. Cancelled workspaces are $0.' },
    { label: 'Lifetime revenue', value: money(x.lifetime), sub: `${invoices.value.filter(i => i.status === 'Paid').length} paid invoices`, help: 'Everything this workspace has paid since it joined. Payments are not refundable.' },
    { label: 'Seats', value: `${activeMembers.value.length} / ${x.seats.paid}`, sub: `${x.seats.included} included${x.extra ? ' + ' + x.extra + ' extra' : ''} · ${freeSeats.value} free`, help: 'Members using a seat out of seats paid for. Invitations that are not accepted yet do not use a seat.' },
    { label: 'Leads', value: x.crm.leads.toLocaleString(), sub: `${x.crm.deals} active deals`, help: 'Leads and active deals in this workspace’s CRM. Read from the CRM; operators cannot change them here.' },
    { label: 'Closed deal value', value: short(x.crm.closedValue), sub: `${x.crm.listings} listings`, help: 'Total sale price of deals marked Closed in this workspace’s CRM, and its listings count.' }
  ]
})

/* ---------- Tabs ---------- */
const TABS = [['overview', 'Overview'], ['members', 'Members'], ['invites', 'Invitations'], ['websites', 'Websites'], ['billing', 'Billing'], ['audit', 'Audit log'], ['notes', 'Notes']]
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
  if (x.status === 'Past due') return { tone: 'warn', text: `Payment failed. ${subNote(x)}. The workspace keeps full access while retries run.` }
  if (x.status === 'Grace period') return { tone: 'bad', text: `Payment retries are exhausted. Access continues until ${fmtDate(x.endsAt)}, then the workspace is suspended.` }
  return null
})
const subRows = computed(() => {
  const x = w.value
  return [
    ['Plan', `${x.plan} · ${x.interval} · ${money(planById(x.plan).price)}/mo list`],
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
const ROLE_TIP = Object.entries(ROLE_HELP).map(([k, v]) => `${k}: ${v}`).join('\n')
// Row actions (three dots).
const memberItems = m => [
  { key: 'email', label: 'Change email', hint: 'Changes the email they sign in with' },
  { key: 'reset', label: 'Reset password', hint: m.status === 'Active' ? 'The CRM emails a reset link' : 'Reactivate the user first', disabled: m.status !== 'Active' },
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
const rowAct = (k, m) => { if (k === 'reactivate') reactivateMember(m); else openDlg(k, { member: m, newEmail: '', note: '' }) }

/* ---------- Audit log: operator actions and IDX request changes for this workspace ---------- */
const AREA = {
  'Suspended workspace': 'Workspace', 'Reactivated workspace': 'Workspace', 'Scheduled cancellation': 'Workspace', 'Withdrew cancellation': 'Workspace', 'Edited workspace profile': 'Workspace',
  'Invited user': 'Members', 'Cancelled invitation': 'Members', 'Resent invitation': 'Members', 'Restored invitation': 'Members', 'Deactivated user': 'Members', 'Reactivated user': 'Members', 'Sent password reset': 'Members', 'Changed user email': 'Members',
  'Added internal note': 'Notes'
}
const AREAS = ['Workspace', 'Members', 'IDX requests', 'Notes']
const log = computed(() => cs.log.filter(e => e.ws === w.value?.id))
const idxEvents = computed(() => (w.value ? idx.ofWorkspace(w.value.id).flatMap(r => r.history.map(h => ({
  at: h.at, actor: h.by, area: 'IDX requests', ws: w.value.id, req: r.id,
  action: h.kind === 'submitted' ? 'IDX request submitted' : h.kind === 'rejected' ? 'Rejected IDX request' : h.kind === 'undo' ? 'Undid IDX request change' : 'Changed IDX request status',
  detail: `${r.id} · ${r.domain}${h.from ? ` · ${h.from} → ${h.to}` : ''}${h.note ? ' · ' + h.note : ''}`,
  tone: h.kind === 'rejected' ? 'bad' : h.to === 'Published' ? 'ok' : 'info'
}))) : []))
const auditAll = computed(() => [...log.value.map(e => ({ ...e, area: AREA[e.action] || 'Workspace' })), ...idxEvents.value].sort((a, b) => (a.at < b.at ? 1 : -1)))
const aq = ref(''), aArea = ref('all'), aWhen = ref('all')
const AWHEN = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days']]
const auditRows = computed(() => {
  const t = aq.value.trim().toLowerCase()
  return auditAll.value.filter(e => (!t || `${e.action} ${e.detail} ${e.actor}`.toLowerCase().includes(t)) && (aArea.value === 'all' || e.area === aArea.value) &&
    (aWhen.value === 'all' || -daysFrom(e.at.slice(0, 10)) <= +aWhen.value))
})
const aPage = ref(1), A_PER = 15
watch([aq, aArea, aWhen], () => (aPage.value = 1))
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
const dlg = ref(null) // 'suspend' | 'reactivate' | 'cancel' | 'edit' | 'invite' | 'email' | 'reset' | 'deactivate'
const form = ref({})
const tried = ref(false)
// Suspend, cancel, invite and change email have a second step that shows what will happen before it is done
const NEEDS_CONFIRM = ['suspend', 'cancel', 'invite', 'email']
const step = ref('form')
const openDlg = (k, extra = {}) => {
  menu.value = false; tried.value = false; step.value = 'form'
  if (k === 'email') cs.seedAll() // the new email must be unique across every workspace
  const x = w.value
  form.value = k === 'edit' ? { name: x.name, email: x.email, city: x.city, tags: (x.tags || []).join(', ') }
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
  if (dlg.value === 'edit') { if (!f.name?.trim()) e.name = 'Enter the workspace name.'; if (!emailOk(f.email || '')) e.email = 'Enter a valid email.' }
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
  if (k === 'edit') { const tags = f.tags.split(',').map(t => t.trim()).filter(Boolean); const ok = cs.editProfile(x.id, { name: f.name.trim(), email: f.email.trim(), city: f.city.trim(), tags }); flash(ok ? 'Profile saved' : 'Nothing changed', ok ? 'Written to the audit log.' : '') }
  if (k === 'invite') { cs.invite(x.id, f.email.trim(), f.role, f.team); flash('Invitation requested', `The CRM emails ${f.email.trim()}. The link expires in 7 days.`) }
  if (k === 'email') { const undo = cs.changeEmail(x.id, f.member.id, f.newEmail.trim(), f.note.trim()); flash('Email changed', `${f.member.name} now signs in with ${f.newEmail.trim()}. The CRM emails both addresses.`, undo) }
  if (k === 'resend') { cs.resendInvite(x.id, f.member.id); flash('Invitation resent', `The CRM emails ${f.member.email} a new link. It expires in 7 days.`) }
  if (k === 'reset') { cs.resetPassword(x.id, f.member.id); flash('Reset link requested', `The CRM emails ${f.member.email}.`) }
  if (k === 'deactivate') { cs.setMemberStatus(x.id, f.member.id, 'Deactivated'); flash('Member deactivated', `${f.member.name} can no longer sign in. Their seat is free.`, () => cs.setMemberStatus(x.id, f.member.id, 'Active')) }
}
const reactivateMember = m => { cs.setMemberStatus(w.value.id, m.id, 'Active'); flash('Member reactivated', `${m.name} uses a seat again.`, () => cs.setMemberStatus(w.value.id, m.id, 'Deactivated')) }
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
        <h1 class="bo-h1" style="margin: 0">{{ w.name }}</h1>
        <div class="bo-rowflex" style="gap: 10px">
          <span style="font-weight: 600"><i class="bo-dot" :style="{ background: planColor(w.plan) }"></i>{{ w.plan }}</span><span class="bo-hint">· {{ w.interval }}</span>
          <span class="bo-pill" :class="tone">{{ w.access }}</span>
          <span v-for="t in w.tags" :key="t" class="bo-tag sm">{{ t }}</span>
        </div>
        <div class="bo-sub">{{ w.type }} · {{ w.city }} · Owner {{ w.owner }} · {{ w.email }} · Joined {{ fmtDate(w.since) }} · ID {{ w.id }}</div>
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
        <section class="bo-card bo-pad bo-stack">
          <h2 class="bo-h2 bo-thtip">Onboarding · {{ Math.min(w.onboarding.step, 4) }} of 4 steps done <InfoTip text="The four steps every new workspace goes through. Stalled means no step was done for 7 days or more." label="About onboarding" /></h2>
          <div class="bo-tl">
            <div v-for="(s, i) in ONBOARDING_STEPS" :key="s" class="bo-tl-item">
              <i class="bo-tl-dot" :class="i < w.onboarding.step ? 'ok' : i === w.onboarding.step && w.onboarding.stalled >= 7 ? 'warn' : 'neutral'"></i>
              <div class="bo-between" style="flex: 1">
                <span>{{ s }}</span>
                <span class="bo-hint">{{ i < w.onboarding.step ? 'Done' : i === w.onboarding.step ? (w.onboarding.stalled >= 7 ? `Stalled ${w.onboarding.stalled} days` : 'Next') : 'Not started' }}</span>
              </div>
            </div>
          </div>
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
              <i class="bo-tl-dot" :class="actTone(e)"></i>
              <div class="bo-between" style="flex: 1; gap: 12px"><span>{{ e.action }} · {{ e.detail }}</span><span class="bo-hint nowrap">{{ fmtDate(e.at) }} · {{ e.actor }}</span></div>
            </div>
          </div>
        </section>
      </div>
    </div>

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
          <thead><tr><th>Member</th><th><span class="bo-thtip">Role <InfoTip :text="ROLE_TIP" label="What each role can do" /></span></th><th>Status</th><th>Seat</th><th>Team</th><th>Joined</th><th class="bo-act">Actions</th></tr></thead>
          <tbody>
            <tr v-for="m in mFiltered" :key="m.id">
              <td style="min-width: 180px"><div style="font-weight: 600">{{ m.name }}</div><div class="bo-sub2">{{ m.email }}</div></td>
              <td class="nowrap">{{ m.role }}<div v-if="m.owner" class="bo-sub2">Owner</div></td>
              <td class="nowrap"><span class="bo-pill" :class="mTone(m.status)">{{ m.status }}</span></td>
              <td>{{ m.seat ? 'Yes' : 'No' }}</td>
              <td class="nowrap">{{ m.team }}</td>
              <td class="nowrap">{{ m.joined ? fmtDate(m.joined) : '—' }}</td>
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
          <div>
            <h2 class="bo-h2">Pending invitations <span class="bo-hint" style="font-weight: 400">· {{ iFiltered.length }} of {{ invites.length }}</span></h2>
            <div class="bo-hint">{{ pendingInvites }} waiting and holding a seat · newest first · the CRM sends the invitation email</div>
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
            <div v-if="!invites.length">Invite a user to add them to this workspace.</div>
            <button v-if="iHas" class="bo-btn" style="margin-top: 12px" @click="iClear">Clear filters</button>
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
              <div class="bo-hint">Publishing needs the IDX request IDX compliant and paid, and the domain verified. The agent publishes from Site Builder.</div>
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
          <thead><tr><th>Invoice</th><th>Issued</th><th>Due</th><th>Status</th><th class="bo-num">Total</th></tr></thead>
          <tbody>
            <tr v-for="i in invoices" :key="i.id">
              <td class="bo-mono nowrap">{{ i.id }}</td>
              <td class="nowrap">{{ fmtDate(i.issued) }}</td>
              <td class="nowrap">{{ fmtDate(i.due) }}</td>
              <td><span class="bo-pill" :class="i.status === 'Paid' ? 'ok' : 'bad'">{{ i.status }}</span><div v-if="i.status === 'Failed'" class="bo-sub2">{{ failNote }}</div></td>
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
          <h2 class="bo-h2 bo-thtip">Audit log <span class="bo-hint" style="font-weight: 400">· {{ auditRows.length }} of {{ auditAll.length }}</span> <InfoTip text="Every operator action on this workspace and every change to its IDX requests. Entries cannot be edited or deleted. Members never see this." label="About the audit log" /></h2>
          <div class="bo-hint">Newest first</div>
        </div>
        <div class="bo-filters">
          <div class="bo-fsearch">
            <label class="bo-flabel" for="ws-aq">Search</label>
            <input id="ws-aq" v-model="aq" class="bo-in" type="search" placeholder="Action, details or person" />
          </div>
          <div>
            <label class="bo-flabel" for="ws-aa">Area</label>
            <select id="ws-aa" v-model="aArea" class="bo-in"><option value="all">All areas</option><option v-for="a in AREAS" :key="a" :value="a">{{ a }} ({{ auditAll.filter(e => e.area === a).length }})</option></select>
          </div>
          <div>
            <label class="bo-flabel" for="ws-aw">When</label>
            <select id="ws-aw" v-model="aWhen" class="bo-in"><option value="all">Any time</option><option v-for="[v, l] in AWHEN" :key="v" :value="v">{{ l }}</option></select>
          </div>
          <div class="bo-factions">
            <button class="bo-btn" :disabled="!aq && aArea === 'all' && aWhen === 'all'" @click="aq = ''; aArea = aWhen = 'all'">Clear filters</button>
          </div>
        </div>
      </div>
      <div class="bo-tablewrap">
        <table class="bo-table roomy dense">
          <thead><tr><th>When</th><th>Action</th><th>Area</th><th>Details</th><th>By</th></tr></thead>
          <tbody>
            <tr v-for="(e, i) in auditPage" :key="i">
              <td class="nowrap">{{ fmtDateTime(e.at) }}</td>
              <td class="nowrap"><i class="bo-tl-dot" :class="actTone(e)" style="display: inline-block; margin-right: 8px; vertical-align: middle"></i><strong>{{ e.action }}</strong></td>
              <td class="nowrap">{{ e.area }}</td>
              <td style="min-width: 260px">
                <RouterLink v-if="e.req" class="bo-link bo-mono" :to="{ name: 'compliance', query: { view: 'all', id: e.req.slice(1), panel: 'log' } }">{{ e.req }}</RouterLink>
                {{ e.req ? e.detail.slice(e.req.length) : e.detail }}
              </td>
              <td class="nowrap">{{ e.actor }}</td>
            </tr>
          </tbody>
        </table>
        <div v-if="!auditRows.length" class="bo-empty"><div style="font-weight: 600; color: var(--bo-text)">{{ auditAll.length ? 'No entries match these filters.' : 'No activity yet.' }}</div></div>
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
        <div><label class="bo-flabel" for="d-ec">City</label><input id="d-ec" v-model="form.city" class="bo-in" /></div>
        <div><label class="bo-flabel" for="d-et">Tags</label><input id="d-et" v-model="form.tags" class="bo-in" placeholder="Separate with commas, for example: Key account, Annual candidate" /></div>
        <div class="bo-hint">Only these profile fields change. Plan, seats and billing stay as they are.</div>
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

    <BoDialog v-if="dlg === 'reset'" :title="`Reset password for ${form.member.name}?`" :description="`ListaCRM emails ${form.member.email} a link to set a new password. Their current sessions are signed out.`" @close="dlg = null">
      <template #footer><button class="bo-btn" @click="dlg = null">Cancel</button><button class="bo-btn pri" @click="submit">Send reset link</button></template>
    </BoDialog>

    <BoDialog v-if="dlg === 'deactivate'" destructive :title="`Deactivate ${form.member.name}?`" description="They are signed out and cannot sign in. Their leads and deals stay in the workspace, and their seat becomes free." @close="dlg = null">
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
@media (max-width: 900px) { .ws-funnel { grid-template-columns: 1fr; } }
</style>
