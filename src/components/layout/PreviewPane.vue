<script setup lang="ts">
import { ref, watch, onBeforeUnmount, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { marked } from 'marked'
import { openUrl } from '@tauri-apps/plugin-opener'
import { Eye, RefreshCw, X, Link2 } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { useAppSettings } from '@/composables/useAppSettings'

const previewContainerRef = ref<HTMLElement | null>(null)

const props = defineProps<{
  content: string
  mode: 'html' | 'markdown'
  title: string
  syncScroll?: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'toggle-sync-scroll'): void
  (e: 'scroll-ratio', ratio: number): void
  (e: 'update:content', val: string): void
}>()

const { t } = useI18n()
const { appSettings } = useAppSettings()
const debouncedContent = ref(props.content)
let debounceTimer: ReturnType<typeof setTimeout> | null = null

watch(
    () => props.content,
    (val) => {
      if (debounceTimer) clearTimeout(debounceTimer)
      debounceTimer = setTimeout(() => {
        debouncedContent.value = val
        debounceTimer = null
      }, 220)
    },
    { immediate: true }
)

onBeforeUnmount(() => {
  if (debounceTimer) clearTimeout(debounceTimer)
})

const forceRefresh = () => {
  if (debounceTimer) {
    clearTimeout(debounceTimer)
    debounceTimer = null
  }
  debouncedContent.value = ''
  requestAnimationFrame(() => {
    debouncedContent.value = props.content
  })
}

let isSyncingFromEditor = false
let syncUnlockRaf = 0

const markdownHtml = computed(() => {
  if (props.mode !== 'markdown') return ''
  try {
    const rawHtml = marked.parse(debouncedContent.value || '', {
      gfm: true,
      breaks: true,
      async: false
    }) as string

    const doc = new DOMParser().parseFromString(rawHtml, 'text/html')
    doc.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((el) => {
      const slug = (el.textContent || '')
          .trim()
          .toLowerCase()
          .replace(/[^\w\u4e00-\u9fa5\- ]+/g, '')
          .replace(/\s+/g, '-')
      if (slug) el.id = slug
    })

    let taskIdx = 0
    doc.querySelectorAll('input[type="checkbox"]').forEach((el) => {
      el.removeAttribute('disabled')
      el.setAttribute('data-task-index', String(taskIdx++))
    })
    return doc.body.innerHTML
  } catch (e) {
    console.error('Markdown 解析失败:', e)
    return `<pre>${debouncedContent.value || ''}</pre>`
  }
})

const handlePreviewScroll = () => {
  if (isSyncingFromEditor || !props.syncScroll || !previewContainerRef.value) return
  const el = previewContainerRef.value
  const maxScroll = el.scrollHeight - el.clientHeight
  const ratio = maxScroll > 0 ? el.scrollTop / maxScroll : 0
  emit('scroll-ratio', Math.min(1, Math.max(0, ratio)))
}

const setScrollRatio = (ratio: number) => {
  if (!props.syncScroll || props.mode !== 'markdown' || !previewContainerRef.value) return
  const el = previewContainerRef.value
  const maxScroll = el.scrollHeight - el.clientHeight
  if (maxScroll <= 0) return
  isSyncingFromEditor = true
  el.scrollTop = Math.min(1, Math.max(0, ratio)) * maxScroll
  if (syncUnlockRaf) cancelAnimationFrame(syncUnlockRaf)
  syncUnlockRaf = requestAnimationFrame(() => {
    isSyncingFromEditor = false
    syncUnlockRaf = 0
  })
}

defineExpose({ setScrollRatio })

const handleMarkdownClick = async (e: MouseEvent) => {
  const checkbox = (e.target as HTMLElement)?.closest('input[type="checkbox"][data-task-index]') as HTMLInputElement | null
  if (checkbox) {
    const targetIdx = Number(checkbox.getAttribute('data-task-index'))
    let currentIdx = 0
    const updated = (props.content || '').replace(
        /^(\s*[-*+]\s+\[)([ xX])(\])/gm,
        (full, prefix, state, suffix) => {
          if (currentIdx++ === targetIdx) {
            return `${prefix}${state === ' ' ? 'x' : ' '}${suffix}`
          }
          return full
        }
    )
    if (updated !== props.content) {
      emit('update:content', updated)
    }
    return
  }

  const target = (e.target as HTMLElement)?.closest('a')
  if (!target) return
  const href = target.getAttribute('href')
  if (!href) return
  e.preventDefault()
  if (href.startsWith('#') && previewContainerRef.value) {
    const id = decodeURIComponent(href.slice(1))
    const anchorEl = previewContainerRef.value.querySelector(`[id="${CSS.escape(id)}"]`)
    anchorEl?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    return
  }
  if (/^https?:\/\//i.test(href)) {
    try {
      await openUrl(href)
    } catch {
      window.open(href, '_blank')
    }
  }
}

</script>

<template>
  <div class="flex flex-col h-full min-h-0 min-w-0 border-l border-border bg-background overflow-hidden">
  <!-- 顶部预览工具条 -->
    <div class="shrink-0 flex h-8 items-center justify-between border-b border-border bg-muted/40 px-3 text-xs">
      <div class="flex items-center gap-1.5 text-muted-foreground min-w-0">
        <Eye class="h-3.5 w-3.5 text-primary shrink-0" />
        <span class="font-medium text-foreground shrink-0">
          {{ mode === 'html' ? t('preview.htmlTitle') : t('preview.mdTitle') }}
        </span>
        <span class="truncate opacity-75">- {{ title }}</span>
      </div>

      <div class="flex items-center gap-1 shrink-0">
        <button
            v-if="mode === 'markdown'"
            type="button"
            :title="t('compare.syncScroll')"
            class="inline-flex h-6 items-center gap-1 border px-1.5 text-[11px] transition-colors cursor-pointer"
            :class="syncScroll ? 'border-primary bg-primary/15 text-primary' : 'border-border bg-background text-muted-foreground hover:bg-muted'"
            @click="emit('toggle-sync-scroll')"
        >
          <Link2 class="h-3 w-3" />
          <span>{{ t('compare.syncScroll') }}</span>
        </button>
        <Button
            variant="ghost"
            size="icon"
            class="h-6 w-6 rounded-none"
            :title="t('preview.refresh')"
            @click="forceRefresh"
        >
          <RefreshCw class="h-3.5 w-3.5" />
        </Button>
        <Button
            variant="ghost"
            size="icon"
            class="h-6 w-6 rounded-none"
            :title="t('preview.close')"
            @click="emit('close')"
        >
          <X class="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>

    <!-- HTML 沙箱实时渲染 -->
    <iframe
        v-if="mode === 'html'"
        :srcdoc="debouncedContent"
        sandbox="allow-scripts allow-same-origin allow-forms allow-modals"
        class="flex-1 w-full h-full border-0 bg-white"
    />

    <!-- Markdown 排版渲染 -->
    <div
        v-else
        ref="previewContainerRef"
        class="flex-1 min-h-0 w-full overflow-y-auto p-5 select-text md-preview-body"
        :style="{ fontSize: `${appSettings.fontSize}px` }"
        @scroll.passive="handlePreviewScroll"
        @click="handleMarkdownClick"
        v-html="markdownHtml"
    />
  </div>
</template>

<style scoped>
.md-preview-body {
  line-height: 1.7;
  color: var(--foreground);
  word-wrap: break-word;
}
.md-preview-body :deep(h1),
.md-preview-body :deep(h2),
.md-preview-body :deep(h3),
.md-preview-body :deep(h4) {
  font-weight: 600;
  line-height: 1.35;
  margin-top: 1.2em;
  margin-bottom: 0.5em;
}
.md-preview-body :deep(h1) {
  font-size: 1.65em;
  padding-bottom: 0.25em;
  border-bottom: 1px solid var(--border);
}
.md-preview-body :deep(h2) {
  font-size: 1.35em;
  padding-bottom: 0.2em;
  border-bottom: 1px solid var(--border);
}
.md-preview-body :deep(h3) { font-size: 1.15em; }
.md-preview-body :deep(p) { margin: 0.65em 0; }
.md-preview-body :deep(a) {
  color: var(--primary);
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}
.md-preview-body :deep(code) {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.88em;
  padding: 0.15em 0.35em;
  background-color: var(--muted);
  border: 1px solid var(--border);
}
.md-preview-body :deep(pre) {
  margin: 0.8em 0;
  padding: 0.75em 1em;
  overflow-x: auto;
  background-color: var(--muted);
  border: 1px solid var(--border);
}
.md-preview-body :deep(pre code) {
  padding: 0;
  border: 0;
  background: transparent;
}
.md-preview-body :deep(blockquote) {
  margin: 0.75em 0;
  padding: 0.25em 0.9em;
  border-left: 3px solid var(--primary);
  background-color: var(--muted);
  color: var(--muted-foreground);
}
.md-preview-body :deep(ul),
.md-preview-body :deep(ol) {
  margin: 0.6em 0;
  padding-left: 1.6em;
}
.md-preview-body :deep(ul) { list-style-type: disc; }
.md-preview-body :deep(ol) { list-style-type: decimal; }
.md-preview-body :deep(table) {
  width: 100%;
  border-collapse: collapse;
  margin: 0.8em 0;
  font-size: 0.92em;
}
.md-preview-body :deep(th),
.md-preview-body :deep(td) {
  border: 1px solid var(--border);
  padding: 0.45em 0.7em;
  text-align: left;
}
.md-preview-body :deep(th) {
  background-color: var(--muted);
  font-weight: 600;
}
.md-preview-body :deep(hr) {
  border: 0;
  border-top: 1px solid var(--border);
  margin: 1.2em 0;
}
.md-preview-body :deep(img) {
  max-width: 100%;
  height: auto;
}
.md-preview-body :deep(input[type="checkbox"]) {
  cursor: pointer;
  margin-right: 0.4em;
  accent-color: var(--primary);
}

</style>
