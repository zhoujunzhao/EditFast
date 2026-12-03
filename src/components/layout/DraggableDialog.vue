<script setup lang="ts">
import { ref, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useDraggable, useWindowSize } from '@vueuse/core'
import { GripHorizontal, X } from '@lucide/vue'

const open = defineModel<boolean>('open', { default: false })

const props = withDefaults(
    defineProps<{
      title: string
      width?: number
      placement?: 'center' | 'top-right'
      contentClass?: string
    }>(),
    {
      width: 420,
      placement: 'center',
      contentClass: 'p-4'
    }
)

const dialogRef = ref<HTMLElement | null>(null)
const handleRef = ref<HTMLElement | null>(null)
const { width: winWidth, height: winHeight } = useWindowSize()

const { x, y } = useDraggable(dialogRef, {
  handle: handleRef,
  initialValue: { x: 200, y: 80 },
  onMove(position) {
    const elWidth = dialogRef.value?.offsetWidth || props.width
    const elHeight = dialogRef.value?.offsetHeight || 200
    const maxX = Math.max(8, winWidth.value - elWidth - 8)
    const maxY = Math.max(36, winHeight.value - Math.min(elHeight, 160))
    position.x = Math.min(Math.max(8, position.x), maxX)
    position.y = Math.min(Math.max(36, position.y), maxY)
  }
})

const placeInViewport = async () => {
  await nextTick()
  const elWidth = dialogRef.value?.offsetWidth || props.width
  const elHeight = dialogRef.value?.offsetHeight || 240

  if (props.placement === 'top-right') {
    x.value = Math.max(16, winWidth.value - elWidth - 24)
    y.value = 80
  } else {
    x.value = Math.max(16, Math.round((winWidth.value - elWidth) / 2))
    y.value = Math.max(44, Math.round((winHeight.value - elHeight) / 2))
  }
}

watch(open, (isOpen) => {
  if (isOpen) {
    void placeInViewport()
  }
})

const handleKeydown = (e: KeyboardEvent) => {
  if (open.value && e.key === 'Escape') {
    e.preventDefault()
    open.value = false
  }
}

onMounted(() => window.addEventListener('keydown', handleKeydown))
onUnmounted(() => window.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <Teleport to="body">
    <div
        v-if="open"
        ref="dialogRef"
        :style="{ left: `${x}px`, top: `${y}px`, width: `${width}px`, maxWidth: 'calc(100vw - 16px)' }"
        class="fixed z-50 border border-border bg-background text-foreground shadow-xl select-none"
    >
      <div
          ref="handleRef"
          class="flex h-7 w-full cursor-move items-center justify-between border-b border-border bg-muted/60 px-2.5 text-xs font-medium"
      >
        <div class="flex items-center gap-1.5 truncate">
          <GripHorizontal class="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          <span class="truncate">{{ title }}</span>
        </div>
        <button
            type="button"
            class="p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
            @click="open = false"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      </div>

      <div :class="contentClass">
        <slot />
      </div>
    </div>
  </Teleport>
</template>
