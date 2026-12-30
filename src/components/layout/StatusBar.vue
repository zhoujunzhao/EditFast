<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy, Check, Lock, Calculator } from '@lucide/vue'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { TabItem } from '@/utils/tabCache'
import { getLanguageLabel } from '@/utils/languageHelper'
import { computeTextStats } from '@/utils/textTools'
import type { CursorStats } from './CodeEditor.vue'
import { Button } from '@/components/ui/button'

const props = defineProps<{
  activeTabInfo: TabItem | null
  cursorStats?: CursorStats
}>()

const emit = defineEmits<{
  (e: 'toggle-line-ending', next: 'CRLF' | 'LF'): void
  (e: 'toggle-readonly'): void
  (e: 'append-calc'): void
  (e: 'open-rmb-with-calc', val: string): void
}>()

const { t } = useI18n()
const statsOpen = ref(false)
const copiedStats = ref(false)
const calcOpen = ref(false)
const copiedCalc = ref(false)

const copyCalcValue = async (val: string) => {
  if (!val) return
  try {
    await writeText(val)
  } catch {
    await navigator.clipboard.writeText(val)
  }
  copiedCalc.value = true
  setTimeout(() => {
    copiedCalc.value = false
  }, 1500)
}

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
    <Popover v-if="cursorStats?.calc" v-model:open="calcOpen">
      <PopoverTrigger as-child>
        <button
            type="button"
            :title="t('status.calcTip')"
            class="inline-flex items-center gap-1 border-r pr-3 border-border font-mono font-medium text-primary hover:underline cursor-pointer"
        >
          <Calculator class="h-3 w-3" />
          <span>
        {{ cursorStats.calc.mode === 'expression'
              ? `= ${cursorStats.calc.formatted}`
              : `Σ ${cursorStats.calc.formatted} (${cursorStats.calc.count})` }}
      </span>
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" :side-offset="8" class="w-64 rounded-none p-3 text-xs shadow-lg select-none">
        <div class="flex items-center justify-between border-b border-border pb-1.5 mb-2">
      <span class="font-medium text-foreground">
        {{ cursorStats.calc.mode === 'expression' ? t('status.calcExprTitle') : t('status.calcSumTitle') }}
      </span>
          <button
              type="button"
              class="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
              @click="copyCalcValue(cursorStats.calc.formatted)"
          >
            <Check v-if="copiedCalc" class="h-3 w-3 text-emerald-500" />
            <Copy v-else class="h-3 w-3" />
            <span>{{ copiedCalc ? t('topMenu.tools.copied') : t('topMenu.tools.copyResult') }}</span>
          </button>
        </div>

        <div class="space-y-1.5 font-mono">
          <div class="flex items-center justify-between">
        <span class="text-muted-foreground font-sans">
          {{ cursorStats.calc.mode === 'expression' ? t('status.calcResult') : t('status.calcSum') }}
        </span>
            <span class="text-primary font-semibold select-text">{{ cursorStats.calc.formatted }}</span>
          </div>
          <template v-if="cursorStats.calc.mode === 'sum'">
            <div class="flex items-center justify-between">
              <span class="text-muted-foreground font-sans">{{ t('status.calcCount') }}</span>
              <span>{{ cursorStats.calc.count }}</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-muted-foreground font-sans">{{ t('status.calcAvg') }}</span>
              <span>{{ Math.round((cursorStats.calc.avg ?? 0) * 1e6) / 1e6 }}</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-muted-foreground font-sans">{{ t('status.calcMinMax') }}</span>
              <span>{{ cursorStats.calc.min }} / {{ cursorStats.calc.max }}</span>
            </div>
          </template>
        </div>

        <div class="mt-2.5 pt-2 border-t border-border flex items-center justify-between gap-1.5">
          <Button
              type="button"
              size="sm"
              variant="outline"
              class="h-6 rounded-none text-[11px] px-2 flex-1"
              :disabled="!!activeTabInfo.isLargePreview || !!activeTabInfo.userReadOnly"
              @click="emit('append-calc'); calcOpen = false"
          >
            {{ t('status.calcInsertBtn') }}
          </Button>
          <Button
              type="button"
              size="sm"
              variant="secondary"
              class="h-6 rounded-none text-[11px] px-2"
              @click="emit('open-rmb-with-calc', cursorStats.calc.formatted); calcOpen = false"
          >
            {{ t('status.calcToRmbBtn') }}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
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
