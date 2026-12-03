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
