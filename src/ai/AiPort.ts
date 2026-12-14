import type { Chunk, Item } from '../features/typing/types'

export type AnalyzeDraft = { sourceId?: string; text: string; cue?: string; chunks: Chunk[] }

export type AiPort = {
  description?: string
  analyze(items: readonly Item[], signal: AbortSignal): Promise<AnalyzeDraft[]>
}
