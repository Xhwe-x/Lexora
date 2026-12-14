import type { Chunk } from './types'

export const CHUNK_MAX_TEXT = 300

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function text(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length <= max && value.length > 0 && value === value.trim()
}

/** Parses untrusted chunk metadata into independent canonical records. */
export function parseChunks(value: unknown): Chunk[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 50) return null
  const chunks: Chunk[] = []
  for (const item of value) {
    if (!record(item) || !Object.keys(item).every(key => ['text', 'kind', 'meaning', 'pos', 'phonetic'].includes(key))) return null
    if (!text(item.text, CHUNK_MAX_TEXT) || (item.kind !== 'word' && item.kind !== 'phrase')) return null
    for (const key of ['meaning', 'pos', 'phonetic'] as const) {
      if (item[key] !== undefined && (typeof item[key] !== 'string' || item[key].length > 100)) return null
    }
    chunks.push({
      text: item.text,
      kind: item.kind,
      ...(typeof item.pos === 'string' ? { pos: item.pos } : {}),
      ...(typeof item.phonetic === 'string' ? { phonetic: item.phonetic } : {}),
      ...(typeof item.meaning === 'string' ? { meaning: item.meaning } : {}),
    })
  }
  return chunks
}
