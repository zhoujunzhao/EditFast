import { open as fsOpen, readFile, stat } from '@tauri-apps/plugin-fs'
import { invoke } from '@tauri-apps/api/core'
import {
  detectAndDecodeBytes,
  getTextDecoderLabel,
  hasUtf16LeBom,
  hasUtf8Bom,
  isPureAscii,
  normalizeEncodingLabel,
  stripBomBytes
} from './encodingHelper'
import {
  STREAM_READ_THRESHOLD,
  STREAM_READ_CHUNK_SIZE,
  MAX_FULL_EDIT_SIZE,
  PREVIEW_CHUNK_SIZE
} from './fileLimits'

export { MAX_FULL_EDIT_SIZE, PREVIEW_CHUNK_SIZE }

export interface FileChunkResult {
  content: string
  offset: number
  next_offset: number
  total_size: number
  encoding: string
  eof: boolean
}

export interface LargeSearchHit {
  offset: number
  preview: string
  percent: number
}

export interface LargeSearchResult {
  hits: LargeSearchHit[]
  truncated: boolean
}

export async function searchLargeFile(
  filePath: string,
  query: string,
  encoding: string,
  caseSensitive: boolean,
  maxResults = 500
): Promise<LargeSearchResult> {
  return await invoke<LargeSearchResult>('search_large_file', {
    path: filePath,
    query,
    encoding: normalizeEncodingLabel(encoding),
    caseSensitive,
    maxResults
  })
}

export async function readFileChunk(
  filePath: string,
  offset: number,
  maxBytes = PREVIEW_CHUNK_SIZE,
  forcedEncoding?: string
): Promise<FileChunkResult> {
  return await invoke<FileChunkResult>('read_file_chunk', {
    path: filePath,
    offset,
    maxBytes,
    encoding: forcedEncoding ? normalizeEncodingLabel(forcedEncoding) : null
  })
}

export async function readFileWithEncoding(
  filePath: string,
  onProgress?: (percent: number) => void,
  forcedEncoding?: string
): Promise<{ content: string; encoding: string }> {
  const fileStat = await stat(filePath)
  const totalSize = fileStat.size

  if (totalSize > MAX_FULL_EDIT_SIZE) {
    throw new Error('FILE_TOO_LARGE_FOR_FULL_EDIT')
  }

  if (totalSize <= STREAM_READ_THRESHOLD) {
    const bytes = await readFile(filePath)
    return detectAndDecodeBytes(bytes, forcedEncoding)
  }

  const fileHandle = await fsOpen(filePath, { read: true })
  const chunks: string[] = []
  let bytesReadTotal = 0
  let detectedEncoding = forcedEncoding ? normalizeEncodingLabel(forcedEncoding) : 'UTF-8'
  let decoder: TextDecoder | null = forcedEncoding
    ? new TextDecoder(getTextDecoderLabel(detectedEncoding))
    : null
  let isFirstChunk = true

  try {
    const buffer = new Uint8Array(STREAM_READ_CHUNK_SIZE)
    while (true) {
      const n = await fileHandle.read(buffer)
      if (n === null || n === 0) break

      let chunkBytes: Uint8Array<ArrayBufferLike> = buffer.subarray(0, n)

      if (isFirstChunk) {
        isFirstChunk = false
        if (forcedEncoding) {
          chunkBytes = stripBomBytes(chunkBytes, detectedEncoding)
        } else {
          if (hasUtf16LeBom(chunkBytes)) {
            detectedEncoding = 'UTF-16LE'
            chunkBytes = chunkBytes.subarray(2)
          } else if (hasUtf8Bom(chunkBytes)) {
            detectedEncoding = 'UTF-8'
            chunkBytes = chunkBytes.subarray(3)
          } else {
            try {
              new TextDecoder('utf-8', { fatal: true }).decode(chunkBytes)
              detectedEncoding = isPureAscii(chunkBytes) ? 'ASCII' : 'UTF-8'
            } catch {
              detectedEncoding = 'GBK'
            }
          }
          decoder = new TextDecoder(getTextDecoderLabel(detectedEncoding))
        }
      }

      bytesReadTotal += n
      chunks.push(decoder!.decode(chunkBytes, { stream: true }))

      if (onProgress && totalSize > 0) {
        onProgress(Math.min(99, Math.round((bytesReadTotal / totalSize) * 100)))
      }
      await new Promise(resolve => setTimeout(resolve, 0))
    }

    if (decoder) {
      chunks.push(decoder.decode())
    }
    if (onProgress) onProgress(100)
    return { content: chunks.join(''), encoding: detectedEncoding }
  } finally {
    await fileHandle.close()
  }
}

export async function readFileSmart(
  filePath: string,
  onProgress?: (percent: number) => void,
  forcedEncoding?: string
): Promise<string> {
  const res = await readFileWithEncoding(filePath, onProgress, forcedEncoding)
  return res.content
}

export async function writeFileWithEncoding(
  filePath: string,
  content: string,
  encoding: string
): Promise<void> {
  await invoke('write_file_with_encoding', {
    path: filePath,
    content,
    encoding: normalizeEncodingLabel(encoding)
  })
}
