<script setup lang="ts">
import { stat } from '@tauri-apps/plugin-fs'
import { invoke } from '@tauri-apps/api/core'
import { open as openFileDialog } from '@tauri-apps/plugin-dialog'
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  Clock, Fingerprint, Hash, KeyRound, BadgeJapaneseYen, Copy, Check,
  RefreshCw, ArrowRightLeft, FolderOpen, Loader2, CheckCircle2, XCircle
} from '@lucide/vue'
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
  computeSha256Hex,
  generateSecurePassword,
  numberToRmbUppercase
} from '@/utils/textTools'

const open = defineModel<boolean>('open', { default: false })
const activeTab = defineModel<'timestamp' | 'uuid' | 'hash' | 'password' | 'rmb'>('tab', { default: 'timestamp' })
const props = defineProps<{ initialText?: string }>()

const pwdLength = ref(16)
const pwdCount = ref(5)
const pwdUpper = ref(true)
const pwdLower = ref(true)
const pwdNumbers = ref(true)
const pwdSymbols = ref(true)
const pwdExcludeAmbiguous = ref(false)
const pwdList = ref<string[]>([])

const { t } = useI18n()
const copiedKey = ref('')

const hasAnyPwdCharset = computed(() => pwdUpper.value || pwdLower.value || pwdNumbers.value || pwdSymbols.value)

const regeneratePasswords = () => {
  if (!hasAnyPwdCharset.value) {
    pwdList.value = []
    return
  }
  const len = Math.min(64, Math.max(4, Number(pwdLength.value) || 16))
  const count = Math.min(20, Math.max(1, Number(pwdCount.value) || 1))
  pwdLength.value = len
  pwdCount.value = count
  pwdList.value = Array.from({ length: count }, () =>
      generateSecurePassword({
        length: len,
        uppercase: pwdUpper.value,
        lowercase: pwdLower.value,
        numbers: pwdNumbers.value,
        symbols: pwdSymbols.value,
        excludeAmbiguous: pwdExcludeAmbiguous.value
      })
  )
}

watch([pwdLength, pwdUpper, pwdLower, pwdNumbers, pwdSymbols, pwdExcludeAmbiguous], regeneratePasswords)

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

const rmbInput = ref('')
const rmbConverted = computed(() => numberToRmbUppercase(rmbInput.value))
const rmbErrorText = computed(() => {
  if (rmbConverted.value.ok) return ''
  if (rmbConverted.value.errorKey === 'outOfRange') return t('topMenu.tools.rmbOutOfRange')
  if (rmbConverted.value.errorKey === 'invalidNumber') return t('topMenu.tools.rmbInvalid')
  return ''
})

watch(open, (isOpen) => {
  if (!isOpen) return
  copiedKey.value = ''
  syncCurrentClock()
  if (uuidList.value.length === 0) regenerateUuids()
  if (pwdList.value.length === 0) regeneratePasswords()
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
      hashSourceMode.value = 'text'
      hashInput.value = props.initialText || ''
    } else if (activeTab.value === 'rmb') {
      rmbInput.value = init
    }
  } else if (!tsInput.value && !dateInput.value) {
    fillNowInputs()
  }
})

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
const hashSourceMode = ref<'text' | 'file'>('text')
const hashInput = ref('')
const hashFilePath = ref('')
const hashFileSize = ref<number | null>(null)
const isHashingFile = ref(false)
const hashFileError = ref('')
const hashUppercase = ref(false)
const rawMd5Hex = ref('')
const rawSha256Hex = ref('')
const hashExpectedInput = ref('')

const md5Result = computed(() =>
    rawMd5Hex.value ? (hashUppercase.value ? rawMd5Hex.value.toUpperCase() : rawMd5Hex.value.toLowerCase()) : ''
)
const sha256Result = computed(() =>
    rawSha256Hex.value ? (hashUppercase.value ? rawSha256Hex.value.toUpperCase() : rawSha256Hex.value.toLowerCase()) : ''
)

const hashVerifyStatus = computed<'idle' | 'match-md5' | 'match-sha256' | 'mismatch'>(() => {
  const expected = hashExpectedInput.value.trim().toLowerCase()
  if (!expected || (!rawMd5Hex.value && !rawSha256Hex.value)) return 'idle'
  if (rawMd5Hex.value && expected === rawMd5Hex.value.toLowerCase()) return 'match-md5'
  if (rawSha256Hex.value && expected === rawSha256Hex.value.toLowerCase()) return 'match-sha256'
  return 'mismatch'
})

const hashRows = computed(() => [
  { key: 'md5', label: 'MD5 (32-bit hex)', val: md5Result.value },
  { key: 'sha256', label: 'SHA-256 (64-bit hex)', val: sha256Result.value }
])

const formatFileSize = (bytes: number | null) => {
  if (bytes === null || bytes < 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

const updateTextHashes = async () => {
  if (hashSourceMode.value !== 'text') return
  hashFileError.value = ''
  if (!hashInput.value) {
    rawMd5Hex.value = ''
    rawSha256Hex.value = ''
    return
  }
  rawMd5Hex.value = computeMd5Hex(hashInput.value)
  rawSha256Hex.value = await computeSha256Hex(hashInput.value)
}

const computeSelectedFileHash = async (filePath: string) => {
  if (!filePath) return
  hashFilePath.value = filePath
  hashFileError.value = ''
  rawMd5Hex.value = ''
  rawSha256Hex.value = ''
  isHashingFile.value = true
  try {
    const res = await invoke<{ md5: string; sha256: string; file_size: number }>('compute_file_hash', {
      path: filePath
    })
    rawMd5Hex.value = res.md5
    rawSha256Hex.value = res.sha256
    hashFileSize.value = res.file_size
  } catch (e: any) {
    hashFileError.value = e?.message || String(e)
  } finally {
    isHashingFile.value = false
  }
}

const handlePickHashFile = async () => {
  const selected = await openFileDialog({ multiple: false })
  if (typeof selected === 'string' && selected) {
    await computeSelectedFileHash(selected)
  }
}

const switchHashSourceMode = (mode: 'text' | 'file') => {
  if (hashSourceMode.value === mode) return
  hashSourceMode.value = mode
  hashFileError.value = ''
  if (mode === 'text') {
    void updateTextHashes()
  } else if (hashFilePath.value) {
    void computeSelectedFileHash(hashFilePath.value)
  } else {
    rawMd5Hex.value = ''
    rawSha256Hex.value = ''
  }
}

const handleDroppedFile = async (filePath: string) => {
  if (!filePath) return
  try {
    const info = await stat(filePath)
    if (!info.isFile) {
      hashFileError.value = t('topMenu.tools.hashDropDirUnsupported')
      hashSourceMode.value = 'file'
      return
    }
  } catch {
    // 忽略 stat 异常，交由后端 open 校验
  }
  activeTab.value = 'hash'
  hashSourceMode.value = 'file'
  await computeSelectedFileHash(filePath)
}

defineExpose({
  handleDroppedFile
})

watch(hashInput, () => {
  if (hashSourceMode.value === 'text') {
    void updateTextHashes()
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
  <DraggableDialog v-model:open="open" :title="t('topMenu.tools.devToolsTitle')" :width="640">
    <div class="space-y-3 text-xs">
      <Tabs v-model="activeTab" class="w-full">
        <TabsList class="grid w-full grid-cols-5 rounded-none h-8 p-0.5">
          <TabsTrigger value="timestamp" class="rounded-none text-xs h-7 gap-1 px-1.5">
            <Clock class="h-3.5 w-3.5 shrink-0" />
            <span class="truncate">{{ t('topMenu.tools.timestampTab') }}</span>
          </TabsTrigger>
          <TabsTrigger value="uuid" class="rounded-none text-xs h-7 gap-1 px-1.5">
            <Fingerprint class="h-3.5 w-3.5 shrink-0" />
            <span class="truncate">{{ t('topMenu.tools.uuidTab') }}</span>
          </TabsTrigger>
          <TabsTrigger value="hash" class="rounded-none text-xs h-7 gap-1 px-1.5">
            <Hash class="h-3.5 w-3.5 shrink-0" />
            <span class="truncate">{{ t('topMenu.tools.hashTab') }}</span>
          </TabsTrigger>
          <TabsTrigger value="password" class="rounded-none text-xs h-7 gap-1 px-1.5">
            <KeyRound class="h-3.5 w-3.5 shrink-0" />
            <span class="truncate">{{ t('topMenu.tools.passwordTab') }}</span>
          </TabsTrigger>
          <TabsTrigger value="rmb" class="rounded-none text-xs h-7 gap-1 px-1.5">
            <BadgeJapaneseYen class="h-3.5 w-3.5 shrink-0" />
            <span class="truncate">{{ t('topMenu.tools.rmbTab') }}</span>
          </TabsTrigger>
        </TabsList>
      </Tabs>


      <!-- 时间戳 Tab -->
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

      <!-- UUID Tab -->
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

      <!-- Hash Tab -->
      <div v-else-if="activeTab === 'hash'" class="space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="inline-flex border border-border">
            <button
                type="button"
                class="px-2.5 py-1 text-xs transition-colors cursor-pointer"
                :class="hashSourceMode === 'text' ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:bg-muted'"
                @click="switchHashSourceMode('text')"
            >
              {{ t('topMenu.tools.hashTextMode') }}
            </button>
            <button
                type="button"
                class="px-2.5 py-1 text-xs border-l border-border transition-colors cursor-pointer"
                :class="hashSourceMode === 'file' ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:bg-muted'"
                @click="switchHashSourceMode('file')"
            >
              {{ t('topMenu.tools.hashFileMode') }}
            </button>
          </div>

          <label class="flex items-center gap-1.5 cursor-pointer">
            <Checkbox class="rounded-none" :model-value="hashUppercase" @update:model-value="(v: boolean | 'indeterminate') => (hashUppercase = v === true)" />
            <span>{{ t('topMenu.tools.uppercase') }}</span>
          </label>
        </div>

        <!-- 文本输入模式 -->
        <textarea
            v-if="hashSourceMode === 'text'"
            v-model="hashInput"
            rows="4"
            :placeholder="t('topMenu.tools.hashPlaceholder')"
            class="w-full resize-none border border-border bg-background p-2.5 font-mono text-xs outline-none focus:border-primary select-text"
        />

        <!-- 文件选择 / 拖拽模式 -->
        <div
            v-else
            class="border border-dashed border-border hover:border-primary/60 bg-muted/20 p-3 space-y-2 transition-colors"
        >
          <div class="flex items-center gap-2">
            <Button size="sm" class="h-7 rounded-none text-xs gap-1 shrink-0" :disabled="isHashingFile" @click="handlePickHashFile">
              <Loader2 v-if="isHashingFile" class="h-3.5 w-3.5 animate-spin" />
              <FolderOpen v-else class="h-3.5 w-3.5" />
              <span>{{ isHashingFile ? t('topMenu.tools.hashingFile') : t('topMenu.tools.selectHashFile') }}</span>
            </Button>
            <span class="font-mono text-[11px] text-muted-foreground truncate flex-1" :title="hashFilePath">
              {{ hashFilePath || t('topMenu.tools.noHashFileSelected') }}
            </span>
            <span v-if="hashFilePath && hashFileSize !== null && !isHashingFile" class="shrink-0 font-mono text-[11px] text-muted-foreground">
              ({{ formatFileSize(hashFileSize) }})
            </span>
          </div>
          <p class="text-[11px] text-muted-foreground">
            {{ t('topMenu.tools.hashDropHint') }}
          </p>
          <p v-if="hashFileError" class="text-destructive text-[11px] break-all">{{ hashFileError }}</p>
        </div>

        <div class="space-y-2 font-mono">
          <div v-for="row in hashRows" :key="row.key" class="border border-border bg-muted/30 p-2 space-y-1">
            <div class="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>{{ row.label }}</span>
              <button type="button" :disabled="!row.val || isHashingFile" class="inline-flex items-center gap-1 text-foreground hover:text-primary disabled:opacity-40 cursor-pointer" @click="copyValue(row.key, row.val)">
                <Check v-if="copiedKey === row.key" class="h-3.5 w-3.5 text-emerald-500" />
                <Copy v-else class="h-3.5 w-3.5" />
                <span>{{ copiedKey === row.key ? t('topMenu.tools.copied') : t('topMenu.tools.copyResult') }}</span>
              </button>
            </div>
            <p class="break-all select-text min-h-4 text-foreground">
              {{ isHashingFile ? t('topMenu.tools.hashingFile') : (row.val || '-') }}
            </p>
          </div>
        </div>
        <!-- 哈希值校验比对 -->
        <div class="border border-border bg-muted/20 p-2 space-y-1.5">
          <div class="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>{{ t('topMenu.tools.hashVerifyLabel') }}</span>
            <button
                v-if="hashExpectedInput"
                type="button"
                class="hover:text-foreground cursor-pointer"
                @click="hashExpectedInput = ''"
            >
              {{ t('topMenu.tools.clear') }}
            </button>
          </div>
          <Input
              v-model="hashExpectedInput"
              :placeholder="t('topMenu.tools.hashVerifyPlaceholder')"
              class="h-7 rounded-none font-mono text-xs"
          />
          <div v-if="hashVerifyStatus !== 'idle'" class="flex items-center gap-1.5 text-[11px] pt-0.5">
            <template v-if="hashVerifyStatus === 'match-md5'">
              <CheckCircle2 class="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              <span class="text-emerald-600 dark:text-emerald-400 font-medium">
                {{ t('topMenu.tools.hashMatchMd5') }}
              </span>
            </template>
            <template v-else-if="hashVerifyStatus === 'match-sha256'">
              <CheckCircle2 class="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              <span class="text-emerald-600 dark:text-emerald-400 font-medium">
                {{ t('topMenu.tools.hashMatchSha256') }}
              </span>
            </template>
            <template v-else>
              <XCircle class="h-3.5 w-3.5 text-destructive shrink-0" />
              <span class="text-destructive font-medium">
                {{ t('topMenu.tools.hashMismatch') }}
              </span>
            </template>
          </div>
        </div>
      </div>

      <!-- 随机密码生成面板 -->
      <div v-else-if="activeTab === 'password'" class="space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2 border border-border bg-muted/20 p-2">
          <div class="flex flex-wrap items-center gap-3">
            <div class="flex items-center gap-1.5">
              <span>{{ t('topMenu.tools.pwdLength') }}:</span>
              <Input v-model.number="pwdLength" type="number" min="4" max="64" class="h-7 w-16 rounded-none font-mono text-xs text-center" />
            </div>
            <div class="flex items-center gap-1.5">
              <span>{{ t('topMenu.tools.uuidCount') }}:</span>
              <Input v-model.number="pwdCount" type="number" min="1" max="20" class="h-7 w-14 rounded-none font-mono text-xs text-center" />
            </div>
          </div>
          <div class="flex items-center gap-1.5">
            <Button size="sm" class="h-7 rounded-none text-xs gap-1" :disabled="!hasAnyPwdCharset" @click="regeneratePasswords">
              <RefreshCw class="h-3.5 w-3.5" />
              <span>{{ t('topMenu.tools.generate') }}</span>
            </Button>
            <Button size="sm" variant="outline" class="h-7 rounded-none text-xs gap-1" :disabled="pwdList.length === 0" @click="copyValue('pwd-all', pwdList.join('\n'))">
              <Check v-if="copiedKey === 'pwd-all'" class="h-3.5 w-3.5 text-emerald-500" />
              <Copy v-else class="h-3.5 w-3.5" />
              <span>{{ t('topMenu.tools.copyAll') }}</span>
            </Button>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-0.5">
          <label class="flex items-center gap-1.5 cursor-pointer">
            <Checkbox class="rounded-none" :model-value="pwdUpper" @update:model-value="(v: boolean | 'indeterminate') => (pwdUpper = v === true)" />
            <span>A-Z</span>
          </label>
          <label class="flex items-center gap-1.5 cursor-pointer">
            <Checkbox class="rounded-none" :model-value="pwdLower" @update:model-value="(v: boolean | 'indeterminate') => (pwdLower = v === true)" />
            <span>a-z</span>
          </label>
          <label class="flex items-center gap-1.5 cursor-pointer">
            <Checkbox class="rounded-none" :model-value="pwdNumbers" @update:model-value="(v: boolean | 'indeterminate') => (pwdNumbers = v === true)" />
            <span>0-9</span>
          </label>
          <label class="flex items-center gap-1.5 cursor-pointer">
            <Checkbox class="rounded-none" :model-value="pwdSymbols" @update:model-value="(v: boolean | 'indeterminate') => (pwdSymbols = v === true)" />
            <span>!@#$%...</span>
          </label>
          <label class="flex items-center gap-1.5 cursor-pointer">
            <Checkbox class="rounded-none" :model-value="pwdExcludeAmbiguous" @update:model-value="(v: boolean | 'indeterminate') => (pwdExcludeAmbiguous = v === true)" />
            <span>{{ t('topMenu.tools.pwdExcludeAmbiguous') }}</span>
          </label>
        </div>

        <p v-if="!hasAnyPwdCharset" class="text-destructive">{{ t('topMenu.tools.pwdNoCharset') }}</p>
        <div v-else class="max-h-52 overflow-y-auto border border-border bg-muted/20 divide-y divide-border/60 font-mono">
          <div v-for="(item, idx) in pwdList" :key="`${idx}-${item}`" class="flex items-center justify-between gap-2 px-2.5 py-1.5 hover:bg-muted/50">
            <span class="select-text break-all">{{ item }}</span>
            <button type="button" class="shrink-0 text-muted-foreground hover:text-foreground cursor-pointer" @click="copyValue(`pwd-${idx}`, item)">
              <Check v-if="copiedKey === `pwd-${idx}`" class="h-3.5 w-3.5 text-emerald-500" />
              <Copy v-else class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <!-- 财务数字转人民币中文大写面板 -->
      <div v-else class="space-y-3">
        <div class="space-y-1.5 border border-border p-2.5">
          <div class="flex items-center justify-between">
            <p class="font-medium">{{ t('topMenu.tools.rmbInputTitle') }}</p>
            <button
                v-if="rmbInput"
                type="button"
                class="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                @click="rmbInput = ''"
            >
              {{ t('topMenu.tools.clear') }}
            </button>
          </div>
          <Input
              v-model="rmbInput"
              :placeholder="t('topMenu.tools.rmbPlaceholder')"
              class="h-8 rounded-none font-mono text-sm"
          />
          <p class="text-[11px] text-muted-foreground">{{ t('topMenu.tools.rmbHint') }}</p>
        </div>

        <div class="border border-border bg-muted/30 p-3 space-y-2">
          <div class="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>{{ t('topMenu.tools.rmbResultLabel') }}</span>
            <button
                type="button"
                :disabled="!rmbConverted.ok"
                class="inline-flex items-center gap-1 text-foreground hover:text-primary disabled:opacity-40 cursor-pointer"
                @click="rmbConverted.ok && copyValue('rmb-res', rmbConverted.text)"
            >
              <Check v-if="copiedKey === 'rmb-res'" class="h-3.5 w-3.5 text-emerald-500" />
              <Copy v-else class="h-3.5 w-3.5" />
              <span>{{ copiedKey === 'rmb-res' ? t('topMenu.tools.copied') : t('topMenu.tools.copyResult') }}</span>
            </button>
          </div>
          <p v-if="rmbErrorText" class="text-destructive">{{ rmbErrorText }}</p>
          <p v-else class="min-h-7 text-base font-semibold tracking-wide text-primary select-text break-all">
            {{ rmbConverted.ok ? rmbConverted.text : '-' }}
          </p>
        </div>
      </div>
    </div>
  </DraggableDialog>
</template>
