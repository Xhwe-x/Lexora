import { CHUNK_MAX_TEXT, parseChunks } from '../features/typing/chunks'
import type { AnalyzeDraft } from './AiPort'

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function validateAnalyzeDrafts(value: unknown): { drafts: AnalyzeDraft[]; discarded: number } {
  if (!Array.isArray(value)) return { drafts: [], discarded: 1 }
  const drafts: AnalyzeDraft[] = []
  let discarded = Math.max(0, value.length - 500)
  for (const item of value.slice(0, 500)) {
    if (!record(item) || !Object.keys(item).every(key => ['sourceId', 'text', 'cue', 'chunks'].includes(key))
      || (item.sourceId !== undefined && (typeof item.sourceId !== 'string' || !item.sourceId || item.sourceId.length > 200 || /[\s\p{Cc}]/u.test(item.sourceId)))
      || typeof item.text !== 'string' || !item.text.trim() || item.text.length > CHUNK_MAX_TEXT
      || (item.cue !== undefined && (typeof item.cue !== 'string' || item.cue.length > CHUNK_MAX_TEXT))) {
      discarded += 1
      continue
    }
    const chunks = parseChunks(item.chunks)
    if (!chunks) { discarded += 1; continue }
    drafts.push({ ...(item.sourceId !== undefined ? { sourceId: item.sourceId } : {}), text: item.text, ...(item.cue !== undefined ? { cue: item.cue } : {}), chunks })
  }
  return { drafts, discarded }
}
