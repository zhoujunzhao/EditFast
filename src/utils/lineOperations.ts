import type { EditorView } from 'codemirror'
import {
  moveLineUp,
  moveLineDown,
  copyLineDown,
  copyLineUp,
  deleteLine
} from '@codemirror/commands'

export type LineOperationType =
  | 'move-up'
  | 'move-down'
  | 'duplicate-down'
  | 'duplicate-up'
  | 'delete'
  | 'toggle-todo'
  | 'sort-asc'
  | 'sort-desc'
  | 'sort-asc-ci'
  | 'sort-len-asc'
  | 'sort-len-desc'
  | 'reverse'
  | 'dedupe'
  | 'dedupe-consecutive'
  | 'remove-empty'
  | 'collapse-empty'
  | 'trim-whitespace'
  | 'join'

function transformLineList(lines: string[], op: LineOperationType): string[] {
  switch (op) {
    case 'sort-asc':
      return [...lines].sort((a, b) => a.localeCompare(b))
    case 'sort-desc':
      return [...lines].sort((a, b) => b.localeCompare(a))
    case 'sort-asc-ci':
      return [...lines].sort((a, b) =>
        a.localeCompare(b, undefined, { sensitivity: 'base' })
      )
    case 'sort-len-asc':
      return [...lines].sort((a, b) => a.length - b.length)
    case 'sort-len-desc':
      return [...lines].sort((a, b) => b.length - a.length)
    case 'reverse':
      return [...lines].reverse()
    case 'dedupe': {
      const seen = new Set<string>()
      const result: string[] = []
      for (const line of lines) {
        if (!seen.has(line)) {
          seen.add(line)
          result.push(line)
        }
      }
      return result
    }
    case 'dedupe-consecutive': {
      const result: string[] = []
      for (let i = 0; i < lines.length; i++) {
        if (i === 0 || lines[i] !== lines[i - 1]) {
          result.push(lines[i])
        }
      }
      return result
    }
    case 'remove-empty':
      return lines.filter((line) => line.trim().length > 0)
    case 'collapse-empty': {
      const result: string[] = []
      let prevEmpty = false
      for (const line of lines) {
        const isEmpty = line.trim().length === 0
        if (isEmpty && prevEmpty) continue
        result.push(line)
        prevEmpty = isEmpty
      }
      return result
    }
    case 'trim-whitespace':
      return lines.map((line) => line.trim())
    case 'join': {
      const nonEmpty = lines.map((l) => l.trim()).filter((l) => l.length > 0)
      return [nonEmpty.join(' ')]
    }
    default:
      return lines
  }
}

export function executeLineOperation(view: EditorView | null, op: LineOperationType): void {
  if (!view) return

  // CodeMirror 原生行命令
  if (op === 'move-up') {
    moveLineUp(view)
    view.focus()
    return
  }
  if (op === 'move-down') {
    moveLineDown(view)
    view.focus()
    return
  }
  if (op === 'duplicate-down') {
    copyLineDown(view)
    view.focus()
    return
  }
  if (op === 'duplicate-up') {
    copyLineUp(view)
    view.focus()
    return
  }
  if (op === 'delete') {
    deleteLine(view)
    view.focus()
    return
  }

  const doc = view.state.doc
  const { from, to, head } = view.state.selection.main
  const hasSelection = from !== to

  // 待办事项快速勾选：普通行 -> - [ ] ，- [ ] -> - [x] ，- [x] -> - [ ]
  if (op === 'toggle-todo') {
    const startLine = doc.lineAt(from)
    const effectiveTo = hasSelection && doc.lineAt(to).from === to ? to - 1 : to
    const endLine = doc.lineAt(effectiveTo)
    const changes: { from: number; to: number; insert: string }[] = []

    for (let ln = startLine.number; ln <= endLine.number; ln++) {
      const line = doc.line(ln)
      const text = line.text
      const todoMatch = text.match(/^(\s*[-*+]\s+\[)([ xX])(\]\s*)(.*)$/)
      let nextText: string
      if (todoMatch) {
        const nextMark = todoMatch[2] === ' ' ? 'x' : ' '
        nextText = `${todoMatch[1]}${nextMark}${todoMatch[3]}${todoMatch[4]}`
      } else {
        const listMatch = text.match(/^(\s*)(?:[-*+]\s+)?(.*)$/)
        const indent = listMatch ? listMatch[1] : ''
        const body = listMatch ? listMatch[2] : text
        nextText = `${indent}- [ ] ${body}`
      }
      if (nextText !== text) {
        changes.push({ from: line.from, to: line.to, insert: nextText })
      }
    }

    if (changes.length > 0) {
      view.dispatch({ changes })
    }
    view.focus()
    return
  }

  // 合并行：无选区时仅合并当前行与下一行（类似 Vim 的 J）
  if (op === 'join' && !hasSelection) {
    const currentLine = doc.lineAt(head)
    if (currentLine.number >= doc.lines) {
      view.focus()
      return
    }
    const nextLine = doc.line(currentLine.number + 1)
    const firstPart = currentLine.text.replace(/[ \t]+$/, '')
    const secondPart = nextLine.text.replace(/^[ \t]+/, '')
    const joined = firstPart && secondPart ? `${firstPart} ${secondPart}` : `${firstPart}${secondPart}`
    const cursorAnchor = firstPart.length > 0 ? currentLine.from + firstPart.length : currentLine.from

    view.dispatch({
      changes: { from: currentLine.from, to: nextLine.to, insert: joined },
      selection: { anchor: cursorAnchor }
    })
    view.focus()
    return
  }

  // 文本行批处理：有选区时自动扩展到完整首尾行，无选区时作用于整篇文档
  let rangeFrom = 0
  let rangeTo = doc.length

  if (hasSelection) {
    const startLine = doc.lineAt(from)
    // 若选区刚好结束在某行行首（且不是起点），不把下一行卷入
    const effectiveTo = to > from && doc.lineAt(to).from === to ? to - 1 : to
    const endLine = doc.lineAt(effectiveTo)
    rangeFrom = startLine.from
    rangeTo = endLine.to
  }

  const targetSlice = view.state.sliceDoc(rangeFrom, rangeTo)
  if (!targetSlice && op !== 'remove-empty') {
    view.focus()
    return
  }

  const lineBreak = targetSlice.includes('\r\n') ? '\r\n' : '\n'
  const rawLines = targetSlice.split(/\r\n|\r|\n/)
  const nextLines = transformLineList(rawLines, op)
  const replacedText = nextLines.join(lineBreak)

  if (replacedText !== targetSlice) {
    view.dispatch({
      changes: { from: rangeFrom, to: rangeTo, insert: replacedText },
      selection: hasSelection
        ? { anchor: rangeFrom, head: rangeFrom + replacedText.length }
        : undefined
    })
  }

  view.focus()
}
