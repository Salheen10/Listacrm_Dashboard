// Enterprise & sales read model (mock).
// Leads come from the Enterprise plan request form (contact step + brokerage step).
// Every lead change is written to its activity log and its audit trail by the store.

export const NOW = '2026-10-07T12:00'
export const ACTOR = 'Ops Admin'

export const STAGES = [
  { id: 'new', label: 'New', tone: 'info', accent: 'info', help: 'Submitted the Enterprise plan form. Nobody has reached out yet.' },
  { id: 'contacted', label: 'Contacted', tone: 'warn', accent: 'warning', help: 'An operator has reached the broker by phone or email.' },
  { id: 'quoted', label: 'Quoted', tone: 'purple', accent: 'purple', help: 'A written quote has been sent.' },
  { id: 'won', label: 'Won', tone: 'ok', accent: 'success', help: 'The brokerage signed and its workspace is being set up.' },
  { id: 'lost', label: 'Lost', tone: 'bad', accent: 'danger', help: 'Closed without a deal. A reason is required.' }
]
export const stageById = id => STAGES.find(s => s.id === id)

export const LOST_REASONS = ['Chose a competitor', 'Price too high', 'No budget this year', 'Not a fit (too small)', 'No response', 'Other']

export const OPERATORS = [
  { id: 'mm', name: 'Mina Magdy', initials: 'MM' },
  { id: 'oa', name: 'Ops Admin', initials: 'OA' },
  { id: 'sn', name: 'Sara Nabil', initials: 'SN' }
]
export const operatorById = id => OPERATORS.find(o => o.id === id)

export const COUNTRIES = [
  { code: 'US', name: 'United States', dial: '+1', flag: '🇺🇸' },
  { code: 'CA', name: 'Canada', dial: '+1', flag: '🇨🇦' },
  { code: 'GB', name: 'United Kingdom', dial: '+44', flag: '🇬🇧' },
  { code: 'AE', name: 'United Arab Emirates', dial: '+971', flag: '🇦🇪' },
  { code: 'SA', name: 'Saudi Arabia', dial: '+966', flag: '🇸🇦' },
  { code: 'EG', name: 'Egypt', dial: '+20', flag: '🇪🇬' }
]
export const countryByCode = c => COUNTRIES.find(x => x.code === c)

export const SOURCES = ['Enterprise plan form', 'Pricing page', 'Referral', 'Sales call']

export const ACTIVITY_TYPES = [
  { id: 'call', label: 'Call', icon: 'M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.6 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.6 3.6a1 1 0 0 1-.25 1z' },
  { id: 'email', label: 'Email', icon: 'M4 6h16v12H4zM4 7l8 6 8-6' },
  { id: 'meeting', label: 'Meeting', icon: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4' },
  { id: 'note', label: 'Note', icon: 'M6 3h9l3 3v15H6zM9 11h6M9 15h6' }
]
export const SYSTEM_TYPES = { created: 'Request submitted', stage: 'Stage changed', assign: 'Operator assigned' }

// [first, last, email, country, brokerage, brokerEmail, phone, offices, agents, source, stage, operator, submitted]
const RAW = [
  ['Passel', 'Hamed', 'passel@riversrealty.example', 'US', 'Chancellor Rivers Realty', 'broker@riversrealty.example', '(555) 201-4410', 12, 467, 'Enterprise plan form', 'new', null, '2026-10-01T09:20'],
  ['Burton', 'Velazquez', 'burton@ulricgates.example', 'US', 'Ulric Gates Properties', 'ops@ulricgates.example', '(555) 309-1188', 18, 748, 'Pricing page', 'new', null, '2026-09-30T15:05'],
  ['Summer', 'Foreman', 'summer@kamalpena.example', 'CA', 'Kamal Pena Group', 'broker@kamalpena.example', '(416) 555-0137', 9, 361, 'Enterprise plan form', 'new', 'sn', '2026-09-19T11:40'],
  ['Omar', 'Hafez', 'omar@nilegate.example', 'EG', 'Nile Gate Realty', 'broker@nilegate.example', '100 555 2231', 6, 142, 'Referral', 'new', null, '2026-10-05T13:10'],
  ['Layla', 'Haddad', 'layla@palmcrest.example', 'AE', 'Palm Crest Properties', 'office@palmcrest.example', '50 555 7712', 4, 96, 'Enterprise plan form', 'new', null, '2026-10-06T08:45'],
  ['Mohamed', 'Gamal', 'mohamed@cairoheights.example', 'EG', 'Cairo Heights Brokerage', 'broker@cairoheights.example', '122 555 9031', 5, 120, 'Sales call', 'contacted', 'mm', '2026-09-24T10:00'],
  ['Martha', 'Sampson', 'martha@shanabryant.example', 'US', 'Shana Bryant Homes', 'broker@shanabryant.example', '(555) 443-8120', 10, 366, 'Enterprise plan form', 'contacted', 'oa', '2026-09-15T16:20'],
  ['Faisal', 'Al Harbi', 'faisal@riyadhkeys.example', 'SA', 'Riyadh Keys Real Estate', 'ops@riyadhkeys.example', '55 555 3390', 8, 210, 'Pricing page', 'contacted', 'sn', '2026-09-28T12:35'],
  ['Hannah', 'Price', 'hannah@thamesside.example', 'GB', 'Thamesside Estates', 'broker@thamesside.example', '20 5555 0192', 7, 184, 'Referral', 'contacted', 'mm', '2026-09-26T09:15'],
  ['Zachary', 'Zimmerman', 'zach@mackenziehall.example', 'US', 'MacKenzie Hall Realty', 'broker@mackenziehall.example', '(555) 812-6634', 11, 307, 'Enterprise plan form', 'quoted', 'oa', '2026-09-10T14:00'],
  ['Nour', 'Saleh', 'nour@marinavista.example', 'AE', 'Marina Vista Brokers', 'office@marinavista.example', '52 555 4410', 5, 158, 'Sales call', 'quoted', 'mm', '2026-09-12T10:30'],
  ['Ethan', 'Brooks', 'ethan@lakeshoregroup.example', 'CA', 'Lakeshore Group', 'broker@lakeshoregroup.example', '(647) 555-0198', 14, 402, 'Pricing page', 'quoted', 'sn', '2026-09-08T09:00'],
  ['Hussein', 'Mohamed', 'hussein@deltahomes.example', 'EG', 'Delta Homes', 'broker@deltahomes.example', '111 555 6640', 3, 40, 'Referral', 'won', 'mm', '2026-08-21T11:10'],
  ['Grace', 'Holland', 'grace@summitcrest.example', 'US', 'Summit Crest Realty', 'broker@summitcrest.example', '(555) 670-2211', 16, 512, 'Enterprise plan form', 'won', 'oa', '2026-08-14T15:45'],
  ['Khalid', 'Otaibi', 'khalid@jeddahbay.example', 'SA', 'Jeddah Bay Realty', 'office@jeddahbay.example', '56 555 8823', 6, 175, 'Sales call', 'won', 'sn', '2026-08-30T13:20'],
  ['McKenzie', 'Perry', 'mckenzie@kylealexander.example', 'US', 'Kyle Alexander Properties', 'broker@kylealexander.example', '(555) 238-9902', 5, 146, 'Enterprise plan form', 'lost', 'oa', '2026-08-03T10:05'],
  ['Amira', 'Fouad', 'amira@alexcoast.example', 'EG', 'Alex Coast Realty', 'broker@alexcoast.example', '128 555 1203', 2, 20, 'Pricing page', 'lost', 'mm', '2026-08-24T09:40'],
  ['Oliver', 'Grant', 'oliver@kensingtonrow.example', 'GB', 'Kensington Row', 'office@kensingtonrow.example', '20 5555 7741', 9, 233, 'Referral', 'lost', 'sn', '2026-07-28T16:30']
]

const LOST = { 'Kyle Alexander Properties': 'Chose a competitor', 'Alex Coast Realty': 'Not a fit (too small)', 'Kensington Row': 'Price too high' }
const addMin = (iso, m) => { const d = new Date(Date.parse(iso + ':00Z') + m * 60000); return d.toISOString().slice(0, 16) }
const STAGE_ORDER = ['new', 'contacted', 'quoted', 'won']

export function seedEnterprise() {
  const leads = [], activities = [], audit = []
  let aid = 1
  const act = (leadId, type, text, by, at) => activities.push({ id: 'a' + aid++, leadId, type, text, by, at })
  const log = (leadId, action, by, at, from = null, to = null, detail = '') => audit.push({ id: 'u' + aid++, leadId, action, by, at, from, to, detail })
  RAW.forEach((r, i) => {
    const [first, last, email, country, brokerage, brokerEmail, phone, offices, agents, source, stage, op, submitted] = r
    const id = 'ENT-' + (1040 + i)
    const lead = { id, first, last, email, country, brokerage, brokerEmail, phone, offices, agents, source, stage, operator: op, submitted, lostReason: LOST[brokerage] || null }
    leads.push(lead)
    act(id, 'created', `${brokerage} requested the Enterprise plan (${agents} agents, ${offices} offices)`, 'System', submitted)
    log(id, 'Request submitted', 'System', submitted, null, null, `Source: ${source}`)
    let t = addMin(submitted, 95)
    const opName = op ? operatorById(op).name : null
    if (op) {
      log(id, 'Operator assigned', ACTOR, t, 'Unassigned', opName)
      act(id, 'assign', `Assigned to ${opName}`, ACTOR, t)
      t = addMin(t, 60)
    }
    const path = stage === 'lost' ? ['new', 'contacted'] : STAGE_ORDER.slice(0, STAGE_ORDER.indexOf(stage) + 1)
    if (path.includes('contacted') || stage === 'lost') {
      act(id, 'call', `Intro call with ${first} ${last}: ${agents} agents across ${offices} offices, wants MLS feeds per office`, opName, t)
      t = addMin(t, 30)
      log(id, 'Stage changed', opName, t, 'New', 'Contacted'); act(id, 'stage', 'Moved New → Contacted', opName, t)
      t = addMin(t, 60 * 26)
      act(id, 'email', `Sent the Enterprise overview and security pack to ${brokerEmail}`, opName, t)
    }
    if (path.includes('quoted')) {
      t = addMin(t, 60 * 30)
      act(id, 'meeting', 'Demo with the broker and office managers; agreed on seat count and onboarding plan', opName, t)
      t = addMin(t, 60 * 20)
      log(id, 'Stage changed', opName, t, 'Contacted', 'Quoted', `Quote sent for ${agents} seats`); act(id, 'stage', `Moved Contacted → Quoted · quote sent for ${agents} seats`, opName, t)
    }
    if (stage === 'won') {
      t = addMin(t, 60 * 48)
      log(id, 'Stage changed', opName, t, 'Quoted', 'Won'); act(id, 'stage', 'Moved Quoted → Won · contract signed', opName, t)
    }
    if (stage === 'lost') {
      t = addMin(t, 60 * 72)
      log(id, 'Stage changed', opName, t, 'Contacted', 'Lost', `Reason: ${lead.lostReason}`); act(id, 'stage', `Moved Contacted → Lost · ${lead.lostReason}`, opName, t)
    }
    if (stage === 'new' && op) { act(id, 'note', 'Large brokerage; check whether they need SSO before the first call', opName, addMin(t, 10)) }
  })
  // keep everything at or before NOW
  const clamp = x => (x.at > NOW ? { ...x, at: NOW } : x)
  return { leads, activities: activities.map(clamp), audit: audit.map(clamp) }
}

// "3d ago" style relative time from NOW
export function ago(iso) {
  const m = Math.max(0, Math.round((Date.parse(NOW + ':00Z') - Date.parse(iso + ':00Z')) / 60000))
  if (m < 60) return `${m || 1}m ago`
  const h = Math.round(m / 60); if (h < 24) return `${h}h ago`
  const d = Math.round(h / 24); if (d < 30) return `${d}d ago`
  return `${Math.round(d / 30)}mo ago`
}
