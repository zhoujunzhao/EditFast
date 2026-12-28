import { ref } from 'vue'
import { readText } from '@tauri-apps/plugin-clipboard-manager'

export interface ClipboardHistoryItem {
  id: string
  text: string
  timestamp: number
}

const MAX_HISTORY_ITEMS = 30
const MAX_ITEM_LENGTH = 100_000
const STORAGE_KEY = 'edit-fast-clipboard-history'

const historyList = ref<ClipboardHistoryItem[]>(loadInitialHistory())

function loadInitialHistory(): ClipboardHistoryItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item): item is ClipboardHistoryItem =>
        item && typeof item.id === 'string' && typeof item.text === 'string' && typeof item.timestamp === 'number'
      )
      .slice(0, MAX_HISTORY_ITEMS)
  } catch {
    return []
  }
}

function saveHistory() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(historyList.value))
  } catch {
    // 忽略存储配额异常
  }
}

export function recordClipboardText(rawText: string) {
  if (!rawText || !rawText.trim()) return
  const text = rawText.length > MAX_ITEM_LENGTH ? rawText.slice(0, MAX_ITEM_LENGTH) : rawText
  if (historyList.value[0]?.text === text) return

  const filtered = historyList.value.filter((item) => item.text !== text)
  historyList.value = [
    {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text,
      timestamp: Date.now()
    },
    ...filtered
  ].slice(0, MAX_HISTORY_ITEMS)
  saveHistory()
}

export async function syncSystemClipboardOnce() {
  try {
    const text = await readText()
    if (text) recordClipboardText(text)
  } catch {
    // 剪切板为空或非文本内容时静默忽略
  }
}

export function useClipboardHistory() {
  const removeHistoryItem = (id: string) => {
    historyList.value = historyList.value.filter((item) => item.id !== id)
    saveHistory()
  }

  const clearHistory = () => {
    historyList.value = []
    saveHistory()
  }

  return {
    historyList,
    recordClipboardText,
    syncSystemClipboardOnce,
    removeHistoryItem,
    clearHistory
  }
}
