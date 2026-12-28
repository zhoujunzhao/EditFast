<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import { message } from '@tauri-apps/plugin-dialog'
import {
  FileIcon, FolderIcon, InfoIcon, SaveIcon, SettingsIcon, Printer, RedoIcon, UndoIcon,
  Scissors, CopyIcon, ClipboardPaste, TextSelect, Search, Replace, Braces, Minimize2,
  Binary, Link2, Languages, LogOut, CaseSensitive, CaseLower, CaseUpper, ArrowUpDown,
  ALargeSmall, Type, Rows3, CopyPlus, Trash2, RefreshCw, Columns2, ArrowDownToLine, Eye,
  Clock, Fingerprint, Hash, Wand2, ArrowUp, ArrowDown, ArrowUpAZ, ArrowDownZA, ArrowUpNarrowWide,
  ArrowDownWideNarrow, ListChecks, ListMinus, Eraser, FoldVertical, Space, WrapText, CalendarClock,
  History, CheckSquare, KeyRound, BadgeJapaneseYen, ClipboardList
} from '@lucide/vue'
import {
  Menubar, MenubarCheckboxItem, MenubarContent, MenubarGroup, MenubarItem, MenubarMenu,
  MenubarRadioGroup, MenubarRadioItem, MenubarSeparator, MenubarShortcut,
  MenubarSub, MenubarSubContent, MenubarSubTrigger, MenubarTrigger
} from '@/components/ui/menubar'
import { useI18n } from 'vue-i18n'
import WindowControls from './WindowControls.vue'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { LANGUAGE_OPTIONS, type EditorLanguage } from '@/utils/languageHelper'
import { formatCurrentDateTimePreset, type CaseTransformMode, type DateTimeFormatPreset } from '@/utils/textTools'
import type { LineOperationType } from '@/utils/lineOperations'
import { useAppSettings } from '@/composables/useAppSettings'

const appWindow = getCurrentWindow()
const { appSettings } = useAppSettings()
const menuNow = ref(new Date())

defineProps<{
  currentEncoding: string
  hasActiveTab: boolean
  currentLanguage: EditorLanguage
  isLargePreview?: boolean
  isCompareMode?: boolean
  canPreview?: boolean
  recentFiles?: string[]
}>()

const refreshMenuNow = () => {
  menuNow.value = new Date()
}

const emit = defineEmits<{
  (e: 'new-file'): void
  (e: 'open-file'): void
  (e: 'save-file'): void
  (e: 'save-as'): void
  (e: 'print'): void
  (e: 'print-now'): void
  (e: 'change-encoding', encoding: string): void
  (e: 'format-json'): void
  (e: 'minify-json'): void
  (e: 'open-codec', mode: 'base64' | 'url'): void
  (e: 'undo'): void
  (e: 'redo'): void
  (e: 'cut'): void
  (e: 'copy'): void
  (e: 'paste'): void
  (e: 'select-all'): void
  (e: 'find'): void
  (e: 'replace'): void
  (e: 'open-about'): void
  (e: 'check-update'): void
  (e: 'change-language', lang: EditorLanguage): void
  (e: 'open-settings'): void
  (e: 'sync-settings'): void
  (e: 'transform-case', mode: CaseTransformMode): void
  (e: 'line-op', op: LineOperationType): void
  (e: 'insert-datetime', preset: DateTimeFormatPreset): void
  (e: 'toggle-compare'): void
  (e: 'go-to-line'): void
  (e: 'toggle-preview'): void
  (e: 'open-devtools', tab: 'timestamp' | 'uuid' | 'hash' | 'password' | 'rmb'): void
  (e: 'format-code'): void
  (e: 'open-recent', path: string): void
  (e: 'clear-recent'): void
  (e: 'open-clipboard-history'): void
}>()

const { t, locale } = useI18n()
const isWindows = navigator.userAgent.toLowerCase().includes('windows')
const hasContextMenu = ref(false)

onMounted(async () => {
  if (isWindows) {
    try {
      hasContextMenu.value = await invoke<boolean>('check_windows_context_menu')
    } catch (e) {
      console.error('检查右键菜单状态失败:', e)
    }
  }
})

const handleToggleContextMenu = async (checked: boolean) => {
  try {
    const res = await invoke<boolean>('toggle_windows_context_menu', {
      enable: checked,
      menuTitle: t('topMenu.setting.winContextMenuLabel')
    })
    hasContextMenu.value = res
    await message(
        res ? t('topMenu.setting.winContextMenuAdded') : t('topMenu.setting.winContextMenuRemoved'),
        { title: t('topMenu.setting.self'), kind: 'info' }
    )
  } catch (e) {
    console.error('设置右键菜单失败:', e)
  }
}

const switchLang = (lang: 'zh-CN' | 'en-US') => {
  locale.value = lang
  localStorage.setItem('edit-fast-locale', lang)
}
</script>
<template>
  <div class="flex h-9 w-full items-center justify-between border-b bg-background select-none">
    <Menubar class="border-none bg-transparent shadow-none h-9 px-1" @update:model-value="refreshMenuNow">

      <!--文件菜单-->
      <MenubarMenu>
        <MenubarTrigger>{{ t('topMenu.file.self') }}</MenubarTrigger>
        <MenubarContent>
          <MenubarItem @click="emit('new-file')">
            <FileIcon /> {{ t('topMenu.file.new') }} <MenubarShortcut>Ctrl+N</MenubarShortcut>
          </MenubarItem>
          <MenubarItem @click="emit('open-file')">
            <FolderIcon /> {{ t('topMenu.file.open') }} <MenubarShortcut>Ctrl+O</MenubarShortcut>
          </MenubarItem>
          <MenubarSub>
            <MenubarSubTrigger class="gap-2">
              <History class="h-4 w-4 text-muted-foreground" />
              <span>{{ t('topMenu.file.recentFiles') }}</span>
            </MenubarSubTrigger>
            <MenubarSubContent class="w-72">
              <template v-if="recentFiles && recentFiles.length > 0">
                <MenubarItem
                    v-for="filePath in recentFiles"
                    :key="filePath"
                    :title="filePath"
                    @click="emit('open-recent', filePath)"
                >
                  <FileIcon class="shrink-0" />
                  <span class="truncate">{{ filePath.split(/[/\\]/).pop() || filePath }}</span>
                </MenubarItem>
                <MenubarSeparator />
                <MenubarItem @click="emit('clear-recent')">
                  <Trash2 class="shrink-0" />
                  <span>{{ t('topMenu.file.clearRecent') }}</span>
                </MenubarItem>
              </template>
              <MenubarItem v-else disabled>
                <span>{{ t('topMenu.file.noRecentFiles') }}</span>
              </MenubarItem>
            </MenubarSubContent>
          </MenubarSub>
          <MenubarSeparator />

          <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('save-file')">
            <SaveIcon /> {{ t('topMenu.file.save') }} <MenubarShortcut>Ctrl+S</MenubarShortcut>
          </MenubarItem>
          <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('save-as')">
            <SaveIcon /> {{ t('topMenu.file.saveAs') }} <MenubarShortcut>Ctrl+Shift+S</MenubarShortcut>
          </MenubarItem>
          <MenubarSeparator />

          <MenubarItem :disabled="!hasActiveTab" @click="emit('print')">
            <Printer /> {{ t('topMenu.file.print') }} <MenubarShortcut>Ctrl+P</MenubarShortcut>
          </MenubarItem>
          <MenubarItem :disabled="!hasActiveTab" @click="emit('print-now')">
            <Printer /> {{ t('topMenu.file.printNow') }}
          </MenubarItem>
          <MenubarSeparator />

          <MenubarItem @click="appWindow.close()">
            <LogOut /> {{ t('topMenu.file.exit') }}
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>

      <!--编辑菜单-->
      <MenubarMenu>
        <MenubarTrigger>{{ t('topMenu.edit.self') }}</MenubarTrigger>
        <MenubarContent>
          <MenubarGroup>
            <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('undo')">
              <UndoIcon /> {{ t('topMenu.edit.undo') }} <MenubarShortcut>Ctrl+Z</MenubarShortcut>
            </MenubarItem>
            <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('redo')">
              <RedoIcon /> {{ t('topMenu.edit.redo') }} <MenubarShortcut>Ctrl+Y</MenubarShortcut>
            </MenubarItem>
            <MenubarSeparator />

            <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('cut')">
              <Scissors /> {{ t('topMenu.edit.cut') }} <MenubarShortcut>Ctrl+X</MenubarShortcut>
            </MenubarItem>
            <MenubarItem :disabled="!hasActiveTab" @click="emit('copy')">
              <CopyIcon /> {{ t('topMenu.edit.copy') }} <MenubarShortcut>Ctrl+C</MenubarShortcut>
            </MenubarItem>
            <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('paste')">
              <ClipboardPaste /> {{ t('topMenu.edit.paste') }} <MenubarShortcut>Ctrl+V</MenubarShortcut>
            </MenubarItem>
            <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('open-clipboard-history')">
              <ClipboardList /> {{ t('topMenu.edit.clipboardHistory') }} <MenubarShortcut>Ctrl+Shift+V</MenubarShortcut>
            </MenubarItem>
            <MenubarSeparator />

            <MenubarItem :disabled="!hasActiveTab" @click="emit('select-all')">
              <TextSelect /> {{ t('topMenu.edit.selectAll') }} <MenubarShortcut>Ctrl+A</MenubarShortcut>
            </MenubarItem>
            <MenubarSeparator />

            <MenubarSub>
              <MenubarSubTrigger :disabled="!hasActiveTab || !!isLargePreview" class="gap-2">
                <CaseSensitive class="h-4 w-4 text-muted-foreground" />
                <span>{{ t('topMenu.edit.changeCase') }}</span>
              </MenubarSubTrigger>
              <MenubarSubContent>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('transform-case', 'lowercase')">
                  <CaseLower /> {{ t('topMenu.edit.toLowerCase') }} <MenubarShortcut>Ctrl+Shift+L</MenubarShortcut>
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('transform-case', 'uppercase')">
                  <CaseUpper /> {{ t('topMenu.edit.toUpperCase') }} <MenubarShortcut>Ctrl+Shift+U</MenubarShortcut>
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('transform-case', 'invert')">
                  <ArrowUpDown /> {{ t('topMenu.edit.invertCase') }} <MenubarShortcut>Ctrl+Shift+I</MenubarShortcut>
                </MenubarItem>
                <MenubarSeparator />
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('transform-case', 'title')">
                  <ALargeSmall /> {{ t('topMenu.edit.titleCase') }}
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('transform-case', 'sentence')">
                  <Type /> {{ t('topMenu.edit.sentenceCase') }}
                </MenubarItem>
              </MenubarSubContent>
            </MenubarSub>

            <MenubarSub>
              <MenubarSubTrigger :disabled="!hasActiveTab || !!isLargePreview" class="gap-2">
                <Rows3 class="h-4 w-4 text-muted-foreground" />
                <span>{{ t('topMenu.edit.lineOps') }}</span>
              </MenubarSubTrigger>
              <MenubarSubContent class="w-60">
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('line-op', 'move-up')">
                  <ArrowUp /> {{ t('topMenu.edit.moveLineUp') }} <MenubarShortcut>Alt+↑</MenubarShortcut>
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('line-op', 'move-down')">
                  <ArrowDown /> {{ t('topMenu.edit.moveLineDown') }} <MenubarShortcut>Alt+↓</MenubarShortcut>
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('line-op', 'duplicate-down')">
                  <CopyPlus /> {{ t('topMenu.edit.duplicateLine') }}
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('line-op', 'duplicate-up')">
                  <CopyPlus /> {{ t('topMenu.edit.duplicateLineUp') }}
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('line-op', 'delete')">
                  <Trash2 /> {{ t('topMenu.edit.deleteLine') }} <MenubarShortcut>Ctrl+D</MenubarShortcut>
                </MenubarItem>

                <MenubarSeparator />

                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('line-op', 'sort-asc')">
                  <ArrowUpAZ /> {{ t('topMenu.edit.sortLinesAsc') }}
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('line-op', 'sort-desc')">
                  <ArrowDownZA /> {{ t('topMenu.edit.sortLinesDesc') }}
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('line-op', 'sort-asc-ci')">
                  <ArrowUpAZ /> {{ t('topMenu.edit.sortLinesAscCi') }}
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('line-op', 'sort-len-asc')">
                  <ArrowUpNarrowWide /> {{ t('topMenu.edit.sortLinesLenAsc') }}
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('line-op', 'sort-len-desc')">
                  <ArrowDownWideNarrow /> {{ t('topMenu.edit.sortLinesLenDesc') }}
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('line-op', 'reverse')">
                  <ArrowUpDown /> {{ t('topMenu.edit.reverseLines') }}
                </MenubarItem>
                <MenubarSeparator />

                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('line-op', 'dedupe')">
                  <ListChecks /> {{ t('topMenu.edit.dedupeLines') }}
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('line-op', 'dedupe-consecutive')">
                  <ListMinus /> {{ t('topMenu.edit.dedupeConsecutiveLines') }}
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('line-op', 'remove-empty')">
                  <Eraser /> {{ t('topMenu.edit.removeEmptyLines') }}
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('line-op', 'collapse-empty')">
                  <FoldVertical /> {{ t('topMenu.edit.collapseEmptyLines') }}
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('line-op', 'trim-whitespace')">
                  <Space /> {{ t('topMenu.edit.trimLineWhitespace') }}
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('line-op', 'join')">
                  <WrapText /> {{ t('topMenu.edit.joinLines') }}
                </MenubarItem>
              </MenubarSubContent>
            </MenubarSub>
            <MenubarSeparator />

            <MenubarSub>
              <MenubarSubTrigger :disabled="!hasActiveTab || !!isLargePreview" class="gap-2" @pointerenter="refreshMenuNow">
                <CalendarClock class="h-4 w-4 text-muted-foreground" />
                <span>{{ t('topMenu.edit.insertDateTime') }}</span>
              </MenubarSubTrigger>
              <MenubarSubContent class="w-64">
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('insert-datetime', 'datetime')">
                  <span>{{ formatCurrentDateTimePreset('datetime', menuNow) }}</span>
                  <MenubarShortcut>F5</MenubarShortcut>
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('insert-datetime', 'date')">
                  <span>{{ formatCurrentDateTimePreset('date', menuNow) }}</span>
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('insert-datetime', 'time')">
                  <span>{{ formatCurrentDateTimePreset('time', menuNow) }}</span>
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('insert-datetime', 'datetime-slash')">
                  <span>{{ formatCurrentDateTimePreset('datetime-slash', menuNow) }}</span>
                </MenubarItem>
                <MenubarSeparator />
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('insert-datetime', 'date-cn')">
                  <span>{{ formatCurrentDateTimePreset('date-cn', menuNow) }}</span>
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('insert-datetime', 'datetime-cn')">
                  <span>{{ formatCurrentDateTimePreset('datetime-cn', menuNow) }}</span>
                </MenubarItem>
                <MenubarSeparator />
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('insert-datetime', 'compact')">
                  <span>{{ formatCurrentDateTimePreset('compact', menuNow) }}</span>
                </MenubarItem>
                <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('insert-datetime', 'iso')">
                  <span>{{ formatCurrentDateTimePreset('iso', menuNow) }}</span>
                </MenubarItem>
              </MenubarSubContent>
            </MenubarSub>
            <MenubarSeparator />

            <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('line-op', 'toggle-todo')">
              <CheckSquare /> {{ t('topMenu.edit.toggleTodo') }} <MenubarShortcut>Ctrl+Enter</MenubarShortcut>
            </MenubarItem>
            <MenubarSeparator />

            <MenubarCheckboxItem
                :model-value="!!appSettings.showWhitespace"
                @update:model-value="(val: boolean) => (appSettings.showWhitespace = val)"
            >
              {{ t('topMenu.edit.showWhitespace') }}
            </MenubarCheckboxItem>

          </MenubarGroup>
        </MenubarContent>
      </MenubarMenu>

      <!--搜索菜单-->
      <MenubarMenu>
        <MenubarTrigger>{{ t('topMenu.search.self') }}</MenubarTrigger>
        <MenubarContent>
          <MenubarGroup>
            <MenubarItem :disabled="!hasActiveTab" @click="emit('find')">
              <Search /> {{ t('topMenu.search.find') }} <MenubarShortcut>Ctrl+F</MenubarShortcut>
            </MenubarItem>
            <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('replace')">
              <Replace /> {{ t('topMenu.search.replace') }} <MenubarShortcut>Ctrl+H</MenubarShortcut>
            </MenubarItem>
            <MenubarSeparator />

            <MenubarItem :disabled="!hasActiveTab" @click="emit('go-to-line')">
              <ArrowDownToLine /> {{ t('topMenu.search.goToLine') }} <MenubarShortcut>Ctrl+G</MenubarShortcut>
            </MenubarItem>
          </MenubarGroup>
        </MenubarContent>
      </MenubarMenu>

      <!--编码菜单-->
      <MenubarMenu>
        <MenubarTrigger>{{ t('topMenu.code.self') }}</MenubarTrigger>
        <MenubarContent>
          <MenubarRadioGroup :model-value="currentEncoding" @update:model-value="(val: any) => emit('change-encoding', val)">
            <MenubarRadioItem :disabled="!hasActiveTab" value="UTF-8">UTF-8</MenubarRadioItem>
            <MenubarRadioItem :disabled="!hasActiveTab" value="UTF-16LE">UTF-16 LE</MenubarRadioItem>
            <MenubarRadioItem :disabled="!hasActiveTab" value="GBK">GBK</MenubarRadioItem>
            <MenubarRadioItem :disabled="!hasActiveTab" value="ASCII">ASCII</MenubarRadioItem>
          </MenubarRadioGroup>
        </MenubarContent>
      </MenubarMenu>

      <!--语言菜单-->
      <MenubarMenu>
        <MenubarTrigger>{{ t('topMenu.syntax.self') }}</MenubarTrigger>
        <MenubarContent>
          <MenubarRadioGroup :model-value="currentLanguage" @update:model-value="(val: any) => emit('change-language', val)">
            <MenubarRadioItem
                v-for="item in LANGUAGE_OPTIONS"
                :key="item.value"
                :disabled="!hasActiveTab"
                :value="item.value"
            >
              {{ item.label }}
            </MenubarRadioItem>
          </MenubarRadioGroup>
        </MenubarContent>
      </MenubarMenu>

      <!--工具菜单-->
      <MenubarMenu>
        <MenubarTrigger>{{ t('topMenu.tools.self') }}</MenubarTrigger>
        <MenubarContent>
          <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('format-code')">
            <Wand2 /> {{ t('topMenu.tools.formatCode') }} <MenubarShortcut>Shift+Alt+F</MenubarShortcut>
          </MenubarItem>
          <MenubarSeparator />

          <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('format-json')">
            <Braces /> {{ t('topMenu.tools.formatJson') }}
          </MenubarItem>
          <MenubarItem :disabled="!hasActiveTab || !!isLargePreview" @click="emit('minify-json')">
            <Minimize2 /> {{ t('topMenu.tools.minifyJson') }}
          </MenubarItem>
          <MenubarSeparator />
          <MenubarItem @click="emit('open-codec', 'base64')">
            <Binary />{{ t('topMenu.tools.base64Tool') }}
          </MenubarItem>
          <MenubarItem @click="emit('open-codec', 'url')">
            <Link2 />{{ t('topMenu.tools.urlTool') }}
          </MenubarItem>
          <MenubarSeparator />

          <MenubarItem @click="emit('open-devtools', 'timestamp')">
            <Clock /> {{ t('topMenu.tools.timestampTool') }}
          </MenubarItem>
          <MenubarItem @click="emit('open-devtools', 'uuid')">
            <Fingerprint /> {{ t('topMenu.tools.uuidTool') }}
          </MenubarItem>
          <MenubarItem @click="emit('open-devtools', 'hash')">
            <Hash /> {{ t('topMenu.tools.hashTool') }}
          </MenubarItem>
          <MenubarItem @click="emit('open-devtools', 'password')">
            <KeyRound /> {{ t('topMenu.tools.passwordTool') }}
          </MenubarItem>
          <MenubarItem @click="emit('open-devtools', 'rmb')">
            <BadgeJapaneseYen /> {{ t('topMenu.tools.rmbTool') }}
          </MenubarItem>
          <MenubarSeparator />

          <MenubarItem :disabled="!hasActiveTab" @click="emit('toggle-compare')"><Columns2 /> {{ t('compare.toggleTip') }}</MenubarItem>
          <MenubarItem :disabled="!canPreview" @click="emit('toggle-preview')">
            <Eye /> {{ t('preview.toggleTip') }} <MenubarShortcut>Ctrl+Shift+P</MenubarShortcut>
          </MenubarItem>

        </MenubarContent>
      </MenubarMenu>

      <!--设置菜单-->
      <MenubarMenu>
        <MenubarTrigger>{{ t('topMenu.setting.self') }}</MenubarTrigger>
        <MenubarContent>
          <MenubarCheckboxItem
              :model-value="!!appSettings.alwaysOnTop"
              @update:model-value="(val: boolean) => { appSettings.alwaysOnTop = val; emit('sync-settings') }"
          >
            {{ t('topMenu.setting.alwaysOnTop') }}
          </MenubarCheckboxItem>
          <MenubarSeparator />

          <MenubarCheckboxItem
              v-if="isWindows"
              :model-value="hasContextMenu"
              @update:model-value="handleToggleContextMenu"
          >
            {{ t('topMenu.setting.winContextMenu') }}
          </MenubarCheckboxItem>
          <MenubarSeparator v-if="isWindows" />

          <MenubarSub>
            <MenubarSubTrigger class="gap-2">
              <Languages class="h-4 w-4 text-muted-foreground" />
              <span>{{ t('topMenu.setting.lang') }}</span>
            </MenubarSubTrigger>
            <MenubarSubContent>
              <MenubarRadioGroup :model-value="locale" @update:model-value="(val: any) => switchLang(val)">
                <MenubarRadioItem value="zh-CN">简体中文</MenubarRadioItem>
                <MenubarRadioItem value="en-US">English</MenubarRadioItem>
              </MenubarRadioGroup>
            </MenubarSubContent>
          </MenubarSub>

          <MenubarSeparator />

          <MenubarItem @click="emit('open-settings')">
            <SettingsIcon /> {{ t('topMenu.setting.self') }}
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>

      <!--关于菜单-->
      <MenubarMenu>
        <MenubarTrigger>{{ t('topMenu.about.self') }}</MenubarTrigger>
        <MenubarContent>
          <MenubarItem @click="emit('check-update')">
            <RefreshCw /> {{ t('topMenu.about.checkUpdate') }}
          </MenubarItem>

          <MenubarSeparator />

          <MenubarItem @click="emit('open-about')">
            <InfoIcon /> {{ t('topMenu.about.title') }}
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>
    </Menubar>

    <WindowControls @sync-settings="emit('sync-settings')" />
  </div>
</template>
