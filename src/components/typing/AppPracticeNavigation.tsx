import { createContext, useContext, type ReactNode } from 'react'

export type PracticeNavigation = {
  items: readonly { label: string; onSelect: () => void }[]
  courseConfiguration: ReactNode
  fallbackMenu?: ReactNode
}

export const AppPracticeNavigationContext = createContext<PracticeNavigation | null>(null)
export const useAppPracticeNavigation = () => useContext(AppPracticeNavigationContext)
