import { defineStore } from 'pinia'
import { seedEnterprise, stageById, operatorById, ACTOR, NOW } from '../data/enterprise'

// Every mutation writes an activity (what happened, shown to operators) and an audit entry
// (who changed what, from → to). Stage changes need an assigned operator; Lost needs a reason.
let clock = 0
const now = () => { clock += 1; const d = new Date(Date.parse(NOW + ':00Z') + clock * 60000); return d.toISOString().slice(0, 16) }

export const useEnterpriseStore = defineStore('enterprise', {
  state: () => ({ ...seedEnterprise() }),
  getters: {
    lead: s => id => s.leads.find(l => l.id === id),
    activitiesOf: s => id => s.activities.filter(a => a.leadId === id).sort((a, b) => (a.at < b.at ? 1 : -1)),
    auditOf: s => id => s.audit.filter(a => a.leadId === id).sort((a, b) => (a.at < b.at ? 1 : -1)),
    lastActivity: s => id => s.activities.filter(a => a.leadId === id && !['created', 'assign', 'stage'].includes(a.type)).sort((a, b) => (a.at < b.at ? 1 : -1))[0] || null
  },
  actions: {
    assign(id, operatorId) {
      const l = this.lead(id); if (!l || l.operator === operatorId) return
      const from = l.operator ? operatorById(l.operator).name : 'Unassigned', to = operatorById(operatorId).name, at = now()
      l.operator = operatorId
      this.audit.push({ id: 'u' + Math.random(), leadId: id, action: 'Operator assigned', by: ACTOR, at, from, to, detail: '' })
      this.activities.push({ id: 'a' + Math.random(), leadId: id, type: 'assign', text: `Assigned to ${to}`, by: ACTOR, at })
    },
    moveStage(id, stage, { reason = null, note = '' } = {}) {
      const l = this.lead(id)
      if (!l || l.stage === stage) return { ok: false, error: 'Pick a different stage.' }
      if (!l.operator) return { ok: false, error: 'Assign an operator before changing the stage.' }
      if (stage === 'lost' && !reason) return { ok: false, error: 'Choose why the lead was lost.' }
      const from = stageById(l.stage).label, to = stageById(stage).label, at = now()
      l.stage = stage; l.lostReason = stage === 'lost' ? reason : null
      const detail = [stage === 'lost' ? `Reason: ${reason}` : '', note].filter(Boolean).join(' · ')
      this.audit.push({ id: 'u' + Math.random(), leadId: id, action: 'Stage changed', by: ACTOR, at, from, to, detail })
      this.activities.push({ id: 'a' + Math.random(), leadId: id, type: 'stage', text: `Moved ${from} → ${to}${detail ? ' · ' + detail : ''}`, by: ACTOR, at })
      return { ok: true }
    },
    logActivity(id, type, text) {
      const t = (text || '').trim(); if (!t) return { ok: false, error: 'Write what happened.' }
      const at = now()
      this.activities.push({ id: 'a' + Math.random(), leadId: id, type, text: t, by: ACTOR, at })
      this.audit.push({ id: 'u' + Math.random(), leadId: id, action: 'Activity logged', by: ACTOR, at, from: null, to: null, detail: `${type[0].toUpperCase() + type.slice(1)}: ${t.length > 60 ? t.slice(0, 60) + '…' : t}` })
      return { ok: true }
    }
  }
})
