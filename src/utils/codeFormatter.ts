import { invoke } from '@tauri-apps/api/core'
import { js as beautifyJs, html as beautifyHtml } from 'js-beautify'
import { format as formatSql } from 'sql-formatter'
import { resolveIndentForLanguage } from '@/composables/useAppSettings'
import type { EditorLanguage } from './languageHelper'

export interface FormatResult {
  formatted: string
  engine: 'cli' | 'builtin'
}

function normalizePythonIndent(code: string, indentStyle: '2' | '4' | 'tab'): string {
  const lines = code.replace(/\r\n/g, '\n').split('\n')
  const out: string[] = []
  let blankRun = 0
  const targetUnit = indentStyle === 'tab' ? '\t' : indentStyle === '4' ? '    ' : '  '

  for (const rawLine of lines) {
    const trimmedRight = rawLine.replace(/[ \t]+$/, '')
    if (!trimmedRight) {
      blankRun++
      if (blankRun <= 2) out.push('')
      continue
    }
    blankRun = 0
    const leadingMatch = trimmedRight.match(/^([ \t]*)(.*)$/)
    if (leadingMatch) {
      const normalized = leadingMatch[1].replace(/\t/g, '    ').replace(/ {4}/g, targetUnit)
      out.push(`${normalized}${leadingMatch[2]}`)
    } else {
      out.push(trimmedRight)
    }
  }
  return out.join('\n')
}

function formatWithBuiltinEngine(code: string, lang: EditorLanguage): string {
  const indentStyle = resolveIndentForLanguage(lang)
  const useTabs = indentStyle === 'tab'
  const indentSize = indentStyle === '4' ? 4 : 2
  const jsonIndent = useTabs ? '\t' : indentSize

  switch (lang) {
    case 'json': {
      const parsed = JSON.parse(code.trim())
      return JSON.stringify(parsed, null, jsonIndent)
    }
    case 'html':
    case 'xml': {
      return beautifyHtml(code, {
        indent_size: indentSize,
        indent_with_tabs: useTabs,
        wrap_line_length: 120,
        preserve_newlines: true,
        max_preserve_newlines: 2
      })
    }
    case 'javascript':
    case 'typescript':
    case 'java':
    case 'cpp':
    case 'go':
    case 'rust': {
      const protectedCode =
        lang === 'rust' ? code.replace(/'([a-zA-Z_]\w*)\b(?!')/g, '__RUST_LT_$1__') : code
      const formatted = beautifyJs(protectedCode, {
        indent_size: indentSize,
        indent_with_tabs: useTabs,
        space_in_empty_paren: false,
        preserve_newlines: true,
        max_preserve_newlines: 2,
        brace_style: 'collapse'
      })
      return lang === 'rust'
        ? formatted.replace(/__RUST_LT_([a-zA-Z_]\w*)__/g, "'$1")
        : formatted
    }
    case 'sql': {
      return formatSql(code, {
        tabWidth: indentSize,
        useTabs,
        keywordCase: 'upper'
      })
    }
    case 'python': {
      return normalizePythonIndent(code, indentStyle)
    }
    default: {
      return code
        .split(/\r?\n/)
        .map((line) => line.replace(/[ \t]+$/, ''))
        .join('\n')
    }
  }
}

export async function formatCodeSmart(
  code: string,
  language: EditorLanguage
): Promise<FormatResult> {
  if (!code.trim()) {
    return { formatted: code, engine: 'builtin' }
  }

  // 系统后端语言优先尝试调用本机原厂 CLI
  const cliSupported: EditorLanguage[] = ['go', 'rust', 'cpp', 'python', 'java']
  if (cliSupported.includes(language)) {
    try {
      const cliOutput = await invoke<string>('format_code_with_cli', {
        language,
        code
      })
      if (typeof cliOutput === 'string' && cliOutput.trim().length > 0) {
        return { formatted: cliOutput, engine: 'cli' }
      }
    } catch {
      // 本机未安装对应 CLI 时静默回退到内置单文件引擎
    }
  }

  const formatted = formatWithBuiltinEngine(code, language)
  return { formatted, engine: 'builtin' }
}
