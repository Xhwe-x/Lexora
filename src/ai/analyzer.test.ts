import { describe, expect, test, vi } from 'vitest'
import type { AiPort, AnalyzeDraft } from './AiPort'
import LocalAnalyzer from './LocalAnalyzer'
import { getAi } from './index'
import { validateAnalyzeDrafts } from './validation'
import type { Item } from '../features/typing/types'

const items: readonly Item[] = [
  { id: 'item-1', cue: '打招呼', target: '  hello   world  ' },
  { id: 'item-2', cue: '告别', target: 'goodbye' },
]

const draft = (overrides: Partial<AnalyzeDraft> = {}): AnalyzeDraft => ({
  text: 'hello world',
  cue: '打招呼',
  chunks: [
    { text: 'hello', kind: 'word' },
    { text: 'world', kind: 'word' },
  ],
  ...overrides,
})

describe('AI analyzer contracts', () => {
  test('exposes a typed port that accepts readonly items and an AbortSignal', async () => {
    const port: AiPort = {
      analyze: async (received, signal) => {
        expect(received).toBe(items)
        expect(signal).toBeInstanceOf(AbortSignal)
        return [draft()]
      },
    }

    await expect(port.analyze(items, new AbortController().signal)).resolves.toEqual([draft()])
  })

  test('analyzes locally from target words, preserving cue without inventing metadata', async () => {
    const analyzer = new LocalAnalyzer()
    const result = await analyzer.analyze(items, new AbortController().signal)

    expect(result).toEqual([
      {
        sourceId: 'item-1',
        text: 'hello world',
        cue: '打招呼',
        chunks: [{ text: 'hello', kind: 'word' }, { text: 'world', kind: 'word' }],
      },
      { sourceId: 'item-2', text: 'goodbye', cue: '告别', chunks: [{ text: 'goodbye', kind: 'word' }] },
    ])
  })

  test('does not make a network request and rejects an already-aborted signal', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const analyzer = new LocalAnalyzer()
    const controller = new AbortController()
    controller.abort()

    try {
      await expect(analyzer.analyze(items, controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
      expect(fetchSpy).not.toHaveBeenCalled()
      await expect(analyzer.analyze([items[1]], new AbortController().signal)).resolves.toHaveLength(1)
      expect(fetchSpy).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  test('getAi returns the registered local analyzer', async () => {
    const analyzer = getAi()

    await expect(analyzer.analyze([items[1]], new AbortController().signal)).resolves.toEqual([
      { sourceId: 'item-2', text: 'goodbye', cue: '告别', chunks: [{ text: 'goodbye', kind: 'word' }] },
    ])
  })
})

describe('analyze draft validation contracts', () => {
  test('keeps valid drafts and counts malformed rows without failing the whole batch', () => {
    const result = validateAnalyzeDrafts([
      draft(),
      {},
      { ...draft(), text: '   ' },
      { ...draft(), text: 'x'.repeat(301) },
      { ...draft(), cue: 'x'.repeat(301) },
      { ...draft(), chunks: [{ text: '', kind: 'word' }] },
    ])

    expect(result).toEqual({ drafts: [draft()], discarded: 5 })
  })

  test('retains source identity and handles the same 300-character limit as quick-add', async () => {
    const [entry] = await getAi().analyze([{ id: 'original', cue: '示例', target: 'x'.repeat(300) }], new AbortController().signal)
    expect(validateAnalyzeDrafts([entry, { ...entry, sourceId: ' ' }, { ...entry, sourceId: 10 }]))
      .toEqual({ drafts: [entry], discarded: 2 })
    expect(entry.sourceId).toBe('original')
  })

  test('requires a chunks array and rejects invalid chunk metadata', () => {
    const result = validateAnalyzeDrafts([
      { text: 'hello' },
      { text: 'hello', chunks: [{ text: 'hello', kind: 'noun' }] },
      draft(),
    ])

    expect(result.drafts).toEqual([draft()])
    expect(result.discarded).toBe(2)
  })

  test('accepts at most 500 drafts and counts overflow rows as discarded', () => {
    const result = validateAnalyzeDrafts(Array.from({ length: 501 }, (_, index) => draft({ text: `word-${index}` })))

    expect(result.drafts).toHaveLength(500)
    expect(result.discarded).toBe(1)
  })

  test('rejects non-array input as one discarded batch value', () => {
    expect(validateAnalyzeDrafts({ drafts: [draft()] })).toEqual({ drafts: [], discarded: 1 })
  })
})
