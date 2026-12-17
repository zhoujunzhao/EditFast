<script setup lang="ts">
import {
  FilePlus2,  FolderOpen,  Save,  SaveAll, Printer,  Undo2,  Redo2,  Search,  Replace,
  Columns2, Eye
} from '@lucide/vue'
import { ButtonGroup } from '@/components/ui/button-group'
import { Button } from '@/components/ui/button'
import { useI18n } from 'vue-i18n'

defineProps<{
  hasActiveTab: boolean
  hasDirtyTabs: boolean
  isLargePreview?: boolean
  isCompareMode?: boolean
  canPreview?: boolean
  isPreviewOpen?: boolean

}>()

const emit = defineEmits<{
  (e: 'new-file'): void
  (e: 'open-file'): void
  (e: 'save-file'): void
  (e: 'save-all'): void
  (e: 'print'): void
  (e: 'undo'): void
  (e: 'redo'): void
  (e: 'find'): void
  (e: 'replace'): void
  (e: 'toggle-compare'): void
  (e: 'toggle-preview'): void
}>()

const { t } = useI18n()
</script>

<template>
  <div class="flex h-9 w-full items-center gap-2 border-b bg-muted/20 px-2 select-none">
    <!-- 文件操作组 -->
    <ButtonGroup>
      <Button
          variant="ghost"
          size="icon"
          class="h-7 w-7 rounded-none"
          :title="`${t('topMenu.file.new')} (Ctrl+N)`"
          @click="emit('new-file')"
      >
        <FilePlus2 class="h-4 w-4" />
      </Button>

      <Button
          variant="ghost"
          size="icon"
          class="h-7 w-7 rounded-none"
          :title="`${t('topMenu.file.open')} (Ctrl+O)`"
          @click="emit('open-file')"
      >
        <FolderOpen class="h-4 w-4" />
      </Button>

      <Button
          variant="ghost"
          size="icon"
          class="h-7 w-7 rounded-none"
          :disabled="!hasActiveTab || !!isLargePreview"
          :title="`${t('topMenu.file.save')} (Ctrl+S)`"
          @click="emit('save-file')"
      >
        <Save class="h-4 w-4" />
      </Button>

      <Button
          variant="ghost"
          size="icon"
          class="h-7 w-7 rounded-none"
          :disabled="!hasDirtyTabs"
          :title="`${t('topMenu.file.saveAll')} (Ctrl+Alt+S)`"
          @click="emit('save-all')"
      >
        <SaveAll class="h-4 w-4" />
      </Button>

      <Button
          variant="ghost"
          size="icon"
          class="h-7 w-7 rounded-none"
          :disabled="!hasActiveTab"
          :title="`${t('topMenu.file.print')} (Ctrl+P)`"
          @click="emit('print')"
      >
        <Printer class="h-4 w-4" />
      </Button>
    </ButtonGroup>

    <div class="h-4 w-px bg-border" />

    <!-- 编辑操作组 -->
    <ButtonGroup>
      <Button
          variant="ghost"
          size="icon"
          class="h-7 w-7 rounded-none"
          :disabled="!hasActiveTab || !!isLargePreview"
          :title="`${t('topMenu.edit.undo')} (Ctrl+Z)`"
          @click="emit('undo')"
      >
        <Undo2 class="h-4 w-4" />
      </Button>

      <Button
          variant="ghost"
          size="icon"
          class="h-7 w-7 rounded-none"
          :disabled="!hasActiveTab || !!isLargePreview"
          :title="`${t('topMenu.edit.redo')} (Ctrl+Y)`"
          @click="emit('redo')"
      >
        <Redo2 class="h-4 w-4" />
      </Button>
    </ButtonGroup>

    <div class="h-4 w-px bg-border" />

    <!-- 查找替换操作组 -->
    <ButtonGroup>
      <Button
          variant="ghost"
          size="icon"
          class="h-7 w-7 rounded-none"
          :disabled="!hasActiveTab"
          :title="`${t('topMenu.search.find')} (Ctrl+F)`"
          @click="emit('find')"
      >
        <Search class="h-4 w-4" />
      </Button>

      <Button
          variant="ghost"
          size="icon"
          class="h-7 w-7 rounded-none"
          :disabled="!hasActiveTab || !!isLargePreview"
          :title="`${t('topMenu.search.replace')} (Ctrl+H)`"
          @click="emit('replace')"
      >
        <Replace class="h-4 w-4" />
      </Button>
    </ButtonGroup>

    <div class="h-4 w-px bg-border" />
    <Button
        variant="ghost"
        size="icon"
        class="h-7 w-7 rounded-none"
        :class="isCompareMode ? 'bg-primary/15 text-primary' : ''"
        :disabled="!hasActiveTab"
        :title="t('compare.toggleTip')"
        @click="emit('toggle-compare')"
    >
      <Columns2 class="h-4 w-4" />
    </Button>

    <Button
        v-if="canPreview"
        variant="ghost"
        size="sm"
        class="h-7 rounded-none px-2 text-xs gap-1"
        :class="isPreviewOpen ? 'bg-primary/15 text-primary' : ''"
        :title="`${t('preview.toggleTip')} (Ctrl+Shift+P)`"
        @click="emit('toggle-preview')"
    >
      <Eye class="h-3.5 w-3.5" />
      <span>{{ t('preview.btnLabel') }}</span>
    </Button>


  </div>
</template>
