// Invoice documents: PDF invoice (one page per invoice), PDF list, Excel workbook and CSV.
import { PdfDoc, toXlsx, toCsv, download } from '../utils/exporters'
import { usd, fmtDate } from '../utils/format'
import { INTERVAL_SHORT, TODAY } from './financials'
import { LOGO_BOX, LOGO_PATHS } from './logoPaths'

// Badge ramp, dark (left) to brand green (right), as in the official logo.
const BADGE = ['#040505', '#112511', '#265825', '#368034', '#429D3F', '#4CB548']
const logo = (doc, x, y, h) => doc.vectorArt(x, y, h, LOGO_BOX, LOGO_PATHS, BADGE)

const STATUS_COLOR = { Paid: '#15703a', Open: '#1554cc', 'Past due': '#8a4b08', Failed: '#b42318', Refunded: '#3b4658', Void: '#3b4658' }
const STATUS_BG = { Paid: '#e6f5ec', Open: '#eaf1ff', 'Past due': '#fdf3dc', Failed: '#fdecea', Refunded: '#eef1f6', Void: '#eef1f6' }
const MUTED = '#5b6678', LINE = '#e3e8ef'
const seatsText = i => `${i.seats.total} (${i.seats.included} included${i.seats.extra ? ` + ${i.seats.extra} extra` : ''})`
const addonsText = i => (i.addons.length ? i.addons.map(a => (a.qty > 1 ? `${a.id} × ${a.qty}` : a.id)).join(', ') : 'None')
const stamp = () => TODAY.replace(/-/g, '')

function invoicePage(doc, i) {
  const L = 48, R = 547
  doc.rect(0, 0, 595, 6, '#22c55e')
  logo(doc, L, 30, 28)
  doc.text(L, 74, 'ListaCRM Inc. · billing@listacrm.example', { size: 9, color: MUTED })
  doc.text(R, 44, 'INVOICE', { size: 18, bold: true, align: 'right' })
  doc.text(R, 62, i.id, { size: 10, bold: true, align: 'right' })
  const sw = 70
  doc.rect(R - sw, 72, sw, 18, STATUS_BG[i.status])
  doc.text(R - sw / 2, 84.5, i.status.toUpperCase(), { size: 8, bold: true, color: STATUS_COLOR[i.status], align: 'center' })

  // Bill to / dates
  let y = 118
  doc.text(L, y, 'BILL TO', { size: 8, bold: true, color: MUTED })
  doc.text(330, y, 'DETAILS', { size: 8, bold: true, color: MUTED })
  const billTo = [[i.workspace, true], [`Workspace ID ${i.wsId}`], [i.admin], [i.email]]
  billTo.forEach(([t, b], n) => doc.text(L, y + 16 + n * 14, t, { size: 10, bold: !!b }))
  const det = [['Issued', fmtDate(i.issued)], ['Due', fmtDate(i.due)], ['Terms', i.terms], ['Invoice type', i.type], ['Payment method', i.pm]]
  det.forEach(([k, v], n) => {
    doc.text(330, y + 16 + n * 14, k, { size: 9, color: MUTED })
    doc.text(R, y + 16 + n * 14, v, { size: 9, bold: true, align: 'right' })
  })

  // Subscription snapshot
  y = 210
  doc.rect(L, y, R - L, 46, '#f4f6fa')
  const snap = [['Plan', `${i.plan} · ${INTERVAL_SHORT[i.interval]}`], ['Seats', seatsText(i)], ['Add-ons', addonsText(i)]]
  snap.forEach(([k, v], n) => {
    const x = L + 12 + n * 166
    doc.text(x, y + 17, k.toUpperCase(), { size: 7.5, bold: true, color: MUTED })
    doc.text(x, y + 33, doc.fit(v, 156, 9.5, true), { size: 9.5, bold: true })
  })
  if (i.period) doc.text(L, y + 62, `Billing period: ${i.period}`, { size: 9, color: MUTED })

  // Line items
  y = 296
  doc.text(L, y, 'DESCRIPTION', { size: 8, bold: true, color: MUTED })
  doc.text(380, y, 'QTY', { size: 8, bold: true, color: MUTED, align: 'right' })
  doc.text(460, y, 'UNIT PRICE', { size: 8, bold: true, color: MUTED, align: 'right' })
  doc.text(R, y, 'AMOUNT', { size: 8, bold: true, color: MUTED, align: 'right' })
  doc.line(L, y + 8, R, y + 8, '#cfd6e2')
  y += 26
  i.lines.forEach(l => {
    doc.text(L, y, doc.fit(l.desc, 300, 10, true), { size: 10, bold: true })
    if (l.detail) doc.text(L, y + 13, doc.fit(l.detail, 300, 8.5), { size: 8.5, color: MUTED })
    doc.text(380, y, String(l.qty), { size: 10, align: 'right' })
    doc.text(460, y, usd(l.unit), { size: 10, align: 'right' })
    doc.text(R, y, usd(l.amount), { size: 10, align: 'right' })
    doc.line(L, y + 22, R, y + 22)
    y += 34
  })

  // Totals
  y += 6
  const row = (k, v, opts = {}) => {
    doc.text(400, y, k, { size: opts.size || 10, bold: !!opts.bold, color: opts.muted ? MUTED : '#0f172a' })
    doc.text(R, y, v, { size: opts.size || 10, bold: !!opts.bold, align: 'right', color: opts.color || '#0f172a' })
    y += opts.gap || 18
  }
  row('Subtotal', usd(i.subtotal), { muted: true })
  if (i.discount) row(`Discount (${i.discount.code})`, '−' + usd(i.discount.amount), { muted: true, color: '#15703a' })
  row('Tax', usd(i.tax), { muted: true })
  doc.line(400, y - 8, R, y - 8, '#cfd6e2')
  y += 4
  row('Total', usd(i.total), { bold: true, size: 12, gap: 20 })
  row('Amount paid', usd(i.amountPaid), { muted: true })
  if (i.refund) row('Refunded', '−' + usd(i.refund.amount), { muted: true })
  row('Amount due', usd(i.amountDue), { bold: true, color: i.amountDue ? STATUS_COLOR[i.status] : '#0f172a' })

  // Status note
  y += 14
  const note = {
    Paid: `Paid on ${fmtDate(i.paidAt)} · ${i.pm}`,
    Open: `Payment due ${fmtDate(i.due)}.`,
    'Past due': `Overdue since ${fmtDate(i.due)}. ${i.failure || ''}${i.nextRetry ? ` · next retry ${fmtDate(i.nextRetry)}` : ''}`,
    Failed: `Payment failed after ${i.attempts.length} attempts · ${i.failure}.`,
    Refunded: i.refund ? `Refunded on ${fmtDate(i.refund.at)} · ${i.refund.reason}.` : 'Refunded.',
    Void: `Voided · ${i.voidReason || 'not owed'}.`
  }[i.status]
  doc.rect(L, y, R - L, 30, STATUS_BG[i.status])
  doc.text(L + 12, y + 19, doc.fit(note, R - L - 24, 9.5, true), { size: 9.5, bold: true, color: STATUS_COLOR[i.status] })

  doc.line(L, 790, R, 790)
  doc.text(L, 806, `Stripe invoice ${i.stripeId} · Amounts in USD · Tax excluded where not collected`, { size: 8, color: MUTED })
  doc.text(R, 806, 'Prototype · mock data', { size: 8, color: MUTED, align: 'right' })
}

export function downloadInvoicePdf(invoices) {
  const list = Array.isArray(invoices) ? invoices : [invoices]
  const doc = new PdfDoc()
  list.forEach((inv, n) => { if (n) doc.addPage(); invoicePage(doc, inv) })
  download(list.length === 1 ? `${list[0].id}.pdf` : `ListaCRM-invoices-${list.length}-${stamp()}.pdf`, doc.toBlob())
}

export function downloadInvoiceListPdf(invoices, scope) {
  const doc = new PdfDoc(842, 595)
  const L = 36, R = 806
  const cols = [
    ['Invoice', L, 124], ['Workspace', L + 130, 116], ['Plan', L + 252, 100], ['Seats', L + 384, 0, 'right'], ['Type', L + 396, 86],
    ['Total', L + 560, 0, 'right'], ['Status', L + 572, 52], ['Issued', L + 632, 64], ['Due', R, 0, 'right']
  ]
  const totals = invoices.reduce((t, i) => ({ total: t.total + i.total, due: t.due + i.amountDue }), { total: 0, due: 0 })
  let page = 0, y
  const header = () => {
    page++
    doc.rect(0, 0, 842, 5, '#22c55e')
    logo(doc, R - 88, 22, 20)
    doc.text(L, 38, 'Invoices', { size: 16, bold: true })
    doc.text(L, 54, `${scope} · ${invoices.length} invoices · total ${usd(totals.total)} · outstanding ${usd(totals.due)}`, { size: 9, color: MUTED })
    doc.text(R, 56, `Exported ${fmtDate(TODAY)}`, { size: 9, color: MUTED, align: 'right' })
    y = 82
    cols.forEach(([h, x, , a]) => doc.text(x, y, h.toUpperCase(), { size: 7.5, bold: true, color: MUTED, align: a || 'left' }))
    doc.line(L, y + 7, R, y + 7, '#cfd6e2')
    y += 22
  }
  header()
  invoices.forEach(i => {
    if (y > 560) { doc.text(R, 580, `Page ${page}`, { size: 8, color: MUTED, align: 'right' }); doc.addPage(); header() }
    const vals = [i.id, i.workspace, `${i.plan} · ${INTERVAL_SHORT[i.interval]}`, String(i.seats.total), i.type, usd(i.total), i.status, fmtDate(i.issued), fmtDate(i.due)]
    cols.forEach(([, x, w, a], n) => {
      const bold = n === 0 || n === 5
      const v = w ? doc.fit(vals[n], w, 8.5, bold) : vals[n]
      doc.text(x, y, v, { size: 8.5, bold, align: a || 'left', color: n === 6 ? STATUS_COLOR[i.status] : '#0f172a' })
    })
    doc.line(L, y + 8, R, y + 8)
    y += 20
  })
  doc.text(R, 580, `Page ${page}`, { size: 8, color: MUTED, align: 'right' })
  download(`ListaCRM-invoices-${stamp()}.pdf`, doc.toBlob())
}

const flat = i => ({
  id: i.id, type: i.type, workspace: i.workspace, wsId: i.wsId, admin: i.admin, email: i.email,
  plan: i.plan, interval: INTERVAL_SHORT[i.interval], seats: i.seats.total, included: i.seats.included, extra: i.seats.extra,
  addons: addonsText(i), period: i.period, subtotal: i.subtotal / 100, discount: i.discount ? i.discount.amount / 100 : 0,
  promo: i.discount ? i.discount.code : '', tax: i.tax / 100, total: i.total / 100, paid: i.amountPaid / 100, due_amt: i.amountDue / 100,
  currency: 'USD', status: i.status, issued: i.issued, due: i.due, paidAt: i.paidAt || '', pm: i.pm,
  attempts: i.attempts.length, failure: i.failure || i.voidReason || (i.refund ? i.refund.reason : ''), stripe: i.stripeId
})
const COLS = [
  ['Invoice', 'id', 'text', 24], ['Type', 'type', 'text', 16], ['Workspace', 'workspace', 'text', 22], ['Workspace ID', 'wsId', 'text', 13],
  ['Admin', 'admin', 'text', 16], ['Admin email', 'email', 'text', 34], ['Plan', 'plan', 'text', 11], ['Billing interval', 'interval', 'text', 14],
  ['Seats', 'seats', 'number', 8], ['Included seats', 'included', 'number', 13], ['Extra seats', 'extra', 'number', 11], ['Add-ons', 'addons', 'text', 30],
  ['Billing period', 'period', 'text', 30], ['Subtotal', 'subtotal', 'money', 12], ['Discount', 'discount', 'money', 11], ['Promo code', 'promo', 'text', 12],
  ['Tax', 'tax', 'money', 9], ['Total', 'total', 'money', 12], ['Amount paid', 'paid', 'money', 13], ['Amount due', 'due_amt', 'money', 12],
  ['Currency', 'currency', 'text', 9], ['Status', 'status', 'text', 10], ['Issued', 'issued', 'text', 12], ['Due', 'due', 'text', 12],
  ['Paid on', 'paidAt', 'text', 12], ['Payment method', 'pm', 'text', 18], ['Payment attempts', 'attempts', 'number', 10],
  ['Failure / refund / void reason', 'failure', 'text', 36], ['Stripe invoice', 'stripe', 'text', 24]
].map(([label, key, type, width]) => ({ label, key, type, width }))

export function downloadInvoicesXlsx(invoices) {
  const lines = invoices.flatMap(i => i.lines.map(l => ({ id: i.id, workspace: i.workspace, desc: l.desc, detail: l.detail || '', qty: l.qty, unit: l.unit / 100, amount: l.amount / 100 })))
  const blob = toXlsx([
    { name: 'Invoices', columns: COLS, rows: invoices.map(flat) },
    {
      name: 'Line items', rows: lines, columns: [
        { label: 'Invoice', key: 'id', width: 24 }, { label: 'Workspace', key: 'workspace', width: 22 }, { label: 'Description', key: 'desc', width: 28 },
        { label: 'Detail', key: 'detail', width: 40 }, { label: 'Qty', key: 'qty', type: 'number', width: 7 },
        { label: 'Unit price', key: 'unit', type: 'money', width: 12 }, { label: 'Amount', key: 'amount', type: 'money', width: 12 }
      ]
    }
  ])
  download(`ListaCRM-invoices-${stamp()}.xlsx`, blob)
}

export function downloadInvoicesCsv(invoices) {
  download(`ListaCRM-invoices-${stamp()}.csv`, toCsv(COLS, invoices.map(flat)), 'text/csv;charset=utf-8')
}
