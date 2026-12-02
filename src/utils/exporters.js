// Client-side exports with no third-party libraries:
// real .xlsx (Office Open XML in an uncompressed zip), real .pdf (PDF 1.4, Helvetica), and CSV.

export function download(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/* ---------------- CSV ---------------- */
export function toCsv(columns, rows) {
  const esc = v => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return '﻿' + [columns.map(c => esc(c.label)), ...rows.map(r => columns.map(c => esc(r[c.key])))].map(l => l.join(',')).join('\r\n')
}

/* ---------------- XLSX ---------------- */
const CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()
const crc32 = bytes => {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function zip(files) {
  const enc = new TextEncoder()
  const chunks = [], central = []
  let offset = 0
  const u16 = n => [n & 0xff, (n >>> 8) & 0xff]
  const u32 = n => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff]
  files.forEach(f => {
    const name = enc.encode(f.name), data = enc.encode(f.data), crc = crc32(data)
    const common = [...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length)]
    const local = new Uint8Array([...u32(0x04034b50), ...common, ...u16(0), ...name])
    chunks.push(local, data)
    central.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...common, ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...name]))
    offset += local.length + data.length
  })
  const cdSize = central.reduce((x, c) => x + c.length, 0)
  const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cdSize), ...u32(offset), ...u16(0)])
  return new Blob([...chunks, ...central, end], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

const xml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const colName = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26) } return s }

// sheets: [{ name, columns: [{ label, key, type: 'money' | 'number' | 'text', width }], rows }]
export function toXlsx(sheets) {
  const sheetXml = sh => {
    const head = `<row r="1">${sh.columns.map((c, i) => `<c r="${colName(i)}1" t="inlineStr" s="1"><is><t>${xml(c.label)}</t></is></c>`).join('')}</row>`
    const body = sh.rows.map((r, ri) => `<row r="${ri + 2}">${sh.columns.map((c, ci) => {
      const v = r[c.key], ref = `${colName(ci)}${ri + 2}`
      if (v == null || v === '') return ''
      if (c.type === 'money' || c.type === 'number') return `<c r="${ref}" s="${c.type === 'money' ? 2 : 0}"><v>${Number(v)}</v></c>`
      return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`
    }).join('')}</row>`).join('')
    const last = `${colName(sh.columns.length - 1)}${sh.rows.length + 1}`
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${sh.columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width || 16}" customWidth="1"/>`).join('')}</cols><sheetData>${head}${body}</sheetData><autoFilter ref="A1:${last}"/></worksheet>`
  }
  const files = [
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${xml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${sheets.map((s, i) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xml(s.name)}'!$A$1:$${colName(s.columns.length - 1)}$${s.rows.length + 1}</definedName>`).join('')}</definedNames></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEAF1FF"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="164" applyNumberFormat="1"/></cellXfs></styleSheet>' },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s) }))
  ]
  return zip(files)
}

/* ---------------- PDF ---------------- */
// Helvetica widths (per 1000 em) for the characters we print; others fall back to 556.
const W = { ' ': 278, ',': 278, '.': 278, ':': 278, '-': 333, '(': 333, ')': 333, '/': 278, '$': 556, '%': 889, '#': 556, '•': 350, '·': 278, '–': 556, '—': 1000, '×': 584, I: 278, i: 222, l: 222, j: 222, f: 278, t: 278, r: 333, m: 833, w: 722, M: 833, W: 944 }
const WIN = { '•': 0x95, '–': 0x96, '—': 0x97, '·': 0xb7, '×': 0xd7, '’': 0x92, '…': 0x85 }
const pdfStr = s => [...String(s)].map(ch => {
  if (WIN[ch]) return '\\' + WIN[ch].toString(8)
  if (ch === '→') return '->'
  if (ch === '−') return '-'
  const c = ch.charCodeAt(0)
  if (c > 255) return '?'
  if (ch === '(' || ch === ')' || ch === '\\') return '\\' + ch
  return c > 126 ? '\\' + c.toString(8) : ch
}).join('')
export const textWidth = (s, size, bold) => [...String(s)].reduce((x, ch) => x + (W[ch] || (ch >= 'A' && ch <= 'Z' ? 667 : ch >= '0' && ch <= '9' ? 556 : 520)), 0) * size / 1000 * (bold ? 1.06 : 1)
const rgb = hex => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ')

// A small page-description API. Coordinates are from the top-left in points.
export class PdfDoc {
  constructor(width = 595, height = 842) { this.w = width; this.h = height; this.pages = []; this.addPage() }
  addPage() { this.cur = []; this.pages.push(this.cur); return this }
  text(x, y, s, { size = 10, bold = false, color = '#0f172a', align = 'left' } = {}) {
    let tx = x
    if (align === 'right') tx = x - textWidth(s, size, bold)
    if (align === 'center') tx = x - textWidth(s, size, bold) / 2
    this.cur.push(`BT ${rgb(color)} rg /${bold ? 'F2' : 'F1'} ${size} Tf ${tx.toFixed(2)} ${(this.h - y).toFixed(2)} Td (${pdfStr(s)}) Tj ET`)
    return this
  }
  rect(x, y, w, h, fill) { this.cur.push(`${rgb(fill)} rg ${x} ${this.h - y - h} ${w} ${h} re f`); return this }
  line(x1, y1, x2, y2, color = '#e3e8ef', width = 0.8) { this.cur.push(`${rgb(color)} RG ${width} w ${x1} ${this.h - y1} m ${x2} ${this.h - y2} l S`); return this }
  // Draws SVG-style paths (absolute M L H V C Z) translated and scaled into the page, e.g. the Lista CRM logo.
  // paths: [tx, ty, fillHex | 'gradient', d]; gradient = horizontal ramp from stops[0] (left) to stops[n] (right).
  vectorArt(x, y, height, box, paths, stops = []) {
    const k = height / box[1]
    const P = (px, py, tx, ty) => `${(x + (px + tx) * k).toFixed(2)} ${(this.h - y - (py + ty) * k).toFixed(2)}`
    const toOps = (d, tx, ty) => {
      const tok = d.match(/[MLHVCZ]|-?\d*\.?\d+(?:e-?\d+)?/gi)
      let i = 0, cx = 0, cy = 0, cmd = ''
      const ops = []
      const num = () => parseFloat(tok[i++])
      while (i < tok.length) {
        if (/[A-Z]/i.test(tok[i])) cmd = tok[i++]
        if (cmd === 'M' || cmd === 'L') { cx = num(); cy = num(); ops.push(`${P(cx, cy, tx, ty)} ${cmd === 'M' ? 'm' : 'l'}`); if (cmd === 'M') cmd = 'L' }
        else if (cmd === 'H') { cx = num(); ops.push(`${P(cx, cy, tx, ty)} l`) }
        else if (cmd === 'V') { cy = num(); ops.push(`${P(cx, cy, tx, ty)} l`) }
        else if (cmd === 'C') { const a = [num(), num(), num(), num(), num(), num()]; cx = a[4]; cy = a[5]; ops.push(`${P(a[0], a[1], tx, ty)} ${P(a[2], a[3], tx, ty)} ${P(a[4], a[5], tx, ty)} c`) }
        else if (cmd === 'Z') { ops.push('h'); cmd = '' }
        else i++
      }
      return ops.join(' ')
    }
    paths.forEach(([tx, ty, fill, d]) => {
      if (fill !== 'gradient') { this.cur.push(`${rgb(fill)} rg ${toOps(d, tx, ty)} f`); return }
      // Clip to the badge and paint vertical stripes along the color ramp.
      const nums = d.match(/-?\d*\.?\d+/g).map(Number), xs = [], n = 32
      for (let j = 0; j < nums.length; j += 2) xs.push(nums[j])
      const x0 = Math.min(...xs), x1 = Math.max(...xs), mix = t => {
        const seg = Math.min(stops.length - 2, Math.floor(t * (stops.length - 1))), u = t * (stops.length - 1) - seg
        const a = stops[seg], b = stops[seg + 1]
        return '#' + [1, 3, 5].map(o => Math.round(parseInt(a.slice(o, o + 2), 16) * (1 - u) + parseInt(b.slice(o, o + 2), 16) * u).toString(16).padStart(2, '0')).join('')
      }
      this.cur.push(`q ${toOps(d, tx, ty)} W n`)
      for (let s = 0; s < n; s++) {
        const sx = x + (tx + x0 + (x1 - x0) * s / n) * k, w = (x1 - x0) / n * k + 0.3
        this.cur.push(`${rgb(mix(s / (n - 1)))} rg ${sx.toFixed(2)} ${(this.h - y - height).toFixed(2)} ${w.toFixed(2)} ${height.toFixed(2)} re f`)
      }
      this.cur.push('Q')
    })
    return this
  }
  fit(s, maxW, size, bold) {
    s = String(s)
    if (textWidth(s, size, bold) <= maxW) return s
    while (s.length > 1 && textWidth(s + '…', size, bold) > maxW) s = s.slice(0, -1)
    return s + '…'
  }
  toBlob() {
    const objs = []
    const add = body => { objs.push(body); return objs.length }
    const catalog = add(''), pagesId = add('')
    const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
    const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>')
    const kids = this.pages.map(ops => {
      const content = ops.join('\n')
      const cId = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`)
      return add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${this.w} ${this.h}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${cId} 0 R >>`)
    })
    objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`
    objs[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map(k => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`
    let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'
    const offs = []
    objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n` })
    const xref = out.length
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}`
    out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF`
    const bytes = new Uint8Array(out.length)
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff
    return new Blob([bytes], { type: 'application/pdf' })
  }
}
