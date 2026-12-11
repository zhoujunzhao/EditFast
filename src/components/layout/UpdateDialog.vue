<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { openUrl } from '@tauri-apps/plugin-opener'
import { RefreshCw, Download, ExternalLink, CheckCircle2, AlertCircle } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import DraggableDialog from './DraggableDialog.vue'

export interface UpdateCheckResult {
  has_update: boolean
  current_version: string
  latest_version: string
  release_notes: string
  download_url: string
  html_url: string
}

const open = defineModel<boolean>('open', { default: false })

const props = defineProps<{
  silentResult?: UpdateCheckResult | null
  beforeRestart?: () => Promise<void> | undefined
}>()

const { t } = useI18n()

const isChecking = ref(false)
const isDownloading = ref(false)
const downloadPercent = ref(0)
const errorMsg = ref('')
const updateInfo = ref<UpdateCheckResult | null>(null)
const mirrorPrefix = ref(localStorage.getItem('edit-fast-gh-mirror') || '')

let unlistenProgress: UnlistenFn | null = null

watch(mirrorPrefix, (val) => {
  localStorage.setItem('edit-fast-gh-mirror', val.trim())
})

const checkUpdate = async () => {
  isChecking.value = true
  errorMsg.value = ''
  try {
    updateInfo.value = await invoke<UpdateCheckResult>('check_github_update')
  } catch (e: any) {
    errorMsg.value = e?.message || String(e)
  } finally {
    isChecking.value = false
  }
}

watch(open, (isOpen) => {
  if (isOpen) {
    errorMsg.value = ''
    if (props.silentResult && props.silentResult.has_update) {
      updateInfo.value = props.silentResult
    } else if (!isDownloading.value) {
      void checkUpdate()
    }
  }
})

const buildDownloadUrl = (rawUrl: string) => {
  const prefix = mirrorPrefix.value.trim()
  if (!prefix) return rawUrl
  const normalizedPrefix = prefix.endsWith('/') ? prefix : `${prefix}/`
  return `${normalizedPrefix}${rawUrl}`
}

const handleDownloadAndInstall = async () => {
  if (!updateInfo.value?.download_url || isDownloading.value) return
  isDownloading.value = true
  downloadPercent.value = 0
  errorMsg.value = ''

  try {
    // 重启前强制将所有已修改标签页写入临时缓存，确保重启后无缝恢复
    if (props.beforeRestart) {
      await props.beforeRestart()
    }
    const finalUrl = buildDownloadUrl(updateInfo.value.download_url)
    await invoke('download_and_install_update', { downloadUrl: finalUrl })
  } catch (e: any) {
    errorMsg.value = e?.message || String(e)
    isDownloading.value = false
  }
}

const handleOpenReleasePage = async () => {
  const url = updateInfo.value?.html_url || 'https://github.com/zhoujunzhao/EditFast/releases'
  try {
    await openUrl(url)
  } catch {
    window.open(url, '_blank')
  }
}

onMounted(async () => {
  unlistenProgress = await listen<number>('update-download-progress', (event) => {
    downloadPercent.value = Number(event.payload) || 0
  })
})

onUnmounted(() => {
  if (unlistenProgress) unlistenProgress()
})
</script>

<template>
  <DraggableDialog v-model:open="open" :title="t('topMenu.about.checkUpdateTitle')" :width="460">
    <div class="space-y-3 text-xs">
      <!-- 正在检查状态 -->
      <div v-if="isChecking" class="flex items-center justify-center gap-2 py-8 text-muted-foreground">
        <RefreshCw class="h-4 w-4 animate-spin text-primary" />
        <span>{{ t('topMenu.about.checkingUpdate') }}</span>
      </div>

      <!-- 检查/下载报错 -->
      <div v-else-if="errorMsg" class="space-y-3 py-2">
        <div class="flex items-start gap-2 border border-destructive/40 bg-destructive/10 p-2.5 text-destructive">
          <AlertCircle class="h-4 w-4 shrink-0 mt-0.5" />
          <p class="break-all leading-relaxed">{{ errorMsg }}</p>
        </div>
        <div class="flex justify-end gap-2">
          <Button variant="outline" size="sm" class="rounded-none text-xs" @click="handleOpenReleasePage">
            <ExternalLink class="h-3.5 w-3.5 mr-1" />
            <span>{{ t('topMenu.about.openReleasePage') }}</span>
          </Button>
          <Button size="sm" class="rounded-none text-xs" @click="checkUpdate">
            {{ t('topMenu.about.retryCheck') }}
          </Button>
        </div>
      </div>

      <!-- 发现新版本 -->
      <div v-else-if="updateInfo?.has_update" class="space-y-3">
        <div class="flex items-center justify-between border-b border-border/60 pb-2">
          <div>
            <p class="font-semibold text-sm text-foreground">
              {{ t('topMenu.about.newVersionFound', { version: `v${updateInfo.latest_version}` }) }}
            </p>
            <p class="text-muted-foreground mt-0.5">
              {{ t('topMenu.about.currentVersionLabel', { version: `v${updateInfo.current_version}` }) }}
            </p>
          </div>
          <span class="border border-primary/40 bg-primary/10 px-2 py-0.5 font-mono text-[11px] text-primary">
            v{{ updateInfo.latest_version }}
          </span>
        </div>

        <div class="space-y-1">
          <p class="font-medium text-foreground">{{ t('topMenu.about.releaseNotes') }}:</p>
          <div class="max-h-36 overflow-y-auto border border-border bg-muted/30 p-2.5 font-mono text-[11px] whitespace-pre-wrap leading-relaxed select-text">
            {{ updateInfo.release_notes || t('topMenu.about.noReleaseNotes') }}
          </div>
        </div>

        <!-- 可选 GitHub 下载加速镜像 -->
        <div class="space-y-1" style="display: none;">
          <label class="text-[11px] text-muted-foreground block">
            {{ t('topMenu.about.mirrorLabel') }}
          </label>
          <Input
              v-model="mirrorPrefix"
              :placeholder="t('topMenu.about.mirrorPlaceholder')"
              :disabled="isDownloading"
              class="h-7 rounded-none text-xs font-mono"
          />
        </div>

        <!-- 下载进度条 -->
        <div v-if="isDownloading" class="space-y-1.5 pt-1">
          <div class="flex justify-between text-[11px] text-muted-foreground">
            <span>{{ t('topMenu.about.downloadingUpdate') }}</span>
            <span class="font-mono">{{ downloadPercent }}%</span>
          </div>
          <div class="h-1.5 w-full bg-muted overflow-hidden">
            <div
                class="h-full bg-primary transition-all duration-150"
                :style="{ width: `${downloadPercent}%` }"
            />
          </div>
        </div>

        <div class="flex items-center justify-between pt-2 border-t border-border/60">
          <Button
              variant="ghost"
              size="sm"
              class="rounded-none text-xs gap-1"
              :disabled="isDownloading"
              @click="handleOpenReleasePage"
          >
            <ExternalLink class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.about.openReleasePage') }}</span>
          </Button>

          <div class="flex items-center gap-2">
            <Button
                variant="outline"
                size="sm"
                class="rounded-none text-xs"
                :disabled="isDownloading"
                @click="open = false"
            >
              {{ t('topMenu.about.close') }}
            </Button>
            <Button
                size="sm"
                class="rounded-none text-xs gap-1.5"
                :disabled="!updateInfo.download_url || isDownloading"
                @click="handleDownloadAndInstall"
            >
              <Download class="h-3.5 w-3.5" />
              <span>{{ isDownloading ? `${downloadPercent}%` : t('topMenu.about.updateNow') }}</span>
            </Button>
          </div>
        </div>
      </div>

      <!-- 已是最新版本 -->
      <div v-else-if="updateInfo" class="space-y-3 py-3">
        <div class="flex items-center gap-2.5 text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 class="h-5 w-5 shrink-0" />
          <div>
            <p class="font-medium text-foreground">{{ t('topMenu.about.upToDate') }}</p>
            <p class="text-muted-foreground mt-0.5">
              {{ t('topMenu.about.currentVersionLabel', { version: `v${updateInfo.current_version}` }) }}
            </p>
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-2 border-t border-border/60">
          <Button variant="ghost" size="sm" class="rounded-none text-xs gap-1" @click="checkUpdate">
            <RefreshCw class="h-3.5 w-3.5" />
            <span>{{ t('topMenu.about.recheck') }}</span>
          </Button>
          <Button variant="outline" size="sm" class="rounded-none text-xs" @click="open = false">
            {{ t('topMenu.about.close') }}
          </Button>
        </div>
      </div>
    </div>
  </DraggableDialog>
</template>