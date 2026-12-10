import type { EditorView } from 'codemirror'
import { EditorSelection } from '@codemirror/state'
import {
  SearchQuery,
  setSearchQuery,
  findNext,
  findPrevious,
  replaceNext,
  replaceAll
} from '@codemirror/search'

export interface SearchOptions {
  search: string
  replace: string
  caseSensitive: boolean
  wholeWord: boolean
  regexp: boolean
}

export interface MatchLineItem {
  from: number
  to: number
  lineNumber: number
  lineText: string
}

export function syncCmSearchQuery(
  view: EditorView | null,
  opts: SearchOptions
): { current: number; total: number } {
  if (!view) return { current: 0, total: 0 }

  const query = new SearchQuery({
    search: opts.search,
    replace: opts.replace,
    caseSensitive: opts.caseSensitive,
    wholeWord: opts.wholeWord,
    regexp: opts.regexp
  })

  view.dispatch({ effects: setSearchQuery.of(query) })

  if (!opts.search || !query.valid) {
    return { current: 0, total: 0 }
  }

  let total = 0
  let current = 0
  const selFrom = view.state.selection.main.from
  const cursor = query.getCursor(view.state)

  for (let item = cursor.next(); !item.done; item = cursor.next()) {
    total++
    if (item.value.from <= selFrom) {
      current = total
    }
    if (total >= 10000) break
  }

  return { current, total }
}

export function cmFindNext(view: EditorView | null, opts: SearchOptions) {
  if (!view) return { current: 0, total: 0 }
  syncCmSearchQuery(view, opts)
  findNext(view)
  return syncCmSearchQuery(view, opts)
}

export function cmFindPrev(view: EditorView | null, opts: SearchOptions) {
  if (!view) return { current: 0, total: 0 }
  syncCmSearchQuery(view, opts)
  findPrevious(view)
  return syncCmSearchQuery(view, opts)
}

export function cmReplaceOne(view: EditorView | null, opts: SearchOptions) {
  if (!view) return { current: 0, total: 0 }
  syncCmSearchQuery(view, opts)
  replaceNext(view)
  return syncCmSearchQuery(view, opts)
}

export function cmReplaceAll(view: EditorView | null, opts: SearchOptions) {
  if (!view) return { current: 0, total: 0 }
  syncCmSearchQuery(view, opts)
  replaceAll(view)
  return syncCmSearchQuery(view, opts)
}

export function cmClearSearch(view: EditorView | null) {
  if (!view) return
  view.dispatch({ effects: setSearchQuery.of(new SearchQuery({ search: '' })) })
}

export function cmCollectAllMatches(
  view: EditorView | null,
  opts: SearchOptions,
  maxItems = 500
): { items: MatchLineItem[]; truncated: boolean } {
  if (!view || !opts.search) return { items: [], truncated: false }

  const query = new SearchQuery({
    search: opts.search,
    replace: opts.replace,
    caseSensitive: opts.caseSensitive,
    wholeWord: opts.wholeWord,
    regexp: opts.regexp
  })

  if (!query.valid) return { items: [], truncated: false }

  const items: MatchLineItem[] = []
  let truncated = false
  const cursor = query.getCursor(view.state)

  for (let item = cursor.next(); !item.done; item = cursor.next()) {
    const { from, to } = item.value
    const line = view.state.doc.lineAt(from)
    items.push({
      from,
      to,
      lineNumber: line.number,
      lineText: line.text.trim()
    })
    if (items.length >= maxItems) {
      truncated = true
      break
    }
  }

  return { items, truncated }
}

export function cmJumpToRange(view: EditorView | null, from: number, to: number) {
  if (!view) return
  const docLen = view.state.doc.length
  const safeFrom = Math.max(0, Math.min(from, docLen))
  const safeTo = Math.max(safeFrom, Math.min(to, docLen))
  view.dispatch({
    selection: EditorSelection.single(safeFrom, safeTo),
    scrollIntoView: true
  })
  view.focus()
}