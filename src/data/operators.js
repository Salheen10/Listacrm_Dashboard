// Operators: Backoffice accounts and the roles (RBAC) that decide what each one can do.
// Mirrors the live Settings › Operators page: 23 permissions in 8 groups, 6 roles (5 protected).
// People and emails are fictional examples.

export const PERMISSION_GROUPS = [
  { id: 'dashboards', label: 'Dashboards', items: [
    { id: 'dash.view', label: 'View dashboards & export' },
    { id: 'dash.audit', label: 'View operator audit log' }
  ] },
  { id: 'workspaces', label: 'Workspaces', items: [
    { id: 'ws.edit', label: 'Edit workspace profile / tags' },
    { id: 'ws.notes', label: 'Add internal workspace notes' },
    { id: 'ws.suspend', label: 'Suspend / pause workspace', risk: true },
    { id: 'ws.reactivate', label: 'Reactivate workspace' },
    { id: 'ws.cancel', label: 'Cancel / offboard workspace', risk: true }
  ] },
  { id: 'users', label: 'Users', items: [
    { id: 'users.invite', label: 'Invite / add user' },
    { id: 'users.remove', label: 'Deactivate / remove user' },
    { id: 'users.reset', label: 'Reset password / force re-auth' }
  ] },
  { id: 'operations', label: 'Operations', items: [
    { id: 'ops.microsite', label: 'Disable / enable microsite' },
    { id: 'ops.idxView', label: 'View IDX / microsite licenses' },
    { id: 'ops.idxManage', label: 'Manage IDX / microsite license flow', risk: true }
  ] },
  { id: 'enterprise', label: 'Enterprise', items: [
    { id: 'ent.triage', label: 'Triage enterprise leads (stage, assign, notes)' }
  ] },
  { id: 'communications', label: 'Communications', items: [
    { id: 'comms.notify', label: 'Send notification to workspace/segment' },
    { id: 'comms.push', label: 'Platform-wide push' },
    { id: 'comms.banner', label: 'Post / clear maintenance banner' }
  ] },
  { id: 'billing', label: 'Billing', items: [
    { id: 'promo.view', label: 'View promo codes & drafts' },
    { id: 'promo.create', label: 'Create promo codes & save drafts', risk: true },
    { id: 'promo.activate', label: 'Activate / deactivate promo codes & retry Stripe sync', risk: true },
    { id: 'promo.usage', label: 'View promo code usage, CRM history & renewal schedules' },
    { id: 'promo.redeemers', label: 'See who redeemed or scheduled a promo code (names & emails)', risk: true }
  ] },
  { id: 'administration', label: 'Administration', items: [
    { id: 'admin.operators', label: 'Manage operators, roles & permissions', risk: true }
  ] }
]

export const PERMISSIONS = PERMISSION_GROUPS.flatMap(g => g.items.map(i => ({ ...i, group: g.label })))
export const PERM_TOTAL = PERMISSIONS.length
export const permOf = id => PERMISSIONS.find(p => p.id === id)
// Kept on the Admin role so nobody can lock every operator out of this page.
export const LOCKED_ADMIN_PERM = 'admin.operators'

const ALL = PERMISSIONS.map(p => p.id)
export const ROLES = [
  { id: 'admin', name: 'Admin', protected: true, perms: ALL },
  { id: 'billing', name: 'Billing', protected: true, perms: ['dash.view', 'dash.audit', 'ws.edit', 'ws.notes', 'ws.suspend', 'ws.reactivate', 'promo.view', 'promo.create', 'promo.activate', 'promo.usage'] },
  { id: 'operations', name: 'Operations', protected: true, perms: ['dash.view', 'dash.audit', 'ws.edit', 'ws.notes', 'ws.suspend', 'ws.reactivate', 'users.invite', 'users.remove', 'users.reset', 'ops.microsite', 'ops.idxView', 'ops.idxManage', 'ent.triage', 'comms.notify', 'comms.banner', 'promo.view'] },
  { id: 'promocode', name: 'Promocode', protected: false, perms: ['promo.view', 'promo.create', 'promo.usage'] },
  { id: 'readonly', name: 'Read only', protected: true, perms: ['dash.view', 'ops.idxView'] },
  { id: 'support', name: 'Support', protected: true, perms: ['dash.view', 'ws.notes', 'ws.reactivate', 'users.invite', 'users.reset', 'ops.microsite', 'ops.idxView', 'comms.notify', 'promo.view'] }
]

// The signed-in operator, as shown in the app header.
export const ME = 'op-1'

export const OPERATORS = [
  { id: 'op-1', name: 'Mina Magdy', email: 'mina.magdy@listacrm.dev', role: 'admin', status: 'Active', lastLogin: '2026-10-07T09:12', created: '2025-11-02' },
  { id: 'op-2', name: 'Sara Adel', email: 'sara.adel@listacrm.dev', role: 'admin', status: 'Active', lastLogin: '2026-10-06T17:40', created: '2025-11-02' },
  { id: 'op-3', name: 'Omar Fathy', email: 'omar.fathy@listacrm.dev', role: 'admin', status: 'Active', lastLogin: '2026-10-03T11:05', created: '2026-01-14' },
  { id: 'op-4', name: 'Nour Hassan', email: 'nour.hassan@listacrm.dev', role: 'admin', status: 'Deactivated', lastLogin: '2026-07-21T15:30', created: '2026-01-14' },
  { id: 'op-5', name: 'Karim Said', email: 'karim.said@listacrm.dev', role: 'admin', status: 'Active', lastLogin: null, created: '2026-09-28' },
  { id: 'op-6', name: 'Laila Mostafa', email: 'laila.mostafa@listacrm.dev', role: 'admin', status: 'Active', lastLogin: '2026-09-30T10:22', created: '2026-03-09' },
  { id: 'op-7', name: 'Hana Ibrahim', email: 'hana.ibrahim@listacrm.dev', role: 'promocode', status: 'Active', lastLogin: '2026-10-05T13:48', created: '2026-04-18' },
  { id: 'op-8', name: 'Youssef Nabil', email: 'youssef.nabil@listacrm.dev', role: 'readonly', status: 'Active', lastLogin: '2026-09-12T08:55', created: '2026-05-02' },
  { id: 'op-9', name: 'Mariam Tarek', email: 'mariam.tarek@listacrm.dev', role: 'support', status: 'Active', lastLogin: '2026-10-07T08:31', created: '2026-06-11' },
  { id: 'op-10', name: 'Ahmed Samir', email: 'ahmed.samir@listacrm.dev', role: 'support', status: 'Deactivated', lastLogin: '2026-08-19T16:02', created: '2026-06-11' }
]

export const STATUS_HELP = {
  Active: 'Can sign in to the Backoffice with the permissions of their role.',
  Deactivated: 'Signed out and cannot sign in. Their history stays in the audit log. Reactivate to restore access.'
}
