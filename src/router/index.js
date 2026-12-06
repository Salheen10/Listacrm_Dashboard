import { createRouter, createWebHistory } from 'vue-router'
import OverviewView from '../views/OverviewView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    { path: '/', redirect: '/overview' },
    { path: '/overview', name: 'overview', component: OverviewView, meta: { ownHeader: true } },
    { path: '/onboarding', name: 'onboarding', component: () => import('../views/OnboardingView.vue') },
    { path: '/customers', name: 'customers', component: () => import('../views/CustomersView.vue'), meta: { ownHeader: true } },
    { path: '/customers/:id', name: 'customers-workspace', component: () => import('../views/WorkspaceView.vue'), meta: { ownHeader: true } },
    { path: '/workspaces', redirect: to => ({ name: 'customers', query: to.query }) },
    { path: '/financials', name: 'billing', component: () => import('../views/FinancialsView.vue'), meta: { ownHeader: true } },
    { path: '/billing', redirect: to => ({ path: '/financials', query: to.query }) },
    { path: '/subscriptions', name: 'subscriptions', component: () => import('../views/SubscriptionsView.vue'), meta: { ownHeader: true } },
    { path: '/plans', redirect: to => ({ name: 'subscriptions', query: to.query }) },
    { path: '/addons', name: 'addons', component: () => import('../views/AddonsView.vue') },
    { path: '/seats', name: 'seats', component: () => import('../views/SeatsView.vue') },
    { path: '/promo-codes', name: 'promo-codes', component: () => import('../views/PromoCodesView.vue'), meta: { ownHeader: true } },
    { path: '/promo-codes/new', name: 'promo-create', component: () => import('../views/PromoCreateView.vue'), meta: { ownHeader: true } },
    { path: '/promo-codes/:id', name: 'promo-detail', component: () => import('../views/PromoDetailView.vue'), meta: { ownHeader: true } },
    { path: '/usage', name: 'usage', component: () => import('../views/UsersView.vue'), meta: { ownHeader: true } },
    { path: '/enterprise', name: 'enterprise', component: () => import('../views/EnterpriseSalesView.vue'), meta: { ownHeader: true } },
    { path: '/communications', name: 'communications', component: () => import('../views/CommunicationsView.vue'), meta: { ownHeader: true } },
    { path: '/compliance', name: 'compliance', component: () => import('../views/ComplianceView.vue'), meta: { ownHeader: true } },
    { path: '/ops', name: 'ops', component: () => import('../views/OpsView.vue') },
    { path: '/settings/operators', name: 'operators', component: () => import('../views/OperatorsView.vue'), meta: { ownHeader: true } },
    { path: '/operators', redirect: '/settings/operators' },
    { path: '/audit', name: 'audit', component: () => import('../views/AuditView.vue') }
  ]
})

export default router
