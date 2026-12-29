<script setup lang="ts">
import { ref, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { Pin, PinOff, Copy, Check, GitCompare, FolderOpen, Terminal, Lock, Unlock } from '@lucide/vue'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { invoke } from '@tauri-apps/api/core'
import { message } from '@tauri-apps/plugin-dialog'
import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator
} from '@/components/ui/context-menu'
import type { TabItem } from '@/utils/tabCache'

const props = defineProps<{
  tab: TabItem
  index: number
  tabs: TabItem[]
  activeTabId: string
}>()

const emit = defineEmits<{
  (e: 'close-current', id: string): void
  (e: 'close-others', id: string): void
  (e: 'close-right', id: string): void
  (e: 'close-all'): void
  (e: 'toggle-pin', id: string): void
  (e: 'toggle-readonly', id: string): void
  (e: 'compare-with-active', id: string): void
}>()

const { t } = useI18n()
const showCopyToast = ref(false)
let toastTimer: ReturnType<typeof setTimeout> | null = null

const openContainingFolder = async () => {
  if (!props.tab.filePath) return
  try {
    await invoke('open_file_in_explorer', { path: props.tab.filePath })
  } catch (e: any) {
    await message(e?.message || String(e), { kind: 'error' })
  }
}

const openInTerminal = async () => {
  if (!props.tab.filePath) return
  try {
    await invoke('open_terminal_at_file', { path: props.tab.filePath })
  } catch (e: any) {
    await message(e?.message || String(e), { kind: 'error' })
  }
}

const copyTabFilePath = async () => {
  if (!props.tab.filePath) return
  try {
    await writeText(props.tab.filePath)
  } catch {
    await navigator.clipboard.writeText(props.tab.filePath)
  }

  showCopyToast.value = true
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    showCopyToast.value = false
    toastTimer = null
  }, 3000)
}

onUnmounted(() => {
  if (toastTimer) clearTimeout(toastTimer)
})
</script>

<template>
  <ContextMenuContent class="min-w-48 w-max rounded-none">
    <ContextMenuItem class="rounded-none text-xs" :disabled="!!tab.pinned" @click="emit('close-current', tab.id)">
      {{ t('tabs.closeCurrent') }}
    </ContextMenuItem>
    <ContextMenuItem
        class="rounded-none text-xs"
        :disabled="tabs.filter(item => !item.pinned && item.id !== tab.id).length === 0"
        @click="emit('close-others', tab.id)"
    >
      {{ t('tabs.closeOthers') }}
    </ContextMenuItem>
    <ContextMenuItem
        class="rounded-none text-xs"
        :disabled="tabs.slice(index + 1).filter(item => !item.pinned).length === 0"
        @click="emit('close-right', tab.id)"
    >
      {{ t('tabs.closeRight') }}
    </ContextMenuItem>
    <ContextMenuItem
        class="rounded-none text-xs"
        :disabled="tabs.filter(item => !item.pinned).length === 0"
        @click="emit('close-all')"
    >
      {{ t('tabs.closeAll') }}
    </ContextMenuItem>
    <ContextMenuSeparator />
    <ContextMenuItem class="rounded-none text-xs whitespace-nowrap" @click="emit('toggle-pin', tab.id)">
      <PinOff v-if="tab.pinned" class="h-3.5 w-3.5" />
      <Pin v-else class="h-3.5 w-3.5" />
      <span>{{ tab.pinned ? t('tabs.unpinTab') : t('tabs.pinTab') }}</span>
    </ContextMenuItem>
    <ContextMenuItem
        class="rounded-none text-xs whitespace-nowrap"
        :disabled="!!tab.isLargePreview"
        @click="emit('toggle-readonly', tab.id)"
    >
      <Unlock v-if="tab.userReadOnly" class="h-3.5 w-3.5" />
      <Lock v-else class="h-3.5 w-3.5" />
      <span>{{ tab.userReadOnly ? t('tabs.unlockReadOnly') : t('tabs.lockReadOnly') }}</span>
    </ContextMenuItem>
    <ContextMenuSeparator />
    <ContextMenuItem
        class="rounded-none text-xs whitespace-nowrap"
        :disabled="!activeTabId || tab.id === activeTabId"
        @click="emit('compare-with-active', tab.id)"
    >
      <GitCompare class="h-3.5 w-3.5" />
      <span>{{ t('tabs.compareWithActive') }}</span>
    </ContextMenuItem>
    <ContextMenuSeparator />
    <ContextMenuItem class="rounded-none text-xs whitespace-nowrap" :disabled="!tab.filePath" @click="openContainingFolder">
      <FolderOpen class="h-3.5 w-3.5" />
      <span>{{ t('tabs.openContainingFolder') }}</span>
    </ContextMenuItem>
    <ContextMenuItem class="rounded-none text-xs whitespace-nowrap" :disabled="!tab.filePath" @click="openInTerminal">
      <Terminal class="h-3.5 w-3.5" />
      <span>{{ t('tabs.openInTerminal') }}</span>
    </ContextMenuItem>
    <ContextMenuItem class="rounded-none text-xs whitespace-nowrap" :disabled="!tab.filePath" @click="copyTabFilePath">
      <Copy class="h-3.5 w-3.5" />
      <span>{{ t('tabs.copyFullPath') }}</span>
    </ContextMenuItem>
  </ContextMenuContent>

  <Teleport to="body">
    <div
        v-if="showCopyToast"
        class="fixed top-12 left-1/2 z-50 -translate-x-1/2 flex items-center gap-2 border border-border bg-background px-4 py-2 text-xs text-foreground shadow-lg select-none pointer-events-none"
    >
      <Check class="h-3.5 w-3.5 text-emerald-500 shrink-0" />
      <span>{{ t('tabs.copyFullPathSuccess') }}</span>
    </div>
  </Teleport>
</template>
