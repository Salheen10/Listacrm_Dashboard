// IDX Requests store: operators move a request to any status (note required) or reject it (reason required),
// as on the live Backoffice. Every change is added to the request's activity log and can be undone from the toast.
import { defineStore } from 'pinia'
import { IDX_REQUESTS, TODAY } from '../data/idx'

const nowIso = () => TODAY + 'T' + new Date().toTimeString().slice(0, 5)
const ME = 'Ops Admin'

export const useIdxStore = defineStore('idx', {
  state: () => ({ list: IDX_REQUESTS.map(r => ({ ...r, history: [...r.history], microsite: { ...r.microsite } })) }),
  getters: {
    byId: s => id => s.list.find(r => r.id === id),
    ofWorkspace: s => wsId => s.list.filter(r => r.wsId === wsId)
  },
  actions: {
    // Returns an undo function
    change(id, to, note) {
      const r = this.byId(id); if (!r) return () => {}
      const snap = { status: r.status, updated: r.updated }
      r.history.push({ at: nowIso(), by: ME, kind: 'state', from: r.status, to, note })
      r.status = to; r.updated = r.history[r.history.length - 1].at
      return () => this.restore(id, snap)
    },
    reject(id, reason) {
      const r = this.byId(id); if (!r) return () => {}
      const snap = { status: r.status, updated: r.updated }
      r.history.push({ at: nowIso(), by: ME, kind: 'rejected', from: r.status, to: 'Rejected', note: reason })
      r.status = 'Rejected'; r.updated = r.history[r.history.length - 1].at
      return () => this.restore(id, snap)
    },
    // Disable (take down) or restore a live microsite, with a reason. Returns an undo function.
    setSiteDisabled(id, disabled, reason) {
      const r = this.byId(id); if (!r) return () => {}
      const before = r.microsite.disabled || null
      r.microsite.disabled = disabled ? { at: nowIso(), by: ME, reason } : null
      return () => { r.microsite.disabled = before }
    },
    restore(id, snap) {
      const r = this.byId(id); if (!r) return
      // The log keeps the change and records the undo after it
      r.history.push({ at: nowIso(), by: ME, kind: 'undo', from: r.status, to: snap.status, note: 'Undid the last change.' })
      r.status = snap.status; r.updated = r.history[r.history.length - 1].at
    }
  }
})
