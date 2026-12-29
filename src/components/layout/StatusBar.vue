<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy, Check, Lock } from '@lucide/vue'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { TabItem } from '@/utils/tabCache'
import { getLanguageLabel } from '@/utils/languageHelper'
import { computeTextStats } from '@/utils/textTools'
import type { CursorStats } from './CodeEditor.vue'

const props = defineProps<{
  activeTabInfo: TabItem | null
  cursorStats?: CursorStats
}>()

const emit = defineEmits<{
  (e: 'toggle-line-ending', next: 'CRLF' | 'LF'): void
  (e: 'toggle-readonly'): void
}>()

const { t } = useI18n()
const statsOpen = ref(false)
const copiedStats = ref(false)

const textStats = computed(() =>
    computeTextStats(props.activeTabInfo?.content || '')
)

const copyStatsSummary = async () => {
  const s = textStats.value
  const summary = [
    `${t('status.totalChars')}: ${s.totalChars}`,
    `${t('status.nonWhitespaceChars')}: ${s.nonWhitespaceChars}`,
    `${t('status.chineseChars')}: ${s.chineseChars}`,
    `${t('status.englishWords')}: ${s.englishWords}`,
    `${t('status.lineCount')}: ${s.lines}`
  ].join('\n')

  try {
    await writeText(summary)
  } catch {
    await navigator.clipboard.writeText(summary)
  }
  copiedStats.value = true
  setTimeout(() => {
    copiedStats.value = false
  }, 1500)
}

const charCount = computed(() => {
  return props.activeTabInfo ? props.activeTabInfo.content.length : 0
})

const currentLineEnding = computed<'CRLF' | 'LF'>(() => {
  if (!props.activeTabInfo) return 'CRLF'
  if (props.activeTabInfo.lineEnding) return props.activeTabInfo.lineEnding
  return props.activeTabInfo.content.includes('\r\n') ? 'CRLF' : 'LF'
})

const handleToggleLineEnding = () => {
  if (!props.activeTabInfo || props.activeTabInfo.isLargePreview || props.activeTabInfo.userReadOnly) return
  const next = currentLineEnding.value === 'CRLF' ? 'LF' : 'CRLF'
  emit('toggle-line-ending', next)
}
</script>

<template>
  <!-- 左侧：保存状态与本地路径 -->
  <div class="flex items-center gap-3 min-w-0">
    <template v-if="activeTabInfo">
      <span v-if="activeTabInfo.isLargePreview" class="text-amber-600 dark:text-amber-400 shrink-0">只读预览</span>
      <button
          v-else-if="activeTabInfo.userReadOnly"
          type="button"
          :title="t('status.unlockReadOnlyTip')"
          class="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 hover:underline shrink-0 cursor-pointer"
          @click="emit('toggle-readonly')"
      >
        <Lock class="h-3 w-3" />
        <span>{{ t('status.readOnlyLocked') }}</span>
      </button>
      <span v-else-if="!activeTabInfo.filePath" class="text-amber-600 dark:text-amber-400 shrink-0">
        {{ t('status.draft') }}
      </span>
      <span v-else-if="activeTabInfo.isDirty" class="text-amber-600 dark:text-amber-400 shrink-0">
        {{ t('status.dirtyCached') }}
      </span>
      <span v-else class="text-emerald-600 dark:text-emerald-400 shrink-0">
        {{ t('status.saved') }}
      </span>
      <span v-if="activeTabInfo.filePath" class="truncate opacity-75">
        {{ activeTabInfo.filePath }}
      </span>
    </template>

    <span v-else>{{ t('status.ready') }}</span>
  </div>

  <!-- 右侧：语言格式、行尾格式、编码格式与字符数统计 -->
  <div v-if="activeTabInfo" class="flex items-center gap-3 shrink-0 pl-2">
    <span v-if="cursorStats" class="font-mono">
      Ln {{ cursorStats.line }}, Col {{ cursorStats.col }}<template v-if="cursorStats.sel > 0"> (Sel {{ cursorStats.sel }})</template>
    </span>
    <span>{{ getLanguageLabel(activeTabInfo.language) }}</span>
    <button
        type="button"
        :disabled="!!activeTabInfo.isLargePreview || !!activeTabInfo.userReadOnly"
        :title="t('status.toggleLineEndingTip')"
        class="border-l pl-3 border-border hover:text-foreground disabled:pointer-events-none cursor-pointer"
        @click="handleToggleLineEnding"
    >
      {{ currentLineEnding }}
    </button>
    <span class="border-l pl-3 border-border">{{ activeTabInfo.encoding }}</span>
    <Popover v-model:open="statsOpen">
      <PopoverTrigger as-child>
        <button
            type="button"
            :title="t('status.statsTip')"
            class="border-l pl-3 border-border hover:text-foreground cursor-pointer"
        >
          {{ t('status.chars') }}: {{ charCount }}
        </button>
      </PopoverTrigger>
      <PopoverContent
          side="top"
          align="end"
          :side-offset="8"
          class="w-60 rounded-none p-3 text-xs shadow-lg select-none"
      >
        <div class="flex items-center justify-between border-b border-border pb-1.5 mb-2">
          <span class="font-medium text-foreground">{{ t('status.statsTitle') }}</span>
          <button
              type="button"
              :title="t('topMenu.tools.copyResult')"
              class="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
              @click="copyStatsSummary"
          >
            <Check v-if="copiedStats" class="h-3 w-3 text-emerald-500" />
            <Copy v-else class="h-3 w-3" />
            <span>{{ copiedStats ? t('topMenu.tools.copied') : t('topMenu.tools.copyResult') }}</span>
          </button>
        </div>

        <div class="space-y-1.5 font-mono">
          <div class="flex items-center justify-between">
            <span class="text-muted-foreground font-sans">{{ t('status.totalChars') }}</span>
            <span class="text-foreground font-medium">{{ textStats.totalChars }}</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-muted-foreground font-sans">{{ t('status.nonWhitespaceChars') }}</span>
            <span class="text-foreground font-medium">{{ textStats.nonWhitespaceChars }}</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-muted-foreground font-sans">{{ t('status.chineseChars') }}</span>
            <span class="text-foreground font-medium">{{ textStats.chineseChars }}</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-muted-foreground font-sans">{{ t('status.englishWords') }}</span>
            <span class="text-foreground font-medium">{{ textStats.englishWords }}</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-muted-foreground font-sans">{{ t('status.lineCount') }}</span>
            <span class="text-foreground font-medium">{{ textStats.lines }}</span>
          </div>
        </div>
      </PopoverContent>
    </Popover>

  </div>

</template>
