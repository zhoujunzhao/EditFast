<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { invoke } from '@tauri-apps/api/core'
import { getVersion } from '@tauri-apps/api/app'
import { openUrl } from '@tauri-apps/plugin-opener'
import appIcon from '../../../src-tauri/icons/128x128.png'
import { Button } from '@/components/ui/button'
import DraggableDialog from './DraggableDialog.vue'

const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()
const appVersion = ref('')
const appAuthors = ref('Wenda')
const websiteUrl = 'https://www.github.com'
const allUrl = `${websiteUrl}/zhoujunzhao/EditFast`

onMounted(async () => {
  try {
    appVersion.value = await getVersion()
    const authors = await invoke<string>('get_app_authors')
    if (authors) appAuthors.value = authors
  } catch {
    // 浏览器预览回退默认值
  }
})

const handleOpenWebsite = async () => {
  try {
    await openUrl(allUrl)
  } catch {
    window.open(allUrl, '_blank')
  }
}
</script>

<template>
  <DraggableDialog v-model:open="open" :title="t('topMenu.about.title')" :width="420">
    <div class="space-y-3">
      <div class="flex items-center gap-3">
        <div class="flex h-10 w-10 items-center justify-center border bg-muted p-1 shrink-0">
          <img :src="appIcon" alt="EditFast" class="h-full w-full object-contain" />
        </div>
        <div>
          <p class="text-sm font-semibold text-foreground">EditFast</p>
          <p class="text-xs text-muted-foreground mt-0.5">
            {{ t('topMenu.about.version') }}: v{{ appVersion }}
          </p>
        </div>
      </div>

      <div class="py-3 text-xs text-muted-foreground space-y-2 border-y border-border/60">
        <p class="text-foreground leading-relaxed">{{ t('topMenu.about.desc') }}</p>
        <p>{{ t('topMenu.about.author') }}: {{ appAuthors }}</p>
        <p class="flex items-center gap-1">
          <span>{{ t('topMenu.about.website') }}:</span>
          <a
              :href="websiteUrl"
              class="text-primary underline underline-offset-2 hover:opacity-80 cursor-pointer truncate"
              @click.prevent="handleOpenWebsite"
          >
            {{ websiteUrl }}
          </a>
        </p>
        <p>{{ t('topMenu.about.techStack') }}: Tauri 2 · Vue 3 · TypeScript · CodeMirror 6 · shadcn-vue</p>
      </div>

      <div class="flex justify-end">
        <Button variant="outline" size="sm" class="rounded-none text-xs" @click="open = false">
          {{ t('topMenu.about.close') }}
        </Button>
      </div>
    </div>
  </DraggableDialog>
</template>
