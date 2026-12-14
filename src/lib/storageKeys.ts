/** Every local record Lexora owns. Keep reset, migration, and sync callers aligned. */
export const STORAGE_KEYS = {
  theme: 'lexora:theme',
  placementProfile: 'lexora:placement-profile',
  progress: 'lexora:word-progress',
  settings: 'lexora:settings',
  dailyPlan: 'lexora:daily-plan',
  dailyCompletion: 'lexora:daily-completion',
  reviewHistory: 'lexora:review-history',
  learningHistory: 'lexora:learning-day-history',
  readerInteractions: 'lexora:reader-interactions',
  readerDocument: 'lexora:reader-document',
  readerReviewPack: 'lexora:reader-review-pack',
  activeSession: 'lexora:active-session',
  manualSession: 'lexora:manual-practice-session',
  practicePreferences: 'lexora.practice.ui.v1',
  vocabularyFilters: 'lexora:vocabulary-filters',
  immersivePreferences: 'lexora.practice.immersive.v1',
  immersiveMeta: 'lexora.practice.immersive.meta.v1',
  backupRecovery: 'lexora:backup-recovery',
  backupMetadata: 'lexora:backup-metadata',
  syncBackup: 'lexora:sync-backup',
  syncServiceUrl: 'lexora:sync-service-url',
  syncEtag: 'lexora:sync-etag',
  studyLibrary: 'lexora:study-library-v1',
  onboardingComplete: 'lexora:onboarding-complete',
  sentenceReading: 'lexora:sentence-reading-v1'
} as const

export const SESSION_STORAGE_KEYS = { placementDraft: 'lexora:placement-draft-v1' } as const
