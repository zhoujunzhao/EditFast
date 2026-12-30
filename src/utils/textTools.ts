// UTF-8 安全的 Base64 编码（支持中文与 Emoji）
export function encodeBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str)
  let binString = ''
  for (let i = 0; i < bytes.length; i++) {
    binString += String.fromCharCode(bytes[i])
  }
  return btoa(binString)
}

// UTF-8 安全的 Base64 解码
export function decodeBase64Utf8(base64: string): string {
  const binString = atob(base64.trim())
  const bytes = new Uint8Array(binString.length)
  for (let i = 0; i < binString.length; i++) {
    bytes[i] = binString.charCodeAt(i)
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
}

// URL 编码
export function encodeUrlStr(str: string): string {
  return encodeURIComponent(str)
}

// URL 解码（兼容把 + 号还原为空格或直接标准解码）
export function decodeUrlStr(str: string): string {
  return decodeURIComponent(str.trim())
}

export type CaseTransformMode = 'lowercase' | 'uppercase' | 'invert' | 'title' | 'sentence'

export function transformTextCase(text: string, mode: CaseTransformMode): string {
  switch (mode) {
    case 'lowercase':
      return text.toLowerCase()
    case 'uppercase':
      return text.toUpperCase()
    case 'invert':
      return Array.from(text)
        .map((ch) => {
          const lower = ch.toLowerCase()
          const upper = ch.toUpperCase()
          if (ch === lower && ch !== upper) return upper
          if (ch === upper && ch !== lower) return lower
          return ch
        })
        .join('')
    case 'title':
      return text
        .toLowerCase()
        .replace(/(^|[\s\-_/.,;:!?()[\]{}"'`~@#$%^&*+=|\\<>])([a-z])/g, (_, sep, ch) => sep + ch.toUpperCase())
    case 'sentence':
      return text
        .toLowerCase()
        .replace(/(^\s*|[.!?。！？]\s+|\n\s*)([a-z])/g, (_, prefix, ch) => prefix + ch.toUpperCase())
  }
}

// 生成标准 UUID v4（支持去横线与大小写格式）
export function generateUuidV4(options?: { uppercase?: boolean; noHyphens?: boolean }): string {
  let uuid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0
        const v = c === 'x' ? r : (r & 0x3) | 0x8
        return v.toString(16)
      })
  if (options?.noHyphens) uuid = uuid.replace(/-/g, '')
  return options?.uppercase ? uuid.toUpperCase() : uuid.toLowerCase()
}

// 格式化本地日期时间为 YYYY-MM-DD HH:mm:ss(.SSS)
export function formatLocalDateTime(date: Date, withMs = false): string {
  const pad = (n: number, len = 2) => String(n).padStart(len, '0')
  const base = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  return withMs ? `${base}.${pad(date.getMilliseconds(), 3)}` : base
}

export type DateTimeFormatPreset =
  | 'datetime'      // 2026-12-17 15:35:00 (默认 F5)
  | 'date'          // 2026-12-17
  | 'time'          // 15:35:00
  | 'datetime-slash'// 2026/12/17 15:35:00
  | 'date-cn'       // 2026年12月17日
  | 'datetime-cn'   // 2026年12月17日 15时35分00秒
  | 'compact'       // 20261217153500
  | 'iso'           // 2026-12-17T15:35:00+08:00


export function formatCurrentDateTimePreset(
  preset: DateTimeFormatPreset = 'datetime',
  date = new Date()
): string {
  const pad = (n: number, len = 2) => String(n).padStart(len, '0')
  const Y = date.getFullYear()
  const M = pad(date.getMonth() + 1)
  const D = pad(date.getDate())
  const h = pad(date.getHours())
  const m = pad(date.getMinutes())
  const s = pad(date.getSeconds())

  switch (preset) {
    case 'date':
      return `${Y}-${M}-${D}`
    case 'time':
      return `${h}:${m}:${s}`
    case 'datetime-slash':
      return `${Y}/${M}/${D} ${h}:${m}:${s}`
    case 'date-cn':
      return `${Y}年${M}月${D}日`
    case 'datetime-cn':
      return `${Y}年${M}月${D}日 ${h}时${m}分${s}秒`
    case 'compact':
      return `${Y}${M}${D}${h}${m}${s}`
    case 'iso': {
      const offsetMin = -date.getTimezoneOffset()
      const sign = offsetMin >= 0 ? '+' : '-'
      const absMin = Math.abs(offsetMin)
      const oh = pad(Math.floor(absMin / 60))
      const om = pad(absMin % 60)
      return `${Y}-${M}-${D}T${h}:${m}:${s}${sign}${oh}:${om}`
    }
    case 'datetime':
    default:
      return `${Y}-${M}-${D} ${h}:${m}:${s}`
  }
}

// 解析 Unix 时间戳（自动兼容 10 位秒级 / 13 位毫秒级 / 负数时间戳）
export function parseUnixTimestamp(raw: string): { seconds: number; milliseconds: number; date: Date } | null {
  const trimmed = raw.trim()
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return null
  const num = Number(trimmed)
  if (!Number.isFinite(num)) return null
  const ms = Math.abs(num) < 1e11 ? Math.round(num * 1000) : Math.round(num)
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return null
  return {
    seconds: Math.floor(ms / 1000),
    milliseconds: ms,
    date
  }
}

// 解析日期字符串为 Unix 时间戳（兼容 YYYY-MM-DD HH:mm:ss 与 ISO 格式）
export function parseDateStringToTimestamp(raw: string): { seconds: number; milliseconds: number; date: Date } | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const normalized = /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(trimmed)
    ? trimmed.replace(' ', 'T')
    : trimmed
  const date = new Date(normalized)
  if (Number.isNaN(date.getTime())) return null
  const ms = date.getTime()
  return {
    seconds: Math.floor(ms / 1000),
    milliseconds: ms,
    date
  }
}

// 计算 SHA-256（基于 Web Crypto API，UTF-8 编码）
export async function computeSha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

// 计算标准 MD5（RFC 1321，UTF-8 编码）
export function computeMd5Hex(text: string): string {
  const utf8 = new TextEncoder().encode(text)
  const len = utf8.length
  const wordCount = (((len + 8) >> 6) + 1) << 4
  const words = new Uint32Array(wordCount)

  for (let i = 0; i < len; i++) {
    words[i >> 2] |= utf8[i] << ((i % 4) << 3)
  }
  words[len >> 2] |= 0x80 << ((len % 4) << 3)
  words[wordCount - 2] = (len << 3) >>> 0
  words[wordCount - 1] = (len >>> 29) >>> 0

  const s = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
  ]
  const k = new Uint32Array(64)
  for (let i = 0; i < 64; i++) {
    k[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0
  }

  let a0 = 0x67452301
  let b0 = 0xefcdab89
  let c0 = 0x98badcfe
  let d0 = 0x10325476

  for (let i = 0; i < wordCount; i += 16) {
    let a = a0
    let b = b0
    let c = c0
    let d = d0

    for (let j = 0; j < 64; j++) {
      let f = 0
      let g = 0
      if (j < 16) {
        f = (b & c) | (~b & d)
        g = j
      } else if (j < 32) {
        f = (d & b) | (~d & c)
        g = (5 * j + 1) % 16
      } else if (j < 48) {
        f = b ^ c ^ d
        g = (3 * j + 5) % 16
      } else {
        f = c ^ (b | ~d)
        g = (7 * j) % 16
      }

      const temp = d
      d = c
      c = b
      const sum = (a + f + k[j] + words[i + g]) >>> 0
      b = (b + ((sum << s[j]) | (sum >>> (32 - s[j])))) >>> 0
      a = temp
    }

    a0 = (a0 + a) >>> 0
    b0 = (b0 + b) >>> 0
    c0 = (c0 + c) >>> 0
    d0 = (d0 + d) >>> 0
  }

  const toHex = (n: number) =>
    [0, 8, 16, 24].map((shift) => ((n >>> shift) & 0xff).toString(16).padStart(2, '0')).join('')

  return `${toHex(a0)}${toHex(b0)}${toHex(c0)}${toHex(d0)}`
}

export interface TextStatsResult {
  totalChars: number
  nonWhitespaceChars: number
  chineseChars: number
  englishWords: number
  lines: number
}

export function computeTextStats(text: string): TextStatsResult {
  if (!text) {
    return {
      totalChars: 0,
      nonWhitespaceChars: 0,
      chineseChars: 0,
      englishWords: 0,
      lines: 0
    }
  }

  const totalChars = text.length
  const nonWhitespaceChars = text.replace(/\s/g, '').length
  const chineseMatches = text.match(/[\u4e00-\u9fa5\u3400-\u4dbf\uf900-\ufaff]/g)
  const chineseChars = chineseMatches ? chineseMatches.length : 0
  const englishMatches = text.match(/[a-zA-Z]+(?:['’-][a-zA-Z]+)*/g)
  const englishWords = englishMatches ? englishMatches.length : 0
  const lines = text.split(/\r\n|\r|\n/).length

  return {
    totalChars,
    nonWhitespaceChars,
    chineseChars,
    englishWords,
    lines
  }
}

export interface PasswordOptions {
  length: number
  uppercase: boolean
  lowercase: boolean
  numbers: boolean
  symbols: boolean
  excludeAmbiguous?: boolean // 排除易混淆字符: 0, O, o, 1, l, I
}

const CHAR_SETS = {
  uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lowercase: 'abcdefghijklmnopqrstuvwxyz',
  numbers: '0123456789',
  symbols: '!@#$%^&*()_+-=[]{}|;:,.<>?'
}
const AMBIGUOUS_REGEX = /[0Oo1lI]/g

/** 基于 Web Crypto API 生成安全随机密码（确保每种已选字符集至少包含 1 个字符） */
export function generateSecurePassword(opts: PasswordOptions): string {
  const len = Math.max(4, Math.min(128, Math.floor(opts.length || 16)))
  const pools: string[] = []
  const keys: (keyof typeof CHAR_SETS)[] = ['uppercase', 'lowercase', 'numbers', 'symbols']

  for (const k of keys) {
    if (opts[k]) {
      const chars = opts.excludeAmbiguous
        ? CHAR_SETS[k].replace(AMBIGUOUS_REGEX, '')
        : CHAR_SETS[k]
      if (chars.length > 0) pools.push(chars)
    }
  }
  if (pools.length === 0) return ''

  const allChars = pools.join('')
  const pickRandomChar = (pool: string): string => {
    const maxValid = Math.floor(0x100000000 / pool.length) * pool.length
    const buf = new Uint32Array(1)
    let val = 0
    do {
      crypto.getRandomValues(buf)
      val = buf[0]
    } while (val >= maxValid)
    return pool[val % pool.length]
  }

  // 每种已启用字符集先保底抽取 1 个字符（若长度允许）
  const result: string[] = []
  for (let i = 0; i < pools.length && result.length < len; i++) {
    result.push(pickRandomChar(pools[i]))
  }
  while (result.length < len) {
    result.push(pickRandomChar(allChars))
  }

  // Fisher-Yates 洗牌打乱顺序
  for (let i = result.length - 1; i > 0; i--) {
    const buf = new Uint32Array(1)
    crypto.getRandomValues(buf)
    const j = buf[0] % (i + 1)
    ;[result[i], result[j]] = [result[j], result[i]]
  }

  return result.join('')
}

/** 财务标准：数字金额转人民币中文大写（支持负号、千分位逗号输入，精确到分） */
export function numberToRmbUppercase(rawInput: string): { ok: true; text: string } | { ok: false; errorKey: string } {
  const cleaned = rawInput.trim().replace(/[,，\s￥¥]/g, '')
  if (!cleaned) return { ok: false, errorKey: 'empty' }
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(cleaned)) {
    return { ok: false, errorKey: 'invalidNumber' }
  }

  const isNegative = cleaned.startsWith('-')
  const unsigned = cleaned.replace(/^[+-]/, '')
  const [intPartRaw = '0', decPartRaw = ''] = unsigned.split('.')

  // 整数部分去除前导零，上限支持到千亿级别（12位）
  const intPart = intPartRaw.replace(/^0+/, '') || '0'
  if (intPart.length > 12) {
    return { ok: false, errorKey: 'outOfRange' }
  }

  // 财务角分通常保留两位（第三位四舍五入）
  const rounded = Math.round(Number(`${intPart}.${(decPartRaw + '00').slice(0, 4)}`) * 100)
  if (rounded === 0) return { ok: true, text: '零元整' }

  const totalCents = rounded
  const yuan = Math.floor(totalCents / 100)
  const jiao = Math.floor((totalCents % 100) / 10)
  const fen = totalCents % 10

  const cnNums = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖']
  const cnIntRadice = ['', '拾', '佰', '仟']
  const cnIntUnits = ['', '万', '亿']

  let chineseStr = isNegative ? '负' : ''

  if (yuan > 0) {
    const yuanStr = String(yuan)
    const len = yuanStr.length
    let zeroCount = 0
    for (let i = 0; i < len; i++) {
      const n = Number(yuanStr[i])
      const p = len - i - 1
      const q = Math.floor(p / 4)
      const m = p % 4
      if (n === 0) {
        zeroCount++
      } else {
        if (zeroCount > 0) chineseStr += cnNums[0]
        zeroCount = 0
        chineseStr += cnNums[n] + cnIntRadice[m]
      }
      if (m === 0 && zeroCount < 4) {
        chineseStr += cnIntUnits[q]
      }
    }
    chineseStr += '元'
  }

  if (jiao === 0 && fen === 0) {
    chineseStr += '整'
  } else {
    if (jiao > 0) {
      chineseStr += `${cnNums[jiao]}角`
    } else if (yuan > 0 && fen > 0) {
      chineseStr += '零'
    }
    if (fen > 0) {
      chineseStr += `${cnNums[fen]}分`
    } else {
      chineseStr += '整'
    }
  }

  return { ok: true, text: chineseStr }
}

export interface SelectionCalcResult {
  mode: 'expression' | 'sum'
  value: number
  formatted: string
  count: number
  avg?: number
  min?: number
  max?: number
}

/** 清理浮点尾随误差（如 0.30000000000000004 -> 0.3） */
function formatCleanNumber(num: number): string {
  if (!Number.isFinite(num)) return ''
  const rounded = Math.round(num * 1e10) / 1e10
  return Object.is(rounded, -0) ? '0' : String(rounded)
}

/** 安全递归下降算术解析器（支持 + - * / % ** ()、0x十六进制、0b二进制、千分位逗号） */
function safeEvaluateMathExpression(raw: string): number | null {
  // 去掉首尾等号、空格与中文运算符归一化
  const expr = raw
    .trim()
    .replace(/=$/, '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/(\d),(?=\d{3}\b)/g, '$1')

  if (!expr || !/[+\-*/%]/.test(expr)) return null

  type Token = { type: 'num'; val: number } | { type: 'op'; val: string }
  const tokens: Token[] = []
  let i = 0

  while (i < expr.length) {
    const ch = expr[i]
    if (/\s/.test(ch)) {
      i++
      continue
    }
    if (expr.slice(i, i + 2) === '**') {
      tokens.push({ type: 'op', val: '**' })
      i += 2
      continue
    }
    if ('+-*/%()'.includes(ch)) {
      tokens.push({ type: 'op', val: ch })
      i++
      continue
    }
    if (/\d/.test(ch) || (ch === '.' && /\d/.test(expr[i + 1] || ''))) {
      const hexMatch = expr.slice(i).match(/^0x[0-9a-fA-F]+/i)
      if (hexMatch) {
        tokens.push({ type: 'num', val: parseInt(hexMatch[0], 16) })
        i += hexMatch[0].length
        continue
      }
      const binMatch = expr.slice(i).match(/^0b[01]+/i)
      if (binMatch) {
        tokens.push({ type: 'num', val: parseInt(binMatch[0].slice(2), 2) })
        i += binMatch[0].length
        continue
      }
      const numMatch = expr.slice(i).match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i)
      if (!numMatch) return null
      const parsed = Number(numMatch[0])
      if (!Number.isFinite(parsed)) return null
      tokens.push({ type: 'num', val: parsed })
      i += numMatch[0].length
      continue
    }
    return null
  }

  if (tokens.length < 3) return null
  let pos = 0

  const parseExpr = (): number | null => {
    let left = parseTerm()
    if (left === null) return null
    while (pos < tokens.length && tokens[pos].type === 'op' && (tokens[pos].val === '+' || tokens[pos].val === '-')) {
      const op = tokens[pos++].val
      const right = parseTerm()
      if (right === null) return null
      left = op === '+' ? left + right : left - right
    }
    return left
  }

  const parseTerm = (): number | null => {
    let left = parsePower()
    if (left === null) return null
    while (pos < tokens.length && tokens[pos].type === 'op' && ['*', '/', '%'].includes(String(tokens[pos].val))) {
      const op = String(tokens[pos++].val)
      const right = parsePower()
      if (right === null) return null
      if ((op === '/' || op === '%') && right === 0) return null
      left = op === '*' ? left * right : op === '/' ? left / right : left % right
    }
    return left
  }

  const parsePower = (): number | null => {
    const base = parseUnary()
    if (base === null) return null
    if (pos < tokens.length && tokens[pos].type === 'op' && tokens[pos].val === '**') {
      pos++
      const exp = parsePower()
      if (exp === null) return null
      return Math.pow(base, exp)
    }
    return base
  }

  const parseUnary = (): number | null => {
    if (pos < tokens.length && tokens[pos].type === 'op' && (tokens[pos].val === '+' || tokens[pos].val === '-')) {
      const op = tokens[pos++].val
      const val = parseUnary()
      if (val === null) return null
      return op === '-' ? -val : val
    }
    return parsePrimary()
  }

  const parsePrimary = (): number | null => {
    const tok = tokens[pos]
    if (!tok) return null
    if (tok.type === 'num') {
      pos++
      return tok.val
    }
    if (tok.type === 'op' && tok.val === '(') {
      pos++
      const inner = parseExpr()
      if (inner === null || pos >= tokens.length || tokens[pos].type !== 'op' || tokens[pos].val !== ')') {
        return null
      }
      pos++
      return inner
    }
    return null
  }

  const res = parseExpr()
  if (res === null || pos !== tokens.length || !Number.isFinite(res)) return null
  return res
}

/** 自动分析选区：单行算术表达式求值 或 多行/列数字求和统计 */
export function evaluateSelectionMath(selectedText: string): SelectionCalcResult | null {
  const trimmed = selectedText.trim()
  if (!trimmed || trimmed.length > 200_000) return null

  const lines = trimmed.split(/\r\n|\r|\n/).map((l) => l.trim()).filter(Boolean)
  if (lines.length === 0) return null

  // 1. 单行场景：优先尝试算术表达式求值（如 128.5 * 3 + 45 或 0x1000 * 4）
  if (lines.length === 1) {
    const exprVal = safeEvaluateMathExpression(lines[0])
    if (exprVal !== null) {
      return {
        mode: 'expression',
        value: exprVal,
        formatted: formatCleanNumber(exprVal),
        count: 1
      }
    }
  }

  // 2. 多行 / 列选区场景：提取每行数值进行求和、均值、极值统计（至少 2 个数字才触发求和）
  const numbers: number[] = []
  for (const line of lines) {
    // 清理货币符号与千分位逗号后提取数字（支持负数与小数）
    const normalized = line.replace(/[¥￥$,，]/g, '')
    const matches = normalized.match(/[+-]?(?:\d+(?:\.\d+)?|\.\d+)/g)
    if (!matches || matches.length !== 1) return null
    const val = Number(matches[0])
    if (!Number.isFinite(val)) return null
    numbers.push(val)
  }

  if (numbers.length < 2) return null

  let sum = 0
  let min = numbers[0]
  let max = numbers[0]
  for (const n of numbers) {
    sum += n
    if (n < min) min = n
    if (n > max) max = n
  }
  const avg = sum / numbers.length

  return {
    mode: 'sum',
    value: sum,
    formatted: formatCleanNumber(sum),
    count: numbers.length,
    avg,
    min,
    max
  }
}

