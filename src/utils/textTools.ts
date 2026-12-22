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