// Communications store: push notifications and the maintenance banner, as on the live Backoffice.
// A sent notification can't be recalled, so sending asks for confirmation. A published banner can be undone from the toast.
import { defineStore } from 'pinia'
import { NOTIFICATIONS, BANNERS, TODAY } from '../data/communications'

const ME = 'Ops Admin'
export const nowIso = () => TODAY + 'T' + new Date().toTimeString().slice(0, 5)

export const useCommsStore = defineStore('comms', {
  state: () => ({ notifications: NOTIFICATIONS.map(n => ({ ...n })), banners: BANNERS.map(b => ({ ...b })), seq: 0 }),
  getters: {
    bannerState: () => (b, now = nowIso()) => (now < b.start ? 'Scheduled' : now < b.end ? 'Showing' : 'Ended'),
    // The banner on screen now, or the next one scheduled
    current() {
      const now = nowIso()
      const list = [...this.banners].sort((a, b) => (a.start < b.start ? -1 : 1))
      return list.find(b => b.start <= now && now < b.end) || list.find(b => b.start > now) || null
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
    }
  }
})
