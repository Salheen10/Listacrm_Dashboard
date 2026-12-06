// Customer actions (R1): edit profile, notes, suspend, reactivate, cancel, invite, deactivate, reset password.
// Every action writes an audit entry. The Backoffice sends no email itself: invitations and password resets
// are requested from the CRM, which sends the email.
import { defineStore } from 'pinia'
import { WORKSPACES, SEED_SUSPENSIONS, seedMembers, seedInvoices, seedActivity, TODAY } from '../data/customers'

const ACTOR = 'Ops Admin'
const now = () => TODAY + 'T' + new Date().toTimeString().slice(0, 5)

export const useCustomersStore = defineStore('customers', {
  state: () => ({
    suspended: Object.fromEntries(SEED_SUSPENSIONS.map(s => [s.id, s])), // id -> { reason, note, at, by }
    cancelled: {}, // id -> { reason, details, when, at }
    profile: {},   // id -> { name, email, city, tags }
    notes: {},     // id -> [{ at, by, text }]
    members: {},   // id -> member list (seeded on first open)
    log: seedActivity()
  }),
  getters: {
    list(state) {
      return WORKSPACES.map(w => {
        const p = state.profile[w.id] || {}
        const s = state.suspended[w.id], c = state.cancelled[w.id]
        const access = s ? 'Suspended' : c ? 'Cancelling' : w.status
        return { ...w, name: p.name || w.name, email: p.email || w.email, city: p.city || w.city, tags: p.tags || w.tags, access, suspension: s || null, cancellation: c || null }
      })
    },
    byId() { return id => this.list.find(w => w.id === id) },
    // Every user and invitation across workspaces that are not cancelled (call seedAll() first)
    users(state) {
      const out = []
      for (const w of this.list) {
        if (w.access === 'Cancelled') continue
        // Nobody can sign in to a suspended workspace, so activity stops at the suspension
        const floor = w.suspension ? Math.max(0, Math.round((Date.parse(TODAY + 'T23:59') - Date.parse(w.suspension.at)) / 60000)) : 0
        for (const m of state.members[w.id] || []) out.push({ ...m, lastActive: m.lastActive == null ? null : Math.max(m.lastActive, floor), ws: w.id, wsName: w.name, plan: w.plan, wsAccess: w.access })
      }
      return out
    }
  },
  actions: {
    audit(action, ws, detail, tone = 'neutral') { this.log.unshift({ at: now(), actor: ACTOR, action, ws, detail, tone }) },
    membersOf(id) {
      if (!this.members[id]) { const w = WORKSPACES.find(x => x.id === id); this.members[id] = w ? seedMembers(w) : [] }
      return this.members[id]
    },
    seedAll() { for (const w of WORKSPACES) if (!this.members[w.id]) this.members[w.id] = seedMembers(w) },
    invoicesOf(id) { const w = WORKSPACES.find(x => x.id === id); return w ? seedInvoices(w) : [] },
    notesOf(id) { return this.notes[id] || [] },

    editProfile(id, patch) {
      const before = this.byId(id)
      const changed = Object.keys(patch).filter(k => JSON.stringify(patch[k]) !== JSON.stringify(before[k]))
      if (!changed.length) return false
      this.profile[id] = { ...(this.profile[id] || {}), ...patch }
      this.audit('Edited workspace profile', id, 'Changed ' + changed.join(', '))
      return true
    },
    addNote(id, text) {
      (this.notes[id] ||= []).unshift({ at: now(), by: ACTOR, text })
      this.audit('Added internal note', id, text, 'info')
    },
    suspend(id, reason, note) {
      this.suspended[id] = { id, reason, note, at: now(), by: ACTOR }
      this.audit('Suspended workspace', id, `${reason} · ${note}`, 'bad')
    },
    reactivate(id, why = 'Reactivated') {
      const s = this.suspended[id]; if (!s) return
      delete this.suspended[id]
      this.audit('Reactivated workspace', id, why, 'ok')
      return s
    },
    restoreSuspension(s) { this.suspended[s.id] = s; this.audit('Suspended workspace', s.id, 'Undo of reactivation', 'bad') },
    // ListaCRM cancellations always take effect at the end of the paid period
    cancel(id, reason, details) {
      this.cancelled[id] = { reason, details, when: 'end', at: now() }
      this.audit('Scheduled cancellation', id, reason + (details ? ' · ' + details : ''), 'bad')
    },
    undoCancel(id) { delete this.cancelled[id]; this.audit('Withdrew cancellation', id, 'Undo', 'ok') },
    invite(id, email, role, team) {
      this.membersOf(id).push({ id: `${id}-n${Date.now()}`, name: email.split('@')[0], email, role, status: 'Invited', seat: false, team, invited: TODAY, lastActive: null })
      this.audit('Invited user', id, `${email} as ${role}`, 'info')
    },
    cancelInvite(id, memberId) {
      const list = this.membersOf(id); const i = list.findIndex(m => m.id === memberId); if (i < 0) return null
      const [m] = list.splice(i, 1)
      this.audit('Cancelled invitation', id, m.email)
      return { m, i }
    },
    // An expired invitation is sent again: the CRM emails a new link that works for 7 days. It holds a seat again.
    resendInvite(id, memberId) {
      const m = this.membersOf(id).find(x => x.id === memberId); if (!m) return
      m.status = 'Invited'; m.invited = TODAY
      this.audit('Resent invitation', id, m.email, 'info')
    },
    restoreInvite(id, { m, i }) { this.membersOf(id).splice(i, 0, m); this.audit('Restored invitation', id, m.email) },
    setMemberStatus(id, memberId, status) {
      const m = this.membersOf(id).find(x => x.id === memberId); if (!m) return
      const prev = { status: m.status, seat: m.seat }
      m.status = status; m.seat = status === 'Active'
      if (status === 'Deactivated') { m.changedAt = now(); m.changedBy = ACTOR } else { delete m.changedAt; delete m.changedBy }
      this.audit(status === 'Active' ? 'Reactivated user' : 'Deactivated user', id, `${m.name} · ${m.email}`, status === 'Active' ? 'ok' : 'warn')
      return prev
    },
    // The sign-in email changes in the CRM. The CRM emails the new address to confirm it and tells the old one.
    changeEmail(id, memberId, email, note) {
      const m = this.membersOf(id).find(x => x.id === memberId); if (!m) return null
      const prev = m.email
      m.email = email
      if (m.owner) this.profile[id] = { ...(this.profile[id] || {}), email }
      this.audit('Changed user email', id, `${m.name} · ${prev} → ${email}${note ? ' · ' + note : ''}`, 'info')
      return () => {
        m.email = prev
        if (m.owner) this.profile[id] = { ...(this.profile[id] || {}), email: prev }
        this.audit('Changed user email', id, `${m.name} · ${email} → ${prev} · Undo`, 'info')
      }
    },
    resetPassword(id, memberId) {
      const m = this.membersOf(id).find(x => x.id === memberId); if (!m) return
      this.audit('Sent password reset', id, `${m.email} · sent by the CRM`)
    }
  }
})
