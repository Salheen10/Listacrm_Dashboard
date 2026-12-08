// Communications store: push notifications and the maintenance banner, as on the live Backoffice.
// A sent notification can't be recalled, so sending asks for confirmation. A banner can be ended early (or a scheduled one cancelled) and resumed until its planned end.
import { defineStore } from 'pinia'
import { NOTIFICATIONS, BANNERS, TODAY } from '../data/communications'

const ME = 'Ops Admin'
export const nowIso = () => TODAY + 'T' + new Date().toTimeString().slice(0, 5)

export const useCommsStore = defineStore('comms', {
  state: () => ({ notifications: NOTIFICATIONS.map(n => ({ ...n })), banners: BANNERS.map(b => ({ ...b })), seq: 0 }),
  getters: {
    // A banner stopped early keeps its planned end in plannedEnd, so it can be resumed until then
    bannerState: () => (b, now = nowIso()) => (b.cancelled ? 'Cancelled' : now < b.start ? 'Scheduled' : now < b.end ? 'Showing' : 'Ended'),
    // The banner on screen now, or the next one scheduled
    current() {
      const now = nowIso()
      const list = [...this.banners].sort((a, b) => (a.start < b.start ? -1 : 1))
      return list.find(b => !b.cancelled && b.start <= now && now < b.end) || list.find(b => !b.cancelled && b.start > now) || null
    }
  },
  actions: {
    send({ scope, target, wsId, subject, body }) {
      this.notifications.unshift({ id: `N-new-${++this.seq}`, channel: 'Push', scope, target, wsId, subject, body, by: ME, at: nowIso() })
    },
    // Returns an undo function
    publishBanner({ message, start, end, tone }) {
      const id = `B-new-${++this.seq}`
      this.banners.unshift({ id, message, tone, start, end, by: ME, at: nowIso() })
      return () => { this.banners = this.banners.filter(b => b.id !== id) }
    },
    // End a showing banner now, or cancel a scheduled one. Returns an undo function.
    stopBanner(id) {
      const b = this.banners.find(x => x.id === id)
      if (!b) return () => {}
      const now = nowIso(), before = { end: b.end, cancelled: b.cancelled, plannedEnd: b.plannedEnd, stoppedBy: b.stoppedBy, stoppedAt: b.stoppedAt }
      if (b.start > now) b.cancelled = true
      else { b.plannedEnd = b.end; b.end = now }
      b.stoppedBy = ME; b.stoppedAt = now
      return () => Object.assign(b, before)
    },
    // Bring back a banner that was ended early or cancelled, while its planned end is still ahead
    resumeBanner(id) {
      const b = this.banners.find(x => x.id === id)
      if (!b) return
      if (b.plannedEnd) b.end = b.plannedEnd
      b.cancelled = false; b.plannedEnd = b.stoppedBy = b.stoppedAt = undefined
    }
  }
})
