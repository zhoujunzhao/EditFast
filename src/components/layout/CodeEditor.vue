<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { EditorView, basicSetup } from 'codemirror'
import { indentUnit } from '@codemirror/language'
import { EditorState, Compartment, Prec, type Extension } from '@codemirror/state'
import { keymap, rectangularSelection, crosshairCursor, highlightWhitespace } from '@codemirror/view'
import {
  undo as cmUndo,
  redo as cmRedo,
  selectAll as cmSelectAll,
  undoDepth,
  redoDepth,
  indentWithTab
} from '@codemirror/commands'
import { search, highlightSelectionMatches } from '@codemirror/search'
import { oneDark } from '@codemirror/theme-one-dark'
import { writeText, readText } from '@tauri-apps/plugin-clipboard-manager'
import {
  UndoIcon, RedoIcon, Scissors, CopyIcon, ClipboardPaste, ClipboardList, TextSelect, SaveIcon, X, Rows3, ArrowUp,
  ArrowDown, CopyPlus, Trash2, ArrowUpAZ, ArrowDownZA, ArrowUpNarrowWide, ArrowDownWideNarrow, ArrowUpDown,
  ListChecks, ListMinus, Eraser, FoldVertical, Space, WrapText, CalendarClock, CheckSquare
} from '@lucide/vue'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import {
  type SearchOptions,
  type MatchLineItem,
  syncCmSearchQuery,
  cmFindNext,
  cmFindPrev,
  cmReplaceOne,
  cmReplaceAll,
  cmClearSearch,
  cmCollectAllMatches,
  cmJumpToRange
} from '@/utils/cmSearchHelper'
import {
  detectLanguageByFileName,
  getLanguageExtensionById,
  type EditorLanguage
} from '@/utils/languageHelper'
import { useAppSettings, resolveIndentForLanguage } from '@/composables/useAppSettings'
import {
  transformTextCase, formatCurrentDateTimePreset, evaluateSelectionMath,
  type CaseTransformMode, type DateTimeFormatPreset, type SelectionCalcResult
} from '@/utils/textTools'
import { EDITOR_LIGHT_MODE_SIZE } from '@/utils/fileLimits'
import { formatCodeSmart } from '@/utils/codeFormatter'
import { executeLineOperation, type LineOperationType } from '@/utils/lineOperations'
import { recordClipboardText } from '@/composables/useClipboardHistory'

let isProgrammaticScroll = false
let scrollUnlockRaf = 0
const menuNow = ref(new Date())

export interface CursorStats {
  line: number
  col: number
  sel: number
  totalLines: number
  calc?: SelectionCalcResult | null
}

export type { SearchOptions, MatchLineItem, LineOperationType, DateTimeFormatPreset }

const indentCompartment = new Compartment()

const buildIndentExtension = (lang: EditorLanguage): Extension => {
  const style = resolveIndentForLanguage(lang)
  const unit = style === 'tab' ? '\t' : style === '4' ? '    ' : '  '
  return [indentUnit.of(unit), EditorState.tabSize.of(style === '2' ? 2 : 4)]
}

const goToLine = (lineNumber: number) => {
  if (!view) return
  const clamped = Math.max(1, Math.min(Math.floor(lineNumber), view.state.doc.lines))
  const lineInfo = view.state.doc.line(clamped)
  view.dispatch({
    selection: { anchor: lineInfo.from },
    scrollIntoView: true
  })
  view.focus()
}

const props = defineProps<{
  modelValue: string
  fileName: string
  language?: EditorLanguage
  pinned?: boolean
  readonly?: boolean
  lineEnding?: 'CRLF' | 'LF'
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'cursor-change', stats: CursorStats): void
  (e: 'scroll-ratio', ratio: number): void
  (e: 'save'): void
  (e: 'close-tab'): void
  (e: 'open-clipboard-history'): void
}>()

const { t } = useI18n()
const { appSettings } = useAppSettings()
const editorContainer = ref<HTMLElement | null>(null)
const hasSelection = ref(false)
const canUndo = ref(false)
const canRedo = ref(false)
let view: EditorView | null = null

const themeCompartment = new Compartment()
const fontCompartment = new Compartment()
const wrapCompartment = new Compartment()
const whitespaceCompartment = new Compartment()
const buildFontTheme = (fontFamily: string, fontSize: number): Extension =>
    EditorView.theme({
      '&': { height: '100%', maxHeight: '100%', fontSize: `${fontSize}px` },
      '.cm-scroller': {
        height: '100%',
        overflow: 'auto',
        fontFamily
      },
      '.cm-gutters': {
        backgroundColor: 'var(--background)',
        color: 'var(--muted-foreground)',
        borderRight: '1px solid var(--border)',
        zIndex: '1'
      },
      '.cm-activeLineGutter': {
        backgroundColor: 'var(--muted)'
      }
    })

const buildThemeExtension = (theme: 'light' | 'dark'): Extension =>
    theme === 'dark' ? oneDark : []

const buildWrapExtension = (wordWrap: boolean, isLargeFile: boolean): Extension =>
    !isLargeFile && wordWrap ? EditorView.lineWrapping : []

const buildWhitespaceExtension = (show: boolean | undefined, isLargeFile: boolean): Extension =>
    !isLargeFile && show ? [highlightWhitespace()] : []

const emitCursorStats = (targetView: EditorView | null) => {
  if (!targetView) return
  const state = targetView.state
  const main = state.selection.main
  const lineObj = state.doc.lineAt(main.head)
  let sel = 0
  const slices: string[] = []
  for (const range of state.selection.ranges) {
    const len = Math.abs(range.to - range.from)
    sel += len
    if (len > 0 && sel <= 200_000) {
      slices.push(state.sliceDoc(range.from, range.to))
    }
  }
  const calc = slices.length > 0 ? evaluateSelectionMath(slices.join('\n')) : null
  emit('cursor-change', {
    line: lineObj.number,
    col: main.head - lineObj.from + 1,
    sel,
    totalLines: state.doc.lines,
    calc
  })
}

const appendCalcResult = (formattedVal: string, mode: 'expression' | 'sum') => {
  if (!view || props.readonly || !formattedVal) return
  const main = view.state.selection.main
  const endPos = main.to
  const insertStr = mode === 'expression' ? ` = ${formattedVal}` : `\n${formattedVal}`
  view.dispatch({
    changes: { from: endPos, to: endPos, insert: insertStr },
    selection: { anchor: endPos + insertStr.length },
    scrollIntoView: true
  })
  view.focus()
}

const initEditor = () => {
  if (!editorContainer.value) return
  if (view) view.destroy()

  const docText = props.modelValue ?? ''
  const isLargeFile = docText.length > EDITOR_LIGHT_MODE_SIZE
  const resolvedLang = props.language || detectLanguageByFileName(props.fileName)

  const extensions: Extension[] = [
    Prec.highest(
        keymap.of([
          { key: 'Mod-f', run: () => false, preventDefault: true },
          { key: 'Mod-h', run: () => false, preventDefault: true }
        ])
    ),
    keymap.of([indentWithTab]),
    basicSetup,
    search({ top: true }),
    rectangularSelection(),
    crosshairCursor(),
    ...(isLargeFile ? [] : [
      highlightSelectionMatches({ minSelectionLength: 2, highlightWordAroundCursor: false }),
      ...getLanguageExtensionById(resolvedLang)
    ]),
    ...(props.readonly ? [EditorState.readOnly.of(true), EditorView.editable.of(false)] : []),
    wrapCompartment.of(buildWrapExtension(appSettings.wordWrap, isLargeFile)),
    themeCompartment.of(buildThemeExtension(appSettings.theme)),
    fontCompartment.of(buildFontTheme(appSettings.fontFamily, appSettings.fontSize)),
    whitespaceCompartment.of(buildWhitespaceExtension(appSettings.showWhitespace, isLargeFile)),
    indentCompartment.of(buildIndentExtension(resolvedLang)),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        emit('update:modelValue', update.state.doc.toString())
      }
      if (update.docChanged || update.selectionSet) {
        emitCursorStats(update.view)
      }
    }),
    EditorView.domEventHandlers({
      copy: (_, editorView) => {
        const { from, to } = editorView.state.selection.main
        if (from !== to) recordClipboardText(editorView.state.sliceDoc(from, to))
      },
      cut: (_, editorView) => {
        const { from, to } = editorView.state.selection.main
        if (from !== to) recordClipboardText(editorView.state.sliceDoc(from, to))
      }
    })
  ]

  view = new EditorView({
    state: EditorState.create({
      doc: docText,
      extensions
    }),
    parent: editorContainer.value
  })
  emitCursorStats(view)
}

const handleContainerScroll = (e: Event) => {
  if (isProgrammaticScroll || !view) return
  const target = e.target instanceof HTMLElement ? e.target : view.scrollDOM
  const maxScroll = target.scrollHeight - target.clientHeight
  if (maxScroll <= 0) return
  const ratio = target.scrollTop / maxScroll
  emit('scroll-ratio', Math.min(1, Math.max(0, ratio)))
}

watch(
    () => appSettings.languageIndents,
    () => {
      if (!view) return
      const resolvedLang = props.language || detectLanguageByFileName(props.fileName)
      view.dispatch({
        effects: indentCompartment.reconfigure(buildIndentExtension(resolvedLang))
      })
    },
    { deep: true }
)

onMounted(() => {
  initEditor()
  editorContainer.value?.addEventListener('scroll', handleContainerScroll, { capture: true, passive: true })
})

onBeforeUnmount(() => {
  editorContainer.value?.removeEventListener('scroll', handleContainerScroll, { capture: true })
  view?.destroy()
})

watch(() => props.language, () => initEditor())

watch(
    () => appSettings.theme,
    (newTheme) => {
      view?.dispatch({
        effects: themeCompartment.reconfigure(buildThemeExtension(newTheme))
      })
    }
)

watch(
    () => [appSettings.fontFamily, appSettings.fontSize] as const,
    ([newFamily, newSize]) => {
      view?.dispatch({
        effects: fontCompartment.reconfigure(buildFontTheme(newFamily, newSize))
      })
    }
)

watch(
    () => appSettings.wordWrap,
    (newWrap) => {
      if (!view) return
      const isLargeFile = view.state.doc.length > EDITOR_LIGHT_MODE_SIZE
      view.dispatch({
        effects: wrapCompartment.reconfigure(buildWrapExtension(newWrap, isLargeFile))
      })
    }
)

watch(
    () => props.modelValue,
    (newVal) => {
      const safeVal = newVal ?? ''
      if (!view) {
        initEditor()
        return
      }
      if (safeVal !== view.state.doc.toString()) {
        if (view.state.doc.length === 0 && safeVal.length > EDITOR_LIGHT_MODE_SIZE) {
          initEditor()
          return
        }
        view.dispatch({
          changes: { from: 0, to: view.state.doc.length, insert: safeVal }
        })
      }
    },
    { flush: 'post' }
)

watch(
    () => appSettings.showWhitespace,
    (newShow) => {
      if (!view) return
      const isLargeFile = view.state.doc.length > EDITOR_LIGHT_MODE_SIZE
      view.dispatch({
        effects: whitespaceCompartment.reconfigure(buildWhitespaceExtension(newShow, isLargeFile))
      })
    }
)

watch(() => props.readonly, () => initEditor())

const focus = () => view?.focus()
const refreshLayout = () => view?.requestMeasure()
const undo = () => { if (view) { cmUndo(view); view.focus() } }
const redo = () => { if (view) { cmRedo(view); view.focus() } }

const getSelectedText = () => {
  if (!view) return ''
  const { from, to } = view.state.selection.main
  return view.state.sliceDoc(from, to)
}

const handleContextMenuOpen = (isOpen: boolean) => {
  if (isOpen) {
    menuNow.value = new Date()
    if (view) {
      const { from, to } = view.state.selection.main
      hasSelection.value = from !== to
      canUndo.value = undoDepth(view.state) > 0
      canRedo.value = redoDepth(view.state) > 0
    }
  }
}

const selectAll = () => {
  if (view) {
    cmSelectAll(view)
    view.focus()
  }
}

const copy = async () => {
  if (!view) return
  const text = getSelectedText()
  if (text) {
    await writeText(text)
    recordClipboardText(text)
  }
  view.focus()
}

const cut = async () => {
  if (!view) return
  const { from, to } = view.state.selection.main
  if (from === to) { view.focus(); return }
  const text = view.state.sliceDoc(from, to)
  await writeText(text)
  recordClipboardText(text)
  view.dispatch({ changes: { from, to, insert: '' }, selection: { anchor: from } })
  view.focus()
}

const paste = async () => {
  if (!view) return
  try {
    const text = await readText()
    if (!text) return
    recordClipboardText(text)
    const { from, to } = view.state.selection.main
    view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length } })
  } finally {
    view.focus()
  }
}

const transformCase = (mode: CaseTransformMode) => {
  if (!view) return
  const { from, to } = view.state.selection.main
  if (from !== to) {
    const selected = view.state.sliceDoc(from, to)
    const converted = transformTextCase(selected, mode)
    view.dispatch({
      changes: { from, to, insert: converted },
      selection: { anchor: from, head: from + converted.length }
    })
  } else {
    const fullText = view.state.doc.toString()
    if (!fullText) return
    const converted = transformTextCase(fullText, mode)
    if (converted !== fullText) {
      view.dispatch({
        changes: { from: 0, to: fullText.length, insert: converted }
      })
    }
  }
  view.focus()
}

const runLineOperation = (op: LineOperationType) => {
  if (!view || props.readonly) return
  executeLineOperation(view, op)
}

const duplicateLines = () => runLineOperation('duplicate-down')
const deleteLines = () => runLineOperation('delete')

const insertDateTime = (preset: DateTimeFormatPreset = 'datetime') => {
  if (!view || props.readonly) return
  const text = formatCurrentDateTimePreset(preset)
  const { from, to } = view.state.selection.main
  view.dispatch({
    changes: { from, to, insert: text },
    selection: { anchor: from + text.length },
    scrollIntoView: true
  })
  view.focus()
}

const formatCode = async (): Promise<'cli' | 'builtin' | null> => {
  if (!view || props.readonly) return null
  const resolvedLang = props.language || detectLanguageByFileName(props.fileName)
  const { from, to } = view.state.selection.main
  const hasSel = from !== to
  const targetText = hasSel ? view.state.sliceDoc(from, to) : view.state.doc.toString()
  if (!targetText.trim()) return null

  const { formatted, engine } = await formatCodeSmart(targetText, resolvedLang)
  if (formatted !== targetText) {
    view.dispatch({
      changes: hasSel
          ? { from, to, insert: formatted }
          : { from: 0, to: targetText.length, insert: formatted },
      selection: hasSel ? { anchor: from, head: from + formatted.length } : undefined
    })
  }
  view.focus()
  return engine
}

const setScrollRatio = (ratio: number) => {
  if (!view) return
  const el = view.scrollDOM
  const maxScroll = el.scrollHeight - el.clientHeight
  if (maxScroll <= 0) return
  isProgrammaticScroll = true
  el.scrollTop = Math.min(1, Math.max(0, ratio)) * maxScroll
  if (scrollUnlockRaf) cancelAnimationFrame(scrollUnlockRaf)
  scrollUnlockRaf = requestAnimationFrame(() => {
    isProgrammaticScroll = false
    scrollUnlockRaf = 0
  })
}

const insertTextAtCursor = (text: string) => {
  if (!view || props.readonly || !text) return
  const { from, to } = view.state.selection.main
  view.dispatch({
    changes: { from, to, insert: text },
    selection: { anchor: from + text.length },
    scrollIntoView: true
  })
  view.focus()
}

defineExpose({
  focus, undo, redo, cut, copy, paste, selectAll, transformCase,
  runLineOperation, duplicateLines, deleteLines, goToLine, insertDateTime,
  getSelectedText, insertTextAtCursor, appendCalcResult,
  refreshLayout, setScrollRatio, formatCode,
  syncSearchQuery: (opts: SearchOptions) => syncCmSearchQuery(view, opts),
  execFindNext: (opts: SearchOptions) => cmFindNext(view, opts),
  execFindPrev: (opts: SearchOptions) => cmFindPrev(view, opts),
  execReplaceOne: (opts: SearchOptions) => cmReplaceOne(view, opts),
  execReplaceAll: (opts: SearchOptions) => cmReplaceAll(view, opts),
  clearSearch: () => cmClearSearch(view),
  collectAllMatches: (opts: SearchOptions) => cmCollectAllMatches(view, opts),
  jumpToMatchRange: (from: number, to: number) => cmJumpToRange(view, from, to)
})
</script>
<template>
  <ContextMenu @update:open="handleContextMenuOpen">
    <ContextMenuTrigger class="block h-full flex-1 min-w-0 overflow-hidden">
      <div
          ref="editorContainer"
          :data-show-whitespace="appSettings.showWhitespace ? 'true' : undefined"
          :data-line-ending="lineEnding || 'CRLF'"
          class="h-full w-full overflow-hidden bg-background select-text"
      />
    </ContextMenuTrigger>

    <!--回退/重做-->
    <ContextMenuContent class="min-w-48 w-max rounded-none">
      <ContextMenuItem class="rounded-none text-xs" :disabled="!canUndo" @click="undo">
        <UndoIcon class="h-3.5 w-3.5" />
        <span>{{ t('topMenu.edit.undo') }}</span>
        <ContextMenuShortcut>Ctrl+Z</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuItem class="rounded-none text-xs" :disabled="!canRedo" @click="redo">
        <RedoIcon class="h-3.5 w-3.5" />
        <span>{{ t('topMenu.edit.redo') }}</span>
        <ContextMenuShortcut>Ctrl+Y</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuSeparator />

      <!--剪切/复制/粘贴-->
      <ContextMenuItem class="rounded-none text-xs" :disabled="!hasSelection || !!readonly" @click="cut">
        <Scissors class="h-3.5 w-3.5" />
        <span>{{ t('topMenu.edit.cut') }}</span>
        <ContextMenuShortcut>Ctrl+X</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuItem class="rounded-none text-xs" :disabled="!hasSelection" @click="copy">
        <CopyIcon class="h-3.5 w-3.5" />
        <span>{{ t('topMenu.edit.copy') }}</span>
        <ContextMenuShortcut>Ctrl+C</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly" @click="paste">
        <ClipboardPaste class="h-3.5 w-3.5" />
        <span>{{ t('topMenu.edit.paste') }}</span>
        <ContextMenuShortcut>Ctrl+V</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly" @click="emit('open-clipboard-history')">
        <ClipboardList class="h-3.5 w-3.5" />
        <span>{{ t('topMenu.edit.clipboardHistory') }}</span>
        <ContextMenuShortcut>Ctrl+Shift+V</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuSeparator />

      <!--全选-->
      <ContextMenuItem class="rounded-none text-xs" :disabled="!modelValue" @click="selectAll">
        <TextSelect class="h-3.5 w-3.5" />
        <span>{{ t('topMenu.edit.selectAll') }}</span>
        <ContextMenuShortcut>Ctrl+A</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuSeparator />

      <!--行操作-->
      <ContextMenuSub>
        <ContextMenuSubTrigger :disabled="!!readonly" class="rounded-none text-xs gap-2">
          <Rows3 class="h-3.5 w-3.5 text-muted-foreground" />
          <span>{{ t('topMenu.edit.lineOps') }}</span>
        </ContextMenuSubTrigger>
        <ContextMenuSubContent class="w-56 rounded-none">
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly" @click="runLineOperation('move-up')">
            <ArrowUp class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.edit.moveLineUp') }}</span>
            <ContextMenuShortcut>Alt+↑</ContextMenuShortcut>
          </ContextMenuItem>
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly" @click="runLineOperation('move-down')">
            <ArrowDown class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.edit.moveLineDown') }}</span>
            <ContextMenuShortcut>Alt+↓</ContextMenuShortcut>
          </ContextMenuItem>
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly" @click="runLineOperation('duplicate-down')">
            <CopyPlus class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.edit.duplicateLine') }}</span>
          </ContextMenuItem>
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly" @click="runLineOperation('duplicate-up')">
            <CopyPlus class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.edit.duplicateLineUp') }}</span>
          </ContextMenuItem>
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly" @click="runLineOperation('delete')">
            <Trash2 class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.edit.deleteLine') }}</span>
            <ContextMenuShortcut>Ctrl+D</ContextMenuShortcut>
          </ContextMenuItem>

          <ContextMenuSeparator />

          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly || !modelValue" @click="runLineOperation('sort-asc')">
            <ArrowUpAZ class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.edit.sortLinesAsc') }}</span>
          </ContextMenuItem>
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly || !modelValue" @click="runLineOperation('sort-desc')">
            <ArrowDownZA class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.edit.sortLinesDesc') }}</span>
          </ContextMenuItem>
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly || !modelValue" @click="runLineOperation('sort-asc-ci')">
            <ArrowUpAZ class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.edit.sortLinesAscCi') }}</span>
          </ContextMenuItem>
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly || !modelValue" @click="runLineOperation('sort-len-asc')">
            <ArrowUpNarrowWide class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.edit.sortLinesLenAsc') }}</span>
          </ContextMenuItem>
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly || !modelValue" @click="runLineOperation('sort-len-desc')">
            <ArrowDownWideNarrow class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.edit.sortLinesLenDesc') }}</span>
          </ContextMenuItem>
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly || !modelValue" @click="runLineOperation('reverse')">
            <ArrowUpDown class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.edit.reverseLines') }}</span>
          </ContextMenuItem>

          <ContextMenuSeparator />

          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly || !modelValue" @click="runLineOperation('dedupe')">
            <ListChecks class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.edit.dedupeLines') }}</span>
          </ContextMenuItem>
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly || !modelValue" @click="runLineOperation('dedupe-consecutive')">
            <ListMinus class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.edit.dedupeConsecutiveLines') }}</span>
          </ContextMenuItem>
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly || !modelValue" @click="runLineOperation('remove-empty')">
            <Eraser class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.edit.removeEmptyLines') }}</span>
          </ContextMenuItem>
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly || !modelValue" @click="runLineOperation('collapse-empty')">
            <FoldVertical class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.edit.collapseEmptyLines') }}</span>
          </ContextMenuItem>
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly || !modelValue" @click="runLineOperation('trim-whitespace')">
            <Space class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.edit.trimLineWhitespace') }}</span>
          </ContextMenuItem>
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly || !modelValue" @click="runLineOperation('join')">
            <WrapText class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.edit.joinLines') }}</span>
          </ContextMenuItem>
        </ContextMenuSubContent>
      </ContextMenuSub>
      <ContextMenuSeparator />

      <!--日期时间-->
      <ContextMenuSub>
        <ContextMenuSubTrigger :disabled="!!readonly" class="rounded-none text-xs gap-2">
          <CalendarClock class="h-3.5 w-3.5 text-muted-foreground" />
          <span>{{ t('topMenu.edit.insertDateTime') }}</span>
        </ContextMenuSubTrigger>
        <ContextMenuSubContent class="w-60 rounded-none">
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly" @click="insertDateTime('datetime')">
            <span>{{ formatCurrentDateTimePreset('datetime', menuNow) }}</span>
            <ContextMenuShortcut>F5</ContextMenuShortcut>
          </ContextMenuItem>
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly" @click="insertDateTime('date')">
            <span>{{ formatCurrentDateTimePreset('date', menuNow) }}</span>
          </ContextMenuItem>
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly" @click="insertDateTime('time')">
            <span>{{ formatCurrentDateTimePreset('time', menuNow) }}</span>
          </ContextMenuItem>
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly" @click="insertDateTime('datetime-slash')">
            <span>{{ formatCurrentDateTimePreset('datetime-slash', menuNow) }}</span>
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly" @click="insertDateTime('date-cn')">
            <span>{{ formatCurrentDateTimePreset('date-cn', menuNow) }}</span>
          </ContextMenuItem>
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly" @click="insertDateTime('datetime-cn')">
            <span>{{ formatCurrentDateTimePreset('datetime-cn', menuNow) }}</span>
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly" @click="insertDateTime('compact')">
            <span>{{ formatCurrentDateTimePreset('compact', menuNow) }}</span>
          </ContextMenuItem>
          <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly" @click="insertDateTime('iso')">
            <span>{{ formatCurrentDateTimePreset('iso', menuNow) }}</span>
          </ContextMenuItem>
        </ContextMenuSubContent>
      </ContextMenuSub>
      <ContextMenuSeparator />

      <ContextMenuItem class="rounded-none text-xs whitespace-nowrap gap-4" :disabled="!!readonly" @click="runLineOperation('toggle-todo')">
        <CheckSquare class="h-3.5 w-3.5" />
        <span>{{ t('topMenu.edit.toggleTodo') }}</span>
        <ContextMenuShortcut>Ctrl+Enter</ContextMenuShortcut>
      </ContextMenuItem>
      <ContextMenuSeparator />

      <!--保存-->
      <ContextMenuItem class="rounded-none text-xs" :disabled="!!readonly" @click="emit('save')">
        <SaveIcon class="h-3.5 w-3.5" />
        <span>{{ t('topMenu.file.save') }}</span>
        <ContextMenuShortcut>Ctrl+S</ContextMenuShortcut>
      </ContextMenuItem>

      <ContextMenuItem
          class="rounded-none text-xs"
          :disabled="!!pinned"
          @click="emit('close-tab')"
      >
        <X class="h-3.5 w-3.5" />
        <span>{{ t('tabs.closeCurrent') }}</span>
      </ContextMenuItem>

    </ContextMenuContent>
  </ContextMenu>
</template>
