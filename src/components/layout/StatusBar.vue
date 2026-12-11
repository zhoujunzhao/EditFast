<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { TabItem } from '@/utils/tabCache'
import { getLanguageLabel } from '@/utils/languageHelper'
import type { CursorStats } from './CodeEditor.vue'

const props = defineProps<{
  activeTabInfo: TabItem | null
  cursorStats?: CursorStats
}>()

const emit = defineEmits<{
  (e: 'toggle-line-ending', next: 'CRLF' | 'LF'): void
}>()

const { t } = useI18n()

const charCount = computed(() => {
  return props.activeTabInfo ? props.activeTabInfo.content.length : 0
})

const currentLineEnding = computed<'CRLF' | 'LF'>(() => {
  if (!props.activeTabInfo) return 'CRLF'
  if (props.activeTabInfo.lineEnding) return props.activeTabInfo.lineEnding
  return props.activeTabInfo.content.includes('\r\n') ? 'CRLF' : 'LF'
})

const handleToggleLineEnding = () => {
  if (!props.activeTabInfo || props.activeTabInfo.isLargePreview) return
  const next = currentLineEnding.value === 'CRLF' ? 'LF' : 'CRLF'
  emit('toggle-line-ending', next)
}
</script>

<template>
  <!-- 左侧：保存状态与本地路径 -->
  <div class="flex items-center gap-3 min-w-0">
    <template v-if="activeTabInfo">
      <span v-if="activeTabInfo.isLargePreview" class="text-amber-600 dark:text-amber-400 shrink-0">只读预览</span>
      <span v-if="!activeTabInfo.filePath" class="text-amber-600 dark:text-amber-400 shrink-0">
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
        :disabled="!!activeTabInfo.isLargePreview"
        :title="t('status.toggleLineEndingTip')"
        class="border-l pl-3 border-border hover:text-foreground disabled:pointer-events-none cursor-pointer"
        @click="handleToggleLineEnding"
    >
      {{ currentLineEnding }}
    </button>
    <span class="border-l pl-3 border-border">{{ activeTabInfo.encoding }}</span>
    <span class="border-l pl-3 border-border">{{ t('status.chars') }}: {{ charCount }}</span>
  </div>

</template>
