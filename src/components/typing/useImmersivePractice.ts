import { useCallback, useMemo, useState } from 'react'
import type { ImmersiveMode } from '../../features/typing/immersivePreferences'
import type { ImmersiveAttemptMeta } from './SentenceTyper'
import type { Chunk } from '../../features/typing/types'

export type PracticeEntry = { id: string; text: string; zh: string; type: 'word' | 'phrase' | 'sentence'; sourceWordId?: string; chunks?: readonly Chunk[] }
export type ImmersiveMark = PracticeEntry & { kind: 'mastered' | 'new'; updatedAt: number }
export type ImmersiveMetric = PracticeEntry & Pick<ImmersiveAttemptMeta, 'elapsedMs' | 'errors' | 'typedCount' | 'revealed'> & { mode: ImmersiveMode; updatedAt: number }
const KEY = 'lexora.practice.immersive.meta.v1'
const LIMIT = 80
const blank = () => ({ marks: [] as ImmersiveMark[], metrics: [] as ImmersiveMetric[] })
const recordObject = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const text = (value: unknown, limit = 2000): value is string => typeof value === 'string' && value.length <= limit
const number = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0
function entry(value: unknown): value is PracticeEntry & Record<string, unknown> {
  return recordObject(value) && text(value.id, 200) && value.id.length > 0 && text(value.text) && value.text.length > 0 && text(value.zh) && (value.type === 'word' || value.type === 'phrase' || value.type === 'sentence') && (value.sourceWordId === undefined || text(value.sourceWordId, 200))
}
function isMark(value: unknown): value is ImmersiveMark { return entry(value) && recordObject(value) && (value.kind === 'mastered' || value.kind === 'new') && number(value.updatedAt) }
function isMetric(value: unknown): value is ImmersiveMetric { return entry(value) && recordObject(value) && number(value.elapsedMs) && number(value.errors) && number(value.typedCount) && typeof value.revealed === 'boolean' && (value.mode === 'easy' || value.mode === 'normal' || value.mode === 'hard') && number(value.updatedAt) }
function read() {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? '{}')
    if (!recordObject(raw)) return blank()
    return { marks: Array.isArray(raw.marks) ? raw.marks.filter(isMark).slice(0, LIMIT) : [], metrics: Array.isArray(raw.metrics) ? raw.metrics.filter(isMetric).slice(0, LIMIT) : [] }
  } catch { return blank() }
}
export function useImmersivePractice() {
  const [data, setData] = useState(read)
  // Optional UI history writes only after an actual action; mounting never wipes corrupt stored text.
  const update = useCallback((transform: (value: ReturnType<typeof blank>) => ReturnType<typeof blank>) => {
    setData(value => {
      const next = transform(value)
      try { window.localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* Practice marks remain available in this window. */ }
      return next
    })
  }, [])
  const mark = useCallback((mark: Omit<ImmersiveMark, 'updatedAt'>) => {
    const item = { ...mark, updatedAt: Date.now() }
    if (isMark(item)) update(value => ({ ...value, marks: [item, ...value.marks.filter(previous => previous.id !== item.id)].slice(0, LIMIT) }))
  }, [update])
  const unmark = useCallback((id: string) => {
    update(value => ({ ...value, marks: value.marks.filter(mark => mark.id !== id) }))
  }, [update])
  const record = useCallback((metric: Omit<ImmersiveMetric, 'updatedAt'>) => {
    const item = { ...metric, updatedAt: Date.now() }
    if (isMetric(item)) update(value => ({ ...value, metrics: [item, ...value.metrics.filter(previous => previous.id !== item.id)].slice(0, LIMIT) }))
  }, [update])
  return useMemo(() => ({ ...data, mark, unmark, record }), [data, mark, unmark, record])
}
