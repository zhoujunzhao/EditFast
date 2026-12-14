<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { Clock, Fingerprint, Hash, Copy, Check, RefreshCw, ArrowRightLeft } from '@lucide/vue'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import DraggableDialog from './DraggableDialog.vue'
import {
  generateUuidV4,
  formatLocalDateTime,
  parseUnixTimestamp,
  parseDateStringToTimestamp,
  computeMd5Hex,
  computeSha256Hex
} from '@/utils/textTools'

const open = defineModel<boolean>('open', { default: false })
const activeTab = defineModel<'timestamp' | 'uuid' | 'hash'>('tab', { default: 'timestamp' })
const props = defineProps<{ initialText?: string }>()

const { t } = useI18n()
const copiedKey = ref('')

const copyValue = async (key: string, text: string) => {
  if (!text) return
  try {
    await writeText(text)
  } catch {
    await navigator.clipboard.writeText(text)
  }
  copiedKey.value = key
  setTimeout(() => {
    if (copiedKey.value === key) copiedKey.value = ''
  }, 1500)
}

// 1. 时间戳转换
const nowSeconds = ref(Math.floor(Date.now() / 1000))
const nowMillis = ref(Date.now())
const tsInput = ref('')
const tsResultDate = ref('')
const tsError = ref('')
const dateInput = ref('')
const dateResultSec = ref('')
const dateResultMs = ref('')
const dateError = ref('')
let clockTimer: ReturnType<typeof setInterval> | null = null

const syncCurrentClock = () => {
  const now = Date.now()
  nowMillis.value = now
  nowSeconds.value = Math.floor(now / 1000)
}

const convertTsToDate = () => {
  tsError.value = ''
  const parsed = parseUnixTimestamp(tsInput.value)
  if (!parsed) {
    tsResultDate.value = ''
    tsError.value = t('topMenu.tools.invalidTimestamp')
    return
  }
  tsResultDate.value = `${formatLocalDateTime(parsed.date, true)}  (UTC: ${parsed.date.toISOString()})`
}

const convertDateToTs = () => {
  dateError.value = ''
  const parsed = parseDateStringToTimestamp(dateInput.value)
  if (!parsed) {
    dateResultSec.value = ''
    dateResultMs.value = ''
    dateError.value = t('topMenu.tools.invalidDate')
    return
  }
  dateResultSec.value = String(parsed.seconds)
  dateResultMs.value = String(parsed.milliseconds)
}

const fillNowInputs = () => {
  const now = new Date()
  tsInput.value = String(Math.floor(now.getTime() / 1000))
  dateInput.value = formatLocalDateTime(now, false)
  convertTsToDate()
  convertDateToTs()
}

// 2. UUID 生成
const uuidCount = ref(5)
const uuidUppercase = ref(false)
const uuidNoHyphens = ref(false)
const uuidList = ref<string[]>([])

const regenerateUuids = () => {
  const count = Math.min(50, Math.max(1, Number(uuidCount.value) || 1))
  uuidCount.value = count
  uuidList.value = Array.from({ length: count }, () =>
      generateUuidV4({ uppercase: uuidUppercase.value, noHyphens: uuidNoHyphens.value })
  )
}

watch([uuidUppercase, uuidNoHyphens], regenerateUuids)

// 3. MD5 / SHA-256 计算
const hashInput = ref('')
const hashUppercase = ref(false)
const md5Result = ref('')
const sha256Result = ref('')

const hashRows = computed(() => [
  { key: 'md5', label: 'MD5 (32-bit hex)', val: md5Result.value },
  { key: 'sha256', label: 'SHA-256 (64-bit hex)', val: sha256Result.value }
])

const updateHashes = async () => {
  if (!hashInput.value) {
    md5Result.value = ''
    sha256Result.value = ''
    return
  }
  const md5 = computeMd5Hex(hashInput.value)
  const sha = await computeSha256Hex(hashInput.value)
  md5Result.value = hashUppercase.value ? md5.toUpperCase() : md5
  sha256Result.value = hashUppercase.value ? sha.toUpperCase() : sha
}

watch([hashInput, hashUppercase], () => {
  void updateHashes()
})

watch(open, (isOpen) => {
  if (!isOpen) return
  copiedKey.value = ''
  syncCurrentClock()
  if (uuidList.value.length === 0) regenerateUuids()
  const init = (props.initialText || '').trim()
  if (init) {
    if (activeTab.value === 'timestamp') {
      if (/^-?\d+(\.\d+)?$/.test(init)) {
        tsInput.value = init
        convertTsToDate()
      } else {
        dateInput.value = init
        convertDateToTs()
      }
    } else if (activeTab.value === 'hash') {
      hashInput.value = props.initialText || ''
    }
  } else if (!tsInput.value && !dateInput.value) {
    fillNowInputs()
  }
})

onMounted(() => {
  clockTimer = setInterval(syncCurrentClock, 1000)
})

onUnmounted(() => {
  if (clockTimer) clearInterval(clockTimer)
})
</script>
<template>
  <DraggableDialog v-model:open="open" :title="t('topMenu.tools.devToolsTitle')" :width="560">
    <div class="space-y-3 text-xs">
      <Tabs v-model="activeTab" class="w-full">
        <TabsList class="grid w-full grid-cols-3 rounded-none h-8 p-0.5">
          <TabsTrigger value="timestamp" class="rounded-none text-xs h-7 gap-1">
            <Clock class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.tools.timestampTab') }}</span>
          </TabsTrigger>
          <TabsTrigger value="uuid" class="rounded-none text-xs h-7 gap-1">
            <Fingerprint class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.tools.uuidTab') }}</span>
          </TabsTrigger>
          <TabsTrigger value="hash" class="rounded-none text-xs h-7 gap-1">
            <Hash class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.tools.hashTab') }}</span>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <div v-if="activeTab === 'timestamp'" class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border border-border bg-muted/30 px-2.5 py-2 font-mono">
          <div class="flex items-center gap-2">
            <span>{{ t('topMenu.tools.currentSec') }}: <strong class="text-primary select-text">{{ nowSeconds }}</strong></span>
            <button type="button" class="cursor-pointer text-muted-foreground hover:text-foreground" @click="copyValue('now-sec', String(nowSeconds))">
              <Check v-if="copiedKey === 'now-sec'" class="h-3.5 w-3.5 text-emerald-500" />
              <Copy v-else class="h-3.5 w-3.5" />
            </button>
            <span class="border-l border-border pl-2">{{ t('topMenu.tools.currentMs') }}: <strong class="text-primary select-text">{{ nowMillis }}</strong></span>
            <button type="button" class="cursor-pointer text-muted-foreground hover:text-foreground" @click="copyValue('now-ms', String(nowMillis))">
              <Check v-if="copiedKey === 'now-ms'" class="h-3.5 w-3.5 text-emerald-500" />
              <Copy v-else class="h-3.5 w-3.5" />
            </button>
          </div>
          <Button size="sm" variant="outline" class="h-6 rounded-none text-[11px] px-2" @click="fillNowInputs">
            {{ t('topMenu.tools.useNow') }}
          </Button>
        </div>

        <div class="space-y-1.5 border border-border p-2.5">
          <p class="font-medium">{{ t('topMenu.tools.tsToDateTitle') }}</p>
          <div class="flex items-center gap-1.5">
            <Input v-model="tsInput" :placeholder="t('topMenu.tools.tsPlaceholder')" class="h-7 rounded-none font-mono text-xs flex-1" @keyup.enter="convertTsToDate" />
            <Button size="sm" class="h-7 rounded-none text-xs gap-1" @click="convertTsToDate">
              <ArrowRightLeft class="h-3.5 w-3.5" />
              <span>{{ t('topMenu.tools.convert') }}</span>
            </Button>
          </div>
          <p v-if="tsError" class="text-destructive">{{ tsError }}</p>
          <div v-else-if="tsResultDate" class="flex items-center justify-between bg-muted/40 px-2 py-1.5 font-mono">
            <span class="select-text truncate">{{ tsResultDate }}</span>
            <button type="button" class="cursor-pointer text-muted-foreground hover:text-foreground" @click="copyValue('ts-date', tsResultDate)">
              <Check v-if="copiedKey === 'ts-date'" class="h-3.5 w-3.5 text-emerald-500" />
              <Copy v-else class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div class="space-y-1.5 border border-border p-2.5">
          <p class="font-medium">{{ t('topMenu.tools.dateToTsTitle') }}</p>
          <div class="flex items-center gap-1.5">
            <Input v-model="dateInput" placeholder="2026-12-13 16:00:00" class="h-7 rounded-none font-mono text-xs flex-1" @keyup.enter="convertDateToTs" />
            <Button size="sm" class="h-7 rounded-none text-xs gap-1" @click="convertDateToTs">
              <ArrowRightLeft class="h-3.5 w-3.5" />
              <span>{{ t('topMenu.tools.convert') }}</span>
            </Button>
          </div>
          <p v-if="dateError" class="text-destructive">{{ dateError }}</p>
          <div v-else-if="dateResultSec" class="grid grid-cols-2 gap-2 font-mono">
            <div class="flex items-center justify-between bg-muted/40 px-2 py-1">
              <span class="truncate select-text">{{ t('topMenu.tools.secUnit') }}: {{ dateResultSec }}</span>
              <button type="button" class="cursor-pointer text-muted-foreground hover:text-foreground" @click="copyValue('d-sec', dateResultSec)">
                <Check v-if="copiedKey === 'd-sec'" class="h-3.5 w-3.5 text-emerald-500" />
                <Copy v-else class="h-3.5 w-3.5" />
              </button>
            </div>
            <div class="flex items-center justify-between bg-muted/40 px-2 py-1">
              <span class="truncate select-text">{{ t('topMenu.tools.msUnit') }}: {{ dateResultMs }}</span>
              <button type="button" class="cursor-pointer text-muted-foreground hover:text-foreground" @click="copyValue('d-ms', dateResultMs)">
                <Check v-if="copiedKey === 'd-ms'" class="h-3.5 w-3.5 text-emerald-500" />
                <Copy v-else class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div v-else-if="activeTab === 'uuid'" class="space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-3">
            <div class="flex items-center gap-1.5">
              <span>{{ t('topMenu.tools.uuidCount') }}:</span>
              <Input v-model.number="uuidCount" type="number" min="1" max="50" class="h-7 w-16 rounded-none font-mono text-xs text-center" />
            </div>
            <label class="flex items-center gap-1.5 cursor-pointer">
              <Checkbox class="rounded-none" :model-value="uuidUppercase" @update:model-value="(v: boolean | 'indeterminate') => (uuidUppercase = v === true)" />
              <span>{{ t('topMenu.tools.uppercase') }}</span>
            </label>
            <label class="flex items-center gap-1.5 cursor-pointer">
              <Checkbox class="rounded-none" :model-value="uuidNoHyphens" @update:model-value="(v: boolean | 'indeterminate') => (uuidNoHyphens = v === true)" />
              <span>{{ t('topMenu.tools.noHyphens') }}</span>
            </label>
          </div>
          <div class="flex items-center gap-1.5">
            <Button size="sm" class="h-7 rounded-none text-xs gap-1" @click="regenerateUuids">
              <RefreshCw class="h-3.5 w-3.5" />
              <span>{{ t('topMenu.tools.generate') }}</span>
            </Button>
            <Button size="sm" variant="outline" class="h-7 rounded-none text-xs gap-1" @click="copyValue('uuid-all', uuidList.join('\n'))">
              <Check v-if="copiedKey === 'uuid-all'" class="h-3.5 w-3.5 text-emerald-500" />
              <Copy v-else class="h-3.5 w-3.5" />
              <span>{{ t('topMenu.tools.copyAll') }}</span>
            </Button>
          </div>
        </div>
        <div class="max-h-56 overflow-y-auto border border-border bg-muted/20 divide-y divide-border/60 font-mono">
          <div v-for="(item, idx) in uuidList" :key="`${idx}-${item}`" class="flex items-center justify-between px-2.5 py-1.5 hover:bg-muted/50">
            <span class="select-text">{{ item }}</span>
            <button type="button" class="text-muted-foreground hover:text-foreground cursor-pointer" @click="copyValue(`uuid-${idx}`, item)">
              <Check v-if="copiedKey === `uuid-${idx}`" class="h-3.5 w-3.5 text-emerald-500" />
              <Copy v-else class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div v-else class="space-y-2.5">
        <div class="flex items-center justify-between">
          <span class="text-muted-foreground">{{ t('topMenu.tools.hashInputLabel') }}</span>
          <label class="flex items-center gap-1.5 cursor-pointer">
            <Checkbox class="rounded-none" :model-value="hashUppercase" @update:model-value="(v: boolean | 'indeterminate') => (hashUppercase = v === true)" />
            <span>{{ t('topMenu.tools.uppercase') }}</span>
          </label>
        </div>
        <textarea v-model="hashInput" rows="4" :placeholder="t('topMenu.tools.hashPlaceholder')" class="w-full resize-none border border-border bg-background p-2.5 font-mono text-xs outline-none focus:border-primary select-text" />
        <div class="space-y-2 font-mono">
          <div v-for="row in hashRows" :key="row.key" class="border border-border bg-muted/30 p-2 space-y-1">
            <div class="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>{{ row.label }}</span>
              <button type="button" :disabled="!row.val" class="inline-flex items-center gap-1 text-foreground hover:text-primary disabled:opacity-40 cursor-pointer" @click="copyValue(row.key, row.val)">
                <Check v-if="copiedKey === row.key" class="h-3.5 w-3.5 text-emerald-500" />
                <Copy v-else class="h-3.5 w-3.5" />
                <span>{{ copiedKey === row.key ? t('topMenu.tools.copied') : t('topMenu.tools.copyResult') }}</span>
              </button>
            </div>
            <p class="break-all select-text min-h-4 text-foreground">{{ row.val || '-' }}</p>
          </div>
        </div>
      </div>
    </div>
  </DraggableDialog>
</template>
