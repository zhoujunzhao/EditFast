<script setup lang="ts">
import { ref, watch, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { CornerDownLeft } from '@lucide/vue'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import DraggableDialog from './DraggableDialog.vue'

const open = defineModel<boolean>('open', { default: false })

const props = defineProps<{
  currentLine: number
  totalLines: number
}>()

const emit = defineEmits<{
  (e: 'jump-line', line: number): void
}>()

const { t } = useI18n()
const inputLine = ref('')
const inputRef = ref<any>(null)

watch(open, async (isOpen) => {
  if (isOpen) {
    inputLine.value = String(props.currentLine || 1)
    await nextTick()
    const el = inputRef.value?.$el || inputRef.value
    el?.focus()
    el?.select()
  }
})

const handleConfirm = () => {
  const num = Number(inputLine.value)
  if (!Number.isFinite(num) || num < 1) return
  emit('jump-line', Math.min(Math.floor(num), Math.max(1, props.totalLines)))
  open.value = false
}
</script>

<template>
  <DraggableDialog v-model:open="open" :title="t('topMenu.search.goToLineTitle')" :width="320">
    <form class="space-y-3 text-xs" @submit.prevent="handleConfirm">
      <div class="flex items-center justify-between text-muted-foreground">
        <span>{{ t('topMenu.search.currentLineLabel', { line: currentLine }) }}</span>
        <span class="font-mono">1 ~ {{ totalLines }}</span>
      </div>

      <Input
          ref="inputRef"
          v-model="inputLine"
          type="number"
          min="1"
          :max="totalLines"
          :placeholder="t('topMenu.search.goToLinePlaceholder')"
          class="h-8 rounded-none font-mono text-xs"
      />

      <div class="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" class="h-7 rounded-none text-xs" @click="open = false">
          {{ t('dialog.cancel') }}
        </Button>
        <Button type="submit" size="sm" class="h-7 rounded-none text-xs gap-1">
          <CornerDownLeft class="h-3.5 w-3.5" />
          <span>{{ t('topMenu.search.jumpBtn') }}</span>
        </Button>
      </div>
    </form>
  </DraggableDialog>
</template>
