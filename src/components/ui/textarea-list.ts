const BULLET_MARKERS = ['•', '◦', '▪']
const INDENT_WIDTH = 4
const MARKER_GAP = '  '

type ListKey = ' ' | 'Enter' | 'Tab'

interface TextEdit {
  start: number
  end: number
  text: string
  caret?: number
}

function getListEdit(
  value: string,
  caret: number,
  key: ListKey,
  indentDirection: number
): TextEdit | undefined {
  const lineStart = value.slice(0, caret).lastIndexOf('\n') + 1
  const nextLine = value.indexOf('\n', caret)
  const lineEnd = nextLine === -1 ? value.length : nextLine
  const line = value.slice(lineStart, lineEnd)

  if (key === ' ') {
    const trigger = /^([ \t]*)([-*]|\d+\.)$/.exec(value.slice(lineStart, caret))
    if (!trigger) return
    const [, indent, marker] = trigger
    const extraSpace =
      value.slice(caret, lineEnd).match(/^[ \t]*/)?.[0].length ?? 0
    const displayMarker = marker.endsWith('.') ? marker : BULLET_MARKERS[0]
    return {
      start: lineStart,
      end: caret + extraSpace,
      text: `${indent}${displayMarker}${MARKER_GAP}`,
    }
  }

  const match = /^([ \t]*)([-*•◦▪]|\d+\.)[ \t]+/.exec(line)
  if (!match) return
  const [prefix, indent, marker] = match
  const prefixEnd = lineStart + prefix.length
  const isNumbered = marker.endsWith('.')
  const level = Math.min(Math.floor(indent.length / INDENT_WIDTH), 2)

  if (key === 'Tab') {
    const nextLevel = level + indentDirection
    if (isNumbered || !indentDirection || nextLevel < 0 || nextLevel > 2) return
    const text = `${' '.repeat(nextLevel * INDENT_WIDTH)}${BULLET_MARKERS[nextLevel]}${MARKER_GAP}`
    return {
      start: lineStart,
      end: prefixEnd,
      text,
      caret: lineStart + text.length + Math.max(0, caret - prefixEnd),
    }
  }

  if (caret < prefixEnd) return
  if (!line.slice(prefix.length).trim()) {
    return { start: lineStart, end: lineEnd, text: '' }
  }

  const displayMarker =
    marker === '-' || marker === '*' ? BULLET_MARKERS[level] : marker
  let nextMarker = displayMarker
  if (isNumbered) {
    const nextNumber = Number(marker.slice(0, -1)) + 1
    if (!Number.isSafeInteger(nextNumber)) return
    nextMarker = `${nextNumber}.`
  }
  const continued = `\n${indent}${nextMarker}${MARKER_GAP}`
  const displayPrefix = `${indent}${displayMarker}${MARKER_GAP}`
  if (prefix === displayPrefix)
    return { start: caret, end: caret, text: continued }
  return {
    start: lineStart,
    end: caret,
    text: `${displayPrefix}${value.slice(prefixEnd, caret)}${continued}`,
  }
}

export function editTextareaList(
  textarea: HTMLTextAreaElement,
  key: ListKey,
  indentDirection = 0
): boolean {
  const { value, selectionStart, selectionEnd, maxLength } = textarea
  if (
    textarea.readOnly ||
    textarea.disabled ||
    selectionStart !== selectionEnd
  ) {
    return false
  }
  const edit = getListEdit(value, selectionStart, key, indentDirection)
  if (!edit) return false

  const { start, end, text, caret = start + text.length } = edit
  if (
    maxLength >= 0 &&
    value.length - (end - start) + text.length > maxLength
  ) {
    return false
  }

  const doc = textarea.ownerDocument
  textarea.setSelectionRange(start, end)
  // Native edits preserve undo. setRangeText is the fallback for unsupported commands.
  const editedNatively =
    doc.activeElement === textarea &&
    (text
      ? doc.execCommand?.('insertText', false, text)
      : doc.execCommand?.('delete'))
  if (!editedNatively) {
    textarea.setRangeText(text, start, end, 'end')
    textarea.dispatchEvent(
      new Event('input', { bubbles: true, composed: true })
    )
  }
  textarea.setSelectionRange(caret, caret)
  return true
}
