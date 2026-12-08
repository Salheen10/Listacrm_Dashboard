// MLS Grid license request: the fields ops type into MLS Grid, in the form's order,
// and the CSV bulk-upload format MLS Grid accepts (same columns and order as its example file).
import { download } from '../utils/exporters'
import { TODAY } from './subscriptions'

export const MLS_CODES = { 'Stellar MLS': 'MFR' } // Stellar MLS is My Florida Regional MLS on MLS Grid
const split = n => { const [first, ...rest] = (n || '').trim().split(/\s+/); return [first || '', rest.join(' ')] }

// One request → the MLS Grid fields. An Office request is the broker's own site, so the agent is left out.
export function mlsGridFields(r) {
  const { agent: a, broker: b } = r.form
  const includeAgent = r.type !== 'Office'
  const [af, al] = split(a.name), [bf, bl] = split(b.name)
  return {
    includeAgent,
    agent_first_name: includeAgent ? af : '', agent_last_name: includeAgent ? al : '', agent_email: includeAgent ? a.email : '',
    agent_member_mls_id: includeAgent ? a.mlsId : '', agent_office_mls_id: includeAgent ? a.officeMlsId : '',
    broker_first_name: bf, broker_last_name: bl, broker_email: b.email,
    broker_member_mls_id: b.participantId, broker_office_mls_id: b.officeMlsId, brokerage_name: b.brokerage,
    website_url: r.domain, stage_url: '', app_name: '', mls: MLS_CODES[r.mls] || r.mls
  }
}

export const CSV_COLUMNS = ['agent_first_name', 'agent_last_name', 'agent_email', 'agent_member_mls_id', 'agent_office_mls_id',
  'broker_first_name', 'broker_last_name', 'broker_email', 'broker_member_mls_id', 'broker_office_mls_id',
  'brokerage_name', 'website_url', 'stage_url', 'app_name', 'mls']

const cell = v => { const s = String(v ?? ''); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
// Same layout as MLS Grid's example file: LF line breaks, no line break after the last row, no BOM
export const toMlsGridCsv = requests => [CSV_COLUMNS.join(','), ...requests.map(r => { const f = mlsGridFields(r); return CSV_COLUMNS.map(c => cell(f[c])).join(',') })].join('\n')

export const mlsGridFileName = requests => (requests.length === 1 ? `mlsgrid-request-${requests[0].id.replace('#', '')}.csv` : `mlsgrid-requests-${requests.length}-${TODAY}.csv`)
export function downloadMlsGridCsv(requests) {
  download(mlsGridFileName(requests), new Blob([toMlsGridCsv(requests)], { type: 'text/csv' }))
}
