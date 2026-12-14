import type { ReviewEvent } from '../../learning/reviewHistory'
import type { Word, WordProgress, WordTrack } from './types'

export type VocabularyStatus = 'all' | WordProgress['status']
export type VocabularyLevel = 'all' | Word['level']
export type VocabularyTrack = 'all' | WordTrack
export type VocabularySort = 'recent' | 'due' | 'alpha'

export type VocabularyFilters = {
  query?: string
  status?: VocabularyStatus
  level?: VocabularyLevel
  track?: VocabularyTrack
  sort?: VocabularySort
}

export type VocabularyFilterInput = {
  words: Word[]
  progress: Record<string, WordProgress>
  history?: ReviewEvent[]
  now?: Date
  filters?: VocabularyFilters
}

export const defaultVocabularyFilters: Required<VocabularyFilters> = {
  query: '',
  status: 'all',
  level: 'all',
  track: 'all',
  sort: 'recent'
}

export function clearVocabularyFilters(): Required<VocabularyFilters> {
  return { ...defaultVocabularyFilters }
}

function normalized(value: string) { return value.trim().toLocaleLowerCase() }

function lastActivityAt(wordId: string, progress: Record<string, WordProgress>, history: ReviewEvent[]) {
  const historyTime = history.reduce((latest, event) => event.wordId === wordId && event.at > latest ? event.at : latest, '')
  return historyTime || progress[wordId]?.lastReviewedAt || ''
}

function dueAt(progress?: WordProgress, now = new Date()) {
  if (!progress || progress.status === 'new') return false
  return !progress.nextReviewAt || new Date(progress.nextReviewAt).getTime() <= now.getTime()
}

export function filterVocabulary({ words, progress, history = [], now = new Date(), filters = {} }: VocabularyFilterInput) {
  const query = normalized(filters.query ?? '')
  const status = filters.status ?? 'all'
  const level = filters.level ?? 'all'
  const track = filters.track ?? 'all'
  const sort = filters.sort ?? 'recent'

  return words.filter(word => {
    const wordProgress = progress[word.id]
    const matchesQuery = !query || normalized(word.en).includes(query) || normalized(word.zh).includes(query)
    const matchesStatus = status === 'all' || (wordProgress?.status ?? 'new') === status
    const matchesLevel = level === 'all' || word.level === level
    const matchesTrack = track === 'all' || word.track === track
    return matchesQuery && matchesStatus && matchesLevel && matchesTrack
  }).sort((left, right) => {
    if (sort === 'alpha') return left.en.localeCompare(right.en, 'en', { sensitivity: 'base' })
    if (sort === 'due') {
      const dueDifference = Number(dueAt(progress[right.id], now)) - Number(dueAt(progress[left.id], now))
      if (dueDifference) return dueDifference
      const known = (id: string) => progress[id] !== undefined && progress[id].status !== 'new'
      const knownDifference = Number(known(right.id)) - Number(known(left.id))
      if (knownDifference) return knownDifference
      const leftDue = progress[left.id]?.nextReviewAt ?? '\uffff'
      const rightDue = progress[right.id]?.nextReviewAt ?? '\uffff'
      return leftDue.localeCompare(rightDue) || left.en.localeCompare(right.en, 'en')
    }
    return lastActivityAt(right.id, progress, history).localeCompare(lastActivityAt(left.id, progress, history)) || left.en.localeCompare(right.en, 'en')
  })
}
