<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { invoke } from '@tauri-apps/api/core'
import { save, message } from '@tauri-apps/plugin-dialog'
import { Printer, CheckCircle2 } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import DraggableDialog from './DraggableDialog.vue'
import { useAppSettings } from '@/composables/useAppSettings'

export interface PrinterInfo {
  name: string
  is_default: boolean
  status: string
  location: string
  comment: string
}

const open = defineModel<boolean>('open', { default: false })

const props = defineProps<{
  fullContent: string
  selectedContent: string
  currentLine: number
  title: string
}>()

const { t } = useI18n()
const { appSettings } = useAppSettings()

const printers = ref<PrinterInfo[]>([])
const selectedPrinterName = ref('')
const printToFile = ref(false)
const pageRangeMode = ref<'all' | 'selection' | 'current' | 'pages'>('all')
const pageRangeInput = ref('1')
const copies = ref(1)
const collate = ref(false)
const isPrinting = ref(false)

const LINES_PER_PAGE = 55
const canCollate = computed(() => (Number(copies.value) || 1) > 1)

watch(copies, (val) => {
  if (!val || val < 1) copies.value = 1
})

const activePrinter = computed(() =>
    printers.value.find((p) => p.name === selectedPrinterName.value) || null
)

const hasSelection = computed(() => props.selectedContent.length > 0)

const allLines = computed(() => props.fullContent.split(/\r\n|\r|\n/))
const totalPages = computed(() => Math.max(1, Math.ceil(allLines.value.length / LINES_PER_PAGE)))

const loadPrinters = async () => {
  try {
    const list = await invoke<PrinterInfo[]>('get_windows_printers')
    printers.value = list
    const def = list.find((p) => p.is_default) || list[0]
    if (def && !list.some((p) => p.name === selectedPrinterName.value)) {
      selectedPrinterName.value = def.name
    }
  } catch {
    printers.value = []
  }
}

watch(open, async (isOpen) => {
  if (!isOpen) return
  pageRangeMode.value = hasSelection.value ? 'selection' : 'all'
  pageRangeInput.value = '1'
  await loadPrinters()
})

const handleOpenPreferences = async () => {
  if (!selectedPrinterName.value) return
  try {
    await invoke('open_printer_properties', { printerName: selectedPrinterName.value })
  } catch (e: any) {
    await message(String(e), { kind: 'error' })
  }
}

const parsePageNumbers = (expr: string, maxPage: number): number[] => {
  const pages = new Set<number>()
  for (const part of expr.split(/[,，]/)) {
    const seg = part.trim()
    if (!seg) continue
    const rangeMatch = seg.match(/^(\d+)\s*-\s*(\d+)$/)
    if (rangeMatch) {
      const start = Math.max(1, Number(rangeMatch[1]))
      const end = Math.min(maxPage, Number(rangeMatch[2]))
      for (let p = start; p <= end; p++) pages.add(p)
    } else if (/^\d+$/.test(seg)) {
      const p = Number(seg)
      if (p >= 1 && p <= maxPage) pages.add(p)
    }
  }
  return Array.from(pages).sort((a, b) => a - b)
}

const resolveTextToPrint = (): string => {
  if (pageRangeMode.value === 'selection' && hasSelection.value) {
    return props.selectedContent
  }
  if (pageRangeMode.value === 'current') {
    const pageIdx = Math.floor(Math.max(0, props.currentLine - 1) / LINES_PER_PAGE)
    return allLines.value
        .slice(pageIdx * LINES_PER_PAGE, (pageIdx + 1) * LINES_PER_PAGE)
        .join('\n')
  }
  if (pageRangeMode.value === 'pages') {
    const pages = parsePageNumbers(pageRangeInput.value, totalPages.value)
    if (pages.length === 0) return ''
    return pages
        .map((p) =>
            allLines.value.slice((p - 1) * LINES_PER_PAGE, p * LINES_PER_PAGE).join('\n')
        )
        .join('\n')
  }
  return props.fullContent
}

const handleConfirmPrint = async () => {
  if (isPrinting.value) return
  const textToPrint = resolveTextToPrint()
  if (pageRangeMode.value === 'pages' && !textToPrint) {
    await message(t('topMenu.file.printInvalidPages', { max: totalPages.value }), {
      title: t('topMenu.file.printTitle'),
      kind: 'warning'
    })
    return
  }

  let outputFilePath: string | null = null
  if (printToFile.value) {
    const chosen = await save({
      defaultPath: `${props.title || 'output'}.prn`,
      filters: [{ name: 'Print File', extensions: ['prn', 'txt'] }]
    })
    if (!chosen) return
    outputFilePath = chosen
  }

  isPrinting.value = true
  try {
    await invoke('print_document', {
      content: textToPrint,
      title: props.title || 'EditFast',
      printerName: selectedPrinterName.value || null,
      copies: Math.max(1, Number(copies.value) || 1),
      collate: collate.value,
      fontFamily: appSettings.fontFamily,
      fontSize: Math.max(9, appSettings.fontSize - 3),
      printToFilePath: outputFilePath
    })
    open.value = false
  } catch (e: any) {
    await message(t('topMenu.file.printError', { error: e?.message || String(e) }), {
      title: t('topMenu.file.printTitle'),
      kind: 'error'
    })
  } finally {
    isPrinting.value = false
  }
}
</script>
<template>
  <DraggableDialog v-model:open="open" :title="t('topMenu.file.printTitle')" :width="500">
    <div class="space-y-3 text-xs">
      <!-- 常规选项卡头部风格 -->
      <div class="border-b border-border flex">
        <span class="border border-b-0 border-border bg-background px-3 py-1 font-medium -mb-px">
          {{ t('topMenu.file.printGeneralTab') }}
        </span>
      </div>

      <!-- 选择打印机分组框 -->
      <fieldset class="border border-border p-2.5 space-y-2.5">
        <legend class="px-1 text-muted-foreground">{{ t('topMenu.file.selectPrinter') }}</legend>

        <div class="h-28 overflow-y-auto border border-border bg-background p-1 space-y-0.5">
          <button
              v-for="p in printers"
              :key="p.name"
              type="button"
              @click="selectedPrinterName = p.name"
              @dblclick="handleConfirmPrint"
              :class="selectedPrinterName === p.name ? 'bg-primary text-primary-foreground' : 'hover:bg-muted text-foreground'"
              class="w-full flex items-center gap-2 px-2 py-1 text-left transition-colors cursor-pointer"
          >
            <span class="relative shrink-0">
              <Printer class="h-4 w-4" />
              <CheckCircle2
                  v-if="p.is_default"
                  class="h-2.5 w-2.5 text-emerald-500 bg-background rounded-full absolute -bottom-0.5 -right-0.5"
              />
            </span>
            <span class="truncate">{{ p.name }}</span>
          </button>
          <div v-if="printers.length === 0" class="py-8 text-center text-muted-foreground">
            {{ t('topMenu.file.noPrinterFound') }}
          </div>
        </div>

        <div class="grid grid-cols-[1fr_auto] gap-3 items-start pt-0.5">
          <div class="space-y-1 text-[11px]">
            <div class="flex gap-2">
              <span class="text-muted-foreground w-10 shrink-0">{{ t('topMenu.file.printerStatus') }}:</span>
              <span class="truncate">{{ activePrinter?.status || '-' }}</span>
            </div>
            <div class="flex gap-2">
              <span class="text-muted-foreground w-10 shrink-0">{{ t('topMenu.file.printerLocation') }}:</span>
              <span class="truncate">{{ activePrinter?.location || '' }}</span>
            </div>
            <div class="flex gap-2">
              <span class="text-muted-foreground w-10 shrink-0">{{ t('topMenu.file.printerComment') }}:</span>
              <span class="truncate">{{ activePrinter?.comment || '' }}</span>
            </div>
          </div>

          <div class="flex flex-col items-end gap-2">
            <label class="flex items-center gap-1.5 cursor-pointer">
              <Checkbox
                  class="rounded-none"
                  :model-value="printToFile"
                  @update:model-value="(v: boolean | 'indeterminate') => (printToFile = v === true)"
              />
              <span>{{ t('topMenu.file.printToFile') }}</span>
            </label>
            <Button
                type="button"
                variant="outline"
                size="sm"
                class="h-7 w-28 rounded-none text-xs"
                :disabled="!selectedPrinterName || printToFile"
                @click="handleOpenPreferences"
            >
              {{ t('topMenu.file.preferences') }}
            </Button>
          </div>
        </div>
      </fieldset>

      <!-- 下半部分：左侧页面范围 + 右侧份数与自动分页 -->
      <div class="grid grid-cols-2 gap-3">
        <fieldset class="border border-border p-2.5 space-y-2">
          <legend class="px-1 text-muted-foreground">{{ t('topMenu.file.pageRange') }}</legend>

          <label class="flex items-center gap-2 cursor-pointer">
            <input v-model="pageRangeMode" type="radio" value="all" class="accent-primary" />
            <span>{{ t('topMenu.file.rangeAll') }}</span>
          </label>

          <div class="flex items-center justify-between gap-2">
            <label
                class="flex items-center gap-2"
                :class="hasSelection ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'"
            >
              <input
                  v-model="pageRangeMode"
                  type="radio"
                  value="selection"
                  :disabled="!hasSelection"
                  class="accent-primary"
              />
              <span>{{ t('topMenu.file.rangeSelection') }}</span>
            </label>

            <label
                class="flex items-center gap-2"
                :class="pageRangeMode === 'selection' || totalPages <= 1 ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'"
            >
              <input
                  v-model="pageRangeMode"
                  type="radio"
                  value="current"
                  :disabled="pageRangeMode === 'selection' || totalPages <= 1"
                  class="accent-primary"
              />
              <span>{{ t('topMenu.file.rangeCurrentPage') }}</span>
            </label>
          </div>

          <div class="flex items-center gap-2">
            <label class="flex items-center gap-2 shrink-0 cursor-pointer">
              <input v-model="pageRangeMode" type="radio" value="pages" class="accent-primary" />
              <span>{{ t('topMenu.file.rangePages') }}:</span>
            </label>
            <Input
                v-model="pageRangeInput"
                class="h-6 rounded-none text-xs font-mono px-1.5"
                @focus="pageRangeMode = 'pages'"
            />
          </div>

          <p class="text-[11px] text-muted-foreground leading-snug pt-0.5">
            {{ t('topMenu.file.pageRangeHint', { total: totalPages }) }}
          </p>
        </fieldset>

        <fieldset class="border border-border p-2.5 flex flex-col justify-between space-y-2">
          <legend class="px-1 text-muted-foreground">{{ t('topMenu.file.copiesSection') }}</legend>

          <div class="flex items-center justify-between gap-2">
            <span>{{ t('topMenu.file.copiesLabel') }}:</span>
            <Input
                v-model.number="copies"
                type="number"
                min="1"
                max="999"
                class="h-7 w-20 rounded-none font-mono text-xs text-center"
            />
          </div>

          <label
              class="flex items-center gap-1.5"
              :class="canCollate ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'"
          >
            <Checkbox
                class="rounded-none"
                :disabled="!canCollate"
                :model-value="collate"
                @update:model-value="(v: boolean | 'indeterminate') => (collate = v === true)"
            />
            <span>{{ t('topMenu.file.collate') }}</span>
          </label>

          <!-- Windows 原生立体纸张叠放页码示意图 -->
          <div class="flex items-center justify-center gap-5 pt-2 pb-1 font-mono text-[10px] leading-none select-none">
            <template v-if="collate">
              <div v-for="group in 2" :key="group" class="relative w-11 h-7">
                <span class="absolute left-0 bottom-0 w-4 h-5 border border-border bg-background shadow-2xs flex items-end justify-center pb-0.5 z-30">1</span>
                <span class="absolute left-3 bottom-1 w-4 h-5 border border-border bg-background shadow-2xs flex items-end justify-center pb-0.5 z-20">2</span>
                <span class="absolute left-6 bottom-2 w-4 h-5 border border-border bg-background shadow-2xs flex items-end justify-center pb-0.5 z-10">3</span>
              </div>
            </template>
            <template v-else>
              <div v-for="page in 3" :key="page" class="relative w-8 h-6">
                <span class="absolute left-0 bottom-0 w-4 h-5 border border-border bg-background shadow-2xs flex items-end justify-center pb-0.5 z-20">{{ page }}</span>
                <span class="absolute left-3 bottom-1 w-4 h-5 border border-border bg-background shadow-2xs flex items-end justify-center pb-0.5 z-10">{{ page }}</span>
              </div>
            </template>
          </div>

        </fieldset>
      </div>

      <!-- 底部确认按钮 -->
      <div class="flex justify-end gap-2 pt-1">
        <Button
            type="button"
            size="sm"
            class="h-7 w-20 rounded-none text-xs"
            :disabled="isPrinting || (!printToFile && !selectedPrinterName)"
            @click="handleConfirmPrint"
        >
          {{ t('topMenu.file.printBtn') }}
        </Button>
        <Button
            type="button"
            variant="outline"
            size="sm"
            class="h-7 w-20 rounded-none text-xs"
            @click="open = false"
        >
          {{ t('dialog.cancel') }}
        </Button>
      </div>
    </div>
  </DraggableDialog>
</template>
