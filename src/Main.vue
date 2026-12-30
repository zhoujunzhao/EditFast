<script setup lang="ts">
import { ref, computed, nextTick, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { FolderDown } from '@lucide/vue'
import TopMenu from '@/components/layout/TopMenu.vue'
import TopToolBar from '@/components/layout/TopToolBar.vue'
import MiddleEdit from '@/components/layout/MiddleEdit.vue'
import StatusBar from '@/components/layout/StatusBar.vue'
import AboutDialog from '@/components/layout/AboutDialog.vue'
import FindReplaceDialog from '@/components/layout/FindReplaceDialog.vue'
import SettingsDialog from '@/components/layout/SettingsDialog.vue'
import type { SearchOptions, MatchLineItem } from '@/components/layout/CodeEditor.vue'
import CodecDialog from '@/components/layout/CodecDialog.vue'
import { useWindowLifecycle } from '@/composables/useWindowLifecycle'
import { invoke } from '@tauri-apps/api/core'
import UpdateDialog, { type UpdateCheckResult } from '@/components/layout/UpdateDialog.vue'
import GoToLineDialog from '@/components/layout/GoToLineDialog.vue'
import DevToolsDialog from '@/components/layout/DevToolsDialog.vue'
import PrintDialog from '@/components/layout/PrintDialog.vue'
import { message } from '@tauri-apps/plugin-dialog'
import { useAppSettings } from '@/composables/useAppSettings'
import ClipboardHistoryDialog from '@/components/layout/ClipboardHistoryDialog.vue'
import { syncSystemClipboardOnce } from '@/composables/useClipboardHistory'

const devToolsDialogRef = ref<InstanceType<typeof DevToolsDialog> | null>(null)
const matchListResult = ref<{ items: MatchLineItem[]; truncated: boolean }>({ items: [], truncated: false })

const codecOpen = ref(false)
const codecMode = ref<'base64' | 'url'>('base64')
const codecInitialText = ref('')
const settingsOpen = ref(false)
const goToLineOpen = ref(false)

const { t } = useI18n()
const middleEditRef = ref<InstanceType<typeof MiddleEdit> | null>(null)
const aboutOpen = ref(false)

const searchOpen = ref(false)
const searchShowReplace = ref(false)
const searchInitialText = ref('')
const searchTriggerKey = ref(0)
const searchMatchStat = ref({ current: 0, total: 0 })
const clipboardHistoryOpen = ref(false)

const activeTabInfo = computed(() => middleEditRef.value?.currentTab ?? null)
const isEditableTab = computed(() =>
    Boolean(activeTabInfo.value && !activeTabInfo.value.isLargePreview && !activeTabInfo.value.userReadOnly)
)

const updateOpen = ref(false)
const silentUpdateResult = ref<UpdateCheckResult | null>(null)
let silentUpdateTimer: ReturnType<typeof setTimeout> | null = null
const devToolsOpen = ref(false)
const devToolsTab = ref<'timestamp' | 'uuid' | 'hash' | 'password' | 'rmb'>('timestamp')
const devToolsInitialText = ref('')
const { appSettings } = useAppSettings()
const printOpen = ref(false)
const printSelectedText = ref('')

const openPrintDialog = () => {
  if (!activeTabInfo.value) return
  printSelectedText.value = middleEditRef.value?.getActiveSelectedText() || ''
  printOpen.value = true
}

const handlePrintNow = async () => {
  if (!activeTabInfo.value) return
  try {
    await invoke('print_document', {
      content: activeTabInfo.value.content,
      title: activeTabInfo.value.title || 'EditFast',
      printerName: null,
      copies: 1,
      collate: true,
      fontFamily: appSettings.fontFamily,
      fontSize: Math.max(9, appSettings.fontSize - 3),
      printToFilePath: null
    })
  } catch (e: any) {
    await message(t('topMenu.file.printError', { error: e?.message || String(e) }), {
      title: t('topMenu.file.printTitle'),
      kind: 'error'
    })
  }
}

const openDevToolsDialog = (tab: 'timestamp' | 'uuid' | 'hash' | 'password' | 'rmb') => {
  devToolsInitialText.value = middleEditRef.value?.getActiveSelectedText() || ''
  devToolsTab.value = tab
  devToolsOpen.value = true
}

const openManualUpdateDialog = () => {
  silentUpdateResult.value = null
  updateOpen.value = true
}

const handleListAllMatches = (opts: SearchOptions) => {
  matchListResult.value = middleEditRef.value?.collectAllMatches(opts) || { items: [], truncated: false }
}

const handleJumpMatchRange = (from: number, to: number, opts: SearchOptions) => {
  middleEditRef.value?.jumpToMatchRange(from, to)
  searchMatchStat.value = middleEditRef.value?.syncSearchQuery(opts) || { current: 0, total: 0 }
}

const { isDraggingOver } = useWindowLifecycle({
  onSaveWindowState: (state) => middleEditRef.value?.setWindowState(state),
  onFlushCaches: () => middleEditRef.value?.flushAllCaches(),
  onDropPaths: async (paths) => {
    if (devToolsOpen.value && paths.length > 0) {
      devToolsTab.value = 'hash'
      await devToolsDialogRef.value?.handleDroppedFile(paths[0])
      return
    }
    await middleEditRef.value?.handleDroppedPaths(paths)
  }
})

const openCodecDialog = (targetMode: 'base64' | 'url') => {
  codecInitialText.value = middleEditRef.value?.getActiveSelectedText() || ''
  codecMode.value = targetMode
  codecOpen.value = true
}

const openFindDialog = (withReplace = false) => {
  if (!activeTabInfo.value) return
  if (withReplace && activeTabInfo.value.isLargePreview) return
  const selected = middleEditRef.value?.getActiveSelectedText() || ''
  searchInitialText.value = selected && !selected.includes('\n') ? selected : ''
  searchShowReplace.value = withReplace
  searchOpen.value = true
  searchTriggerKey.value++
}

const handleSearchQuery = (opts: SearchOptions) => {
  searchMatchStat.value = middleEditRef.value?.syncSearchQuery(opts) || { current: 0, total: 0 }
}
const handleFindNext = (opts: SearchOptions) => {
  searchMatchStat.value = middleEditRef.value?.execFindNext(opts) || { current: 0, total: 0 }
}
const handleFindPrev = (opts: SearchOptions) => {
  searchMatchStat.value = middleEditRef.value?.execFindPrev(opts) || { current: 0, total: 0 }
}
const handleReplaceOne = (opts: SearchOptions) => {
  if (!isEditableTab.value) return
  searchMatchStat.value = middleEditRef.value?.execReplaceOne(opts) || { current: 0, total: 0 }
}
const handleReplaceAll = (opts: SearchOptions) => {
  if (!isEditableTab.value) return
  searchMatchStat.value = middleEditRef.value?.execReplaceAll(opts) || { current: 0, total: 0 }
}
const handleSearchClose = () => {
  middleEditRef.value?.clearSearch()
}

const handleKeydown = (e: KeyboardEvent) => {
  if (e.ctrlKey || e.metaKey) {
    const key = e.key.toLowerCase()
    if (e.shiftKey && !e.altKey) {
      if (key === 'u') {
        e.preventDefault()
        if (isEditableTab.value) middleEditRef.value?.transformActiveCase('uppercase')
        return
      } else if (key === 'l') {
        e.preventDefault()
        if (isEditableTab.value) middleEditRef.value?.transformActiveCase('lowercase')
        return
      } else if (key === 'i') {
        e.preventDefault()
        if (isEditableTab.value) middleEditRef.value?.transformActiveCase('invert')
        return
      } else if (key === 'p') {
        e.preventDefault()
        middleEditRef.value?.toggleActivePreview()
        return
      } else if (key === 'v') {
        e.preventDefault()
        if (isEditableTab.value) clipboardHistoryOpen.value = true
        return
      } else if (key === 'e') {
        e.preventDefault()
        if (isEditableTab.value) middleEditRef.value?.appendActiveCalcResult()
        return
      }
    }

    if (key === 'n') {
      e.preventDefault()
      middleEditRef.value?.createNewTab()
    } else if (key === 'o') {
      e.preventDefault()
      middleEditRef.value?.openFile()
    } else if (key === 's') {
      e.preventDefault()
      if (e.altKey) middleEditRef.value?.saveAllFiles()
      else if (e.shiftKey) {
        if (isEditableTab.value) middleEditRef.value?.saveActiveFileAs()
      } else {
        if (isEditableTab.value) middleEditRef.value?.saveActiveFile()
      }
    } else if (key === 'f') {
      e.preventDefault()
      openFindDialog(false)
    } else if (key === 'h') {
      e.preventDefault()
      openFindDialog(true)
    } else if (key === 'd' && !e.shiftKey && !e.altKey) {
      e.preventDefault()
      if (isEditableTab.value) middleEditRef.value?.deleteActiveLines()
    } else if (key === 'g' && !e.shiftKey && !e.altKey) {
      e.preventDefault()
      if (activeTabInfo.value) goToLineOpen.value = true
    } else if (key === 'p' && !e.shiftKey && !e.altKey) {
      e.preventDefault()
      openPrintDialog()

    } else if (e.key === 'Enter' && !e.shiftKey && !e.altKey) {
      e.preventDefault()
      if (isEditableTab.value) middleEditRef.value?.runActiveLineOp('toggle-todo')
    }
  }

  //代码格式化快捷键 Shift+Alt+F
  if (e.shiftKey && e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'f') {
    e.preventDefault()
    if (isEditableTab.value) void middleEditRef.value?.formatActiveCode()
    return
  }

  // F5 快捷键 插入日期时间
  if (e.key === 'F5' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
    e.preventDefault()
    if (isEditableTab.value) middleEditRef.value?.insertActiveDateTime('datetime')
    return
  }

}

const handleJumpLargeHit = async (offset: number, opts: SearchOptions) => {
  await middleEditRef.value?.jumpToLargeFileOffset(offset)
  await nextTick()
  searchMatchStat.value = middleEditRef.value?.execFindNext(opts) || { current: 0, total: 0 }
}

const handleWindowFocus = () => {
  void syncSystemClipboardOnce()
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown, true)
  window.addEventListener('focus', handleWindowFocus)
  void syncSystemClipboardOnce()
  silentUpdateTimer = setTimeout(async () => {
    try {
      const res = await invoke<UpdateCheckResult>('check_github_update')
      if (res?.has_update) {
        silentUpdateResult.value = res
        updateOpen.value = true
      }
    } catch {
    }
  }, 3000)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown, true)
  window.removeEventListener('focus', handleWindowFocus)
  if (silentUpdateTimer) clearTimeout(silentUpdateTimer)
})

</script>

<template>
  <div class="relative flex h-screen w-screen flex-col overflow-hidden bg-background text-foreground select-none">
    <header class="shrink-0">
      <top-menu
          :current-encoding="activeTabInfo?.encoding || 'UTF-8'"
          :has-active-tab="!!activeTabInfo"
          :is-large-preview="Boolean(activeTabInfo?.isLargePreview || activeTabInfo?.userReadOnly)"
          :current-language="activeTabInfo?.language || 'plaintext'"
          :is-compare-mode="!!middleEditRef?.isCompareMode"
          :can-preview="!!middleEditRef?.canPreviewActive"
          :recent-files="middleEditRef?.recentFiles || []"
          @new-file="middleEditRef?.createNewTab()"
          @open-file="middleEditRef?.openFile()"
          @save-file="middleEditRef?.saveActiveFile()"
          @save-as="middleEditRef?.saveActiveFileAs()"
          @open-recent="(path) => middleEditRef?.openRecentFile(path)"
          @clear-recent="middleEditRef?.clearRecentFiles()"
          @print="openPrintDialog"
          @print-now="handlePrintNow"
          @change-encoding="(enc) => middleEditRef?.setActiveEncoding(enc)"
          @format-json="middleEditRef?.formatActiveJson()"
          @minify-json="middleEditRef?.minifyActiveJson()"
          @undo="middleEditRef?.undoActive()"
          @redo="middleEditRef?.redoActive()"
          @cut="middleEditRef?.cutActive()"
          @copy="middleEditRef?.copyActive()"
          @paste="middleEditRef?.pasteActive()"
          @select-all="middleEditRef?.selectAllActive()"
          @find="openFindDialog(false)"
          @replace="openFindDialog(true)"
          @open-about="aboutOpen = true"
          @check-update="openManualUpdateDialog"
          @open-codec="openCodecDialog"
          @change-language="(lang) => middleEditRef?.setActiveLanguage(lang)"
          @open-settings="settingsOpen = true"
          @sync-settings="middleEditRef?.syncSession()"
          @transform-case="(mode) => middleEditRef?.transformActiveCase(mode)"
          @line-op="(op) => middleEditRef?.runActiveLineOp(op)"
          @insert-datetime="(preset) => middleEditRef?.insertActiveDateTime(preset)"
          @toggle-compare="middleEditRef?.toggleCompareMode()"
          @go-to-line="goToLineOpen = true"
          @toggle-preview="middleEditRef?.toggleActivePreview()"
          @open-devtools="openDevToolsDialog"
          @format-code="middleEditRef?.formatActiveCode()"
          @open-clipboard-history="clipboardHistoryOpen = true"
      />
      <top-tool-bar
          :has-active-tab="!!activeTabInfo"
          :is-large-preview="Boolean(activeTabInfo?.isLargePreview || activeTabInfo?.userReadOnly)"
          :has-dirty-tabs="!!middleEditRef?.hasDirtyTabs"
          :is-compare-mode="!!middleEditRef?.isCompareMode"
          :can-preview="!!middleEditRef?.canPreviewActive"
          :is-preview-open="!!middleEditRef?.isActivePreviewOpen"
          @new-file="middleEditRef?.createNewTab()"
          @open-file="middleEditRef?.openFile()"
          @save-file="middleEditRef?.saveActiveFile()"
          @save-all="middleEditRef?.saveAllFiles()"
          @print="openPrintDialog"
          @undo="middleEditRef?.undoActive()"
          @redo="middleEditRef?.redoActive()"
          @find="openFindDialog(false)"
          @replace="openFindDialog(true)"
          @toggle-compare="middleEditRef?.toggleCompareMode()"
          @toggle-preview="middleEditRef?.toggleActivePreview()"
      />
    </header>

    <main class="flex-1 flex flex-col min-h-0 overflow-hidden">
      <middle-edit ref="middleEditRef" @open-clipboard-history="clipboardHistoryOpen = true"/>
    </main>

    <footer class="shrink-0 flex h-6 items-center justify-between border-t bg-muted/30 px-3 text-[11px] text-muted-foreground">
      <status-bar
          :active-tab-info="activeTabInfo"
          :cursor-stats="middleEditRef?.cursorStats"
          @toggle-line-ending="(le) => middleEditRef?.setActiveLineEnding(le)"
          @toggle-readonly="middleEditRef?.toggleActiveReadOnly()"
          @append-calc="middleEditRef?.appendActiveCalcResult()"
          @open-rmb-with-calc="(val) => { devToolsInitialText = val; devToolsTab = 'rmb'; devToolsOpen = true }"
      />
    </footer>

    <div
        v-if="isDraggingOver"
        class="pointer-events-none absolute inset-2 z-50 flex flex-col items-center justify-center gap-3 border-2 border-dashed border-primary bg-background/85 backdrop-blur-[1px]"
    >
      <FolderDown class="h-10 w-10 text-primary animate-bounce" />
      <p class="text-sm font-medium text-foreground">{{ devToolsOpen ? t('topMenu.tools.hashDropOverlayHint') : t('tabs.dropHint') }}</p>
    </div>

    <find-replace-dialog
        v-model:open="searchOpen"
        v-model:show-replace="searchShowReplace"
        :initial-text="searchInitialText"
        :trigger-key="searchTriggerKey"
        :active-tab-id="activeTabInfo?.id || ''"
        :match-stat="searchMatchStat"
        :match-list="matchListResult"
        :is-large-preview="!!activeTabInfo?.isLargePreview"
        :active-file-path="activeTabInfo?.filePath"
        :active-encoding="activeTabInfo?.encoding"
        @query-change="handleSearchQuery"
        @find-next="handleFindNext"
        @find-prev="handleFindPrev"
        @replace-one="handleReplaceOne"
        @replace-all="handleReplaceAll"
        @list-all-matches="handleListAllMatches"
        @jump-match-range="handleJumpMatchRange"
        @jump-large-hit="handleJumpLargeHit"
        @close="handleSearchClose"
    />

    <codec-dialog v-model:open="codecOpen" v-model:mode="codecMode" :initial-text="codecInitialText" />
    <update-dialog
        v-model:open="updateOpen"
        :silent-result="silentUpdateResult"
        :before-restart="() => middleEditRef?.flushAllCaches()"
    />
    <about-dialog v-model:open="aboutOpen" />
    <settings-dialog v-model:open="settingsOpen" @change="middleEditRef?.syncSession()" />
    <go-to-line-dialog
        v-model:open="goToLineOpen"
        :current-line="middleEditRef?.cursorStats?.line || 1"
        :total-lines="middleEditRef?.cursorStats?.totalLines || 1"
        @jump-line="(line) => middleEditRef?.goToActiveLine(line)"
    />
    <dev-tools-dialog
        ref="devToolsDialogRef"
        v-model:open="devToolsOpen"
        v-model:tab="devToolsTab"
        :initial-text="devToolsInitialText"
    />
    <print-dialog
        v-model:open="printOpen"
        :full-content="activeTabInfo?.content || ''"
        :selected-content="printSelectedText"
        :current-line="middleEditRef?.cursorStats?.line || 1"
        :title="activeTabInfo?.title || 'EditFast'"
    />
    <clipboard-history-dialog
        v-model:open="clipboardHistoryOpen"
        @paste-text="(txt) => middleEditRef?.insertTextAtActiveCursor(txt)"
    />

  </div>
</template>
