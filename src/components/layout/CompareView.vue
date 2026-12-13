<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { EditorView, basicSetup } from 'codemirror'
import { rectangularSelection, crosshairCursor, highlightWhitespace } from '@codemirror/view'
import { EditorState, type Extension } from '@codemirror/state'
import { highlightSelectionMatches } from '@codemirror/search'
import { MergeView, goToNextChunk, goToPreviousChunk } from '@codemirror/merge'
import { oneDark } from '@codemirror/theme-one-dark'
import { ArrowLeftRight, ArrowUp, ArrowDown, Link2, GitCompare, X } from '@lucide/vue'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Button } from '@/components/ui/button'
import { useAppSettings } from '@/composables/useAppSettings'
import { getLanguageExtensionById } from '@/utils/languageHelper'
import { EDITOR_LIGHT_MODE_SIZE } from '@/utils/fileLimits'
import type { TabItem } from '@/utils/tabCache'

const props = defineProps<{
  tabs: TabItem[]
  initialLeftId: string
  initialRightId?: string
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'update-tab', tabId: string, content: string): void
}>()

const { t } = useI18n()
const { appSettings } = useAppSettings()

const leftTabId = ref(props.initialLeftId)
const rightTabId = ref('')
const syncScroll = ref(true)
const diffHighlight = ref(true)
const diffChunkCount = ref(0)

const containerRef = ref<HTMLElement | null>(null)
let mergeView: MergeView | null = null
let leftView: EditorView | null = null
let rightView: EditorView | null = null
let isSyncingScroll = false
const leftPanePercent = ref(50)
const isResizingCompare = ref(false)

const applyCompareSplitWidth = (percent: number) => {
  leftPanePercent.value = percent
  const container = containerRef.value
  if (!container) return

  // 差异高亮模式 (MergeView)
  const mergeEditors = container.querySelectorAll<HTMLElement>('.cm-mergeViewEditors > .cm-mergeViewEditor')
  if (mergeEditors.length === 2) {
    mergeEditors[0].style.setProperty('flex', 'none', 'important')
    mergeEditors[0].style.setProperty('width', `${percent}%`, 'important')
    mergeEditors[1].style.setProperty('flex', '1 1 0%', 'important')
    mergeEditors[1].style.setProperty('width', 'auto', 'important')
    mergeEditors[1].style.setProperty('min-width', '0', 'important')
  }

  // 普通并排模式
  const plainLeft = container.querySelector<HTMLElement>('.compare-left-pane')
  if (plainLeft) {
    plainLeft.style.setProperty('flex', 'none', 'important')
    plainLeft.style.setProperty('width', `${percent}%`, 'important')
  }
}

const startResizeCompare = (e: PointerEvent) => {
  e.preventDefault()
  const handle = e.currentTarget as HTMLElement | null
  const container = containerRef.value
  if (!handle || !container) return

  handle.setPointerCapture(e.pointerId)
  isResizingCompare.value = true

  const onPointerMove = (moveEvent: PointerEvent) => {
    const rect = container.getBoundingClientRect()
    if (rect.width <= 0) return
    const ratio = ((moveEvent.clientX - rect.left) / rect.width) * 100
    const clamped = Math.min(80, Math.max(20, Number(ratio.toFixed(1))))
    applyCompareSplitWidth(clamped)
  }

  const onPointerUp = (upEvent: PointerEvent) => {
    if (handle.hasPointerCapture(upEvent.pointerId)) {
      handle.releasePointerCapture(upEvent.pointerId)
    }
    isResizingCompare.value = false
    handle.removeEventListener('pointermove', onPointerMove)
    handle.removeEventListener('pointerup', onPointerUp)
    mergeView?.a.requestMeasure()
    mergeView?.b.requestMeasure()
    leftView?.requestMeasure()
    rightView?.requestMeasure()
  }

  handle.addEventListener('pointermove', onPointerMove)
  handle.addEventListener('pointerup', onPointerUp)
}

const resetCompareSplit = () => {
  applyCompareSplitWidth(50)
  requestAnimationFrame(() => {
    mergeView?.a.requestMeasure()
    mergeView?.b.requestMeasure()
    leftView?.requestMeasure()
    rightView?.requestMeasure()
  })
}

const createResizerHandle = () => {
  const handle = document.createElement('div')
  handle.setAttribute('role', 'separator')
  handle.className = 'w-1.5 shrink-0 cursor-col-resize bg-border/60 hover:bg-primary/60 active:bg-primary transition-colors z-10'
  handle.addEventListener('pointerdown', startResizeCompare)
  handle.addEventListener('dblclick', resetCompareSplit)
  return handle
}


const leftTab = computed(() => props.tabs.find(item => item.id === leftTabId.value) || null)
const rightTab = computed(() => props.tabs.find(item => item.id === rightTabId.value) || null)

const syncInitialSides = () => {
  leftTabId.value = props.initialLeftId
  if (props.initialRightId && props.tabs.some(t => t.id === props.initialRightId)) {
    rightTabId.value = props.initialRightId
  } else if (props.tabs.length > 1) {
    const other = props.tabs.find(item => item.id !== leftTabId.value)
    rightTabId.value = other ? other.id : props.tabs[0].id
  } else if (props.tabs.length === 1) {
    rightTabId.value = props.tabs[0].id
  }
}

syncInitialSides()

watch(
    () => [props.initialLeftId, props.initialRightId],
    () => syncInitialSides()
)

const updateChunkCount = () => {
  diffChunkCount.value = mergeView ? mergeView.chunks.length : 0
}

const buildBaseExtensions = (tab: TabItem | null, onDocChange?: (val: string) => void): Extension[] => {
  const docText = tab?.content ?? ''
  const isLarge = docText.length > EDITOR_LIGHT_MODE_SIZE
  const readonly = Boolean(tab?.isLargePreview)

  return [
    basicSetup,
    rectangularSelection(),
    crosshairCursor(),
    ...(isLarge
        ? []
        : [
          highlightSelectionMatches({ minSelectionLength: 2, highlightWordAroundCursor: false }),
          ...getLanguageExtensionById(tab?.language || 'plaintext')
        ]),
    ...(readonly ? [EditorState.readOnly.of(true), EditorView.editable.of(false)] : []),
    ...(!isLarge && appSettings.wordWrap ? [EditorView.lineWrapping] : []),
    ...(appSettings.theme === 'dark' ? [oneDark] : []),
    ...(!isLarge && appSettings.showWhitespace ? [highlightWhitespace()] : []),
    EditorView.theme({
      '&': { height: '100%', maxHeight: '100%', fontSize: `${appSettings.fontSize}px` },
      '.cm-scroller': { height: '100%', overflow: 'auto', fontFamily: appSettings.fontFamily },
      '.cm-gutters': {
        backgroundColor: 'var(--background)',
        color: 'var(--muted-foreground)',
        borderRight: '1px solid var(--border)'
      }
    }),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        if (onDocChange && !readonly) {
          onDocChange(update.state.doc.toString())
        }
        requestAnimationFrame(updateChunkCount)
      }
    })
  ]
}

const attachScrollSync = (a: EditorView, b: EditorView) => {
  const scrollA = a.scrollDOM
  const scrollB = b.scrollDOM

  const handleScrollA = () => {
    if (!syncScroll.value || isSyncingScroll) return
    isSyncingScroll = true
    scrollB.scrollTop = scrollA.scrollTop
    scrollB.scrollLeft = scrollA.scrollLeft
    requestAnimationFrame(() => {
      isSyncingScroll = false
    })
  }

  const handleScrollB = () => {
    if (!syncScroll.value || isSyncingScroll) return
    isSyncingScroll = true
    scrollA.scrollTop = scrollB.scrollTop
    scrollA.scrollLeft = scrollB.scrollLeft
    requestAnimationFrame(() => {
      isSyncingScroll = false
    })
  }

  scrollA.addEventListener('scroll', handleScrollA, { passive: true })
  scrollB.addEventListener('scroll', handleScrollB, { passive: true })
}

const destroyViews = () => {
  if (mergeView) {
    mergeView.destroy()
    mergeView = null
  }
  if (leftView) {
    leftView.destroy()
    leftView = null
  }
  if (rightView) {
    rightView.destroy()
    rightView = null
  }
  diffChunkCount.value = 0
  if (containerRef.value) {
    containerRef.value.innerHTML = ''
  }
}

const initCompareViews = () => {
  if (!containerRef.value) return
  destroyViews()

  const lTab = leftTab.value
  const rTab = rightTab.value
  if (!lTab || !rTab) return

  const onLeftChange = (val: string) => emit('update-tab', lTab.id, val)
  const onRightChange = (val: string) => emit('update-tab', rTab.id, val)

  if (diffHighlight.value) {
    mergeView = new MergeView({
      a: {
        doc: lTab.content,
        extensions: buildBaseExtensions(lTab, onLeftChange)
      },
      b: {
        doc: rTab.content,
        extensions: buildBaseExtensions(rTab, onRightChange)
      },
      parent: containerRef.value,
      collapseUnchanged: { margin: 3, minSize: 4 },
      gutter: true
    })
    const editorsRow = containerRef.value.querySelector('.cm-mergeViewEditors')
    const editorBoxes = editorsRow?.querySelectorAll(':scope > .cm-mergeViewEditor')
    if (editorsRow && editorBoxes && editorBoxes.length === 2) {
      editorsRow.insertBefore(createResizerHandle(), editorBoxes[1])
    }
    attachScrollSync(mergeView.a, mergeView.b)
    updateChunkCount()
  } else {
    const wrapper = document.createElement('div')
    wrapper.className = 'flex h-full w-full overflow-hidden'
    const leftPane = document.createElement('div')
    leftPane.className = 'compare-left-pane h-full min-w-0 overflow-hidden'
    const rightPane = document.createElement('div')
    rightPane.className = 'flex-1 h-full min-w-0 overflow-hidden'
    wrapper.appendChild(leftPane)
    wrapper.appendChild(createResizerHandle())
    wrapper.appendChild(rightPane)
    containerRef.value.appendChild(wrapper)

    leftView = new EditorView({
      state: EditorState.create({
        doc: lTab.content,
        extensions: buildBaseExtensions(lTab, onLeftChange)
      }),
      parent: leftPane
    })
    rightView = new EditorView({
      state: EditorState.create({
        doc: rTab.content,
        extensions: buildBaseExtensions(rTab, onRightChange)
      }),
      parent: rightPane
    })
    attachScrollSync(leftView, rightView)
  }
  applyCompareSplitWidth(leftPanePercent.value)
}

const jumpPrevDiff = () => {
  if (!mergeView || diffChunkCount.value === 0) return
  goToPreviousChunk(mergeView.b)
  mergeView.b.focus()
}

const jumpNextDiff = () => {
  if (!mergeView || diffChunkCount.value === 0) return
  goToNextChunk(mergeView.b)
  mergeView.b.focus()
}

const swapSides = () => {
  const tmp = leftTabId.value
  leftTabId.value = rightTabId.value
  rightTabId.value = tmp
}

watch(
    [leftTabId, rightTabId, diffHighlight,
      () => appSettings.theme,
      () => appSettings.fontFamily,
      () => appSettings.fontSize,
      () => appSettings.wordWrap,
      () => appSettings.showWhitespace
    ],
    () => initCompareViews()
)

onMounted(() => initCompareViews())
onBeforeUnmount(() => destroyViews())
</script>
<template>
  <div class="flex flex-col flex-1 h-full min-h-0 w-full bg-background overflow-hidden">
    <!-- 顶部对比控制栏 -->
    <div class="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-1.5 text-xs">
      <div class="flex items-center gap-2 min-w-0">
        <span class="text-muted-foreground shrink-0">{{ t('compare.leftDoc') }}:</span>
        <NativeSelect v-model="leftTabId" class="h-7 w-44 rounded-none text-xs py-1">
          <NativeSelectOption v-for="tab in tabs" :key="tab.id" :value="tab.id">
            {{ tab.title }}
          </NativeSelectOption>
        </NativeSelect>

        <Button
            variant="outline"
            size="icon"
            class="h-7 w-7 rounded-none shrink-0"
            :title="t('compare.swap')"
            @click="swapSides"
        >
          <ArrowLeftRight class="h-3.5 w-3.5" />
        </Button>

        <span class="text-muted-foreground shrink-0">{{ t('compare.rightDoc') }}:</span>
        <NativeSelect v-model="rightTabId" class="h-7 w-44 rounded-none text-xs py-1">
          <NativeSelectOption v-for="tab in tabs" :key="tab.id" :value="tab.id">
            {{ tab.title }}
          </NativeSelectOption>
        </NativeSelect>
      </div>

      <div class="flex items-center gap-1.5">
        <!-- 差异统计与上下跳转按钮 -->
        <template v-if="diffHighlight">
          <span class="px-1.5 text-[11px] text-muted-foreground font-mono">
            {{ diffChunkCount > 0 ? t('compare.diffCount', { count: diffChunkCount }) : t('compare.noDiff') }}
          </span>

          <Button
              variant="outline"
              size="icon"
              class="h-7 w-7 rounded-none"
              :disabled="diffChunkCount === 0"
              :title="t('compare.prevDiff')"
              @click="jumpPrevDiff"
          >
            <ArrowUp class="h-3.5 w-3.5" />
          </Button>

          <Button
              variant="outline"
              size="icon"
              class="h-7 w-7 rounded-none"
              :disabled="diffChunkCount === 0"
              :title="t('compare.nextDiff')"
              @click="jumpNextDiff"
          >
            <ArrowDown class="h-3.5 w-3.5" />
          </Button>

          <div class="h-4 w-px bg-border mx-0.5" />
        </template>

        <button
            type="button"
            class="inline-flex h-7 items-center gap-1.5 border px-2.5 text-xs transition-colors cursor-pointer"
            :class="diffHighlight ? 'border-primary bg-primary/15 text-primary' : 'border-border bg-background text-muted-foreground hover:bg-muted'"
            @click="diffHighlight = !diffHighlight"
        >
          <GitCompare class="h-3.5 w-3.5" />
          <span>{{ t('compare.diffHighlight') }}</span>
        </button>

        <button
            type="button"
            class="inline-flex h-7 items-center gap-1.5 border px-2.5 text-xs transition-colors cursor-pointer"
            :class="syncScroll ? 'border-primary bg-primary/15 text-primary' : 'border-border bg-background text-muted-foreground hover:bg-muted'"
            @click="syncScroll = !syncScroll"
        >
          <Link2 class="h-3.5 w-3.5" />
          <span>{{ t('compare.syncScroll') }}</span>
        </button>

        <Button variant="ghost" size="sm" class="h-7 rounded-none text-xs gap-1" @click="emit('close')">
          <X class="h-3.5 w-3.5" />
          <span>{{ t('compare.exitCompare') }}</span>
        </Button>
      </div>
    </div>

    <!-- 双视图编辑器容器 -->
    <div
        ref="containerRef"
        :style="{ '--compare-left-w': `${leftPanePercent}%` }"
        :class="isResizingCompare ? 'select-none' : 'select-text'"
        class="flex-1 min-h-0 w-full overflow-hidden [&_.cm-mergeView]:h-full [&_.cm-mergeView]:min-h-0 [&_.cm-mergeViewEditors]:flex! [&_.cm-mergeViewEditors]:h-full [&_.cm-mergeViewEditors]:min-h-0 [&_.cm-mergeViewEditor]:h-full [&_.cm-mergeViewEditor]:min-h-0 [&_.cm-mergeViewEditor:first-child]:flex-none! [&_.cm-mergeViewEditor:first-child]:w-[var(--compare-left-w)]! [&_.cm-mergeViewEditor:last-child]:flex-1! [&_.cm-mergeViewEditor:last-child]:min-w-0! [&_.compare-left-pane]:flex-none! [&_.compare-left-pane]:w-[var(--compare-left-w)]! [&_.cm-editor]:h-full [&_.cm-editor]:min-h-0"
    />

  </div>
</template>
