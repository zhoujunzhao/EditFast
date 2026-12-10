import type { Extension } from '@codemirror/state'
import { markdown } from '@codemirror/lang-markdown'
import { javascript } from '@codemirror/lang-javascript'
import { json } from '@codemirror/lang-json'
import { html } from '@codemirror/lang-html'
import { xml } from '@codemirror/lang-xml'
import { yaml } from '@codemirror/lang-yaml'
import { StreamLanguage } from '@codemirror/language'
import { properties } from '@codemirror/legacy-modes/mode/properties'

export type EditorLanguage =
  | 'plaintext'
  | 'html'
  | 'javascript'
  | 'typescript'
  | 'json'
  | 'xml'
  | 'yaml'
  | 'markdown'
  | 'properties'

export const LANGUAGE_OPTIONS: { value: EditorLanguage; label: string }[] = [
  { value: 'plaintext', label: 'Plain Text' },
  { value: 'html', label: 'HTML / HTM' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'json', label: 'JSON' },
  { value: 'xml', label: 'XML' },
  { value: 'yaml', label: 'YAML' },
  { value: 'markdown', label: 'Markdown' },
  { value: 'properties', label: 'Properties' }
]

export function detectLanguageByFileName(fileName: string): EditorLanguage {
  const ext = fileName.split('.').pop()?.toLowerCase() || ''
  if (ext === 'htm' || ext === 'html') return 'html'
  if (ext === 'js' || ext === 'jsx' || ext === 'mjs' || ext === 'cjs') return 'javascript'
  if (ext === 'ts' || ext === 'tsx' || ext === 'mts' || ext === 'cts') return 'typescript'
  if (ext === 'json' || ext === 'jsonc') return 'json'
  if (ext === 'xml' || ext === 'svg') return 'xml'
  if (ext === 'yaml' || ext === 'yml') return 'yaml'
  if (ext === 'md' || ext === 'markdown') return 'markdown'
  if (ext === 'properties' || ext === 'ini' || ext === 'conf' || ext === 'env') return 'properties'
  return 'plaintext'
}

export function getLanguageExtensionById(lang: EditorLanguage): Extension[] {
  let ext: Extension | undefined
  switch (lang) {
    case 'html':
      ext = html()
      break
    case 'javascript':
      ext = javascript({ typescript: false })
      break
    case 'typescript':
      ext = javascript({ typescript: true })
      break
    case 'json':
      ext = json()
      break
    case 'xml':
      ext = xml()
      break
    case 'yaml':
      ext = yaml()
      break
    case 'markdown':
      ext = markdown()
      break
    case 'properties':
      ext = properties ? StreamLanguage.define(properties) : undefined
      break
    default:
      ext = undefined
  }
  return ext ? [ext] : []
}

export function getLanguageLabel(lang?: string): string {
  const found = LANGUAGE_OPTIONS.find(item => item.value === lang)
  return found ? found.label : 'Plain Text'
}

export function detectExtensionByContent(content: string): string {
  const trimmed = content.trim()
  if (!trimmed) return '.txt'

  // 1. JSON（以 { 或 [ 开头且可被严格解析）
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    try {
      JSON.parse(trimmed)
      return '.json'
    } catch {
      // 非合法 JSON 继续向下检测
    }
  }

  const lower = trimmed.toLowerCase()

  // 2. HTML
  if (
    lower.startsWith('<!doctype html') ||
    lower.startsWith('<html') ||
    (/<(head|body|div|span|p|script|style|meta|link)\b/i.test(trimmed) && /<\/[a-z][\w-]*>/i.test(trimmed))
  ) {
    return '.html'
  }

  // 3. SVG / XML
  if (lower.startsWith('<svg') && lower.includes('</svg>')) {
    return '.svg'
  }
  if (
    lower.startsWith('<?xml') ||
    (/^<[a-zA-Z_][\w:.-]*(\s[^>]*)?>[\s\S]*<\/[a-zA-Z_][\w:.-]*>$/.test(trimmed))
  ) {
    return '.xml'
  }

  // 4. TypeScript / JavaScript
  if (
    /(^|\n)\s*(export\s+)?(interface|type)\s+[A-Z]\w*/.test(trimmed) ||
    /:\s*(string|number|boolean|any|void|unknown|Record<|Array<)\b/.test(trimmed)
  ) {
    return '.ts'
  }
  if (
    /(^|\n)\s*(import\s+.+\s+from\s+['"]|export\s+(default|const|function|class)\b|const\s+\w+\s*=\s*(\(|async\b|require\())/.test(trimmed)
  ) {
    return '.js'
  }

  // 5. Markdown（标题、代码块、链接或引用特征）
  const mdSignals = [
    /^#{1,6}\s+\S+/m.test(trimmed),
    /```[\s\(\S\)]*?```/.test(trimmed),
    /\[[^\]]+\]\([^)]+\)/.test(trimmed),
    /^>\s+\S+/m.test(trimmed)
  ].filter(Boolean).length
  if (mdSignals >= 2 || (/^#{1,6}\s+\S+/m.test(trimmed) && trimmed.includes('\n'))) {
    return '.md'
  }

  // 6. YAML（显式 --- 文档头，或连续多行 key: value 结构）
  const lines = trimmed.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'))
  if (trimmed.startsWith('---\n') || trimmed.startsWith('---\r\n')) {
    return '.yaml'
  }
  if (lines.length >= 2) {
    const yamlKvCount = lines.filter(l => /^[a-zA-Z_][\w.-]*:\s*(\S.*)?$/.test(l)).length
    if (yamlKvCount >= 2 && yamlKvCount / lines.length >= 0.7) {
      return '.yaml'
    }

    // 7. Properties / INI（连续多行 key=value 结构）
    const propKvCount = lines.filter(l => /^[a-zA-Z0-9_.-]+\s*=\s*.+$/.test(l)).length
    if (propKvCount >= 2 && propKvCount / lines.length >= 0.7) {
      return '.properties'
    }
  }

  return '.txt'
}
