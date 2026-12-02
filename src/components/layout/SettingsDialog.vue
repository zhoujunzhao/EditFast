<script setup lang="ts">
import { watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Sun, Moon, Minus, Plus, RotateCcw } from '@lucide/vue'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { useAppSettings } from '@/composables/useAppSettings'

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{
  (e: 'change'): void
}>()

const { t } = useI18n()
const { appSettings, resetSettings } = useAppSettings()

watch(
    () => [appSettings.theme, appSettings.fontSize, appSettings.wordWrap],
    () => {
      emit('change')
    }
)

const changeFontSize = (delta: number) => {
  appSettings.fontSize = Math.min(28, Math.max(12, appSettings.fontSize + delta))
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-105 rounded-none select-none">
      <DialogHeader>
        <DialogTitle class="text-base">{{ t('topMenu.setting.dialogTitle') }}</DialogTitle>
      </DialogHeader>

      <div class="py-3 space-y-4 border-y border-border/60 text-xs">
        <!-- 外观主题切换 -->
        <div class="flex items-center justify-between gap-4">
          <span class="font-medium text-foreground">{{ t('topMenu.setting.theme') }}</span>
          <div class="flex items-center border border-border">
            <button
                type="button"
                class="flex items-center gap-1.5 px-3 py-1.5 transition-colors cursor-pointer"
                :class="appSettings.theme === 'light' ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:bg-muted'"
                @click="appSettings.theme = 'light'"
            >
              <Sun class="h-3.5 w-3.5" />
              <span>{{ t('topMenu.setting.themeLight') }}</span>
            </button>
            <button
                type="button"
                class="flex items-center gap-1.5 px-3 py-1.5 border-l border-border transition-colors cursor-pointer"
                :class="appSettings.theme === 'dark' ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:bg-muted'"
                @click="appSettings.theme = 'dark'"
            >
              <Moon class="h-3.5 w-3.5" />
              <span>{{ t('topMenu.setting.themeDark') }}</span>
            </button>
          </div>
        </div>

        <!-- 字体大小调节 -->
        <div class="flex items-center justify-between gap-4">
          <span class="font-medium text-foreground">{{ t('topMenu.setting.fontSize') }}</span>
          <div class="flex items-center gap-1.5">
            <Button
                variant="outline"
                size="icon"
                class="h-7 w-7 rounded-none"
                :disabled="appSettings.fontSize <= 12"
                @click="changeFontSize(-1)"
            >
              <Minus class="h-3.5 w-3.5" />
            </Button>
            <span class="w-12 text-center font-mono text-xs border border-border py-1 bg-muted/30">
              {{ appSettings.fontSize }}px
            </span>
            <Button
                variant="outline"
                size="icon"
                class="h-7 w-7 rounded-none"
                :disabled="appSettings.fontSize >= 28"
                @click="changeFontSize(1)"
            >
              <Plus class="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        <!-- 自动折行开关 -->
        <div class="flex items-center justify-between gap-4">
          <label for="word-wrap-toggle" class="font-medium text-foreground cursor-pointer">
            {{ t('topMenu.setting.wordWrap') }}
          </label>
          <Checkbox
              id="word-wrap-toggle"
              class="rounded-none"
              :model-value="appSettings.wordWrap"
              @update:model-value="(val: boolean | 'indeterminate') => (appSettings.wordWrap = val === true)"
          />
        </div>
      </div>

      <DialogFooter class="flex items-center justify-between sm:justify-between">
        <Button variant="ghost" size="sm" class="rounded-none gap-1.5 text-xs" @click="resetSettings">
          <RotateCcw class="h-3.5 w-3.5" />
          <span>{{ t('topMenu.setting.reset') }}</span>
        </Button>
        <Button variant="outline" size="sm" class="rounded-none text-xs" @click="open = false">
          {{ t('topMenu.about.close') }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
