<script setup>
import { ref } from 'vue'
import { useRoute } from 'vue-router'
import listaLogo from './assets/lista-logo.svg'

const route = useRoute()
const sidebarOpen = ref(true)

const ICONS = {
  overview: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  financials: 'M12 3v18M16 7h-6a3 3 0 0 0 0 6h4a3 3 0 0 1 0 6H8',
  subscriptions: 'M4 9h13l-3-3M20 15H7l3 3',
  customers: 'M5 21V5h9v16M14 10h5v11M3 21h18M8 9h3M8 13h3',
  users: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 3-5 6-5s6 2 6 5M17 5a3 3 0 0 1 0 6M21 20c0-2-1-4-3-5',
  enterprise: 'M4 8h16v11H4zM9 8V5h6v3',
  communications: 'M21 3L10 14M21 3l-7 18-4-7-7-4z',
  idx: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  invoices: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7',
  payments: 'M3 6h18v12H3zM3 10h18',
  promo: 'M3 12V4h8l10 10-8 8zM8 8h.01',
  credit: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  operators: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z'
}

// Navigation follows the approved design. Items without a route are not built yet and render dimmed.
const sections = [
  {
    title: 'Workspace',
    items: [
      { name: 'overview', label: 'Overview', icon: 'overview' },
      { name: 'billing', label: 'Financials', icon: 'financials' },
      { name: 'subscriptions', label: 'Subscriptions', icon: 'subscriptions' },
      { name: 'customers', match: 'customers', label: 'Customers', icon: 'customers' },
      { name: 'usage', label: 'Users & Engagement', icon: 'users' },
      { name: 'enterprise', label: 'Enterprise', icon: 'enterprise' },
      { name: 'communications', label: 'Communications', icon: 'communications' },
      { name: 'compliance', label: 'IDX Requests', icon: 'idx' }
    ]
  },
  {
    title: 'Billing',
    items: [
      { label: 'Invoices', icon: 'invoices' },
      { label: 'Payments', icon: 'payments' },
      { name: 'promo-codes', label: 'Promo Codes', icon: 'promo', match: 'promo' }
    ]
  },
  {
    title: 'Settings',
    items: [{ name: 'operators', label: 'Operators', icon: 'operators' }]
  }
]

const isActive = item => (item.match ? String(route.name || '').startsWith(item.match) : route.name === item.name)
</script>

<template>
  <div class="bo-shell">
    <aside v-if="sidebarOpen" class="bo-side">
      <div class="bo-brand">
        <img :src="listaLogo" class="bo-logo" alt="Lista CRM" width="140" height="32" />
      </div>
      <nav class="bo-navlist" aria-label="Backoffice">
        <template v-for="section in sections" :key="section.title">
          <div class="bo-navsec">{{ section.title }}</div>
          <template v-for="item in section.items" :key="item.label">
            <RouterLink v-if="item.name" :to="{ name: item.name }" class="bo-nav" :class="{ on: isActive(item) }" :aria-current="isActive(item) ? 'page' : undefined">
              <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[item.icon]" /></svg>
              {{ item.label }}
            </RouterLink>
            <span v-else class="bo-nav off" title="Not built yet">
              <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[item.icon]" /></svg>
              {{ item.label }}
            </span>
          </template>
        </template>
      </nav>
    </aside>

    <div class="bo-main">
      <header class="bo-top">
        <div class="bo-top-left">
          <button class="bo-btn sm" aria-label="Toggle sidebar" @click="sidebarOpen = !sidebarOpen">
            <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4zM9 5v14" /></svg>
          </button>
          <div><strong>ListaCRM</strong> <span class="bo-hint" style="font-size: 14px">· Backoffice</span></div>
        </div>
        <div class="bo-top-right">
          <div class="bo-avatar">MM</div>
          <div>
            <div style="font-weight: 600; line-height: 1.2">mina magdy</div>
            <div class="bo-hint">Administrator</div>
          </div>
        </div>
      </header>

      <div class="bo-content">
        <div id="pageContent">
          <router-view />
        </div>
      </div>
    </div>
  </div>
</template>
