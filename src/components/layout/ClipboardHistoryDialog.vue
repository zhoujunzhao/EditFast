<script setup lang="ts">
import { ref, computed, watch, nextTick, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { ClipboardList, Search, Trash2, X } from '@lucide/vue'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import DraggableDialog from './DraggableDialog.vue'
import { useClipboardHistory } from '@/composables/useClipboardHistory'

const open = defineModel<boolean>('open', { default: false })

const emit = defineEmits<{
  (e: 'paste-text', text: string): void
}>()

const { t } = useI18n()
const { historyList, syncSystemClipboardOnce, removeHistoryItem, clearHistory } = useClipboardHistory()
const keyword = ref('')
const selectedIndex = ref(0)
const searchInputRef = ref<any>(null)
const listContainerRef = ref<HTMLElement | null>(null)

const filteredList = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return historyList.value
  return historyList.value.filter((item) => item.text.toLowerCase().includes(kw))
})

watch(filteredList, () => {
  selectedIndex.value = 0
})

watch(open, async (isOpen) => {
  if (isOpen) {
    window.addEventListener('keydown', handleKeydown, true)
    keyword.value = ''
    selectedIndex.value = 0
    await syncSystemClipboardOnce()
    await nextTick()
    const raw = searchInputRef.value?.$el ?? searchInputRef.value
    const inputEl = raw instanceof HTMLInputElement ? raw : raw?.querySelector?.('input')
    inputEl?.focus()
  } else {
    window.removeEventListener('keydown', handleKeydown, true)
  }
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown, true)
})

const handleSelectPaste = (text: string) => {
  emit('paste-text', text)
  // 保持弹窗打开，并将焦点重新交回搜索框以支持连续按 ↑/↓ + Enter 粘贴
  nextTick(() => {
    const raw = searchInputRef.value?.$el ?? searchInputRef.value
    const inputEl = raw instanceof HTMLInputElement ? raw : raw?.querySelector?.('input')
    inputEl?.focus()
  })
}

const scrollSelectedIntoView = () => {
  nextTick(() => {
    const container = listContainerRef.value
    if (!container) return
    const activeEl = container.children[selectedIndex.value] as HTMLElement | undefined
    activeEl?.scrollIntoView({ block: 'nearest' })
  })
}

const handleKeydown = (e: KeyboardEvent) => {
  if (!open.value) return
  const list = filteredList.value
  if (list.length === 0) return

  if (e.key === 'ArrowDown') {
    e.preventDefault()
    e.stopPropagation()
    selectedIndex.value = (selectedIndex.value + 1) % list.length
    scrollSelectedIntoView()
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    e.stopPropagation()
    selectedIndex.value = (selectedIndex.value - 1 + list.length) % list.length
    scrollSelectedIntoView()
  } else if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault()
    e.stopPropagation()
    const target = list[selectedIndex.value]
    if (target) handleSelectPaste(target.text)
  }
}

const formatPreview = (text: string) => {
  const singleLine = text.replace(/\r\n|\r|\n/g, ' ↵ ')
  return singleLine.length > 160 ? `${singleLine.slice(0, 160)}...` : singleLine
}

const formatTime = (ts: number) => {
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}
</script>

<template>
  <DraggableDialog v-model:open="open" :title="t('topMenu.edit.clipboardHistoryTitle')" :width="480" content-class="p-3">
    <div class="space-y-2.5 text-xs">
      <div class="flex items-center gap-1.5">
        <div class="relative flex-1">
          <Search class="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
              ref="searchInputRef"
              v-model="keyword"
              :placeholder="t('topMenu.edit.clipboardSearchPlaceholder')"
              class="h-7 rounded-none pl-7 text-xs"
          />
        </div>
        <Button
            type="button"
            variant="outline"
            size="sm"
            class="h-7 rounded-none text-xs gap-1 shrink-0"
            :disabled="historyList.length === 0"
            @click="clearHistory"
        >
          <Trash2 class="h-3.5 w-3.5" />
          <span>{{ t('topMenu.tools.clear') }}</span>
        </Button>
      </div>

      <div v-if="filteredList.length === 0" class="flex flex-col items-center justify-center gap-1.5 border border-border bg-muted/20 py-10 text-muted-foreground">
        <ClipboardList class="h-5 w-5 opacity-60" />
        <span>{{ t('topMenu.edit.clipboardEmpty') }}</span>
      </div>

      <div v-else ref="listContainerRef" class="max-h-72 overflow-y-auto border border-border bg-muted/10 divide-y divide-border/60">
        <div
            v-for="(item, idx) in filteredList"
            :key="item.id"
            role="button"
            tabindex="0"
            :class="selectedIndex === idx ? 'bg-primary/15 text-foreground' : 'hover:bg-muted/60 text-foreground'"
            class="group flex items-start justify-between gap-2 px-2.5 py-2 cursor-pointer transition-colors"
            @mouseenter="selectedIndex = idx"
            @click="handleSelectPaste(item.text)"
        >
          <div class="min-w-0 flex-1 space-y-1">
            <p class="font-mono text-xs break-all line-clamp-2 leading-relaxed">
              {{ formatPreview(item.text) }}
            </p>
            <div class="flex items-center gap-2 text-[10px] text-muted-foreground font-mono">
              <span>{{ formatTime(item.timestamp) }}</span>
              <span>·</span>
              <span>{{ item.text.length }} chars</span>
            </div>
          </div>

          <button
              type="button"
              :title="t('tabs.closeCurrent')"
              class="shrink-0 p-1 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-destructive transition-opacity cursor-pointer"
              @click.stop="removeHistoryItem(item.id)"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <p class="text-[11px] text-muted-foreground">
        {{ t('topMenu.edit.clipboardHint') }}
      </p>
    </div>
  </DraggableDialog>
</template>
