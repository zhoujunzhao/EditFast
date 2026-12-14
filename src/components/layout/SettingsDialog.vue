<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Sun, Moon, Minus, Plus, RotateCcw } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { useAppSettings } from '@/composables/useAppSettings'
import DraggableDialog from './DraggableDialog.vue'
import { LANGUAGE_OPTIONS, type EditorLanguage } from '@/utils/languageHelper'
import type { IndentStyle } from '@/utils/tabCache'

const selectedIndentLang = ref<EditorLanguage>('plaintext')

const currentLangIndent = computed<IndentStyle>({
  get: () => appSettings.languageIndents?.[selectedIndentLang.value] || '2',
  set: (val) => {
    if (!appSettings.languageIndents) appSettings.languageIndents = {}
    appSettings.languageIndents[selectedIndentLang.value] = val
    emit('change')
  }
})


const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{
  (e: 'change'): void
}>()

const { t } = useI18n()
const { appSettings, fontOptions, loadSystemFonts, resetSettings } = useAppSettings()

watch(
    open,
    (isOpen) => {
      if (isOpen) {
        void loadSystemFonts()
      }
    },
    { immediate: true }
)

watch(
    () => [appSettings.theme, appSettings.fontFamily, appSettings.fontSize, appSettings.wordWrap, appSettings.showWhitespace],
    () => {
      emit('change')
    }
)

const changeFontSize = (delta: number) => {
  appSettings.fontSize = Math.min(28, Math.max(12, appSettings.fontSize + delta))
}
</script>

<template>
  <DraggableDialog v-model:open="open" :title="t('topMenu.setting.dialogTitle')" :width="420">
    <div class="space-y-3">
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

        <!-- 系统已安装字体选择 -->
        <div class="flex items-center justify-between gap-4">
          <span class="font-medium text-foreground shrink-0">{{ t('topMenu.setting.fontFamily') }}</span>
          <NativeSelect
              v-model="appSettings.fontFamily"
              class="h-7 w-48 rounded-none text-xs py-1"
              :style="{ fontFamily: appSettings.fontFamily }"
          >
            <NativeSelectOption
                v-for="item in fontOptions"
                :key="item.value"
                :value="item.value"
                :style="{ fontFamily: item.value }"
            >
              {{ item.labelKey ? t(item.labelKey) : item.label }}
            </NativeSelectOption>
          </NativeSelect>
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

        <!-- 显示空白字符/换行符开关 -->
        <div class="flex items-center justify-between gap-4">
          <label for="show-whitespace-toggle" class="font-medium text-foreground cursor-pointer">
            {{ t('topMenu.edit.showWhitespace') }}
          </label>
          <Checkbox
              id="show-whitespace-toggle"
              class="rounded-none"
              :model-value="!!appSettings.showWhitespace"
              @update:model-value="(val: boolean | 'indeterminate') => (appSettings.showWhitespace = val === true)"
          />
        </div>

        <!-- 按语言配置缩进风格 -->
        <div class="space-y-2 pt-2 border-t border-border/60">
          <div class="flex items-center justify-between gap-2">
            <span class="font-medium text-foreground shrink-0">{{ t('topMenu.setting.languageIndent') }}</span>
            <div class="flex items-center gap-1.5">
              <NativeSelect v-model="selectedIndentLang" class="h-7 w-32 rounded-none text-xs py-1">
                <NativeSelectOption v-for="lang in LANGUAGE_OPTIONS" :key="lang.value" :value="lang.value">
                  {{ lang.label }}
                </NativeSelectOption>
              </NativeSelect>
              <NativeSelect v-model="currentLangIndent" class="h-7 w-28 rounded-none text-xs py-1">
                <NativeSelectOption value="2">{{ t('topMenu.setting.indent2Spaces') }}</NativeSelectOption>
                <NativeSelectOption value="4">{{ t('topMenu.setting.indent4Spaces') }}</NativeSelectOption>
                <NativeSelectOption value="tab">{{ t('topMenu.setting.indentTab') }}</NativeSelectOption>
              </NativeSelect>
            </div>
          </div>

          <div class="flex flex-wrap gap-1 pt-0.5">
            <button
                v-for="lang in LANGUAGE_OPTIONS"
                :key="lang.value"
                type="button"
                @click="selectedIndentLang = lang.value"
                :class="selectedIndentLang === lang.value ? 'border-primary bg-primary/15 text-primary' : 'border-border bg-muted/30 text-muted-foreground hover:text-foreground'"
                class="border px-1.5 py-0.5 text-[10px] font-mono transition-colors cursor-pointer"
            >
              {{ lang.label }}: {{ (appSettings.languageIndents?.[lang.value] || '2') === 'tab' ? 'Tab' : `${appSettings.languageIndents?.[lang.value] || '2'}sp` }}
            </button>
          </div>
        </div>


      </div>

      <div class="flex items-center justify-between">
        <Button variant="ghost" size="sm" class="rounded-none gap-1.5 text-xs" @click="resetSettings">
          <RotateCcw class="h-3.5 w-3.5" />
          <span>{{ t('topMenu.setting.reset') }}</span>
        </Button>
        <Button variant="outline" size="sm" class="rounded-none text-xs" @click="open = false">
          {{ t('topMenu.about.close') }}
        </Button>
      </div>
    </div>
  </DraggableDialog>
</template>
