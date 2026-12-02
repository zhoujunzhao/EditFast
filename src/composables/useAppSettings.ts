import { reactive, watch } from 'vue'
import type { AppSettings } from '@/utils/tabCache'

const DEFAULT_SETTINGS: AppSettings = {
  theme: (localStorage.getItem('edit-fast-theme') as 'light' | 'dark') || 'light',
  fontSize: Number(localStorage.getItem('edit-fast-font-size')) || 14,
  wordWrap: localStorage.getItem('edit-fast-word-wrap') !== 'false'
}

const appSettings = reactive<AppSettings>({ ...DEFAULT_SETTINGS })

function applyThemeToDom(theme: 'light' | 'dark') {
  const root = document.documentElement
  if (theme === 'dark') {
    root.classList.add('dark')
  } else {
    root.classList.remove('dark')
  }
}

applyThemeToDom(appSettings.theme)

watch(
  () => appSettings.theme,
  (val) => {
    applyThemeToDom(val)
    localStorage.setItem('edit-fast-theme', val)
  }
)

watch(
  () => appSettings.fontSize,
  (val) => {
    localStorage.setItem('edit-fast-font-size', String(val))
  }
)

watch(
  () => appSettings.wordWrap,
  (val) => {
    localStorage.setItem('edit-fast-word-wrap', String(val))
  }
)

export function useAppSettings() {
  const hydrateSettings = (saved?: Partial<AppSettings>) => {
    if (!saved) return
    if (saved.theme === 'light' || saved.theme === 'dark') {
      appSettings.theme = saved.theme
    }
    if (typeof saved.fontSize === 'number' && saved.fontSize >= 12 && saved.fontSize <= 28) {
      appSettings.fontSize = saved.fontSize
    }
    if (typeof saved.wordWrap === 'boolean') {
      appSettings.wordWrap = saved.wordWrap
    }
  }

  const resetSettings = () => {
    appSettings.theme = 'light'
    appSettings.fontSize = 14
    appSettings.wordWrap = true
  }

  return {
    appSettings,
    hydrateSettings,
    resetSettings
  }
}
