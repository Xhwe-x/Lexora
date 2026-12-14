import { createContext, useContext, type ReactNode } from 'react'

export type PracticeNavigation = {
  items: readonly { label: string; disabled?: boolean; current?: boolean; onSelect: () => void }[]
  courseConfiguration: ReactNode
  renderCourseConfiguration?: (guard: (navigate: () => void) => void) => ReactNode
  fallbackMenu?: ReactNode
  onOpenOnboarding?: () => void
  onOpenAddContent?: () => void
}

export const AppPracticeNavigationContext = createContext<PracticeNavigation | null>(null)
export const useAppPracticeNavigation = () => useContext(AppPracticeNavigationContext)
