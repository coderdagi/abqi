/**
 * Minimal, valid single-page PDF generator (PDF 1.4, Helvetica).
 *
 * Used to seed real, openable PDFs so every demo document can be read in the
 * browser and downloaded as an actual `.pdf` file — no external assets needed.
 */

function esc(text: string): string {
  return text
    .replace(/[^\x20-\x7e]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

/** Wrap a long line so it stays readable inside the 612pt page width. */
function wrap(text: string, max = 78): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const next = current ? `${current} ${word}` : word
    if (next.length > max && current) {
      lines.push(current)
      current = word
    } else {
      current = next
    }
  }
  if (current) lines.push(current)
  return lines
}

export function buildPdf(title: string, paragraphs: string[]): Buffer {
  const ops: string[] = []
  ops.push(`BT /F1 22 Tf 56 756 Td (${esc(title)}) Tj ET`)
  let y = 716
  for (const paragraph of paragraphs) {
    for (const line of ['', ...wrap(paragraph)].slice(paragraph ? 0 : 1)) {
      if (y < 64) break
      if (!line) {
        y -= 12
        continue
      }
      ops.push(`BT /F1 12 Tf 56 ${y} Td (${esc(line)}) Tj ET`)
      y -= 18
    }
    y -= 8
  }
  const stream = ops.join('\n')

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
  ]

  let pdf = '%PDF-1.4\n'
  const offsets: number[] = [0]
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'))
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`
  })
  const xrefStart = Buffer.byteLength(pdf, 'latin1')
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  return Buffer.from(pdf, 'latin1')
}
