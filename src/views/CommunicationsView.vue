<script setup>
// Communications: push notifications to workspaces and the maintenance banner, as on the live Backoffice.
// The Backoffice sends no email. A notification can't be recalled, so Send asks to confirm first.
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useCommsStore, nowIso } from '../store/comms'
import { useCustomersStore } from '../store/customers'
import { PLANS } from '../data/catalog'
import { SCOPES, scopeLabel, TONES, toneOf, SUBJECT_MAX, BODY_MAX } from '../data/communications'
import { fmtDate, fmtDateTime } from '../utils/format'
import InfoTip from '../components/InfoTip.vue'
import BoDialog from '../components/BoDialog.vue'

const comms = useCommsStore()
const cs = useCustomersStore()
const router = useRouter()

/* ---------- Workspaces that can receive a notification ---------- */
const reachable = computed(() => cs.list.filter(w => w.access !== 'Cancelled'))
const byPlan = p => reachable.value.filter(w => w.plan === p).length
const wsNames = computed(() => [...reachable.value].sort((a, b) => a.name.localeCompare(b.name)))

/* ---------- KPIs ---------- */
const bannerNow = computed(() => comms.current)
const bannerKpi = computed(() => {
  const b = bannerNow.value
  if (!b) return { value: 'Off', sub: 'No banner scheduled' }
  return comms.bannerState(b) === 'Showing' ? { value: 'On', sub: `Showing until ${fmtDateTime(b.end)}` } : { value: 'Scheduled', sub: `Starts ${fmtDateTime(b.start)}` }
})
const kpis = computed(() => [
  { label: 'Notifications sent', value: comms.notifications.length, sub: `Last one ${fmtDate(comms.notifications[0]?.at)}`, help: 'Push notifications sent from the Backoffice. They can’t be recalled.' },
  { label: 'Banner status', value: bannerKpi.value.value, sub: bannerKpi.value.sub, help: 'The maintenance banner shows across the app between its start and end time.' },
  { label: 'Reachable workspaces', value: reachable.value.length, sub: `${cs.list.length - reachable.value.length} cancelled workspaces are left out`, help: 'Workspaces that are not cancelled. Suspended workspaces still get notifications.' }
])

/* ---------- Compose notification ---------- */
const blankN = () => ({ scope: 'all', plan: '', ws: '', subject: '', body: '' })
const n = ref(blankN()), triedN = ref(false)
watch(() => n.value.scope, () => { n.value.plan = n.value.ws = '' })
const pickedWs = computed(() => reachable.value.find(w => w.name.toLowerCase() === n.value.ws.trim().toLowerCase()) || null)
const reach = computed(() => {
  const f = n.value
  if (f.scope === 'all') return reachable.value.length
  if (f.scope === 'plan') return f.plan ? byPlan(f.plan) : 0
  return pickedWs.value ? 1 : 0
})
const target = computed(() => ({ all: null, plan: n.value.plan, single: pickedWs.value?.name })[n.value.scope])
const errN = computed(() => {
  const f = n.value, e = {}
  if (f.scope === 'plan' && !f.plan) e.target = 'Choose a plan.'
  if (f.scope === 'single' && !pickedWs.value) e.target = f.ws.trim() ? 'No workspace with that name. Pick one from the list.' : 'Choose a workspace.'
  if (!f.subject.trim()) e.subject = 'Add a subject.'
  if (!f.body.trim()) e.body = 'Write the message.'
  return e
})
const reviewSend = () => { triedN.value = true; if (!Object.keys(errN.value).length) dlg.value = 'send' }
const audience = computed(() => n.value.scope === 'all' ? 'All workspaces' : `${scopeLabel(n.value.scope)} · ${target.value}`)

/* ---------- Maintenance banner ---------- */
const blankB = () => ({ message: '', start: '', end: '', tone: '' })
const b = ref(blankB()), triedB = ref(false)
const errB = computed(() => {
  const f = b.value, e = {}
  if (!f.message.trim()) e.message = 'Write the banner message.'
  if (!f.start) e.start = 'Pick when it starts.'
  if (!f.end) e.end = 'Pick when it ends.'
  else if (f.start && f.end <= f.start) e.end = 'End must be after the start.'
  else if (f.end <= nowIso()) e.end = 'End must be in the future.'
  if (!f.tone) e.tone = 'Choose a tone.'
  return e
})
const reviewBanner = () => { triedB.value = true; if (!Object.keys(errB.value).length) dlg.value = 'banner' }

/* ---------- Confirm, toast ---------- */
const dlg = ref(null), toast = ref(null)
let tt
// A toast with Undo stays until it is dismissed or replaced; other toasts close after 8 seconds.
// Undo is also never the only way back: a banner can be ended, cancelled or resumed from the list.
const flash = (title, msg, undo) => { clearTimeout(tt); toast.value = { title, msg, undo }; if (!undo) tt = setTimeout(() => (toast.value = null), 8000) }
const confirmSend = () => {
  const f = n.value
  comms.send({ scope: f.scope, target: target.value, wsId: f.scope === 'single' ? pickedWs.value.id : null, subject: f.subject.trim(), body: f.body.trim() })
  flash('Notification sent', `${f.subject.trim()} · ${reach.value} workspace${reach.value === 1 ? '' : 's'}`)
  n.value = blankN(); triedN.value = false; dlg.value = null; nPage.value = 1
}
const confirmBanner = () => {
  const f = b.value
  const undo = comms.publishBanner({ message: f.message.trim(), start: f.start, end: f.end, tone: f.tone })
  flash('Banner published', `${fmtDateTime(f.start)} to ${fmtDateTime(f.end)}`, undo)
  b.value = blankB(); triedB.value = false; dlg.value = null; bPage.value = 1
}
const runUndo = () => { toast.value?.undo?.(); toast.value = null }

/* ---------- End now / cancel / resume a banner ---------- */
const stopping = ref(null)
const askStop = x => { stopping.value = x; dlg.value = 'stop' }
const confirmStop = () => {
  const x = stopping.value, wasScheduled = comms.bannerState(x) === 'Scheduled'
  const undo = comms.stopBanner(x.id)
  flash(wasScheduled ? 'Banner cancelled' : 'Banner ended', wasScheduled ? 'It won’t show. You can resume it from Banner history.' : `Hidden for everyone now. You can resume it until ${fmtDateTime(x.plannedEnd)}.`, undo)
  dlg.value = null; stopping.value = null
}
const canResume = x => (x.cancelled || x.plannedEnd) && (x.plannedEnd || x.end) > nowIso()
const resume = x => { comms.resumeBanner(x.id); flash('Banner resumed', `Shows until ${fmtDateTime(x.end)}.`) }

/* ---------- Lists ---------- */
const PER = 10
const nPage = ref(1), bPage = ref(1)
const nPages = computed(() => Math.max(1, Math.ceil(comms.notifications.length / PER)))
const bPages = computed(() => Math.max(1, Math.ceil(comms.banners.length / PER)))
const nRows = computed(() => comms.notifications.slice((nPage.value - 1) * PER, nPage.value * PER))
const banners = computed(() => [...comms.banners].sort((a, c) => (a.start < c.start ? 1 : -1)))
const bRows = computed(() => banners.value.slice((bPage.value - 1) * PER, bPage.value * PER))
const scopeText = x => x.scope === 'all' ? 'All workspaces' : `${scopeLabel(x.scope)} · ${x.target}`
const since = iso => {
  const d = Math.round((Date.parse(nowIso().slice(0, 10)) - Date.parse(iso.slice(0, 10))) / 86400000)
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 14 ? `${d} days ago` : `${Math.round(d / 7)} weeks ago`
}
const bState = x => {
  const s = comms.bannerState(x)
  if (s === 'Showing') return { label: 'Showing now', tone: 'ok', note: `Ends ${fmtDateTime(x.end)}` }
  if (s === 'Scheduled') return { label: 'Scheduled', tone: 'info', note: `Starts ${fmtDateTime(x.start)}` }
  if (s === 'Cancelled') return { label: 'Cancelled', tone: 'neutral', note: `Cancelled by ${x.stoppedBy} before it started` }
  return { label: 'Ended', tone: 'neutral', note: x.plannedEnd ? `Ended early by ${x.stoppedBy} ${since(x.end)}` : `Ended ${since(x.end)}` }
}
const openWs = id => router.push({ name: 'customers-workspace', params: { id } })
</script>

<template>
  <div class="bo-page">
    <div>
      <h1 class="bo-h1">Communications</h1>
      <div class="bo-sub">Send push notifications to workspaces and manage the maintenance banner. The Backoffice sends no email.</div>
    </div>

    <section class="bo-grid-3" aria-label="Communications KPIs">
      <div v-for="k in kpis" :key="k.label" class="bo-card bo-kpi">
        <div class="bo-kpi-head">
          <div class="bo-kpi-label">{{ k.label }}</div>
          <InfoTip :text="k.help" :label="`About ${k.label}`" align="right" />
        </div>
        <div class="bo-kpi-value">{{ k.value }}</div>
        <div class="bo-hint">{{ k.sub }}</div>
      </div>
    </section>

    <div class="bo-grid-2">
      <!-- Compose notification -->
      <section class="bo-card bo-pad bo-stack" aria-labelledby="cm-n-h">
        <div>
          <h2 id="cm-n-h" class="bo-h2">Compose notification</h2>
          <div class="bo-hint">Push, to every workspace, one plan or a single workspace.</div>
        </div>
        <div class="cm-row">
          <div>
            <div class="bo-flabel bo-thtip"><label for="cm-ch">Channel</label><InfoTip text="Push is the only channel. It also shows in the app’s notification list." label="About the channel" /></div>
            <select id="cm-ch" class="bo-in" disabled><option>Push</option></select>
          </div>
          <div>
            <div class="bo-flabel bo-thtip"><label for="cm-sc">Send to</label><InfoTip :text="SCOPES.map(s => `${s[1]}: ${s[2]}`).join('\n')" label="Who gets it" /></div>
            <select id="cm-sc" v-model="n.scope" class="bo-in"><option v-for="s in SCOPES" :key="s[0]" :value="s[0]">{{ s[1] }}</option></select>
          </div>
        </div>
        <div v-if="n.scope !== 'all'">
          <template v-if="n.scope === 'plan'">
            <label class="bo-flabel" for="cm-pl">Plan *</label>
            <select id="cm-pl" v-model="n.plan" class="bo-in" :class="{ err: triedN && errN.target }">
              <option value="" disabled>Choose a plan</option>
              <option v-for="p in PLANS" :key="p.id" :value="p.id" :disabled="!byPlan(p.id)">{{ p.id }} ({{ byPlan(p.id) }})</option>
            </select>
          </template>
          <template v-else>
            <label class="bo-flabel" for="cm-ws">Workspace *</label>
            <input id="cm-ws" v-model="n.ws" class="bo-in" :class="{ err: triedN && errN.target }" list="cm-ws-list" placeholder="Type to search workspaces" autocomplete="off" />
            <datalist id="cm-ws-list"><option v-for="w in wsNames" :key="w.id" :value="w.name">{{ w.plan }} · {{ w.owner }}</option></datalist>
          </template>
          <div v-if="triedN && errN.target" class="bo-err">{{ errN.target }}</div>
        </div>
        <div>
          <label class="bo-flabel" for="cm-sub">Subject *</label>
          <input id="cm-sub" v-model="n.subject" class="bo-in" :class="{ err: triedN && errN.subject }" :maxlength="SUBJECT_MAX" placeholder="Short title, like “Scheduled maintenance on Sunday”" />
          <div class="bo-between"><span v-if="triedN && errN.subject" class="bo-err">{{ errN.subject }}</span><span v-else></span><span class="bo-hint">{{ n.subject.length }}/{{ SUBJECT_MAX }}</span></div>
        </div>
        <div>
          <label class="bo-flabel" for="cm-body">Message *</label>
          <textarea id="cm-body" v-model="n.body" class="bo-in" :class="{ err: triedN && errN.body }" :maxlength="BODY_MAX" rows="4" placeholder="What should people know or do?"></textarea>
          <div class="bo-between"><span v-if="triedN && errN.body" class="bo-err">{{ errN.body }}</span><span v-else></span><span class="bo-hint">{{ n.body.length }}/{{ BODY_MAX }}</span></div>
        </div>
        <div class="bo-between" style="align-items: center">
          <span class="bo-hint">Reaches {{ reach }} workspace{{ reach === 1 ? '' : 's' }}</span>
          <button class="bo-btn pri" @click="reviewSend">Send notification</button>
        </div>
      </section>

      <!-- Maintenance banner -->
      <section class="bo-card bo-pad bo-stack" aria-labelledby="cm-b-h">
        <div>
          <h2 id="cm-b-h" class="bo-h2">Maintenance banner</h2>
          <div class="bo-hint">Shows at the top of the app for everyone between the start and end time.</div>
        </div>
        <div v-if="bannerNow" class="cm-live" :class="toneOf(bannerNow.tone)">
          <span class="bo-pill" :class="bState(bannerNow).tone">{{ bState(bannerNow).label }}</span>
          <span>{{ bannerNow.message }}</span>
          <span class="bo-hint">{{ fmtDateTime(bannerNow.start) }} to {{ fmtDateTime(bannerNow.end) }}</span>
          <button class="bo-btn sm" style="margin-left: auto" @click="askStop(bannerNow)">{{ comms.bannerState(bannerNow) === 'Showing' ? 'End now' : 'Cancel banner' }}</button>
        </div>
        <div>
          <label class="bo-flabel" for="cm-bm">Message *</label>
          <textarea id="cm-bm" v-model="b.message" class="bo-in" :class="{ err: triedB && errB.message }" rows="2" maxlength="160" placeholder="Scheduled maintenance tonight 11 PM–12 AM ET"></textarea>
          <div v-if="triedB && errB.message" class="bo-err">{{ errB.message }}</div>
        </div>
        <div class="cm-row">
          <div>
            <label class="bo-flabel" for="cm-bs">Starts *</label>
            <input id="cm-bs" v-model="b.start" type="datetime-local" class="bo-in" :class="{ err: triedB && errB.start }" />
            <div v-if="triedB && errB.start" class="bo-err">{{ errB.start }}</div>
          </div>
          <div>
            <label class="bo-flabel" for="cm-be">Ends *</label>
            <input id="cm-be" v-model="b.end" type="datetime-local" class="bo-in" :class="{ err: triedB && errB.end }" :min="b.start || undefined" />
            <div v-if="triedB && errB.end" class="bo-err">{{ errB.end }}</div>
          </div>
        </div>
        <div>
          <div class="bo-flabel bo-thtip"><label for="cm-bt">Tone *</label><InfoTip :text="TONES.map(t => `${t.id}: ${t.help}`).join('\n')" label="About tones" /></div>
          <select id="cm-bt" v-model="b.tone" class="bo-in" :class="{ err: triedB && errB.tone }">
            <option value="" disabled>Choose a tone</option>
            <option v-for="t in TONES" :key="t.id" :value="t.id">{{ t.id }}</option>
          </select>
          <div v-if="triedB && errB.tone" class="bo-err">{{ errB.tone }}</div>
        </div>
        <div class="bo-between" style="align-items: center">
          <span class="bo-hint">Times are in your timezone.</span>
          <button class="bo-btn pri" @click="reviewBanner">Publish banner</button>
        </div>
      </section>
    </div>

    <div class="bo-grid-2">
      <!-- Recent notifications -->
      <section class="bo-card" aria-labelledby="cm-rn-h">
        <div class="bo-pad" style="padding-bottom: 6px">
          <h2 id="cm-rn-h" class="bo-h2">Recent notifications</h2>
          <div class="bo-hint">{{ comms.notifications.length }} sent, newest first</div>
        </div>
        <div class="bo-pad bo-tl" style="padding-top: 0">
          <div v-for="x in nRows" :key="x.id" class="bo-tl-item">
            <span class="bo-tl-dot info"></span>
            <span style="min-width: 0">
              <strong style="display: block">{{ x.subject }}</strong>
              <span style="display: block">{{ x.body }}</span>
              <span class="bo-hint" style="display: block">
                <template v-if="x.wsId">{{ scopeLabel(x.scope) }} · <button class="bo-link" @click="openWs(x.wsId)">{{ x.target }}</button></template>
                <template v-else>{{ scopeText(x) }}</template>
                · Sent by {{ x.by }}
              </span>
            </span>
            <span class="bo-hint nowrap">{{ fmtDateTime(x.at) }}</span>
          </div>
        </div>
        <div v-if="nPages > 1" class="bo-pager">
          <span class="bo-hint">{{ (nPage - 1) * PER + 1 }}–{{ Math.min(nPage * PER, comms.notifications.length) }} of {{ comms.notifications.length }}</span>
          <nav class="pages" aria-label="Notification pages">
            <button class="pg" :disabled="nPage === 1" aria-label="Previous page" @click="nPage--">‹</button>
            <button v-for="p in nPages" :key="p" class="pg" :class="{ on: nPage === p }" :aria-current="nPage === p ? 'page' : undefined" @click="nPage = p">{{ p }}</button>
            <button class="pg" :disabled="nPage === nPages" aria-label="Next page" @click="nPage++">›</button>
          </nav>
        </div>
      </section>

      <!-- Banner history -->
      <section class="bo-card" aria-labelledby="cm-bh-h">
        <div class="bo-pad" style="padding-bottom: 6px">
          <h2 id="cm-bh-h" class="bo-h2">Banner history</h2>
          <div class="bo-hint">{{ comms.banners.length }} banners published</div>
        </div>
        <div class="bo-pad bo-tl" style="padding-top: 0">
          <div v-for="x in bRows" :key="x.id" class="bo-tl-item">
            <span class="bo-tl-dot" :class="toneOf(x.tone)"></span>
            <span style="min-width: 0">
              <strong style="display: block; font-weight: 500">{{ x.message }}</strong>
              <span class="bo-hint" style="display: block">{{ fmtDateTime(x.start) }} to {{ fmtDateTime(x.end) }} · By {{ x.by }}</span>
              <span class="bo-rowflex" style="gap: 6px; margin-top: 4px"><span class="bo-pill" :class="bState(x).tone">{{ bState(x).label }}</span><span class="bo-hint">{{ bState(x).note }}</span></span>
            </span>
            <span class="bo-rowflex" style="gap: 8px; align-items: center">
              <span class="bo-pill" :class="toneOf(x.tone)">{{ x.tone }}</span>
              <button v-if="comms.bannerState(x) === 'Showing'" class="bo-btn sm" @click="askStop(x)">End now</button>
              <button v-else-if="comms.bannerState(x) === 'Scheduled'" class="bo-btn sm" @click="askStop(x)">Cancel</button>
              <button v-else-if="canResume(x)" class="bo-btn sm" @click="resume(x)">Resume</button>
            </span>
          </div>
        </div>
        <div v-if="bPages > 1" class="bo-pager">
          <span class="bo-hint">{{ (bPage - 1) * PER + 1 }}–{{ Math.min(bPage * PER, comms.banners.length) }} of {{ comms.banners.length }}</span>
          <nav class="pages" aria-label="Banner pages">
            <button class="pg" :disabled="bPage === 1" aria-label="Previous page" @click="bPage--">‹</button>
            <button v-for="p in bPages" :key="p" class="pg" :class="{ on: bPage === p }" :aria-current="bPage === p ? 'page' : undefined" @click="bPage = p">{{ p }}</button>
            <button class="pg" :disabled="bPage === bPages" aria-label="Next page" @click="bPage++">›</button>
          </nav>
        </div>
      </section>
    </div>

    <BoDialog v-if="dlg === 'send'" title="Send this notification?" description="Push notifications can’t be recalled after they are sent." @close="dlg = null">
      <div class="bo-stack">
        <div class="bo-kv" style="border: 0; padding: 0"><span>Send to</span><span>{{ audience }}</span></div>
        <div class="bo-kv"><span>Reaches</span><span>{{ reach }} workspace{{ reach === 1 ? '' : 's' }}</span></div>
        <div class="bo-kv"><span>Channel</span><span>Push</span></div>
        <div class="cm-preview">
          <strong>{{ n.subject }}</strong>
          <span>{{ n.body }}</span>
        </div>
      </div>
      <template #footer>
        <button class="bo-btn" @click="dlg = null">Keep editing</button>
        <button class="bo-btn pri" @click="confirmSend">Send to {{ reach }} workspace{{ reach === 1 ? '' : 's' }}</button>
      </template>
    </BoDialog>

    <BoDialog v-if="dlg === 'banner'" title="Publish this banner?" :description="`Everyone sees it at the top of the app from ${fmtDateTime(b.start)} to ${fmtDateTime(b.end)}.`" @close="dlg = null">
      <div class="cm-live" :class="toneOf(b.tone)"><span>{{ b.message }}</span></div>
      <template #footer>
        <button class="bo-btn" @click="dlg = null">Keep editing</button>
        <button class="bo-btn pri" @click="confirmBanner">Publish banner</button>
      </template>
    </BoDialog>

    <BoDialog v-if="dlg === 'stop' && stopping" :title="comms.bannerState(stopping) === 'Showing' ? 'End this banner now?' : 'Cancel this banner?'" :description="comms.bannerState(stopping) === 'Showing' ? `It disappears from the app for everyone right away. You can resume it until ${fmtDateTime(stopping.end)}.` : `It won’t show on ${fmtDateTime(stopping.start)}. You can resume it from Banner history.`" @close="dlg = null">
      <div class="cm-live" :class="toneOf(stopping.tone)"><span>{{ stopping.message }}</span></div>
      <template #footer>
        <button class="bo-btn" @click="dlg = null">{{ comms.bannerState(stopping) === 'Showing' ? 'Keep showing' : 'Keep scheduled' }}</button>
        <button class="bo-btn pri" @click="confirmStop">{{ comms.bannerState(stopping) === 'Showing' ? 'End banner' : 'Cancel banner' }}</button>
      </template>
    </BoDialog>

    <div class="bo-toastwrap" aria-live="polite">
      <div v-if="toast" class="bo-toast"><strong>{{ toast.title }}</strong><span>{{ toast.msg }}</span><button v-if="toast.undo" class="bo-link" style="margin-left: 4px" @click="runUndo">Undo</button><button class="bo-iconbtn sm" aria-label="Dismiss" @click="toast = null">×</button></div>
    </div>
  </div>
</template>

<style scoped>
.cm-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(180px, 100%), 1fr)); gap: 12px; }
.cm-live { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; border-radius: 10px; padding: 10px 12px; border: 1px solid var(--bo-line); font-size: 14px; }
.cm-live.info { background: var(--bo-primary-soft); border-color: transparent; }
.cm-live.warn { background: var(--bo-warn-soft); border-color: transparent; }
.cm-preview { display: flex; flex-direction: column; gap: 4px; border: 1px solid var(--bo-line); border-radius: 10px; padding: 12px; font-size: 14px; overflow-wrap: anywhere; }
</style>
