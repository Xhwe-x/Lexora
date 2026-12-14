import type { PlacementProfile } from './placement'
import type { ReviewEvent } from './reviewHistory'
import type { SkillDimension } from './types'

export type SkillState = 'insufficient' | 'needs-work' | 'developing' | 'stable'

export type SkillInsight = {
  skill: SkillDimension
  state: SkillState
  evidenceCount: number
  recentFailures: number
  lastSeenAt?: string
  /** Placement is only a starting hint when there is no task evidence. */
  initialHint?: 'placement'
}

export const SKILL_DIMENSIONS: SkillDimension[] = ['meaning', 'context', 'recall', 'spelling']
const MINIMUM_EVIDENCE = 3
export const RECENT_WINDOW = 5

export function buildSkillInsights(history: ReviewEvent[], placementProfile?: PlacementProfile | null): SkillInsight[] {
  return SKILL_DIMENSIONS.map(skill => {
    const evidence = history.filter(event => {
      if (event.reviewReason === 'manual' && event.result === 'pass' && event.independent === false) return false
      return event.skill === skill || (skill === 'recall' && event.exerciseType === 'typing' && event.skill === 'spelling')
    }).slice(-RECENT_WINDOW)
    const recentFailures = evidence.filter(event => event.result === 'fail').length
    const base = { skill, evidenceCount: evidence.length, recentFailures, ...(evidence.at(-1) ? { lastSeenAt: evidence.at(-1)!.at } : {}) }
    if (evidence.length < MINIMUM_EVIDENCE) {
      return { ...base, state: 'insufficient' as const, ...(evidence.length === 0 && placementProfile ? { initialHint: 'placement' as const } : {}) }
    }
    if (recentFailures >= 3) return { ...base, state: 'needs-work' as const }
    if (recentFailures === 0 || recentFailures === 1 && evidence.length >= 4) return { ...base, state: 'stable' as const }
    return { ...base, state: 'developing' as const }
  })
}
