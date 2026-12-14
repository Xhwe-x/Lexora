import type { ExerciseType, SessionReviewReason, SessionSource, SkillDimension } from './types'
import type { AssistKind } from './practiceEvidence'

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
  assists?: AssistKind[]
  independent?: boolean
  revealed?: boolean
}

/** Manual typing contributes skill evidence, not SRS review volume. */
export function isEffectiveReview(event: ReviewEvent) {
  return event.reviewReason !== 'manual' && event.source !== 'new'
}

export function appendReviewEvent(history: ReviewEvent[], event: ReviewEvent, limit = 500): ReviewEvent[] {
  const next = [...history, event]
  return next.length > limit ? next.slice(next.length - limit) : next
}
