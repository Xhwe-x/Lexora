import type { AiPort, AnalyzeDraft } from './AiPort'
import type { Item } from '../features/typing/types'

function abortError() {
  return new DOMException('The operation was aborted.', 'AbortError')
}

export default class LocalAnalyzer implements AiPort {
  description = '仅离线切词，不生成释义、词性或音标'

  async analyze(items: readonly Item[], signal: AbortSignal): Promise<AnalyzeDraft[]> {
    if (signal.aborted) throw abortError()
    await Promise.resolve()
    if (signal.aborted) throw abortError()
    return items.map(item => {
      const words = item.target.trim().split(/\s+/u).filter(Boolean)
      return {
        sourceId: item.id,
        text: words.join(' '),
        ...(item.cue ? { cue: item.cue } : {}),
        chunks: words.map(text => ({ text, kind: 'word' as const })),
      }
    })
  }
}
