<script setup lang="ts">
import { reactive, ref, watch, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  ArrowDown, ArrowUp, Replace, ReplaceAll, ChevronRight, ChevronDown,
  CaseSensitive, WholeWord, Regex, HardDrive, Loader2, ListFilter
} from '@lucide/vue'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import type { SearchOptions, MatchLineItem } from './CodeEditor.vue'
import DraggableDialog from './DraggableDialog.vue'
import { searchLargeFile, type LargeSearchHit } from '@/utils/streamReader'

const open = defineModel<boolean>('open', { default: false })
const showReplace = defineModel<boolean>('showReplace', { default: false })

const props = defineProps<{
  initialText?: string
  triggerKey?: number
  activeTabId?: string
  matchStat: { current: number; total: number }
  matchList?: { items: MatchLineItem[]; truncated: boolean }
  isLargePreview?: boolean
  activeFilePath?: string | null
  activeEncoding?: string
}>()

const emit = defineEmits<{
  (e: 'query-change', opts: SearchOptions): void
  (e: 'find-next', opts: SearchOptions): void
  (e: 'find-prev', opts: SearchOptions): void
  (e: 'replace-one', opts: SearchOptions): void
  (e: 'replace-all', opts: SearchOptions): void
  (e: 'list-all-matches', opts: SearchOptions): void
  (e: 'jump-match-range', from: number, to: number, opts: SearchOptions): void
  (e: 'jump-large-hit', offset: number, opts: SearchOptions): void
  (e: 'close'): void
}>()

const { t } = useI18n()
const searchInputRef = ref<any>(null)

const showAllMatches = ref(false)
const activeMatchFrom = ref<number | null>(null)

const form = reactive<SearchOptions>({
  search: '',
  replace: '',
  caseSensitive: false,
  wholeWord: false,
  regexp: false
})

const isScanningDisk = ref(false)
const diskHits = ref<LargeSearchHit[]>([])
const diskTruncated = ref(false)
const hasScannedDisk = ref(false)

const handleFullFileScan = async () => {
  if (!props.activeFilePath || !form.search || isScanningDisk.value) return
  isScanningDisk.value = true
  try {
    const res = await searchLargeFile(
        props.activeFilePath,
        form.search,
        props.activeEncoding || 'UTF-8',
        form.caseSensitive,
        500
    )
    diskHits.value = res.hits
    diskTruncated.value = res.truncated
    hasScannedDisk.value = true
  } finally {
    isScanningDisk.value = false
  }
}

const handleKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Enter') {
    e.preventDefault()
    if (e.shiftKey) emit('find-prev', { ...form })
    else emit('find-next', { ...form })
  }
}

const handleListAll = () => {
  if (!form.search) return
  showAllMatches.value = true
  emit('list-all-matches', { ...form })
}

const handleSelectMatchItem = (item: MatchLineItem) => {
  activeMatchFrom.value = item.from
  emit('jump-match-range', item.from, item.to, { ...form })
}

watch(() => [form.search, form.caseSensitive, form.wholeWord, form.regexp],
    () => {
      if (open.value) {
        emit('query-change', { ...form })
      }
    }
)

const activateDialog = async () => {
  if (props.initialText) {
    form.search = props.initialText
  }
  if (props.isLargePreview) {
    showReplace.value = false
  }
  emit('query-change', { ...form })
  await nextTick()
  const el = searchInputRef.value?.$el || searchInputRef.value
  el?.focus()
  el?.select()
}

watch(open, async (isOpen) => {
  if (isOpen) await activateDialog()
  else emit('close')
})

watch(() => props.triggerKey, async () => {
  if (open.value) await activateDialog()
})

watch(() => props.activeTabId, async (newTabId) => {
  if (open.value && newTabId) {
    if (props.isLargePreview) {
      showReplace.value = false
    }
    await nextTick()
    emit('query-change', { ...form })
  }
})

watch(
    () => [props.activeTabId, form.search, form.caseSensitive, form.wholeWord, form.regexp],
    () => {
      diskHits.value = []
      diskTruncated.value = false
      hasScannedDisk.value = false
      showAllMatches.value = false
      activeMatchFrom.value = null
    }
)

</script>
<template>
  <DraggableDialog
      v-model:open="open"
      :title="showReplace && !isLargePreview ? t('topMenu.search.replace') : t('topMenu.search.find')"
      :width="390"
      placement="top-right"
      content-class="p-2.5"
  >
    <div class="flex items-start gap-1.5" @keydown="handleKeydown">
      <button
          v-if="!isLargePreview"
          type="button"
          class="mt-1 p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          @click="showReplace = !showReplace"
      >
        <ChevronDown v-if="showReplace" class="h-3.5 w-3.5" />
        <ChevronRight v-else class="h-3.5 w-3.5" />
      </button>

      <div class="flex-1 min-w-0 space-y-2">
        <div class="flex items-center gap-1">
          <Input
              ref="searchInputRef"
              v-model="form.search"
              :placeholder="t('topMenu.search.findPlaceholder')"
              class="h-7 rounded-none text-xs flex-1"
          />

          <button
              type="button"
              :title="t('topMenu.search.matchCase')"
              class="h-7 w-7 flex items-center justify-center border text-xs transition-colors shrink-0"
              :class="form.caseSensitive ? 'border-primary bg-primary/15 text-primary' : 'border-border text-muted-foreground hover:bg-muted'"
              @click="form.caseSensitive = !form.caseSensitive"
          >
            <CaseSensitive class="h-3.5 w-3.5" />
          </button>

          <button
              type="button"
              :title="t('topMenu.search.wholeWord')"
              class="h-7 w-7 flex items-center justify-center border text-xs transition-colors shrink-0"
              :class="form.wholeWord ? 'border-primary bg-primary/15 text-primary' : 'border-border text-muted-foreground hover:bg-muted'"
              @click="form.wholeWord = !form.wholeWord"
          >
            <WholeWord class="h-3.5 w-3.5" />
          </button>

          <button
              type="button"
              :title="t('topMenu.search.useRegex')"
              class="h-7 w-7 flex items-center justify-center border text-xs transition-colors shrink-0"
              :class="form.regexp ? 'border-primary bg-primary/15 text-primary' : 'border-border text-muted-foreground hover:bg-muted'"
              @click="form.regexp = !form.regexp"
          >
            <Regex class="h-3.5 w-3.5" />
          </button>
        </div>

        <div class="flex items-center justify-between text-[11px] text-muted-foreground">
          <span>
            <template v-if="!form.search" />
            <template v-else-if="matchStat.total > 0">
              {{ t('topMenu.search.matchCount', { current: matchStat.current, total: matchStat.total }) }}
            </template>
            <template v-else>
              {{ t('topMenu.search.noMatch') }}
            </template>
          </span>

          <div class="flex items-center gap-1">
            <Button
                variant="outline"
                size="sm"
                class="h-6 rounded-none text-[11px] px-1.5 gap-1"
                :disabled="matchStat.total === 0"
                :title="t('topMenu.search.findAllInDoc')"
                @click="handleListAll"
            >
              <ListFilter class="h-3 w-3" />
              <span>{{ t('topMenu.search.findAllBtn') }}</span>
            </Button>
            <Button
                variant="outline"
                size="icon"
                class="h-6 w-6 rounded-none"
                :disabled="matchStat.total === 0"
                :title="`${t('topMenu.search.findPrev')} (Shift+Enter)`"
                @click="emit('find-prev', { ...form })"
            >
              <ArrowUp class="h-3.5 w-3.5" />
            </Button>
            <Button
                variant="outline"
                size="icon"
                class="h-6 w-6 rounded-none"
                :disabled="matchStat.total === 0"
                :title="`${t('topMenu.search.findNext')} (Enter)`"
                @click="emit('find-next', { ...form })"
            >
              <ArrowDown class="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        <!-- 普通文件替换区 -->
        <div v-if="showReplace && !isLargePreview" class="flex items-center gap-1 pt-1 border-t border-border/60">
          <Input
              v-model="form.replace"
              :placeholder="t('topMenu.search.replacePlaceholder')"
              class="h-7 rounded-none text-xs flex-1"
          />
          <Button
              variant="outline"
              size="icon"
              class="h-7 w-7 rounded-none shrink-0"
              :disabled="matchStat.total === 0"
              :title="t('topMenu.search.replaceOne')"
              @click="emit('replace-one', { ...form })"
          >
            <Replace class="h-3.5 w-3.5" />
          </Button>
          <Button
              variant="outline"
              size="icon"
              class="h-7 w-7 rounded-none shrink-0"
              :disabled="matchStat.total === 0"
              :title="t('topMenu.search.replaceAll')"
              @click="emit('replace-all', { ...form })"
          >
            <ReplaceAll class="h-3.5 w-3.5" />
          </Button>
        </div>

        <!-- 当前文档所有匹配行汇总列表 -->
        <div
            v-if="showAllMatches && matchList && matchList.items.length > 0"
            class="pt-1.5 border-t border-border/60 space-y-1"
        >
          <div class="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>
              {{ matchList.truncated
                ? t('topMenu.search.diskHitsTruncated', { count: matchList.items.length })
                : t('topMenu.search.diskHitsCount', { count: matchList.items.length }) }}
            </span>
            <button
                type="button"
                class="text-[11px] hover:text-foreground cursor-pointer"
                @click="showAllMatches = false"
            >
              {{ t('topMenu.about.close') }}
            </button>
          </div>

          <div class="max-h-48 overflow-y-auto border border-border bg-muted/20 divide-y divide-border/50">
            <button
                v-for="(item, idx) in matchList.items"
                :key="`${item.from}-${idx}`"
                type="button"
                @click="handleSelectMatchItem(item)"
                :class="activeMatchFrom === item.from ? 'bg-primary/15 text-primary' : 'hover:bg-accent text-foreground/90'"
                class="w-full px-2 py-1 text-left text-[11px] flex items-center gap-2 transition-colors cursor-pointer"
            >
              <span class="shrink-0 font-mono text-[10px] text-primary w-11">L{{ item.lineNumber }}</span>
              <span class="truncate font-mono">{{ item.lineText }}</span>
            </button>
          </div>
        </div>

        <!-- 大文件全文件磁盘流式扫描 -->
        <div v-if="isLargePreview" class="pt-1.5 border-t border-border/60 space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <Button
                variant="secondary"
                size="sm"
                class="h-6 rounded-none text-[11px] gap-1 px-2"
                :disabled="!form.search || isScanningDisk"
                @click="handleFullFileScan"
            >
              <Loader2 v-if="isScanningDisk" class="h-3 w-3 animate-spin" />
              <HardDrive v-else class="h-3 w-3" />
              <span>{{ isScanningDisk ? t('topMenu.search.scanningDisk') : t('topMenu.search.scanFullFile') }}</span>
            </Button>

            <span v-if="hasScannedDisk" class="text-[11px] text-muted-foreground">
              {{ diskTruncated
                ? t('topMenu.search.diskHitsTruncated', { count: diskHits.length })
                : t('topMenu.search.diskHitsCount', { count: diskHits.length }) }}
            </span>
          </div>

          <div
              v-if="diskHits.length > 0"
              class="max-h-44 overflow-y-auto border border-border bg-muted/20 divide-y divide-border/50"
          >
            <button
                v-for="(hit, idx) in diskHits"
                :key="`${hit.offset}-${idx}`"
                type="button"
                @click="emit('jump-large-hit', hit.offset, { ...form })"
                class="w-full px-2 py-1 text-left text-[11px] hover:bg-accent flex items-center gap-2 transition-colors cursor-pointer"
            >
              <span class="shrink-0 font-mono text-[10px] text-primary w-11">{{ hit.percent }}%</span>
              <span class="truncate font-mono text-foreground/90">{{ hit.preview }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </DraggableDialog>
</template>
