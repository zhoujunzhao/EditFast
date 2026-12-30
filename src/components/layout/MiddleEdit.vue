<script setup lang="ts">
import { ref, computed, nextTick, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  Plus, X, ArrowUpDown, Loader2, Pin, ChevronLeft, ChevronRight, ChevronsLeft,
  ChevronsRight, FileWarning, Lock
} from '@lucide/vue'
import { message } from '@tauri-apps/plugin-dialog'
import
  CodeEditor,
  { type SearchOptions, type MatchLineItem,
    type CursorStats, type LineOperationType
  } from '@/components/layout/CodeEditor.vue'
import TabContextMenu from '@/components/layout/TabContextMenu.vue'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/context-menu'
import { useEditorTabs } from '@/composables/useEditorTabs'
import { useTabDragSort } from '@/composables/useTabDragSort'
import type { CaseTransformMode, DateTimeFormatPreset } from '@/utils/textTools'
import CompareView from '@/components/layout/CompareView.vue'
import PreviewPane from '@/components/layout/PreviewPane.vue'
import { detectExtensionByContent } from '@/utils/languageHelper'


const MIN_TAB_WIDTH = 60
const MAX_TAB_WIDTH = 120
const { t } = useI18n()

const {
  tabs, activeTab, tabPosition, currentTab, hasDirtyTabs, syncSession, addTab, openFile, saveActiveFile, saveActiveFileAs,
  saveAllFiles, setActiveEncoding, removeTab, closeOtherTabs, closeRightTabs, closeAllTabs, togglePinTab, togglePosition,
  handleContentChange, flushAllCaches, handleDroppedPaths, moveTab, formatActiveJson, minifyActiveJson, setWindowState,
  setActiveLanguage, loadLargePreviewChunk, setActiveLineEnding, recentFiles, openRecentFile, clearRecentFiles, toggleReadOnlyTab
} = useEditorTabs()

const { draggingIndex, dragOverIndex, isDraggingTab, handleTabPointerDown } = useTabDragSort(moveTab)
const cursorStats = ref<CursorStats>({ line: 1, col: 1, sel: 0, totalLines: 1 })
const isCompareMode = ref(false)
const compareRightTabId = ref('')

const previewTabIds = ref<Set<string>>(new Set())
const previewSyncScroll = ref(true)
const previewSplitPercent = ref(50)
const isResizingPreview = ref(false)

const emit = defineEmits<{
  (e: 'open-clipboard-history'): void
}>()

const insertActiveDateTime = (preset: DateTimeFormatPreset = 'datetime') => {
  if (activeTab.value) editorRefs.get(activeTab.value)?.insertDateTime(preset)
}

const startResizePreview = (e: PointerEvent) => {
  e.preventDefault()
  const handle = e.currentTarget as HTMLElement | null
  const container = handle?.parentElement
  if (!handle || !container) return

  handle.setPointerCapture(e.pointerId)
  isResizingPreview.value = true

  const onPointerMove = (moveEvent: PointerEvent) => {
    const rect = container.getBoundingClientRect()
    if (rect.width <= 0) return
    const ratio = ((moveEvent.clientX - rect.left) / rect.width) * 100
    previewSplitPercent.value = Math.min(80, Math.max(20, Number(ratio.toFixed(1))))
    if (activeTab.value) editorRefs.get(activeTab.value)?.refreshLayout()
  }

  const onPointerUp = (upEvent: PointerEvent) => {
    if (handle.hasPointerCapture(upEvent.pointerId)) {
      handle.releasePointerCapture(upEvent.pointerId)
    }
    isResizingPreview.value = false
    handle.removeEventListener('pointermove', onPointerMove)
    handle.removeEventListener('pointerup', onPointerUp)
    if (activeTab.value) editorRefs.get(activeTab.value)?.refreshLayout()
  }

  handle.addEventListener('pointermove', onPointerMove)
  handle.addEventListener('pointerup', onPointerUp)
}

const resetPreviewSplit = () => {
  previewSplitPercent.value = 50
  requestAnimationFrame(() => {
    if (activeTab.value) editorRefs.get(activeTab.value)?.refreshLayout()
  })
}

let previewPaneInstance: InstanceType<typeof PreviewPane> | null = null
const setPreviewPaneRef = (el: any) => {
  previewPaneInstance = el || null
}

const handleEditorScrollRatio = (tabId: string, ratio: number) => {
  if (tabId !== activeTab.value || !isActivePreviewOpen.value || activePreviewMode.value !== 'markdown') return
  if (!previewSyncScroll.value) return
  previewPaneInstance?.setScrollRatio(ratio)
}

const handlePreviewScrollRatio = (ratio: number) => {
  if (!activeTab.value || !previewSyncScroll.value) return
  editorRefs.get(activeTab.value)?.setScrollRatio(ratio)
}

const activePreviewMode = computed<'html' | 'markdown' | null>(() => {
  const tab = currentTab.value
  if (!tab || tab.isLargePreview) return null
  if (tab.language === 'html') return 'html'
  if (tab.language === 'markdown') return 'markdown'
  if (!tab.filePath && (!tab.language || tab.language === 'plaintext')) {
    const ext = detectExtensionByContent(tab.content)
    if (ext === '.html') return 'html'
    if (ext === '.md') return 'markdown'
  }
  return null
})

const canPreviewActive = computed(() => activePreviewMode.value !== null)

const isActivePreviewOpen = computed(() =>
    Boolean(activeTab.value && canPreviewActive.value && previewTabIds.value.has(activeTab.value))
)

const toggleActivePreview = () => {
  if (!activeTab.value || !canPreviewActive.value) return
  if (isCompareMode.value) isCompareMode.value = false
  const next = new Set(previewTabIds.value)
  if (next.has(activeTab.value)) next.delete(activeTab.value)
  else next.add(activeTab.value)
  previewTabIds.value = next
  requestAnimationFrame(() => {
    if (activeTab.value) editorRefs.get(activeTab.value)?.refreshLayout()
  })
}

const closeActivePreview = () => {
  if (!activeTab.value || !previewTabIds.value.has(activeTab.value)) return
  const next = new Set(previewTabIds.value)
  next.delete(activeTab.value)
  previewTabIds.value = next
  requestAnimationFrame(() => {
    if (activeTab.value) {
      const editor = editorRefs.get(activeTab.value)
      editor?.refreshLayout()
      editor?.focus()
    }
  })
}

const handleCursorChange = (tabId: string, stats: CursorStats) => {
  if (tabId === activeTab.value) {
    cursorStats.value = stats
  }
}

const goToActiveLine = (line: number) => {
  if (activeTab.value) editorRefs.get(activeTab.value)?.goToLine(line)
}

const toggleCompareMode = () => {
  if (tabs.value.length === 0) return
  if (!isCompareMode.value) {
    compareRightTabId.value = ''
  }
  isCompareMode.value = !isCompareMode.value
}

const openCompareWithTab = (targetId: string) => {
  if (!activeTab.value || targetId === activeTab.value) return
  compareRightTabId.value = targetId
  isCompareMode.value = true
}

const editorRefs = new Map<string, InstanceType<typeof CodeEditor>>()

const transformActiveCase = (mode: CaseTransformMode) => {
  if (activeTab.value) editorRefs.get(activeTab.value)?.transformCase(mode)
}

const runActiveLineOp = (op: LineOperationType) => {
  if (activeTab.value) editorRefs.get(activeTab.value)?.runLineOperation(op)
}

const duplicateActiveLines = () => runActiveLineOp('duplicate-down')
const deleteActiveLines = () => runActiveLineOp('delete')
const setEditorRef = (id: string, el: any) => {
  if (el) editorRefs.set(id, el)
  else editorRefs.delete(id)
}

const undoActive = () => { if (activeTab.value) editorRefs.get(activeTab.value)?.undo() }
const redoActive = () => { if (activeTab.value) editorRefs.get(activeTab.value)?.redo() }
const cutActive = () => { if (activeTab.value) editorRefs.get(activeTab.value)?.cut() }
const copyActive = () => { if (activeTab.value) editorRefs.get(activeTab.value)?.copy() }
const pasteActive = () => { if (activeTab.value) editorRefs.get(activeTab.value)?.paste() }
const selectAllActive = () => { if (activeTab.value) editorRefs.get(activeTab.value)?.selectAll() }

const getActiveSelectedText = () => (activeTab.value ? editorRefs.get(activeTab.value)?.getSelectedText() || '' : '')
const syncSearchQuery = (opts: SearchOptions) =>
    activeTab.value ? editorRefs.get(activeTab.value)?.syncSearchQuery(opts) || { current: 0, total: 0 } : { current: 0, total: 0 }
const execFindNext = (opts: SearchOptions) =>
    activeTab.value ? editorRefs.get(activeTab.value)?.execFindNext(opts) || { current: 0, total: 0 } : { current: 0, total: 0 }
const execFindPrev = (opts: SearchOptions) =>
    activeTab.value ? editorRefs.get(activeTab.value)?.execFindPrev(opts) || { current: 0, total: 0 } : { current: 0, total: 0 }
const execReplaceOne = (opts: SearchOptions) =>
    activeTab.value ? editorRefs.get(activeTab.value)?.execReplaceOne(opts) || { current: 0, total: 0 } : { current: 0, total: 0 }
const execReplaceAll = (opts: SearchOptions) =>
    activeTab.value ? editorRefs.get(activeTab.value)?.execReplaceAll(opts) || { current: 0, total: 0 } : { current: 0, total: 0 }
const clearSearch = () => { if (activeTab.value) editorRefs.get(activeTab.value)?.clearSearch() }

const onDblClickBlank = (e: MouseEvent) => {
  if (e.target === e.currentTarget) addTab()
}

const formatBytes = (bytes?: number | null) => {
  if (!bytes || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${(bytes / Math.pow(1024, i)).toFixed(2)} ${units[i]}`
}

const getPreviewPercent = (tab: any) => {
  if (!tab.fileSize) return 0
  return Math.min(100, Math.round(((tab.chunkNextOffset || 0) / tab.fileSize) * 100))
}

const handleJumpPercent = (tab: any, e: Event) => {
  const val = Number((e.target as HTMLInputElement).value)
  if (!Number.isNaN(val)) {
    void loadLargePreviewChunk(tab, 'jump', val)
  }
}

const jumpToLargeFileOffset = async (offset: number) => {
  if (!currentTab.value || !currentTab.value.isLargePreview) return
  await loadLargePreviewChunk(currentTab.value, 'offset', offset)
}

const collectAllMatches = (opts: SearchOptions): { items: MatchLineItem[]; truncated: boolean } =>
    activeTab.value ? editorRefs.get(activeTab.value)?.collectAllMatches(opts) || { items: [], truncated: false } : { items: [], truncated: false }

const jumpToMatchRange = (from: number, to: number) => {
  if (activeTab.value) editorRefs.get(activeTab.value)?.jumpToMatchRange(from, to)
}

const formatActiveCode = async () => {
  if (!activeTab.value) return
  try {
    await editorRefs.get(activeTab.value)?.formatCode()
  } catch (e: any) {
    await message(t('topMenu.tools.formatError', { error: e?.message || String(e) }), {
      title: t('topMenu.tools.formatCode'),
      kind: 'error'
    })
  }
}

const insertTextAtActiveCursor = (text: string) => {
  if (activeTab.value) editorRefs.get(activeTab.value)?.insertTextAtCursor(text)
}

const toggleActiveReadOnly = async () => {
  if (activeTab.value) await toggleReadOnlyTab(activeTab.value)
}

const appendActiveCalcResult = () => {
  const calc = cursorStats.value.calc
  if (activeTab.value && calc) {
    editorRefs.get(activeTab.value)?.appendCalcResult(calc.formatted, calc.mode)
  }
}

defineExpose({
  currentTab, hasDirtyTabs, createNewTab: addTab, openFile,
  saveActiveFile, saveActiveFileAs, saveAllFiles,
  undoActive, redoActive, cutActive, copyActive, pasteActive, selectAllActive,
  getActiveSelectedText, syncSearchQuery, execFindNext, execFindPrev,
  execReplaceOne, execReplaceAll, clearSearch,
  setActiveEncoding, flushAllCaches, handleDroppedPaths, formatActiveJson, minifyActiveJson,
  setWindowState, setActiveLanguage, syncSession,
  transformActiveCase, runActiveLineOp, duplicateActiveLines, deleteActiveLines,
  jumpToLargeFileOffset, recentFiles, openRecentFile, clearRecentFiles,
  isCompareMode, toggleCompareMode, appendActiveCalcResult,
  collectAllMatches, jumpToMatchRange, setActiveLineEnding,
  cursorStats, goToActiveLine, insertActiveDateTime,
  canPreviewActive, isActivePreviewOpen, toggleActivePreview,
  formatActiveCode, insertTextAtActiveCursor, toggleActiveReadOnly
})

const focusActiveEditor = async () => {
  const targetId = activeTab.value
  if (!targetId) return
  await nextTick()
  requestAnimationFrame(() => {
    const editor = editorRefs.get(targetId)
    editor?.refreshLayout()
    editor?.focus()
  })
}

watch(activeTab, () => {
  void focusActiveEditor()
}, { immediate: true })
</script>
<template>
  <div class="flex flex-col flex-1 h-full min-h-0 w-full border bg-background select-none overflow-hidden">
    <Tabs
        v-model="activeTab"
        @update:model-value="syncSession"
        orientation="horizontal"
        class="flex flex-1 min-h-0 w-full overflow-hidden gap-0"
        :class="tabPosition === 'top' ? 'flex-col' : 'flex-col-reverse'"
    >
      <div
          @dblclick="onDblClickBlank"
          class="shrink-0 flex flex-row items-start justify-between bg-muted/50 border-border w-full cursor-default"
          :class="tabPosition === 'top' ? 'border-b' : 'border-t'"
      >
        <TabsList
            @dblclick="onDblClickBlank"
            class="flex! flex-row flex-wrap items-center justify-start flex-1 min-w-0 h-auto! min-h-8 bg-transparent p-0 gap-0 rounded-none"
        >
          <ContextMenu v-for="(tab, index) in tabs" :key="tab.id">
            <ContextMenuTrigger
                class="flex-1 flex"
                :style="{ minWidth: `${MIN_TAB_WIDTH}px`, maxWidth: `${MAX_TAB_WIDTH}px` }"
            >
              <TabsTrigger
                  :value="tab.id"
                  :data-tab-index="index"
                  :title="tab.pinned ? `${tab.title} (${t('tabs.pinnedTip')})` : tab.title"
                  @mousedown.right.prevent
                  @pointerdown="handleTabPointerDown(index, $event)"
                  @click="focusActiveEditor"
                  :class="[
                    isDraggingTab && draggingIndex === index ? 'opacity-40 cursor-grabbing' : '',
                    isDraggingTab && dragOverIndex === index && draggingIndex !== index ? 'border-l-2 border-l-primary bg-accent/60' : ''
                  ]"
                  class="w-full h-8 px-3 rounded-none border-r border-b border-border/60 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-none flex items-center justify-between gap-2 text-xs overflow-hidden transition-opacity"
              >
                <span class="truncate pointer-events-none">
                  {{ tab.title }}<span v-if="tab.isDirty" class="ml-1 text-primary">•</span>
                </span>
                <Lock v-if="tab.userReadOnly" class="size-2.5 text-amber-500/90 shrink-0 pointer-events-none" />
                <span v-if="tab.pinned" :title="t('tabs.unpinTab')" class="shrink-0 p-0.5 text-primary/80 pointer-events-none">
                  <Pin class="size-3 rotate-45" />
                </span>
                <span
                    v-else
                    data-close-btn
                    role="button"
                    :title="t('tabs.closeTab')"
                    class="shrink-0 p-0.5 rounded-none opacity-60 hover:opacity-100 hover:bg-muted-foreground/20"
                    @click.stop="removeTab(tab.id, $event)"
                >
                  <X class="size-3" />
                </span>
              </TabsTrigger>
            </ContextMenuTrigger>

            <TabContextMenu
                :tab="tab"
                :index="index"
                :tabs="tabs"
                :active-tab-id="activeTab"
                @close-current="removeTab"
                @close-others="closeOtherTabs"
                @close-right="closeRightTabs"
                @close-all="closeAllTabs"
                @toggle-pin="togglePinTab"
                @compare-with-active="openCompareWithTab"
                @toggle-readonly="toggleReadOnlyTab"
            />
          </ContextMenu>
        </TabsList>

        <div class="flex items-center gap-1 px-1.5 shrink-0 h-8">
          <button type="button" @click="addTab" :title="t('tabs.newTab')" class="p-1.5 hover:bg-muted text-muted-foreground hover:text-foreground">
            <Plus class="w-4 h-4" />
          </button>
          <button
              type="button"
              @click="togglePosition"
              :title="tabPosition === 'top' ? t('tabs.dockBottomTip') : t('tabs.dockTopTip')"
              class="flex items-center gap-1 px-2 py-1 text-xs hover:bg-muted text-muted-foreground hover:text-foreground whitespace-nowrap"
          >
            <ArrowUpDown class="w-3.5 h-3.5" />
            <span>{{ tabPosition === 'top' ? t('tabs.dockBottom') : t('tabs.dockTop') }}</span>
          </button>
        </div>
      </div>

      <div class="flex-1 flex flex-col min-h-0 w-full relative overflow-hidden">
        <CompareView
            v-if="isCompareMode && tabs.length > 0"
            :tabs="tabs"
            :initial-left-id="activeTab"
            :initial-right-id="compareRightTabId"
            @update-tab="handleContentChange"
            @close="isCompareMode = false"
        />

        <template v-else v-for="tab in tabs" :key="tab.id">
          <TabsContent
              v-if="activeTab === tab.id"
              :value="tab.id"
              class="flex-1 min-h-0 h-full w-full m-0 p-0 focus-visible:outline-none overflow-hidden flex flex-col"
          >
            <div v-if="tab.isLoading" class="flex-1 flex flex-col items-center justify-center gap-3 text-muted-foreground">
              <Loader2 class="w-6 h-6 animate-spin text-primary" />
              <p class="text-xs">{{ t('tabs.loading', { percent: tab.loadProgress || 0 }) }}</p>
              <div class="w-48 h-1.5 bg-muted overflow-hidden">
                <div class="h-full bg-primary transition-all duration-150" :style="{ width: `${tab.loadProgress || 0}%` }" />
              </div>
            </div>

            <template v-else>
              <div
                  v-if="tab.isLargePreview"
                  class="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs"
              >
                <div class="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                  <FileWarning class="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {{ t('tabs.largePreviewBanner', {
                    start: formatBytes(tab.chunkOffset),
                    end: formatBytes(tab.chunkNextOffset),
                    total: formatBytes(tab.fileSize)
                  }) }}
                  </span>
                </div>

                <div class="flex items-center gap-2">
                  <div class="flex items-center gap-1">
                    <span class="text-muted-foreground">{{ t('tabs.jumpPercent') }}:</span>
                    <input
                        type="number"
                        min="0"
                        max="100"
                        :value="getPreviewPercent(tab)"
                        @change="(e) => handleJumpPercent(tab, e)"
                        class="h-6 w-14 border border-border bg-background px-1.5 text-center font-mono text-xs outline-none focus:border-primary"
                    />
                    <span class="text-muted-foreground">%</span>
                  </div>

                  <button
                      type="button"
                      :disabled="(tab.chunkOffset || 0) <= 0"
                      @click="loadLargePreviewChunk(tab, 'first')"
                      :title="t('tabs.firstChunk')"
                      class="inline-flex h-6 items-center gap-0.5 border border-border bg-background px-2 text-xs hover:bg-muted disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronsLeft class="h-3.5 w-3.5" />
                    <span>{{ t('tabs.firstChunk') }}</span>
                  </button>

                  <button
                      type="button"
                      :disabled="(tab.chunkOffset || 0) <= 0"
                      @click="loadLargePreviewChunk(tab, 'prev')"
                      class="inline-flex h-6 items-center gap-0.5 border border-border bg-background px-2 text-xs hover:bg-muted disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronLeft class="h-3.5 w-3.5" />
                    <span>{{ t('tabs.prevChunk') }}</span>
                  </button>

                  <button
                      type="button"
                      :disabled="(tab.chunkNextOffset || 0) >= (tab.fileSize || 0)"
                      @click="loadLargePreviewChunk(tab, 'next')"
                      class="inline-flex h-6 items-center gap-0.5 border border-border bg-background px-2 text-xs hover:bg-muted disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <span>{{ t('tabs.nextChunk') }}</span>
                    <ChevronRight class="h-3.5 w-3.5" />
                  </button>

                  <button
                      type="button"
                      :disabled="(tab.chunkNextOffset || 0) >= (tab.fileSize || 0)"
                      @click="loadLargePreviewChunk(tab, 'last')"
                      :title="t('tabs.lastChunk')"
                      class="inline-flex h-6 items-center gap-0.5 border border-border bg-background px-2 text-xs hover:bg-muted disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <span>{{ t('tabs.lastChunk') }}</span>
                    <ChevronsRight class="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div class="flex-1 flex min-h-0 h-full w-full overflow-hidden">
                <div
                    :style="isActivePreviewOpen ? { width: `${previewSplitPercent}%`, flex: 'none' } : undefined"
                    :class="isActivePreviewOpen ? '' : 'flex-1'"
                    class="h-full min-h-0 min-w-0 overflow-hidden flex flex-col"
                >
                  <CodeEditor
                      :key="tab.id"
                      :ref="(el) => setEditorRef(tab.id, el)"
                      :model-value="tab.content"
                      :file-name="tab.title"
                      :language="tab.language"
                      :pinned="tab.pinned"
                      :readonly="Boolean(tab.isLargePreview || tab.userReadOnly)"
                      :line-ending="tab.lineEnding || (tab.content.includes('\r\n') ? 'CRLF' : 'LF')"
                      class="flex-1 h-full min-h-0 min-w-0"
                      @update:model-value="(val) => handleContentChange(tab.id, val)"
                      @save="saveActiveFile"
                      @close-tab="removeTab(tab.id)"
                      @cursor-change="(stats) => handleCursorChange(tab.id, stats)"
                      @scroll-ratio="(ratio) => handleEditorScrollRatio(tab.id, ratio)"
                      @open-clipboard-history="emit('open-clipboard-history')"
                  />
                </div>

                <template v-if="isActivePreviewOpen && activePreviewMode">
                  <div
                      role="separator"
                      aria-orientation="vertical"
                      class="w-1.5 shrink-0 cursor-col-resize bg-border/60 hover:bg-primary/60 active:bg-primary transition-colors z-10"
                      :class="isResizingPreview ? 'bg-primary' : ''"
                      @pointerdown="startResizePreview"
                      @dblclick="resetPreviewSplit"
                  />

                  <PreviewPane
                      :ref="setPreviewPaneRef"
                      :content="tab.content"
                      :mode="activePreviewMode"
                      :title="tab.title"
                      :sync-scroll="previewSyncScroll"
                      :class="isResizingPreview ? 'pointer-events-none select-none' : ''"
                      class="flex-1 h-full min-h-0 min-w-0"
                      @update:content="(val) => handleContentChange(tab.id, val)"
                      @toggle-sync-scroll="previewSyncScroll = !previewSyncScroll"
                      @scroll-ratio="handlePreviewScrollRatio"
                      @close="closeActivePreview"
                  />
                </template>
              </div>
            </template>
          </TabsContent>
        </template>

        <div v-if="tabs.length === 0" class="flex-1 flex flex-col items-center justify-center text-muted-foreground text-sm gap-2">
          <p>{{ t('tabs.empty') }}</p>
          <button type="button" @click="addTab" class="px-3 py-1.5 border bg-muted/50 hover:bg-muted text-foreground text-xs">
            {{ t('tabs.newDocBtn') }}
          </button>
        </div>
      </div>
    </Tabs>
  </div>
</template>
