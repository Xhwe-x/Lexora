export type ExerciseType = 'intro' | 'choice' | 'typing' | 'context-choice' | 'cloze'
export type SkillDimension = 'meaning' | 'context' | 'recall' | 'spelling'
// `due` remains readable for persisted sessions and history created before V4.
export type SessionSource = 'new' | 'scheduled-review' | 'practice' | 'retry' | 'due'
export type SessionReviewReason = 'scheduled' | 'mistake' | 'reader' | 'manual'
export type AssistKind = 'length' | 'first-letter' | 'live-color' | 'answer' | 'part-of-speech' | 'context' | 'sentence-role'

/** A deterministic sentence payload. Reader may supply this only after locating the saved token. */
export type ContextExercisePayload = {
  sentence: string
  answer: string
  type?: Extract<ExerciseType, 'context-choice' | 'cloze'>
}

export type SessionItem = {
  id: string
  wordId: string
  exerciseType: ExerciseType
  source: SessionSource
  reviewReason?: SessionReviewReason
  /** The task being measured. Free input measures spelling; guided typing measures recall. */
  skill?: SkillDimension
  /** Optional reliable context for contextual review tasks. */
  context?: ContextExercisePayload
  /** Per-word retry state copied onto remaining queue items; attempts stay immutable. */
  retryCount?: number
  attempt: number
  earliestStep: number
  core: boolean
}
