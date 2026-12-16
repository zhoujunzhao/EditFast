import { reactive, ref, watch } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import type { AppSettings, IndentStyle } from '@/utils/tabCache'
import { LANGUAGE_OPTIONS, type EditorLanguage } from '@/utils/languageHelper'
import { getCurrentWindow } from '@tauri-apps/api/window'


export const DEFAULT_FONT_FAMILY =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'

export interface FontOption {
  value: string
  labelKey?: string
  label?: string
}

const BUILTIN_FONT_OPTIONS: FontOption[] = [
  { value: DEFAULT_FONT_FAMILY, labelKey: 'topMenu.setting.fontDefault' }
]

const systemFontsLoaded = ref(false)
const fontOptions = ref<FontOption[]>([...BUILTIN_FONT_OPTIONS])

export async function loadSystemFonts() {
  if (systemFontsLoaded.value) return
  try {
    const names = await invoke<string[]>('get_system_fonts')
    if (Array.isArray(names) && names.length > 0) {
      const mapped: FontOption[] = names.map((name) => {
        const escaped = name.replace(/'/g, "\\'")
        return {
          value: `'${escaped}', monospace`,
          label: name
        }
      })
      fontOptions.value = [...BUILTIN_FONT_OPTIONS, ...mapped]
      systemFontsLoaded.value = true
    }
  } catch (e) {
    console.error('获取系统字体列表失败:', e)
  }
}

const BACKEND_LANG_SET = new Set<EditorLanguage>(['java', 'python', 'go', 'rust', 'cpp'])

export function getDefaultLanguageIndents(): Record<EditorLanguage, IndentStyle> {
  const map = {} as Record<EditorLanguage, IndentStyle>
  for (const opt of LANGUAGE_OPTIONS) {
    map[opt.value] = BACKEND_LANG_SET.has(opt.value) ? 'tab' : '2'
  }
  return map
}

function loadSavedLanguageIndents(): Record<EditorLanguage, IndentStyle> {
  const defaults = getDefaultLanguageIndents()
  try {
    const raw = localStorage.getItem('edit-fast-language-indents')
    if (raw) {
      const parsed = JSON.parse(raw)
      for (const opt of LANGUAGE_OPTIONS) {
        const val = parsed?.[opt.value]
        if (val === '2' || val === '4' || val === 'tab') {
          defaults[opt.value] = val
        }
      }
    }
  } catch {
    // 忽略解析异常回退默认
  }
  return defaults
}

const DEFAULT_SETTINGS: AppSettings = {
  theme: (localStorage.getItem('edit-fast-theme') as 'light' | 'dark') || 'light',
  fontFamily: localStorage.getItem('edit-fast-font-family') || DEFAULT_FONT_FAMILY,
  fontSize: Number(localStorage.getItem('edit-fast-font-size')) || 14,
  wordWrap: localStorage.getItem('edit-fast-word-wrap') !== 'false',
  showWhitespace: localStorage.getItem('edit-fast-show-whitespace') === 'true',
  alwaysOnTop: localStorage.getItem('edit-fast-always-on-top') === 'true',
  languageIndents: loadSavedLanguageIndents()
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
  () => appSettings.fontFamily,
  (val) => {
    localStorage.setItem('edit-fast-font-family', val)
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

watch(
  () => appSettings.showWhitespace,
  (val) => {
    localStorage.setItem('edit-fast-show-whitespace', String(Boolean(val)))
  }
)

function applyAlwaysOnTopToWindow(onTop: boolean) {
  try {
    void getCurrentWindow().setAlwaysOnTop(onTop)
  } catch (e) {
    console.error('设置窗口置顶失败:', e)
  }
}

watch(
  () => appSettings.alwaysOnTop,
  (val) => {
    const enabled = Boolean(val)
    localStorage.setItem('edit-fast-always-on-top', String(enabled))
    applyAlwaysOnTopToWindow(enabled)
  },
  { immediate: true }
)

watch(
  () => appSettings.languageIndents,
  (val) => {
    if (val) {
      localStorage.setItem('edit-fast-language-indents', JSON.stringify(val))
    }
  },
  { deep: true }
)

export function resolveIndentForLanguage(lang?: EditorLanguage): IndentStyle {
  const target: EditorLanguage = lang || 'plaintext'
  const custom = appSettings.languageIndents?.[target]
  if (custom === '2' || custom === '4' || custom === 'tab') return custom
  return BACKEND_LANG_SET.has(target) ? 'tab' : '2'
}

export function useAppSettings() {
  const hydrateSettings = (saved?: Partial<AppSettings>) => {
    if (!saved) return
    if (saved.theme === 'light' || saved.theme === 'dark') {
      appSettings.theme = saved.theme
    }
    if (typeof saved.fontFamily === 'string' && saved.fontFamily.trim()) {
      appSettings.fontFamily = saved.fontFamily
    }
    if (typeof saved.fontSize === 'number' && saved.fontSize >= 12 && saved.fontSize <= 28) {
      appSettings.fontSize = saved.fontSize
    }
    if (typeof saved.wordWrap === 'boolean') {
      appSettings.wordWrap = saved.wordWrap
    }
    if (typeof saved.showWhitespace === 'boolean') {
      appSettings.showWhitespace = saved.showWhitespace
    }
    if (typeof saved.alwaysOnTop === 'boolean') {
      appSettings.alwaysOnTop = saved.alwaysOnTop
    }
    if (saved.languageIndents && typeof saved.languageIndents === 'object') {
      const merged = getDefaultLanguageIndents()
      for (const opt of LANGUAGE_OPTIONS) {
        const val = saved.languageIndents[opt.value]
        if (val === '2' || val === '4' || val === 'tab') {
          merged[opt.value] = val
        }
      }
      appSettings.languageIndents = merged
    }

  }

  const resetSettings = () => {
    appSettings.theme = 'light'
    appSettings.fontFamily = DEFAULT_FONT_FAMILY
    appSettings.fontSize = 14
    appSettings.wordWrap = true
    appSettings.showWhitespace = false
    appSettings.alwaysOnTop = false
    appSettings.languageIndents = getDefaultLanguageIndents()
  }

  return {
    appSettings,
    fontOptions,
    loadSystemFonts,
    hydrateSettings,
    resetSettings
  }
}
