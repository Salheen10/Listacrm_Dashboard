import { defineStore } from 'pinia'
import { valueShort, seedEnterprise, stageById, operatorById, ACTOR, NOW, TODAY, OPEN_STAGES, quoteTotals, linesTotals, APPROVAL_DISCOUNT, seatsOf, productById, priceLabel, billingLabel, INTERVALS, MAX_DISCOUNT, FILE_RULES, QUOTE_FILE_RULES, quoteSummary, isEmail, dueState, addDays, priorityOf } from '../data/enterprise'

// Every mutation writes an activity (what happened, shown to operators) and an audit entry
// (who changed what, from → to). Rules:
// - a lead needs an operator before its stage changes or a quotation is sent;
// - "Quotation sent" needs a sent quotation; "Won" accepts one; "Lost" needs a reason and declines open quotations.
let clock = 0
const QUOTE_LABEL = { draft: 'Draft', sent: 'Sent' }
const now = () => { clock += 1; const d = new Date(Date.parse(NOW + ':00Z') + clock * 60000); return d.toISOString().slice(0, 16) }
const uid = p => p + Math.random().toString(36).slice(2, 9)
// Uploaded File objects stay out of reactive state; metadata lives in the store.
export const blobs = new Map()

export const useEnterpriseStore = defineStore('enterprise', {
  state: () => ({ ...seedEnterprise(), quoteSeq: 120 }),
  getters: {
    lead: s => id => s.leads.find(l => l.id === id),
    activitiesOf: s => id => s.activities.filter(a => a.leadId === id).sort((a, b) => (a.at < b.at ? 1 : -1)),
    auditOf: s => id => s.audit.filter(a => a.leadId === id).sort((a, b) => (a.at < b.at ? 1 : -1)),
    lastActivity: s => id => s.activities.filter(a => a.leadId === id && !['created', 'assign', 'stage'].includes(a.type)).sort((a, b) => (a.at < b.at ? 1 : -1))[0] || null,
    todosOf: s => id => s.todos.filter(t => t.leadId === id).sort((a, b) => (a.due + (a.time || '99') < b.due + (b.time || '99') ? -1 : 1)),
    nextTodo: s => id => s.todos.filter(t => t.leadId === id).sort((a, b) => (a.due + (a.time || '99') < b.due + (b.time || '99') ? -1 : 1))[0] || null,
    // Activity state of a lead for the column bar: overdue | today | planned | none
    activityState: s => id => { const t = s.todos.filter(x => x.leadId === id).sort((a, b) => (a.due + (a.time || '99') < b.due + (b.time || '99') ? -1 : 1))[0]; return t ? dueState(t.due, t.time) : 'none' },
    // A customer is a brokerage; it can have several opportunities (leads)
    opportunitiesOf: s => brokerage => s.leads.filter(l => l.brokerage === brokerage).sort((a, b) => (a.submitted < b.submitted ? 1 : -1)),
    quotesOf: s => id => s.quotes.filter(q => q.leadId === id).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
    quote: s => id => s.quotes.find(q => q.id === id),
    // The quotation a deal closes on: the latest one created, uploaded or updated (built in Lista or uploaded) that is still open.
    latestQuote: s => id => s.quotes.filter(q => q.leadId === id && (q.status === 'draft' || q.status === 'sent')).sort((a, b) => ((a.updatedAt || a.createdAt) + a.id < (b.updatedAt || b.createdAt) + b.id ? 1 : -1))[0] || null,
    filesOf: s => id => s.files.filter(f => f.leadId === id).sort((a, b) => (a.at < b.at ? 1 : -1)),
    // Opportunity value (totals per billing period, in cents): latest live quotation, else its products at list price
    valueOf: s => id => {
      const q = s.quotes.filter(x => x.leadId === id && x.status !== 'declined' && x.status !== 'expired').sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0]
      const l = s.leads.find(x => x.id === id)
      return q ? quoteTotals(q) : linesTotals(l.products, 0)
    },
  },
  actions: {
    note(leadId, action, detail = '', from = null, to = null, at = now()) { this.audit.push({ id: uid('u'), leadId, action, by: ACTOR, at, from, to, detail }); return at },
    act(leadId, type, text, extra = {}, at = now()) { this.activities.push({ id: uid('a'), leadId, type, text, by: ACTOR, at, ...extra }); return at },

    assign(id, operatorId) {
      const l = this.lead(id); if (!l || l.operator === operatorId) return
      const from = l.operator ? operatorById(l.operator).name : 'Unassigned', to = operatorById(operatorId).name
      l.operator = operatorId
      const at = this.note(id, 'Owner assigned', '', from, to)
      this.act(id, 'assign', `Assigned to ${to}`, {}, at)
      this.todos.filter(t => t.leadId === id && !t.assignee).forEach(t => (t.assignee = operatorId))
    },
    // Returns { ok } or { ok:false, error, code } where code tells the view which dialog to open.
    moveStage(id, stage, { reason = null, note = '', quoteId = null } = {}) {
      const l = this.lead(id)
      if (!l || l.stage === stage) return { ok: false, error: 'Pick a different stage.' }
      if (!l.operator) return { ok: false, code: 'operator', error: 'Assign an owner before changing the stage.' }
      // Any stage can be reached from any stage; a dialog asks only for what that stage needs.
      const live = this.quotesOf(id).filter(q => q.status === 'sent'), latest = this.latestQuote(id)
      if (stage === 'quote' && !live.length) return latest ? { ok: false, code: 'sent', quoteId: latest.id, error: `Mark ${latest.id} as sent first.` } : { ok: false, code: 'quote', error: 'Create or upload a quotation first, then mark it as sent.' }
      if (stage === 'won' && !latest) return { ok: false, code: 'quote', error: 'An opportunity is won when the broker accepts a quotation. Create or upload one first.' }
      if (stage === 'won' && !quoteId) return { ok: false, code: 'won', error: 'Confirm the accepted quotation.' }
      // The deal closes on the latest quotation: older versions are declined.
      if (stage === 'won' && quoteId !== latest.id) return { ok: false, code: 'won', error: `The deal closes on the latest quotation (${latest.id}).` }
      if (stage === 'lost' && !reason) return { ok: false, code: 'lost', error: 'Choose why the opportunity was lost.' }
      const from = stageById(l.stage).label, to = stageById(stage).label
      let detail = [stage === 'lost' ? `Reason: ${reason}` : '', note].filter(Boolean).join(' · ')
      const at = now()
      if (stage === 'won' && quoteId) {
        const q = this.quote(quoteId), snapSent = q.status === 'sent'
        // A draft accepted directly (jumping straight to Won) is recorded as sent at the same time.
        if (q.status === 'draft') { q.sentAt = at; q.sentNote = 'Recorded when the deal was won' }
        q.status = 'accepted'; q.acceptedAt = at; l.expectedClose = at.slice(0, 10)
        // A built quotation's lines become the opportunity's products; an uploaded file keeps the opportunity's products and seats.
        if (q.source === 'upload') { q.seats = l.seats } else { l.products = q.lines.map(x => ({ id: x.id, qty: x.qty, interval: x.interval })); l.seats = q.seats }
        detail = [`${q.id} accepted`, q.sentNote === 'Recorded when the deal was won' && !snapSent ? 'recorded as sent' : '', q.source === 'upload' ? 'uploaded file' : '', note].filter(Boolean).join(' · '); this.quotesOf(id).filter(x => x.status === 'sent' || x.status === 'draft').forEach(x => { this.note(id, 'Quotation declined', `${x.id} · another quotation was accepted`, QUOTE_LABEL[x.status], 'Declined', at); x.status = 'declined' }) }
      if (stage === 'lost') this.quotesOf(id).filter(q => q.status === 'sent' || q.status === 'draft').forEach(q => { this.note(id, 'Quotation declined', q.id, QUOTE_LABEL[q.status], 'Declined', at); q.status = 'declined' })
      l.stage = stage; l.lostReason = stage === 'lost' ? reason : null; l.stageSince = at
      if (stage === 'lost') l.expectedClose = null
      if (!OPEN_STAGES.includes(stage)) this.todos = this.todos.filter(t => t.leadId !== id)
      this.note(id, 'Stage changed', detail, from, to, at)
      this.act(id, 'stage', `Moved ${from} → ${to}${detail ? ' · ' + detail : ''}`, {}, at)
      return { ok: true }
    },
    // Validates when it happened (date + time) and the optional follow-up (date + optional time).
    checkDates(id, { date, time, followUp, followTime, followUpSummary }) {
      const e = {}, l = this.lead(id), cur = NOW
      if (!date) e.date = 'Choose the activity date.'
      else if (date > TODAY) e.date = 'The date cannot be in the future.'
      else if (date < l.submitted.slice(0, 10)) e.date = 'Before the request was submitted.'
      if (time !== undefined) {
        if (!time) e.time = 'Choose the activity time.'
        else if (date && !e.date && `${date}T${time}` > cur) e.time = 'The time cannot be in the future.'
      }
      if (followTime && !followUp) e.followUp = 'Choose the follow-up date for this time.'
      if (followUp) {
        const when = `${followUp}T${followTime || '23:59'}`
        if (followUp < TODAY || when < cur) e.followUp = 'The follow-up cannot be in the past.'
        else if (date && `${followUp}T${followTime || '23:59'}` <= `${date}T${time || '00:00'}`) e.followUp = 'Must be after the activity.'
        else if (followUp > addDays(TODAY, 365)) e.followUp = 'Choose a date within the next 12 months.'
        else if (!l.operator) e.followUp = 'Assign an owner before scheduling a follow-up.'
        else if (!OPEN_STAGES.includes(l.stage)) e.followUp = 'The opportunity is closed; no follow-up needed.'
        if (followUpSummary !== undefined && !String(followUpSummary).trim()) e.followUpSummary = 'Say what the follow-up is for.'
      }
      return e
    },
    stamp(date, time) { return `${date}T${time || (date === TODAY ? NOW.slice(11, 16) : '17:00')}` },
    addFollowUp(id, type, summary, due, from, time = '') {
      const l = this.lead(id)
      const at = now()
      this.todos.push({ id: uid('t'), leadId: id, type, summary, due, time: time || '', assignee: l.operator, createdAt: at, by: ACTOR, from })
      this.note(id, 'Follow-up scheduled', `${type} · ${summary} · due ${due}${time ? ' ' + time : ''}`, null, null, at)
    },
    // Notes are optional; the history shows "<Type> logged" when empty.
    // Undo support for stage moves: snapshot before, restore after (writes its own audit + activity).
    snapshot(id) {
      const l = this.lead(id)
      return { lead: { stage: l.stage, lostReason: l.lostReason, stageSince: l.stageSince, products: l.products.map(x => ({ ...x })), seats: l.seats, expectedClose: l.expectedClose }, quotes: this.quotes.filter(q => q.leadId === id).map(q => ({ id: q.id, status: q.status, acceptedAt: q.acceptedAt, seats: q.seats, sentAt: q.sentAt, sentNote: q.sentNote })), todos: this.todos.filter(t => t.leadId === id).map(t => ({ ...t })) }
    },
    undoStage(id, snap) {
      const l = this.lead(id); const from = stageById(l.stage).label, to = stageById(snap.lead.stage).label
      Object.assign(l, snap.lead)
      snap.quotes.forEach(s => { const q = this.quote(s.id); if (q) { q.status = s.status; q.acceptedAt = s.acceptedAt; q.seats = s.seats; q.sentAt = s.sentAt; q.sentNote = s.sentNote } })
      this.todos = [...this.todos.filter(t => t.leadId !== id), ...snap.todos]
      const at = this.note(id, 'Stage change undone', '', from, to)
      this.act(id, 'stage', `Move undone: back to ${to}`, {}, at)
    },
    logActivity(id, type, text, { date = TODAY, time = NOW.slice(11, 16), followUp = '', followTime = '', followUpSummary } = {}) {
      const t = (text || '').trim()
      const errors = this.checkDates(id, { date, time, followUp, followTime, followUpSummary })
      if (Object.keys(errors).length) return { ok: false, errors }
      const label = type[0].toUpperCase() + type.slice(1)
      const at = this.stamp(date, time)
      this.act(id, type, t || `${label} logged`, { date, time, notes: t, followUp: followUp || null, followTime: followTime || null, loggedAt: now() }, at)
      this.note(id, 'Activity logged', `${label} on ${date} ${time}${t ? ': ' + (t.length > 60 ? t.slice(0, 60) + '…' : t) : ''}${followUp ? ` · follow-up ${followUp}${followTime ? ' ' + followTime : ''}` : ''}`)
      if (followUp) this.addFollowUp(id, type === 'note' ? 'todo' : type, (followUpSummary || '').trim() || `Follow up: ${t ? (t.length > 70 ? t.slice(0, 70) + '…' : t) : label}`, followUp, t, followTime)
      return { ok: true }
    },
    setPriority(id, p) {
      const l = this.lead(id); if (!l || l.priority === p) return
      const lbl = v => (priorityOf(v) || { label: 'None' }).label
      this.note(id, 'Priority changed', '', lbl(l.priority), lbl(p)); l.priority = p
    },
    /* ---------- Products (opportunity lines) ---------- */
    // One plan line at most; add-ons as many as needed; whole quantities 1–5,000.
    checkLines(lines) {
      const e = {}
      const valid = (lines || []).filter(l => l.id)
      if (!valid.length) e.lines = 'Add at least one product.'
      if (valid.filter(l => productById(l.id).kind === 'plan').length > 1) e.lines = 'An opportunity has one plan. Use add-ons for the rest.'
      const ids = valid.map(l => l.id); if (new Set(ids).size !== ids.length) e.lines = 'Each product once; change its quantity instead.'
      ;(lines || []).forEach((l, i) => { if (!l.id) e['line' + i] = 'Choose a product.'; else if (!INTERVALS[l.interval]) e['line' + i] = 'Choose monthly or annual billing.'; else if (!Number.isInteger(l.qty) || l.qty < 1) e['line' + i] = 'Quantity must be 1 or more.'; else if (l.qty > 5000) e['line' + i] = 'Over 5,000 needs a custom contract.' })
      return e
    },
    setProducts(id, lines) {
      const errors = this.checkLines(lines); if (Object.keys(errors).length) return { ok: false, errors }
      const l = this.lead(id), before = valueShort(linesTotals(l.products))
      l.products = lines.map(x => ({ id: x.id, qty: x.qty, interval: x.interval })); l.seats = seatsOf(l.products)
      const after = valueShort(linesTotals(l.products))
      this.note(id, 'Products changed', l.products.map(x => `${x.id} × ${x.qty} (${x.interval})`).join(', '), before, after)
      return { ok: true }
    },
    // Manual opportunity (sales call, referral, event…). Same fields as the Enterprise plan form + products.
    validateLead(d) {
      const e = {}, w = {}
      if (!d.first.trim()) e.first = 'Enter the first name.'
      if (!d.last.trim()) e.last = 'Enter the last name.'
      if (!d.email.trim()) e.email = 'Enter the email address.'; else if (!isEmail(d.email)) e.email = 'Check the email address format.'
      if (!d.country) e.country = 'Choose the country.'
      if (!d.brokerage.trim()) e.brokerage = 'Enter the brokerage name.'
      if (!d.brokerEmail.trim()) e.brokerEmail = 'Enter the broker contact email.'; else if (!isEmail(d.brokerEmail)) e.brokerEmail = 'Check the email address format.'
      if (!d.phoneCountry && !d.country) e.phone = 'Choose the country code.'; else if (!d.phone.trim()) e.phone = 'Enter the phone number.'; else if (!/^[\d\s()+-]{6,20}$/.test(d.phone.trim())) e.phone = 'Use digits, spaces, brackets or dashes.'
      if (!Number.isInteger(d.offices) || d.offices < 1) e.offices = 'Enter 1 or more offices.'
      if (!Number.isInteger(d.agents) || d.agents < 1) e.agents = 'Enter 1 or more agents.'
      if (!d.source) e.source = 'Choose where the opportunity came from.'
      Object.assign(e, this.checkClose(d.expectedClose))
      Object.assign(e, this.checkLines(d.products))
      const em = d.email.trim().toLowerCase(), bn = d.brokerage.trim().toLowerCase()
      const dup = this.leads.find(l => l.email.toLowerCase() === em || l.brokerEmail.toLowerCase() === d.brokerEmail.trim().toLowerCase() || l.brokerage.toLowerCase() === bn)
      if (dup) w.duplicate = dup.id
      if (seatsOf(d.products) && Number.isInteger(d.agents) && seatsOf(d.products) < d.agents) w.seats = `Products cover ${seatsOf(d.products)} seats for ${d.agents} agents.`
      return { errors: e, warnings: w }
    },
    // Expected close: required, today or later, within 2 years.
    checkClose(date) {
      if (!date) return { expectedClose: 'Choose when you expect the deal to close.' }
      if (date < TODAY) return { expectedClose: 'The expected close date cannot be in the past.' }
      if (date > addDays(TODAY, 730)) return { expectedClose: 'Choose a date within the next 2 years.' }
      return {}
    },
    setExpectedClose(id, date) {
      const e = this.checkClose(date); if (e.expectedClose) return { ok: false, error: e.expectedClose }
      const l = this.lead(id), from = l.expectedClose
      if (from === date) return { ok: true }
      l.expectedClose = date
      this.note(id, 'Expected close changed', '', from || '—', date)
      return { ok: true }
    },
    createLead(d) {
      const { errors } = this.validateLead(d); if (Object.keys(errors).length) return { ok: false, errors }
      const id = 'ENT-' + (1040 + this.leads.length + 100), at = now()
      const lead = { id, first: d.first.trim(), last: d.last.trim(), email: d.email.trim(), country: d.country, brokerage: d.brokerage.trim(), brokerEmail: d.brokerEmail.trim(), phone: d.phone.trim(), phoneCountry: d.phoneCountry || d.country, offices: d.offices, agents: d.agents, source: d.source, stage: 'new', operator: d.operator || null, submitted: at, lostReason: null, priority: d.priority || 0, products: d.products.map(x => ({ id: x.id, qty: x.qty, interval: x.interval })), seats: seatsOf(d.products), stageSince: at, manual: true, expectedClose: d.expectedClose }
      this.leads.push(lead)
      this.note(id, 'Opportunity created', `Manual · source: ${d.source} · ${lead.products.map(x => `${x.id} × ${x.qty} (${x.interval})`).join(', ')}`, null, null, at)
      this.act(id, 'created', `${lead.brokerage} added manually (${d.source}) · ${lead.agents} agents, ${lead.offices} offices`, {}, at)
      if (d.operator) { this.note(id, 'Owner assigned', '', 'Unassigned', operatorById(d.operator).name, at); this.act(id, 'assign', `Assigned to ${operatorById(d.operator).name}`, {}, at) }
      if (d.notes && d.notes.trim()) this.act(id, 'note', d.notes.trim(), {}, at)
      return { ok: true, id }
    },

    /* ---------- Scheduled activities ---------- */
    schedule(id, { type, summary, due, time = '', assignee }) {
      const e = {}
      if (!summary.trim()) e.summary = 'Write what needs to happen.'
      if (!due) e.due = 'Choose a due date.'
      else if (due < TODAY || (time && `${due}T${time}` < NOW)) e.due = 'The due date cannot be in the past.'
      else if (due > addDays(TODAY, 365)) e.due = 'Choose a date within the next 12 months.'
      if (!assignee) e.assignee = 'Choose who will do it.'
      if (Object.keys(e).length) return { ok: false, errors: e }
      const at = now()
      this.todos.push({ id: uid('t'), leadId: id, type, summary: summary.trim(), due, time, assignee, createdAt: at, by: ACTOR })
      this.note(id, 'Activity scheduled', `${type} · ${summary.trim()} · due ${due} · ${operatorById(assignee).name}`, null, null, at)
      return { ok: true }
    },
    completeTodo(todoId, feedback = '', { date = TODAY, time = NOW.slice(11, 16), followUp = '', followTime = '', followUpSummary } = {}) {
      const t = this.todos.find(x => x.id === todoId); if (!t) return { ok: false, errors: {} }
      const errors = this.checkDates(t.leadId, { date, time, followUp, followTime, followUpSummary })
      if (Object.keys(errors).length) return { ok: false, errors }
      this.todos = this.todos.filter(x => x.id !== todoId)
      const type = t.type === 'todo' ? 'note' : t.type
      const at = this.stamp(date, time)
      this.act(t.leadId, type, `${t.summary}${feedback.trim() ? ' — ' + feedback.trim() : ''}`, { done: true, date, time, notes: feedback.trim(), due: t.due, followUp: followUp || null, followTime: followTime || null, loggedAt: now() }, at)
      this.note(t.leadId, 'Activity done', `${t.summary} · done ${date} ${time}${t.due < date ? ` (due ${t.due})` : ''}${followUp ? ` · follow-up ${followUp}${followTime ? ' ' + followTime : ''}` : ''}`)
      if (followUp) this.addFollowUp(t.leadId, t.type, (followUpSummary || '').trim() || `Follow up: ${t.summary}`, followUp, t.summary, followTime)
      return { ok: true }
    },
    cancelTodo(todoId) {
      const t = this.todos.find(x => x.id === todoId); if (!t) return
      this.todos = this.todos.filter(x => x.id !== todoId)
      this.note(t.leadId, 'Activity cancelled', t.summary)
    },

    /* ---------- Quotations ---------- */
    validateQuote(q) {
      const e = {}, w = {}
      const l = this.lead(q.leadId)
      const upload = q.source === 'upload'
      if (!upload) {
        Object.assign(e, this.checkLines(q.lines))
        const seats = seatsOf(q.lines)
        if (!e.lines && seats < l.agents) w.seats = `Products cover ${seats} seats for the ${l.agents} agents in the request.`
      }
      // One discount rule for a line or for an uploaded total: % or $, at most MAX_DISCOUNT %, above APPROVAL_DISCOUNT % needs a reason.
      const discError = (ln, gross) => {
        if (ln.disc === '' || ln.disc == null || Number(ln.disc) === 0 || !gross) return ''
        const v = Number(ln.disc), pct = ln.discType === 'amount' ? v * 100 / gross * 100 : v
        if (!Number.isFinite(v) || v < 0) return 'Enter 0 or more.'
        if (ln.discType === 'amount' && v * 100 > gross) return 'More than the total.'
        if (pct > MAX_DISCOUNT + 1e-9) return `At most ${MAX_DISCOUNT}%.`
        return pct > APPROVAL_DISCOUNT + 1e-9 ? 'reason' : ''
      }
      // Discount per line: percent or amount, at most MAX_DISCOUNT % of the line; above APPROVAL_DISCOUNT % needs a reason in the note.
      let needsReason = false
      if (upload) {
        const v = q.value || {}, amount = Number(v.amount)
        if (v.amount === '' || v.amount == null || !Number.isFinite(amount) || amount <= 0) e.amount = 'Enter the total value in the file.'
        else if (amount > 10000000) e.amount = 'Check the amount: over $10,000,000.'
        if (!INTERVALS[v.interval]) e.interval = 'Choose monthly or annual.'
        const r = e.amount ? '' : discError(v, Math.round(amount * 100))
        if (r === 'reason') needsReason = true; else if (r) e.disc = r
      } else (q.lines || []).forEach((ln, i) => {
        const p = productById(ln.id); if (e['line' + i] || !p) return
        const r = discError(ln, ln.qty * p.price * 100 * (INTERVALS[ln.interval] || INTERVALS.monthly).k)
        if (r === 'reason') needsReason = true; else if (r) e['disc' + i] = r
      })
      if (needsReason) w.discount = `A discount above ${APPROVAL_DISCOUNT}% needs approval from the sales lead. Add the reason in the note.`
      if (q.source === 'upload') {
        if (!q.doc) e.doc = 'Upload the quotation file.'
        else { const ext = (q.doc.name.split('.').pop() || '').toLowerCase(); if (!QUOTE_FILE_RULES.exts.includes(ext)) e.doc = 'Use a PDF, Word or Excel file.'; else if (q.doc.size > QUOTE_FILE_RULES.maxMb * 1048576) e.doc = `Larger than ${QUOTE_FILE_RULES.maxMb} MB.`; else if (!q.doc.size) e.doc = 'The file is empty.' }
      }
      if (!q.validUntil) e.validUntil = 'Choose until when the price is valid.'
      else if (q.validUntil <= TODAY) e.validUntil = 'Must be after today.'
      else if (q.validUntil > addDays(TODAY, 90)) e.validUntil = 'Quotations are valid for 90 days at most.'
      if (needsReason && !q.note.trim()) e.note = `Explain the discount above ${APPROVAL_DISCOUNT}%.`
      return { errors: e, warnings: w }
    },
    saveQuote(draft) {
      const { errors } = this.validateQuote(draft)
      if (Object.keys(errors).length) return { ok: false, errors }
      let q = draft.id && this.quote(draft.id)
      const at = now()
      const file = draft.source === 'upload' && draft.doc ? draft.doc.file : null
      const up = draft.source === 'upload'
      draft = { ...draft, source: up ? 'upload' : 'built', doc: up && draft.doc ? { name: draft.doc.name, size: draft.doc.size } : null, value: up ? { amount: Number(draft.value.amount), interval: draft.value.interval, disc: Number(draft.value.disc) || 0, discType: draft.value.discType || 'pct' } : null, lines: up ? [] : draft.lines }
      if (q) { Object.assign(q, { ...draft, lines: draft.lines.map(x => ({ ...x })), seats: up ? null : seatsOf(draft.lines), updatedAt: at }); this.note(q.leadId, 'Quotation updated', `${q.id} · ${quoteSummary(q)}`, null, null, at) }
      else {
        q = { ...draft, lines: draft.lines.map(x => ({ ...x })), seats: up ? null : seatsOf(draft.lines), id: `Q-2026-${String(this.quoteSeq++).padStart(4, '0')}`, status: 'draft', createdAt: at, by: ACTOR }
        this.quotes.push(q)
        this.note(q.leadId, 'Quotation created', `${q.id} · ${quoteSummary(q)}`, null, null, at)
        this.act(q.leadId, 'quote', `Quotation ${q.id} drafted · ${quoteSummary(q)}`, { quoteId: q.id }, at)
      }
      if (file) blobs.set('quote:' + q.id, file)
      else if (q.source !== 'upload') blobs.delete('quote:' + q.id)
      return { ok: true, id: q.id }
    },
    // No email from the Backoffice: the operator downloads the quotation, sends it to the broker outside Lista,
    // then marks it as sent here. That moves a New / Contacted lead to Quotation sent.
    checkSent(quoteId, { date }) {
      const q = this.quote(quoteId), e = {}
      if (!this.lead(q.leadId).operator) e.operator = 'Assign an owner before marking a quotation as sent.'
      if (!date) e.date = 'Choose when it was sent.'
      else if (date > TODAY) e.date = 'The date cannot be in the future.'
      else if (date < q.createdAt.slice(0, 10)) e.date = 'Before the quotation was created.'
      else if (date > q.validUntil) e.date = `The quotation was no longer valid on that date (valid until ${q.validUntil}).`
      return e
    },
    markSent(quoteId, { date = TODAY, note = '' } = {}) {
      const q = this.quote(quoteId), l = this.lead(q.leadId)
      if (q.status !== 'draft') return { ok: false, errors: { date: 'Only a draft can be marked as sent.' } }
      const errors = this.checkSent(quoteId, { date }); if (Object.keys(errors).length) return { ok: false, errors }
      const at = this.stamp(date)
      Object.assign(q, { status: 'sent', sentAt: at, sentNote: note.trim() })
      const f = { id: uid('f'), leadId: l.id, name: q.source === 'upload' ? q.doc.name : `${q.id}.pdf`, size: q.source === 'upload' ? q.doc.size : 21800 + q.seats * 7, kind: 'quote', quoteId: q.id, by: ACTOR, at }
      this.files.push(f)
      this.note(l.id, 'Quotation sent', `${q.id} · marked as sent${note.trim() ? ' · ' + note.trim() : ''}`, 'Draft', 'Sent', at)
      this.act(l.id, 'quote', `Quotation ${q.id} marked as sent${note.trim() ? ' — ' + note.trim() : ''}`, { quoteId: q.id, files: [f.id] }, at)
      const moved = ['new', 'contacted'].includes(l.stage)
      if (moved) this.moveStage(l.id, 'quote', { note: q.id })
      return { ok: true, moved }
    },

    /* ---------- Files ---------- */
    checkFiles(list, already = 0) {
      const ok = [], errors = []
      for (const f of list) {
        const ext = (f.name.split('.').pop() || '').toLowerCase()
        if (!FILE_RULES.exts.includes(ext)) errors.push(`${f.name}: this file type is not allowed.`)
        else if (f.size > FILE_RULES.maxMb * 1048576) errors.push(`${f.name}: larger than ${FILE_RULES.maxMb} MB.`)
        else if (f.size === 0) errors.push(`${f.name}: the file is empty.`)
        else if (already + ok.length >= FILE_RULES.maxFiles) errors.push(`${f.name}: ${FILE_RULES.maxFiles} files at most.`)
        else ok.push(f)
      }
      return { ok, errors }
    },
    addFiles(leadId, list) {
      const { ok, errors } = this.checkFiles(list)
      const at = now()
      for (const file of ok) { const f = { id: uid('f'), leadId, name: file.name, size: file.size, kind: 'upload', by: ACTOR, at }; blobs.set(f.id, file); this.files.push(f) }
      if (ok.length) this.note(leadId, 'Attachment added', ok.map(f => f.name).join(', '), null, null, at)
      return { added: ok.length, errors }
    },
    removeFile(fileId) {
      const f = this.files.find(x => x.id === fileId); if (!f || f.kind === 'quote') return
      this.files = this.files.filter(x => x.id !== fileId); blobs.delete(fileId)
      this.note(f.leadId, 'Attachment removed', f.name)
    }
  }
})
