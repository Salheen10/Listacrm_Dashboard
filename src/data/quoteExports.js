// Enterprise quotation PDF, built with the same document style and official logo as invoices.
import { PdfDoc, download } from '../utils/exporters'
import { usd, fmtDate } from '../utils/format'
import { LOGO_BOX, LOGO_PATHS } from './logoPaths'
import { quoteTotals, INTERVALS, countryByCode, productById, billingLabel } from './enterprise'
import { blobs } from '../store/enterprise'

const BADGE = ['#040505', '#112511', '#265825', '#368034', '#429D3F', '#4CB548']
const MUTED = '#5b6678', PURPLE = '#3d2a9e'

export function quotePdf(q, lead) {
  const doc = new PdfDoc(), L = 48, R = 547, t = quoteTotals(q)
  doc.rect(0, 0, 595, 6, '#22c55e')
  doc.vectorArt(L, 30, 28, LOGO_BOX, LOGO_PATHS, BADGE)
  doc.text(L, 74, 'ListaCRM Inc. · sales@listacrm.example', { size: 9, color: MUTED })
  doc.text(R, 44, 'QUOTATION', { size: 18, bold: true, align: 'right' })
  doc.text(R, 62, q.id, { size: 10, bold: true, align: 'right' })
  doc.text(R, 77, `Valid until ${fmtDate(q.validUntil)}`, { size: 9, color: MUTED, align: 'right' })

  let y = 118
  doc.text(L, y, 'PREPARED FOR', { size: 8, bold: true, color: MUTED })
  doc.text(330, y, 'DETAILS', { size: 8, bold: true, color: MUTED })
  ;[[lead.brokerage, true], [`${lead.first} ${lead.last}`], [lead.brokerEmail], [countryByCode(lead.country).name]].forEach(([s, b], n) => doc.text(L, y + 16 + n * 14, doc.fit(s, 260, 10, !!b), { size: 10, bold: !!b }))
  ;[['Issued', fmtDate((q.sentAt || q.createdAt).slice(0, 10))], ['Reference', lead.id], ['Billing', billingLabel(q.lines)], ['Prepared by', q.by || 'Ops Admin']].forEach(([k, v], n) => {
    doc.text(330, y + 16 + n * 14, k, { size: 9, color: MUTED }); doc.text(R, y + 16 + n * 14, v, { size: 9, bold: true, align: 'right' })
  })

  y = 196
  doc.rect(L, y, R - L, 46, '#eeebfa')
  ;[['Plan', (q.lines.find(l => productById(l.id) && productById(l.id).kind === 'plan') || { id: '—' }).id], ['Seats', String(q.seats)], ['Expected MRR', usd(t.mrr)]].forEach(([k, v], n) => {
    const x = L + 12 + n * 166
    doc.text(x, y + 17, k.toUpperCase(), { size: 7.5, bold: true, color: PURPLE })
    doc.text(x, y + 33, v, { size: 10, bold: true })
  })

  y = 278
  doc.text(L, y, 'DESCRIPTION', { size: 8, bold: true, color: MUTED })
  doc.text(380, y, 'QTY', { size: 8, bold: true, color: MUTED, align: 'right' })
  doc.text(460, y, 'UNIT PRICE', { size: 8, bold: true, color: MUTED, align: 'right' })
  doc.text(R, y, 'AMOUNT', { size: 8, bold: true, color: MUTED, align: 'right' })
  doc.line(L, y + 8, R, y + 8, '#cfd6e2')
  y += 26
  t.lines.forEach(l => {
    doc.text(L, y, l.desc, { size: 10, bold: true })
    doc.text(L, y + 13, doc.fit(l.detail, 300, 8.5), { size: 8.5, color: MUTED })
    doc.text(380, y, String(l.qty), { size: 10, align: 'right' })
    doc.text(460, y, `${usd(l.unit)}/${l.per === 'year' ? 'yr' : 'mo'}`, { size: 10, align: 'right' })
    doc.text(R, y, usd(l.gross), { size: 10, align: 'right' })
    if (l.discount) doc.text(R, y + 13, `Discount ${l.discLabel} = −${usd(l.discount)}`, { size: 8.5, color: '#15703a', align: 'right' })
    doc.line(L, y + 22, R, y + 22)
    y += 34
  })
  y += 6
  const row = (k, v, o = {}) => { doc.text(380, y, k, { size: o.size || 10, bold: !!o.bold, color: o.bold ? '#0f172a' : MUTED }); doc.text(R, y, v, { size: o.size || 10, bold: !!o.bold, align: 'right', color: o.color || '#0f172a' }); y += o.gap || 18 }
  doc.line(380, y - 8, R, y - 8, '#cfd6e2'); y += 4
  for (const [key, label] of [['monthly', 'month'], ['annual', 'year']]) { const part = t[key]; if (!part.subtotal) continue; if (part.discount) row(`Discounts (${key} lines)`, '−' + usd(part.discount), { color: '#15703a' }); row(`Total per ${label}`, usd(part.total), { bold: true, size: 12, gap: 22 }) }

  y += 10
  if (q.note) {
    doc.text(L, y, 'NOTE', { size: 8, bold: true, color: MUTED })
    const words = q.note.split(/\s+/); let line = '', ly = y + 15
    for (const w of words) { const next = line ? line + ' ' + w : w; if (doc.fit(next, R - L, 9.5) !== next) { doc.text(L, ly, line, { size: 9.5 }); ly += 13; line = w } else line = next }
    if (line) doc.text(L, ly, line, { size: 9.5 })
    y = ly + 24
  }
  doc.rect(L, y, R - L, 44, '#f4f6fa')
  doc.text(L + 12, y + 18, 'To accept, reply to this email or ask your Lista CRM contact. Prices in USD, tax excluded.', { size: 9, bold: true })
  doc.text(L + 12, y + 32, `Includes ${q.seats} seats. Additional seats are billed at ${usd(productById('Extra Seat').price * 100)} per seat per month (or 10 × per year). Onboarding and training included.`, { size: 8.5, color: MUTED })

  doc.line(L, 790, R, 790)
  doc.text(L, 806, `${q.id} · ${lead.brokerage}`, { size: 8, color: MUTED })
  doc.text(R, 806, 'Prototype · mock data', { size: 8, color: MUTED, align: 'right' })
  return doc.toBlob()
}

// Uploaded quotations open the file the operator uploaded; built ones are generated.
export const downloadQuotePdf = (q, lead) => (q.source === 'upload' ? download(q.doc.name, blobs.get('quote:' + q.id) || samplePdf(q.doc.name, lead)) : download(`${q.id}.pdf`, quotePdf(q, lead)))
export const quoteFileName = q => (q.source === 'upload' ? q.doc.name : `${q.id}.pdf`)

// Placeholder document for seeded uploads that have no real content in the prototype.
export function samplePdf(name, lead) {
  const doc = new PdfDoc()
  doc.vectorArt(48, 30, 28, LOGO_BOX, LOGO_PATHS, BADGE)
  doc.text(48, 100, name, { size: 14, bold: true })
  doc.text(48, 120, `Attached to ${lead.brokerage} (${lead.id}). Sample file in the prototype.`, { size: 10, color: MUTED })
  return doc.toBlob()
}
