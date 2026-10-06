import type { ExerciseType, SessionReviewReason, SessionSource, SkillDimension } from './types'

export type ReviewEvent = {
  id: string
  wordId: string
  at: string
  source: SessionSource
  reviewReason?: SessionReviewReason
  exerciseType: ExerciseType
  skill?: SkillDimension
  result: 'fail' | 'pass'
  attempt: number
}

export function appendReviewEvent(history: ReviewEvent[], event: ReviewEvent, limit = 500): ReviewEvent[] {
  const next = [...history, event]
  return next.length > limit ? next.slice(next.length - limit) : next
}
