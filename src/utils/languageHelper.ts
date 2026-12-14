import type { Extension } from '@codemirror/state'
import { StreamLanguage } from '@codemirror/language'
import { properties } from '@codemirror/legacy-modes/mode/properties'

import { markdown } from '@codemirror/lang-markdown'
import { javascript } from '@codemirror/lang-javascript'
import { json } from '@codemirror/lang-json'
import { html } from '@codemirror/lang-html'
import { xml } from '@codemirror/lang-xml'
import { yaml } from '@codemirror/lang-yaml'
import { java } from '@codemirror/lang-java'
import { python } from '@codemirror/lang-python'
import { sql } from '@codemirror/lang-sql'
import { rust } from '@codemirror/lang-rust'
import { cpp } from '@codemirror/lang-cpp'
import { go } from '@codemirror/lang-go'



export type EditorLanguage =
  | 'plaintext'
  | 'html'
  | 'javascript'
  | 'typescript'
  | 'java'
  | 'python'
  | 'go'
  | 'rust'
  | 'cpp'
  | 'sql'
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
  { value: 'java', label: 'Java' },
  { value: 'python', label: 'Python' },
  { value: 'go', label: 'Go' },
  { value: 'rust', label: 'Rust' },
  { value: 'cpp', label: 'C / C++' },
  { value: 'sql', label: 'SQL' },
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
  if (ext === 'java') return 'java'
  if (ext === 'py' || ext === 'pyw' || ext === 'pyi') return 'python'
  if (ext === 'go') return 'go'
  if (ext === 'rs') return 'rust'
  if (ext === 'c' || ext === 'h' || ext === 'cpp' || ext === 'cc' || ext === 'cxx' || ext === 'hpp' || ext === 'hh' || ext === 'hxx') return 'cpp'
  if (ext === 'sql') return 'sql'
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
    case 'java':
      ext = java()
      break
    case 'python':
      ext = python()
      break
    case 'go':
      ext = go()
      break
    case 'rust':
      ext = rust()
      break
    case 'cpp':
      ext = cpp()
      break
    case 'sql':
      ext = sql()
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

  // JSON（以 { 或 [ 开头且可被严格解析）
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

  // HTML
  if (
    lower.startsWith('<!doctype html') ||
    lower.startsWith('<html') ||
    (/<(head|body|div|span|p|script|style|meta|link)\b/i.test(trimmed) && /<\/[a-z][\w-]*>/i.test(trimmed))
  ) {
    return '.html'
  }

  // SVG / XML
  if (lower.startsWith('<svg') && lower.includes('</svg>')) {
    return '.svg'
  }
  if (
    lower.startsWith('<?xml') ||
    (/^<[a-zA-Z_][\w:.-]*(\s[^>]*)?>[\s\S]*<\/[a-zA-Z_][\w:.-]*>$/.test(trimmed))
  ) {
    return '.xml'
  }

  // Rust
  if (
    /(^|\n)\s*(pub\s+)?(fn|struct|enum|trait|impl|mod)\s+[a-zA-Z_]\w*/.test(trimmed) ||
    /(^|\n)\s*use\s+[a-zA-Z_][\w:]*\s*;/.test(trimmed)
  ) {
    return '.rs'
  }
  // Go
  if (
    /(^|\n)\s*package\s+[a-zA-Z_]\w*\s*($|\n)/.test(trimmed) ||
    /(^|\n)\s*func\s+(\([^)]+\)\s*)?[a-zA-Z_]\w*\s*\(/.test(trimmed)
  ) {
    return '.go'
  }
  // C++
  if (
    /(^|\n)\s*#include\s*[<"][^>"]+[>"]/.test(trimmed) ||
    /\bint\s+main\s*\(/.test(trimmed)
  ) {
    return '.cpp'
  }
  // Java
  if (
    /(^|\n)\s*package\s+[a-zA-Z_][\w.]*\s*;/.test(trimmed) ||
    /(^|\n)\s*public\s+(final\s+|abstract\s+)?(class|interface|enum|record)\s+[A-Z]\w*/.test(trimmed) ||
    /public\s+static\s+void\s+main\s*\(\s*String\s*(\[\s*\]|\.\.\.)/.test(trimmed)
  ) {
    return '.java'
  }
  // Python
  if (
    /(^|\n)\s*(def|class)\s+[a-zA-Z_]\w*\s*(\([^)]*\))?\s*:/.test(trimmed) ||
    /if\s+__name__\s*==\s*['"]__main__['"]\s*:/.test(trimmed)
  ) {
    return '.py'
  }
  // SQL（忽略顶部 -- 或 /* */ 注释后匹配 DDL/DML 关键字）
  const sqlBody = trimmed.replace(/^(?:\s*(?:--[^\n]*|\/\*[\s\S]*?\*\/)\s*)+/, '')
  if (
    /^(SELECT|WITH|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+(OR\s+REPLACE\s+)?(TABLE|DATABASE|INDEX|VIEW|PROCEDURE|FUNCTION)|ALTER\s+TABLE|DROP\s+(TABLE|DATABASE|VIEW))\b/i.test(sqlBody)
  ) {
    return '.sql'
  }

  // TypeScript / JavaScript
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

  // Markdown（标题、代码块、链接或引用特征）
  const mdSignals = [
    /^#{1,6}\s+\S+/m.test(trimmed),
    /```[\s\(\S\)]*?```/.test(trimmed),
    /\[[^\]]+\]\([^)]+\)/.test(trimmed),
    /^>\s+\S+/m.test(trimmed)
  ].filter(Boolean).length
  if (mdSignals >= 2 || (/^#{1,6}\s+\S+/m.test(trimmed) && trimmed.includes('\n'))) {
    return '.md'
  }

  // YAML（显式 --- 文档头，或连续多行 key: value 结构）
  const lines = trimmed.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'))
  if (trimmed.startsWith('---\n') || trimmed.startsWith('---\r\n')) {
    return '.yaml'
  }
  if (lines.length >= 2) {
    const yamlKvCount = lines.filter(l => /^[a-zA-Z_][\w.-]*:\s*(\S.*)?$/.test(l)).length
    if (yamlKvCount >= 2 && yamlKvCount / lines.length >= 0.7) {
      return '.yaml'
    }

    // Properties / INI（连续多行 key=value 结构）
    const propKvCount = lines.filter(l => /^[a-zA-Z0-9_.-]+\s*=\s*.+$/.test(l)).length
    if (propKvCount >= 2 && propKvCount / lines.length >= 0.7) {
      return '.properties'
    }
  }

  return '.txt'
}
export function detectLanguageByContent(content: string): EditorLanguage {
  const ext = detectExtensionByContent(content)
  switch (ext) {
    case '.html':
      return 'html'
    case '.js':
      return 'javascript'
    case '.ts':
      return 'typescript'
    case '.java':
      return 'java'
    case '.py':
      return 'python'
    case '.go':
      return 'go'
    case '.rs':
      return 'rust'
    case '.cpp':
      return 'cpp'
    case '.sql':
      return 'sql'
    case '.json':
      return 'json'
    case '.xml':
    case '.svg':
      return 'xml'
    case '.yaml':
      return 'yaml'
    case '.md':
      return 'markdown'
    case '.properties':
      return 'properties'
    default:
      return 'plaintext'
  }
}
