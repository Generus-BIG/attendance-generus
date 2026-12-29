import { jsPDF } from 'jspdf'
import type { ExportSource } from './export-groups'
import { displayCode, sortedPeople } from './model'

export function groupPdf({ event, mode, doc }: ExportSource, selected: string) {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true })
  const roster = sortedPeople(event)
  const version = event.boards[mode].draft ? 'Draft' : 'Published'
  const codes = selected ? [selected] : doc.codes
  const width = pdf.internal.pageSize.width - 96
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  let y = 0,
    page = 0
  for (const code of codes) {
    const title = mode === 'fgd' ? 'FGD ' + code : displayCode(mode, code)
    function next() {
      if (page++) pdf.addPage()
      pdf.setTextColor('#475569').setFont('helvetica', 'normal').setFontSize(10)
      pdf.text(version + '   /   ' + title, 48, 44)
      pdf.text(String(page), width + 48, 44, { align: 'right' })
      pdf.setDrawColor('#cbd5e1').line(48, 55, width + 48, 55)
      y = 83
    }
    function lines(value: string, size = 11, bold = false) {
      pdf
        .setTextColor('#0f172a')
        .setFont('helvetica', bold ? 'bold' : 'normal')
        .setFontSize(size)
      const height = size * 1.5
      for (const paragraph of value.split(/\r?\n/)) {
        const unicode = /[^\x20-\x7E\xA0-\xFF]/.test(paragraph)
        const chunks: string[] = []
        if (unicode) {
          ctx.font = size + 'px sans-serif'
          let line = ''
          for (const char of paragraph) {
            if (ctx.measureText(line + char).width > width - 2) {
              chunks.push(line)
              line = ''
            }
            line += char
          }
          chunks.push(line)
        } else chunks.push(...pdf.splitTextToSize(paragraph, width))
        for (const line of chunks) {
          if (y + height > 800) {
            next()
            pdf
              .setTextColor('#0f172a')
              .setFont('helvetica', bold ? 'bold' : 'normal')
              .setFontSize(size)
          }
          if (unicode) {
            canvas.width = width * 3
            canvas.height = height * 3
            ctx.scale(3, 3)
            ctx.font = size + 'px sans-serif'
            ctx.fillStyle = '#0f172a'
            ctx.fillText(line, 0, size)
            pdf.addImage(canvas, 'PNG', 48, y - size, width, height)
          } else pdf.text(line, 48, y)
          y += height
        }
      }
    }
    function section(label: string) {
      if (y > 744) next()
      y += 12
      lines(label, 13, true)
    }
    next()
    lines(title, 22, true)
    lines(event.config.title, 12)
    const members = roster.filter((p) => doc.members[p.id] === code)
    section('PIC')
    lines(
      roster
        .filter((p) => doc.pics[p.id] === code)
        .map((p) => p.name)
        .join(', ') || 'Unassigned'
    )
    section('Members (' + members.length + ')')
    members.forEach((p, i) =>
      lines(
        i +
          1 +
          '.  ' +
          p.name +
          '   /   ' +
          [p.category, p.origin].filter(Boolean).join('  /  ')
      )
    )
    if (mode === 'fgd' && code.startsWith('G')) {
      section('Case study')
      lines(doc.materials?.[code]?.caseStudy || 'Not added yet')
      section('Discussion questions')
      lines(doc.materials?.[code]?.questions || 'Not added yet')
    }
  }
  pdf.save(
    mode + '-' + (selected || 'groups') + '-' + version.toLowerCase() + '.pdf'
  )
}
