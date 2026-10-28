import { parseChunks } from '../features/typing/chunks'
import type { AnalyzeDraft } from './AiPort'

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function validateAnalyzeDrafts(value: unknown): { drafts: AnalyzeDraft[]; discarded: number } {
  if (!Array.isArray(value)) return { drafts: [], discarded: 1 }
  const drafts: AnalyzeDraft[] = []
  let discarded = Math.max(0, value.length - 500)
  for (const item of value.slice(0, 500)) {
    if (!record(item) || !Object.keys(item).every(key => ['text', 'cue', 'chunks'].includes(key))
      || typeof item.text !== 'string' || !item.text.trim() || item.text.length > 200
      || (item.cue !== undefined && (typeof item.cue !== 'string' || item.cue.length > 300))) {
      discarded += 1
      continue
    }
    const chunks = parseChunks(item.chunks)
    if (!chunks) { discarded += 1; continue }
    drafts.push({ text: item.text, ...(item.cue !== undefined ? { cue: item.cue } : {}), chunks })
  }
  return { drafts, discarded }
}
