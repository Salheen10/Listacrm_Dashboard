<script setup>
// Settings › Operators: Backoffice accounts and RBAC roles, as on the live Backoffice.
// Row actions are three (Edit details, Change role, Deactivate/Reactivate), so they sit in a ⋮ menu. Change role and
// Deactivate take an optional reason and ask to confirm. Every change is written to the
// operator audit log and can be undone from the toast. Guard rails: you can't deactivate or demote yourself,
// the last active Admin always stays, protected roles and roles in use can't be deleted.
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useOperatorsStore } from '../store/operators'
import { PERMISSION_GROUPS, PERMISSIONS, PERM_TOTAL, LOCKED_ADMIN_PERM, ME, STATUS_HELP } from '../data/operators'
import { TODAY } from '../data/idx'
import { fmtDate, fmtDateTime } from '../utils/format'
import InfoTip from '../components/InfoTip.vue'
import BoDialog from '../components/BoDialog.vue'
import RowMenu from '../components/RowMenu.vue'

const ops = useOperatorsStore()
const route = useRoute()
const router = useRouter()
const ROLE_TIP = 'A role is a set of permissions. Every operator has one role. Manage roles to see or change what each one grants.'
const STATUS_TIP = Object.entries(STATUS_HELP).map(([k, v]) => `${k}: ${v}`).join('\n')
const riskCount = perms => perms.filter(id => PERMISSIONS.find(p => p.id === id)?.risk).length
const initials = n => n.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase()
const isMe = o => o.id === ME

const daysAgo = iso => Math.round((new Date(TODAY) - new Date(iso.slice(0, 10))) / 864e5)
const lastLogin = o => {
  if (!o.lastLogin) return { main: 'Never', sub: `Created ${fmtDate(o.created)}` }
  const d = daysAgo(o.lastLogin)
  return { main: d === 0 ? 'Today' : d === 1 ? 'Yesterday' : `${d} days ago`, sub: fmtDateTime(o.lastLogin) }
}

/* ---------- Filters (kept in the URL) ---------- */
const qs = k => (typeof route.query[k] === 'string' ? route.query[k] : '')
const q = ref(qs('q')), role = ref(qs('role') || 'all'), status = ref(qs('status') || 'all'), sort = ref(qs('sort') || 'name')
const SORTS = [['name', 'Name A–Z'], ['login', 'Last login, newest'], ['role', 'Role A–Z']]
watch([q, role, status, sort], () => router.replace({ query: { ...route.query, q: q.value || undefined, role: role.value !== 'all' ? role.value : undefined, status: status.value !== 'all' ? status.value : undefined, sort: sort.value !== 'name' ? sort.value : undefined } }))
const hasFilters = computed(() => !!q.value || role.value !== 'all' || status.value !== 'all')
const clearFilters = () => { q.value = ''; role.value = 'all'; status.value = 'all' }

const matchQ = o => { const t = q.value.trim().toLowerCase(); return !t || o.name.toLowerCase().includes(t) || o.email.includes(t) }
const roleCounts = computed(() => Object.fromEntries(ops.roles.map(r => [r.id, ops.list.filter(o => o.role === r.id && matchQ(o) && (status.value === 'all' || o.status === status.value)).length])))
const statusCounts = computed(() => Object.fromEntries(['Active', 'Deactivated'].map(s => [s, ops.list.filter(o => o.status === s && matchQ(o) && (role.value === 'all' || o.role === role.value)).length])))
const sorters = {
  name: (a, b) => a.name.localeCompare(b.name),
  login: (a, b) => (b.lastLogin || '').localeCompare(a.lastLogin || ''),
  role: (a, b) => ops.roleOf(a.role).name.localeCompare(ops.roleOf(b.role).name) || a.name.localeCompare(b.name)
}
const filtered = computed(() => ops.list.filter(o => matchQ(o) && (role.value === 'all' || o.role === role.value) && (status.value === 'all' || o.status === status.value)).sort(sorters[sort.value]))
const ariaSort = k => (sort.value === k ? (k === 'login' ? 'descending' : 'ascending') : 'none')
const activeCount = computed(() => ops.list.filter(o => o.status === 'Active').length)

/* ---------- Guard rails ---------- */
const lastAdmin = o => o.role === 'admin' && o.status === 'Active' && ops.activeAdmins === 1
const deactivateBlock = o => (isMe(o) ? "You can't deactivate your own account." : lastAdmin(o) ? 'The last active Admin cannot be deactivated.' : '')

/* ---------- Toast ---------- */
const toast = ref(null)
let tt
const flash = (title, msg, undo) => { clearTimeout(tt); toast.value = { title, msg, undo }; tt = setTimeout(() => (toast.value = null), 8000) }
const runUndo = () => { toast.value?.undo?.(); toast.value = null }

/* ---------- Dialogs ---------- */
const dlg = ref(null) // add | edit | role | roleConfirm | deactivate | roles | editRole | deleteRole
const form = ref({})
const tried = ref(false)
const showPw = ref(false)
const open = (k, f = {}) => { form.value = f; tried.value = false; showPw.value = false; dlg.value = k }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const errors = computed(() => {
  const f = form.value, e = {}
  if (dlg.value === 'add') {
    if (!f.name?.trim()) e.name = 'Enter the operator’s name.'
    else if (f.name.trim().length < 2) e.name = 'Name must be at least 2 characters.'
    if (!f.email?.trim()) e.email = 'Enter an email address.'
    else if (!EMAIL.test(f.email.trim())) e.email = 'Enter a valid email, like name@listacrm.dev.'
    else if (ops.emailTaken(f.email)) e.email = 'An operator with this email already exists.'
    if (!f.password) e.password = 'Enter a password.'
    else if (f.password.length < 8) e.password = 'Use at least 8 characters.'
    else if (!/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) e.password = 'Use letters and at least one number.'
    if (!f.role) e.role = 'Choose a role.'
  }
  if (dlg.value === 'edit') {
    if (!f.name?.trim()) e.name = 'Enter the operator’s name.'
    else if (f.name.trim().length < 2) e.name = 'Name must be at least 2 characters.'
    if (!f.email?.trim()) e.email = 'Enter an email address.'
    else if (!EMAIL.test(f.email.trim())) e.email = 'Enter a valid email, like name@listacrm.dev.'
    else if (ops.emailTaken(f.email, f.o.id)) e.email = 'An operator with this email already exists.'
    else if (f.name.trim() === f.o.name && f.email.trim().toLowerCase() === f.o.email) e.name = 'Nothing changed yet.'
  }
  if (dlg.value === 'role') {
    if (f.to === f.o.role) e.to = 'Choose a different role.'
    else if (isMe(f.o) && f.o.role === 'admin') e.to = "You can't remove your own Admin role. Ask another Admin."
    else if (lastAdmin(f.o)) e.to = 'This is the last active Admin. Make someone else Admin first.'
  }
  if (dlg.value === 'editRole') {
    if (!f.name?.trim()) e.name = 'Enter a role name.'
    else if (f.name.trim().length > 40) e.name = 'Keep the name under 40 characters.'
    else if (ops.roleNameTaken(f.name, f.id)) e.name = 'A role with this name already exists.'
    if (!f.perms.length) e.perms = 'Select at least one permission.'
  }
  return e
})
const ok = () => { tried.value = true; return !Object.keys(errors.value).length }

// Add operator
const openAdd = () => open('add', { name: '', email: '', password: '', role: 'readonly' })
const submitAdd = () => {
  if (!ok()) return
  const f = form.value
  flash('Operator created', `${f.email.trim().toLowerCase()} · ${ops.roleOf(f.role).name}. Share the password with them securely.`, ops.create(f))
  dlg.value = null
}

// Edit details
const openEdit = o => open('edit', { o, name: o.name, email: o.email })
const submitEdit = () => {
  if (!ok()) return
  const { o, name, email } = form.value, emailChanged = email.trim().toLowerCase() !== o.email
  flash('Operator updated', emailChanged ? `${name.trim()} now signs in with ${email.trim().toLowerCase()}.` : `${name.trim()} · details saved.`, ops.edit(o.id, { name, email }))
  dlg.value = null
}

// Change role: pick the role (reason optional), then confirm
const openRole = o => open('role', { o, to: o.role, reason: '' })
const reviewRole = () => { if (ok()) { tried.value = false; dlg.value = 'roleConfirm' } }
const submitRole = () => {
  const { o, to, reason } = form.value, from = ops.roleOf(o.role).name
  flash('Role changed', `${o.name} · ${from} → ${ops.roleOf(to).name}. Applies at their next page load.`, ops.changeRole(o.id, to, reason?.trim()))
  dlg.value = null
}
const roleDiff = computed(() => {
  if (!['role', 'roleConfirm'].includes(dlg.value)) return null
  const a = ops.roleOf(form.value.o.role).perms, b = ops.roleOf(form.value.to)?.perms || []
  return { gain: b.filter(x => !a.includes(x)).length, lose: a.filter(x => !b.includes(x)).length }
})

// Deactivate / Reactivate
const askDeactivate = o => open('deactivate', { o, reason: '' })
const submitDeactivate = () => { const { o, reason } = form.value; flash('Operator deactivated', `${o.name} is signed out and can't sign in.`, ops.setStatus(o.id, 'Deactivated', reason?.trim())); dlg.value = null }

// Row menu
const roleBlock = o => (o.status !== 'Active' ? 'Reactivate the operator to change their role.' : '')
const opItems = o => [
  { key: 'edit', label: 'Edit details', hint: 'Name and sign-in email' },
  { key: 'role', label: 'Change role', hint: roleBlock(o) || `Now ${ops.roleOf(o.role).name}`, disabled: !!roleBlock(o) },
  o.status === 'Active'
    ? { key: 'deactivate', label: 'Deactivate', hint: deactivateBlock(o) || 'Signs them out. You can reactivate later.', danger: true, disabled: !!deactivateBlock(o), sep: true }
    : { key: 'reactivate', label: 'Reactivate', hint: `Sign in again as ${ops.roleOf(o.role).name}`, sep: true }
]
const opAct = (k, o) => ({ edit: openEdit, role: openRole, deactivate: askDeactivate, reactivate })[k](o)
const reactivate = o => flash('Operator reactivated', `${o.name} can sign in again as ${ops.roleOf(o.role).name}.`, ops.setStatus(o.id, 'Active'))

// Roles
const openRoles = () => open('roles')
const openEditRole = r => open('editRole', r ? { id: r.id, name: r.name, perms: [...r.perms], protected: r.protected, admin: r.id === 'admin' } : { id: null, name: '', perms: [], protected: false, admin: false })
const closeEditRole = () => open('roles')
const has = id => form.value.perms.includes(id)
const locked = id => form.value.admin && id === LOCKED_ADMIN_PERM
const toggle = id => { if (locked(id)) return; const p = form.value.perms; form.value.perms = has(id) ? p.filter(x => x !== id) : [...p, id] }
const groupState = g => { const n = g.items.filter(i => has(i.id)).length; return { all: n === g.items.length, some: n > 0 && n < g.items.length, n } }
const toggleGroup = g => { const s = groupState(g); const ids = g.items.map(i => i.id); form.value.perms = s.all ? form.value.perms.filter(x => !ids.includes(x) || locked(x)) : [...new Set([...form.value.perms, ...ids])] }
const selectAll = () => { form.value.perms = PERMISSIONS.map(p => p.id) }
const clearAll = () => { form.value.perms = form.value.admin ? [LOCKED_ADMIN_PERM] : [] }
const submitRoleEdit = () => {
  if (!ok()) return
  const f = form.value
  flash(f.id ? 'Role saved' : 'Role created', `${f.name.trim()} · ${f.perms.length} of ${PERM_TOTAL} permissions.`, ops.saveRole(f))
  open('roles')
}
const deleteBlock = r => (r.protected ? "Protected roles can't be deleted." : ops.countIn(r.id) ? `Move its ${ops.countIn(r.id)} ${ops.countIn(r.id) === 1 ? 'operator' : 'operators'} to another role first.` : '')
const askDeleteRole = r => open('deleteRole', { r })
const submitDeleteRole = () => { const r = form.value.r; flash('Role deleted', r.name, ops.deleteRole(r.id)); open('roles') }
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
</script>

<template>
  <div class="bo-page">
    <div class="bo-crumbs">Settings / <strong>Operators</strong></div>
    <div class="bo-between" style="align-items: flex-end">
      <div>
        <h1 class="bo-h1">Operators</h1>
        <div class="bo-sub">Who can sign in to the Backoffice and what each role can do. Roles: {{ ops.roles.map(r => r.name).join(', ') }}.</div>
      </div>
      <div class="bo-rowflex" style="gap: 8px">
        <button class="bo-btn" @click="openRoles">Manage roles</button>
        <button class="bo-btn pri" @click="openAdd">Add operator</button>
      </div>
    </div>

    <section class="bo-card" aria-labelledby="op-h">
      <div class="bo-pad bo-stack" style="padding-bottom: 14px">
        <div>
          <h2 id="op-h" class="bo-h2">Operator accounts <span class="bo-hint" style="font-weight: 400">· {{ filtered.length }} of {{ ops.list.length }}</span></h2>
          <div class="bo-hint">{{ activeCount }} active · {{ ops.list.length - activeCount }} deactivated. Changes are written to the operator audit log.</div>
        </div>
        <div class="bo-filters">
          <div class="bo-fsearch">
            <label class="bo-flabel" for="op-q">Search</label>
            <input id="op-q" v-model="q" class="bo-in" type="search" placeholder="Name or email" />
          </div>
          <div>
            <div class="bo-flabel bo-thtip"><label for="op-role">Role</label><InfoTip :text="ROLE_TIP" label="About roles" /></div>
            <select id="op-role" v-model="role" class="bo-in">
              <option value="all">All roles</option>
              <option v-for="r in ops.roles" :key="r.id" :value="r.id" :disabled="!roleCounts[r.id] && role !== r.id">{{ r.name }} ({{ roleCounts[r.id] }})</option>
            </select>
          </div>
          <div>
            <div class="bo-flabel bo-thtip"><label for="op-status">Status</label><InfoTip :text="STATUS_TIP" label="What each status means" /></div>
            <select id="op-status" v-model="status" class="bo-in">
              <option value="all">All statuses</option>
              <option v-for="s in ['Active', 'Deactivated']" :key="s" :value="s" :disabled="!statusCounts[s] && status !== s">{{ s }} ({{ statusCounts[s] }})</option>
            </select>
          </div>
          <div>
            <label class="bo-flabel" for="op-sort">Sort by</label>
            <select id="op-sort" v-model="sort" class="bo-in"><option v-for="s in SORTS" :key="s[0]" :value="s[0]">{{ s[1] }}</option></select>
          </div>
          <div class="bo-factions">
            <button class="bo-btn" :disabled="!hasFilters" @click="clearFilters">Clear filters</button>
          </div>
        </div>
      </div>

      <div class="bo-tablewrap">
        <table class="bo-table roomy dense">
          <thead>
            <tr>
              <th :aria-sort="ariaSort('name')"><button class="bo-sortbtn" @click="sort = 'name'">Name<span aria-hidden="true">{{ sort === 'name' ? ' ↑' : '' }}</span></button></th>
              <th>Email</th>
              <th :aria-sort="ariaSort('role')"><span class="bo-thtip"><button class="bo-sortbtn" @click="sort = 'role'">Role<span aria-hidden="true">{{ sort === 'role' ? ' ↑' : '' }}</span></button><InfoTip :text="ROLE_TIP" label="About roles" /></span></th>
              <th><span class="bo-thtip">Status <InfoTip :text="STATUS_TIP" label="What each status means" /></span></th>
              <th :aria-sort="ariaSort('login')"><button class="bo-sortbtn" @click="sort = 'login'">Last login<span aria-hidden="true">{{ sort === 'login' ? ' ↓' : '' }}</span></button></th>
              <th class="bo-act">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="o in filtered" :key="o.id">
              <td style="min-width: 200px">
                <div class="bo-rowflex" style="gap: 10px; flex-wrap: nowrap">
                  <span class="bo-avatar" aria-hidden="true">{{ initials(o.name) }}</span>
                  <span style="font-weight: 600">{{ o.name }}</span>
                  <span v-if="isMe(o)" class="bo-tag">You</span>
                </div>
              </td>
              <td class="nowrap">{{ o.email }}</td>
              <td class="nowrap">
                <div>{{ ops.roleOf(o.role).name }}</div>
                <div class="bo-sub2">{{ ops.roleOf(o.role).perms.length }} of {{ PERM_TOTAL }} permissions</div>
              </td>
              <td class="nowrap"><span class="bo-pill" :class="o.status === 'Active' ? 'ok' : ''">{{ o.status }}</span></td>
              <td class="nowrap">
                <div>{{ lastLogin(o).main }}</div>
                <div class="bo-sub2">{{ lastLogin(o).sub }}</div>
              </td>
              <td class="bo-act">
                <RowMenu :label="`Actions for ${o.name}`" :title="o.name" :items="opItems(o)" @select="k => opAct(k, o)" />
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="!filtered.length" class="bo-empty">
          <div style="font-weight: 600; color: var(--bo-text)">No operators match these filters.</div>
          <div style="margin: 4px 0 12px">Try another role, status or search.</div>
          <button class="bo-btn" @click="clearFilters">Clear filters</button>
        </div>
      </div>
    </section>

    <!-- Add operator -->
    <BoDialog v-if="dlg === 'add'" title="Add operator" description="Create a new Backoffice operator account. They sign in with this email and password." @close="dlg = null">
      <form class="bo-stack" novalidate @submit.prevent="submitAdd">
        <div>
          <label class="bo-flabel" for="a-name">Name *</label>
          <input id="a-name" v-model="form.name" class="bo-in" :class="{ err: tried && errors.name }" autocomplete="off" placeholder="Full name" />
          <div v-if="tried && errors.name" class="bo-err">{{ errors.name }}</div>
        </div>
        <div>
          <label class="bo-flabel" for="a-email">Email *</label>
          <input id="a-email" v-model="form.email" class="bo-in" :class="{ err: tried && errors.email }" type="email" autocomplete="off" placeholder="operator@listacrm.dev" />
          <div v-if="tried && errors.email" class="bo-err">{{ errors.email }}</div>
        </div>
        <div>
          <label class="bo-flabel" for="a-pw">Password *</label>
          <div class="op-pw">
            <input id="a-pw" v-model="form.password" class="bo-in" :class="{ err: tried && errors.password }" :type="showPw ? 'text' : 'password'" autocomplete="new-password" />
            <button type="button" class="bo-iconbtn sm" :aria-label="showPw ? 'Hide password' : 'Show password'" :aria-pressed="showPw" @click="showPw = !showPw">
              <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /><path v-if="showPw" d="M4 4l16 16" /></svg>
            </button>
          </div>
          <div v-if="tried && errors.password" class="bo-err">{{ errors.password }}</div>
          <div v-else class="bo-hint" style="margin-top: 4px">At least 8 characters, with letters and a number.</div>
        </div>
        <div>
          <div class="bo-flabel bo-thtip"><label for="a-role">Role</label><InfoTip :text="ROLE_TIP" label="About roles" /></div>
          <select id="a-role" v-model="form.role" class="bo-in">
            <option v-for="r in ops.roles" :key="r.id" :value="r.id">{{ r.name }}</option>
          </select>
          <div class="bo-hint" style="margin-top: 4px">{{ ops.roleOf(form.role).perms.length }} of {{ PERM_TOTAL }} permissions<template v-if="riskCount(ops.roleOf(form.role).perms)"> · {{ plural(riskCount(ops.roleOf(form.role).perms), 'high-risk permission') }}</template></div>
        </div>
        <button type="submit" hidden></button>
      </form>
      <template #footer>
        <button class="bo-btn" @click="dlg = null">Cancel</button>
        <button class="bo-btn pri" @click="submitAdd">Create operator</button>
      </template>
    </BoDialog>

    <!-- Change role -->
    <BoDialog v-if="dlg === 'role'" :title="`Change role of ${form.o.name}`" :description="`${form.o.email}. The new permissions apply at their next page load.`" @close="dlg = null">
      <div class="bo-stack">
        <div class="bo-kv" style="border: 0; padding: 0"><span>Current role</span><span>{{ ops.roleOf(form.o.role).name }} <span class="bo-hint" style="font-weight: 400">· {{ ops.roleOf(form.o.role).perms.length }} of {{ PERM_TOTAL }} permissions</span></span></div>
        <div>
          <label class="bo-flabel" for="r-to">New role *</label>
          <select id="r-to" v-model="form.to" class="bo-in" :class="{ err: tried && errors.to }">
            <option v-for="r in ops.roles" :key="r.id" :value="r.id">{{ r.name }}{{ r.id === form.o.role ? ' (current)' : '' }}</option>
          </select>
          <div v-if="tried && errors.to" class="bo-err">{{ errors.to }}</div>
          <div v-else-if="form.to !== form.o.role" class="bo-hint" style="margin-top: 4px">{{ ops.roleOf(form.to).perms.length }} of {{ PERM_TOTAL }} permissions · gains {{ roleDiff.gain }}, loses {{ roleDiff.lose }}</div>
        </div>
        <div>
          <label class="bo-flabel" for="r-reason">Reason <span class="bo-hint" style="font-weight: 400">(optional)</span></label>
          <textarea id="r-reason" v-model="form.reason" class="bo-in" rows="2" maxlength="300" placeholder="For example: moved to the billing team"></textarea>
          <div class="bo-hint" style="margin-top: 4px">Saved in the operator audit log.</div>
        </div>
      </div>
      <template #footer>
        <button class="bo-btn" @click="dlg = null">Cancel</button>
        <button class="bo-btn pri" @click="reviewRole">Continue</button>
      </template>
    </BoDialog>

    <!-- Change role · confirm -->
    <BoDialog v-if="dlg === 'roleConfirm'" :title="`Change ${form.o.name}’s role to ${ops.roleOf(form.to).name}?`" description="The new permissions apply at their next page load. You can undo right after." @close="dlg = null">
      <div class="bo-stack">
        <div class="bo-kv" style="border: 0; padding: 0"><span>Role</span><span>{{ ops.roleOf(form.o.role).name }} → {{ ops.roleOf(form.to).name }}</span></div>
        <div class="bo-kv"><span>Permissions</span><span>gains {{ roleDiff.gain }}, loses {{ roleDiff.lose }}<template v-if="riskCount(ops.roleOf(form.to).perms)"> · {{ plural(riskCount(ops.roleOf(form.to).perms), 'high-risk permission') }}</template></span></div>
        <div class="bo-kv"><span>Reason</span><span>{{ form.reason?.trim() || 'Not given' }}</span></div>
      </div>
      <template #footer>
        <button class="bo-btn" @click="dlg = 'role'">Back</button>
        <button class="bo-btn pri" @click="submitRole">Change role</button>
      </template>
    </BoDialog>

    <!-- Edit details -->
    <BoDialog v-if="dlg === 'edit'" :title="`Edit ${form.o.name}`" description="Update the name and the email they sign in with. Their role and password stay the same." @close="dlg = null">
      <form class="bo-stack" novalidate @submit.prevent="submitEdit">
        <div>
          <label class="bo-flabel" for="ed-name">Name *</label>
          <input id="ed-name" v-model="form.name" class="bo-in" :class="{ err: tried && errors.name }" autocomplete="off" />
          <div v-if="tried && errors.name" class="bo-err">{{ errors.name }}</div>
        </div>
        <div>
          <label class="bo-flabel" for="ed-email">Email *</label>
          <input id="ed-email" v-model="form.email" class="bo-in" :class="{ err: tried && errors.email }" type="email" autocomplete="off" />
          <div v-if="tried && errors.email" class="bo-err">{{ errors.email }}</div>
          <div v-else-if="form.email.trim().toLowerCase() !== form.o.email" class="bo-hint" style="margin-top: 4px">They sign in with the new email from their next sign-in.</div>
        </div>
        <button type="submit" hidden></button>
      </form>
      <template #footer>
        <button class="bo-btn" @click="dlg = null">Cancel</button>
        <button class="bo-btn pri" @click="submitEdit">Save changes</button>
      </template>
    </BoDialog>

    <!-- Deactivate -->
    <BoDialog v-if="dlg === 'deactivate'" destructive :title="`Deactivate ${form.o.name}?`" :description="`${form.o.email} is signed out now and can't sign in. Their actions stay in the audit log. You can reactivate them later.`" @close="dlg = null">
      <div>
        <label class="bo-flabel" for="d-reason">Reason <span class="bo-hint" style="font-weight: 400">(optional)</span></label>
        <textarea id="d-reason" v-model="form.reason" class="bo-in" rows="2" maxlength="300" placeholder="For example: left the company"></textarea>
        <div class="bo-hint" style="margin-top: 4px">Saved in the operator audit log.</div>
      </div>
      <template #footer>
        <button class="bo-btn" @click="dlg = null">Keep active</button>
        <button class="bo-btn destructive" @click="submitDeactivate">Deactivate operator</button>
      </template>
    </BoDialog>

    <!-- Roles & permissions -->
    <BoDialog v-if="dlg === 'roles'" wide title="Roles & permissions" description="Create roles and choose the permissions each one grants." @close="dlg = null">
      <div class="bo-between" style="margin-bottom: 12px">
        <span class="bo-hint">{{ plural(ops.roles.length, 'role') }}</span>
        <button class="bo-btn sm" @click="openEditRole(null)">Add role</button>
      </div>
      <ul class="op-roles">
        <li v-for="r in ops.roles" :key="r.id" class="op-role">
          <div class="op-role-main">
            <div class="bo-rowflex" style="gap: 8px">
              <strong>{{ r.name }}</strong>
              <span v-if="r.protected" class="bo-tag">Protected</span>
            </div>
            <div class="op-role-meter">
              <div class="bo-bar" role="img" :aria-label="`${r.perms.length} of ${PERM_TOTAL} permissions`"><div :style="{ width: (r.perms.length / PERM_TOTAL) * 100 + '%' }"></div></div>
              <span class="bo-hint nowrap">{{ r.perms.length }} of {{ PERM_TOTAL }}</span>
            </div>
            <div class="bo-sub2">{{ plural(ops.countIn(r.id), 'operator') }}<template v-if="riskCount(r.perms)"> · {{ plural(riskCount(r.perms), 'high-risk permission') }}</template></div>
          </div>
          <div class="bo-rowflex" style="gap: 8px; flex-wrap: nowrap">
            <button class="bo-btn sm" @click="openEditRole(r)">Edit</button>
            <button class="bo-btn sm" :disabled="!!deleteBlock(r)" :title="deleteBlock(r)" @click="askDeleteRole(r)">Delete</button>
          </div>
        </li>
      </ul>
      <template #footer>
        <button class="bo-btn" @click="dlg = null">Close</button>
      </template>
    </BoDialog>

    <!-- Add / edit role -->
    <BoDialog v-if="dlg === 'editRole'" wide :title="form.id ? `Edit ${ops.roleOf(form.id).name}` : 'Add role'" :description="form.id ? 'Update the permissions this role grants.' : 'Name the role and choose what it can do.'" @close="closeEditRole">
      <div class="bo-stack">
        <div>
          <label class="bo-flabel" for="e-name">Role name *</label>
          <input id="e-name" v-model="form.name" class="bo-in" :class="{ err: tried && errors.name }" maxlength="60" placeholder="For example: Finance" />
          <div v-if="tried && errors.name" class="bo-err">{{ errors.name }}</div>
        </div>
        <div>
          <div class="bo-between">
            <span class="bo-flabel" style="margin: 0">Permissions *</span>
            <div class="bo-rowflex" style="gap: 12px">
              <button class="bo-link" :disabled="form.perms.length === PERM_TOTAL" @click="selectAll">Select all</button>
              <button class="bo-link" :disabled="!form.perms.length || (form.admin && form.perms.length === 1)" @click="clearAll">Clear all</button>
            </div>
          </div>
          <div v-if="form.admin" class="bo-hint" style="margin-top: 4px">Admin always keeps “Manage operators, roles &amp; permissions”, so someone can always manage this page.</div>
          <div class="op-groups" :class="{ err: tried && errors.perms }">
            <fieldset v-for="g in PERMISSION_GROUPS" :key="g.id" class="op-group">
              <legend>
                <label class="op-check">
                  <input type="checkbox" class="bo-cb" :checked="groupState(g).all" :indeterminate.prop="groupState(g).some" @change="toggleGroup(g)" />
                  <strong>{{ g.label }}</strong>
                  <span class="bo-hint">{{ groupState(g).n }}/{{ g.items.length }}</span>
                </label>
              </legend>
              <label v-for="p in g.items" :key="p.id" class="op-check op-perm">
                <input type="checkbox" class="bo-cb" :checked="has(p.id)" :disabled="locked(p.id)" @change="toggle(p.id)" />
                <span>{{ p.label }}</span>
                <span v-if="p.risk" class="bo-pill bad op-risk">High risk</span>
              </label>
            </fieldset>
          </div>
          <div v-if="tried && errors.perms" class="bo-err">{{ errors.perms }}</div>
          <div class="bo-hint" role="status" style="margin-top: 8px">{{ form.perms.length }} of {{ PERM_TOTAL }} selected<template v-if="riskCount(form.perms)"> · {{ plural(riskCount(form.perms), 'high-risk permission') }}</template><template v-if="form.id"> · applies to {{ plural(ops.countIn(form.id), 'operator') }}</template></div>
        </div>
      </div>
      <template #footer>
        <button class="bo-btn" @click="closeEditRole">Cancel</button>
        <button class="bo-btn pri" @click="submitRoleEdit">{{ form.id ? 'Save changes' : 'Create role' }}</button>
      </template>
    </BoDialog>

    <!-- Delete role -->
    <BoDialog v-if="dlg === 'deleteRole'" destructive :title="`Delete the ${form.r.name} role?`" description="No operator has this role. You can undo right after." @close="open('roles')">
      <template #footer>
        <button class="bo-btn" @click="open('roles')">Keep role</button>
        <button class="bo-btn destructive" @click="submitDeleteRole">Delete role</button>
      </template>
    </BoDialog>

    <div class="bo-toastwrap" aria-live="polite">
      <div v-if="toast" class="bo-toast"><strong>{{ toast.title }}</strong><span>{{ toast.msg }}</span><button v-if="toast.undo" class="bo-link" style="margin-left: 4px" @click="runUndo">Undo</button><button class="bo-iconbtn sm" aria-label="Dismiss" @click="toast = null">×</button></div>
    </div>
  </div>
</template>

<style scoped>
.op-pw { position: relative; }
.op-pw .bo-in { padding-right: 44px; }
.op-pw .bo-iconbtn { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); }
.op-roles { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.op-role { display: flex; align-items: center; justify-content: space-between; gap: 16px; border: 1px solid var(--bo-line); border-radius: 10px; padding: 12px 16px; }
.op-role-main { display: grid; gap: 6px; min-width: 0; flex: 1; }
.op-role-meter { display: flex; align-items: center; gap: 10px; max-width: 320px; }
.op-role-meter .bo-bar { flex: 1; }
.op-groups { columns: 2; column-gap: 12px; margin-top: 10px; }
.op-groups.err { outline: 1px solid var(--bo-field-error); border-radius: 10px; }
.op-group { break-inside: avoid; border: 1px solid var(--bo-line); border-radius: 10px; padding: 10px 12px 6px; margin: 0 0 12px; min-width: 0; }
.op-group legend { float: left; width: 100%; padding: 0 0 6px; margin-bottom: 2px; border-bottom: 1px solid var(--bo-line-subtle); }
.op-group legend + * { clear: both; }
.op-check { display: flex; align-items: flex-start; gap: 8px; font-size: 14px; cursor: pointer; }
.op-check .bo-cb { margin-top: 2px; flex: none; }
.op-perm { padding: 6px 0; }
.op-perm + .op-perm { border-top: 1px solid var(--bo-line-subtle); }
.op-risk { margin-left: auto; flex: none; font-size: 11px; padding: 2px 8px; }
@media (max-width: 720px) { .op-groups { columns: 1; } }
</style>
