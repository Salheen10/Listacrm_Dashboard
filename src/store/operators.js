// Operators store: Backoffice accounts and roles. Every change is written to the operator audit log
// and returns an undo function for the toast.
import { defineStore } from 'pinia'
import { OPERATORS, ROLES, ME, LOCKED_ADMIN_PERM } from '../data/operators'
import { TODAY } from '../data/idx'

const nowIso = () => TODAY + 'T' + new Date().toTimeString().slice(0, 5)
let seq = 100

export const useOperatorsStore = defineStore('operators', {
  state: () => ({
    list: OPERATORS.map(o => ({ ...o })),
    roles: ROLES.map(r => ({ ...r, perms: [...r.perms] })),
    audit: []
  }),
  getters: {
    me: s => s.list.find(o => o.id === ME),
    roleOf: s => id => s.roles.find(r => r.id === id),
    countIn: s => roleId => s.list.filter(o => o.role === roleId).length,
    activeAdmins: s => s.list.filter(o => o.role === 'admin' && o.status === 'Active').length,
    emailTaken: s => (email, exceptId) => s.list.some(o => o.id !== exceptId && o.email.toLowerCase() === email.trim().toLowerCase()),
    roleNameTaken: s => (name, exceptId) => s.roles.some(r => r.id !== exceptId && r.name.toLowerCase() === name.trim().toLowerCase())
  },
  actions: {
    log(action, target, detail = '') { this.audit.unshift({ at: nowIso(), by: this.me?.name || 'Ops Admin', action, target, detail }) },

    create({ name, email, role }) {
      const o = { id: 'op-' + ++seq, name: name.trim(), email: email.trim().toLowerCase(), role, status: 'Active', lastLogin: null, created: TODAY }
      this.list.push(o)
      this.log('Operator created', o.email, `Role: ${this.roleOf(role).name}`)
      return () => { this.list = this.list.filter(x => x.id !== o.id); this.log('Operator creation undone', o.email) }
    },
    // Edit name and email. The email is what they sign in with.
    edit(id, { name, email }) {
      const o = this.list.find(x => x.id === id); const snap = { name: o.name, email: o.email }
      o.name = name.trim(); o.email = email.trim().toLowerCase()
      const changed = [snap.name !== o.name && `name ${snap.name} → ${o.name}`, snap.email !== o.email && `email ${snap.email} → ${o.email}`].filter(Boolean).join(' · ')
      this.log('Operator edited', o.email, changed)
      return () => { Object.assign(o, snap); this.log('Edit undone', o.email) }
    },
    changeRole(id, role, reason = '') {
      const o = this.list.find(x => x.id === id); const from = o.role
      o.role = role
      this.log('Role changed', o.email, `${this.roleOf(from).name} → ${this.roleOf(role).name}${reason ? ` · Reason: ${reason}` : ''}`)
      return () => { o.role = from; this.log('Role change undone', o.email) }
    },
    setStatus(id, status, reason = '') {
      const o = this.list.find(x => x.id === id); const from = o.status
      o.status = status
      this.log(status === 'Active' ? 'Operator reactivated' : 'Operator deactivated', o.email, reason ? `Reason: ${reason}` : '')
      return () => { o.status = from; this.log(`${status === 'Active' ? 'Reactivation' : 'Deactivation'} undone`, o.email) }
    },

    saveRole({ id, name, perms }) {
      if (!id) {
        const r = { id: 'role-' + ++seq, name: name.trim(), protected: false, perms: [...perms] }
        this.roles.push(r)
        this.log('Role created', r.name, `${perms.length} permissions`)
        return () => { this.roles = this.roles.filter(x => x.id !== r.id); this.log('Role creation undone', r.name) }
      }
      const r = this.roleOf(id); const snap = { name: r.name, perms: [...r.perms] }
      const next = r.id === 'admin' && !perms.includes(LOCKED_ADMIN_PERM) ? [...perms, LOCKED_ADMIN_PERM] : perms
      r.name = name.trim(); r.perms = [...next]
      this.log('Role updated', r.name, `${next.length} permissions`)
      return () => { r.name = snap.name; r.perms = snap.perms; this.log('Role update undone', r.name) }
    },
    deleteRole(id) {
      const i = this.roles.findIndex(x => x.id === id); const r = this.roles[i]
      this.roles.splice(i, 1)
      this.log('Role deleted', r.name)
      return () => { this.roles.splice(i, 0, r); this.log('Role deletion undone', r.name) }
    }
  }
})
