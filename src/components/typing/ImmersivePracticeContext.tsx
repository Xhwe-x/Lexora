import { createContext, useContext, type MutableRefObject } from 'react'
import type { ImmersivePreferences } from '../../features/typing/immersivePreferences'
import type { ImmersiveAttemptMeta, ImmersiveTyperActions } from './SentenceTyper'

export type ImmersiveProgress = Pick<ImmersiveAttemptMeta, 'elapsedMs' | 'errors' | 'typedCount' | 'currentWordIndex'>
export type ImmersiveActiveInput = { text: string; zh?: string; sourceWordId?: string }
export type ImmersiveStageActions = { check: () => void; reveal?: () => void; reset?: () => void; focus?: () => void; checkLabel?: string; revealLabel?: string; useInputReviewActions?: boolean }
export type ImmersivePracticeController = {
  preferences: ImmersivePreferences
  reviewEntry?: { text: string; zh: string; sourceWordId?: string }
  actionsRef: MutableRefObject<ImmersiveTyperActions | null>
  paused: boolean
  speaking?: boolean
  onProgress: (progress: ImmersiveProgress) => void
  onDraft: (answer: string) => void
  onAttemptComplete: (meta: ImmersiveAttemptMeta, localPractice?: boolean) => void
  onCommitted: (localPractice?: boolean) => void
  onInputReady: (localPractice?: boolean) => void
  onNavigate: (direction: 'previous' | 'next') => void
  onAutoAdvance: () => void
  onMark: (kind: 'mastered' | 'new') => void | boolean
  onPlay: () => void
  onCompletionPlay: () => void
  onCompleteStateChange: (complete: boolean) => void
  onComposingChange: (composing: boolean) => void
  /** Ephemeral nested-input prompt/audio target; callers receive a lease-safe cleanup. */
  registerActiveInput?: (target: ImmersiveActiveInput) => () => void
  /** Ephemeral action owner for a feedback or follow-up stage; callers receive a lease-safe cleanup. */
  registerStageActions?: (actions: ImmersiveStageActions) => () => void
}
export const ImmersivePracticeContext = createContext<ImmersivePracticeController | null>(null)
export const useImmersivePracticeController = () => useContext(ImmersivePracticeContext)
