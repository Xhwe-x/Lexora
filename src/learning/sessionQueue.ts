import type { Word } from '../features/words/types'
import type { ContextExercisePayload, ExerciseType, SessionItem, SessionReviewReason } from './types'
import type { ReviewEvent } from './reviewHistory'

const MAX_RETRIES = 2
const RETRY_GAP = 2

function itemId(wordId: string, exerciseType: ExerciseType, source: SessionItem['source'], attempt: number, order: number) {
  return `${source}:${wordId}:${exerciseType}:${attempt}:${order}`
}

export function createDailySessionItems(dueWords: Word[], newWords: Word[]): SessionItem[] {
  const items: SessionItem[] = []
  let order = 0

  for (const word of dueWords) {
    items.push({ id: itemId(word.id, 'typing', 'scheduled-review', 0, order++), wordId: word.id, exerciseType: 'typing', source: 'scheduled-review', reviewReason: 'scheduled', skill: 'recall', attempt: 0, earliestStep: 0, core: true })
  }

  for (let start = 0; start < newWords.length; start += 3) {
    const batch = newWords.slice(start, start + 3)
    for (const word of batch) {
      items.push({ id: itemId(word.id, 'intro', 'new', 0, order++), wordId: word.id, exerciseType: 'intro', source: 'new', attempt: 0, earliestStep: 0, core: true })
    }
    for (const word of batch) {
      items.push({ id: itemId(word.id, 'choice', 'new', 0, order++), wordId: word.id, exerciseType: 'choice', source: 'new', skill: 'meaning', attempt: 0, earliestStep: 0, core: true })
    }
    for (const word of batch) {
      items.push({ id: itemId(word.id, 'typing', 'new', 0, order++), wordId: word.id, exerciseType: 'typing', source: 'new', skill: 'recall', attempt: 0, earliestStep: 0, core: true })
    }
  }

  return items
}

export type ReviewContextByWordId = Record<string, ContextExercisePayload | undefined>
export type ReviewSessionOptions = { reason?: SessionReviewReason; history?: ReviewEvent[]; contextByWordId?: ReviewContextByWordId }

function latestFailure(wordId: string, history: ReviewEvent[]) {
  return [...history].reverse().find(event => event.wordId === wordId && event.result === 'fail')
}

export function createReviewSessionItems(words: Word[], options: ReviewSessionOptions = {}): SessionItem[] {
  const reviewReason = options.reason ?? 'manual'
  const source = reviewReason === 'scheduled' ? 'scheduled-review' : 'practice'
  const history = options.history ?? []
  return words.map((word, index) => {
    const candidateContext = reviewReason === 'reader' ? options.contextByWordId?.[word.id] : undefined
    // A Reader handoff is only reliable when it is explicitly tied to this word.
    const context = candidateContext && candidateContext.answer.trim().toLocaleLowerCase() === word.en.trim().toLocaleLowerCase() ? candidateContext : undefined
    const latest = reviewReason === 'mistake' ? latestFailure(word.id, history) : undefined
    const exerciseType: ExerciseType = context?.type ?? (latest?.exerciseType === 'choice' ? 'choice' : 'typing')
    const skill = exerciseType === 'choice' ? 'meaning' : exerciseType === 'context-choice' || exerciseType === 'cloze' ? 'context' : 'recall'
    return {
    id: itemId(word.id, exerciseType, source, 0, index),
    wordId: word.id,
    exerciseType,
    source,
    reviewReason,
    skill,
    ...(context ? { context } : {}),
    attempt: 0,
    earliestStep: 0,
    core: true
  }})
}

export function enqueueRetry(queue: SessionItem[], failed: SessionItem, currentStep: number): SessionItem[] {
  const retriesAlreadyUsed = Math.max(failed.retryCount ?? 0, failed.source === 'retry' ? failed.attempt : 0, ...queue.filter(item => item.wordId === failed.wordId).map(item => item.retryCount ?? (item.source === 'retry' ? item.attempt : 0)), 0)
  const nextAttempt = retriesAlreadyUsed + 1
  if (nextAttempt > MAX_RETRIES) return queue
  const exerciseType: ExerciseType = failed.context
    ? failed.context.type ?? 'context-choice'
    : nextAttempt >= 2 ? 'choice' : failed.exerciseType === 'intro' ? 'choice' : failed.exerciseType
  // Retry escalation can replace typing with choice; derive the skill from that final exercise.
  const skill = exerciseType === 'choice' ? 'meaning' : exerciseType === 'context-choice' || exerciseType === 'cloze' ? 'context' : 'recall'
  // Keep core attempts at zero. retryCount is separate metadata so strict snapshots remain valid.
  const updatedQueue = queue.map(item => item.wordId === failed.wordId && item.source !== 'retry' ? { ...item, retryCount: Math.max(item.retryCount ?? 0, nextAttempt) } : item)
  const retry: SessionItem = {
    id: itemId(failed.wordId, exerciseType, 'retry', nextAttempt, currentStep),
    wordId: failed.wordId,
    exerciseType,
    source: 'retry',
    reviewReason: failed.reviewReason,
    skill,
    ...(failed.context ? { context: failed.context } : {}),
    attempt: nextAttempt,
    retryCount: nextAttempt,
    earliestStep: currentStep + RETRY_GAP,
    core: false
  }
  return [...updatedQueue, retry]
}

export function selectNextItem(queue: SessionItem[], currentStep: number, lastWordId?: string): SessionItem | undefined {
  const eligible = queue.filter(item => item.earliestStep <= currentStep)
  const differentWord = eligible.find(item => item.wordId !== lastWordId)
  if (differentWord) return differentWord
  if (eligible.length > 0) return eligible[0]
  return undefined
}

export function coreProgress(items: SessionItem[], completedIds: Set<string>) {
  const coreItems = items.filter(item => item.core)
  return {
    completed: coreItems.filter(item => completedIds.has(item.id)).length,
    total: coreItems.length
  }
}
