import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Sidebar, type Page } from './components/Sidebar'
import { Home } from './pages/Home'
import { AppPracticeNavigationContext } from './components/typing/AppPracticeNavigation'
import type { ComponentProps, ReactNode } from 'react'
import { loadStudy, saveStudy, type StudyLoad } from './features/study/storage'
import { makeStudyId, mergeStudyEntries, type StudyEntry } from './features/study/library'
import { sentenceLessons } from './features/sentences/data'
import { LearnSession } from './pages/LearnSession'
import type { PracticeEvidence } from './learning/practiceEvidence'
import { words } from './data/words'
import { clampDailyCount, getDueWords, rateWord, type WordSessionSource } from './features/words/scheduler'
import type { Word, WordProgress } from './features/words/types'
import { upsertReaderInteraction, type ReaderWordInteraction } from './features/reader/state'
import type { ReaderDocument } from './features/reader/state'
import type { ArticleReviewPack } from './features/reader/reviewPack'
import type { SessionItem, SessionReviewReason } from './learning/types'
import type { ReviewContextByWordId } from './learning/sessionQueue'
import { appendReviewEvent, type ReviewEvent } from './learning/reviewHistory'
import { recordLearningDay, type LearningDayRecord } from './learning/learningHistory'
import { getPlacementQuestions, isPlacementProfile, type PlacementGoal, type PlacementProfile } from './learning/placement'
import { saveJson, todayKey } from './lib/storage'
import { SESSION_STORAGE_KEYS, STORAGE_KEYS } from './lib/storageKeys'
import type { SyncState } from './features/sync/client'
import { isSyncStateField, parseSyncState } from './features/sync/schema'
import { reconcileDailyState, type DailyCompletion, type DailyPlan } from './learning/dailyState'
import { isActiveSessionSnapshot, migrateLegacyManualSession, restoreActiveSession, saveActiveSession, type ActiveSessionSnapshot } from './learning/activeSession'
import { getTypingPool, type TypingLevel } from './features/typing/pool'
import { Modal } from './components/common/Modal'
import { Button } from './components/ui/button'
import type { BackupFile } from './features/backup'
import { StorageSafetyNotice } from './components/common/StorageSafetyNotice'
import { createStorageSafety, type StorageSafety } from './lib/storageSafety'
import { PageLoadBoundary, PageLoadingFallback } from './components/common/PageLoadBoundary'
import { hashForRoute, pushHashRoute, readHashRoute, replaceHashRoute } from './navigation/hashRoute'

const Vocabulary = lazy(() => import('./pages/Vocabulary').then(module => ({ default: module.Vocabulary })))
const Review = lazy(() => import('./components/Review').then(module => ({ default: module.Review })))
const Reader = lazy(() => import('./components/Reader').then(module => ({ default: module.Reader })))
const PlacementOnboarding = lazy(() => import('./components/PlacementOnboarding').then(module => ({ default: module.PlacementOnboarding })))
const Study = lazy(() => import('./pages/Study').then(module => ({ default: module.Study })))
const TypingSentences = lazy(() => import('./pages/TypingSentences').then(module => ({ default: module.TypingSentences })))
const My = lazy(() => import('./pages/My').then(module => ({ default: module.My })))
const OnboardingWizard = lazy(() => import('./components/onboarding/OnboardingWizard').then(module => ({ default: module.OnboardingWizard })))
const QuickStudyAddPanel = lazy(() => import('./components/study/QuickStudyAddPanel').then(module => ({ default: module.QuickStudyAddPanel })))

const LEGACY_PROGRESS_KEY = 'english-garden:word-progress'
const LEGACY_SETTINGS_KEY = 'english-garden:settings'
const LEGACY_DAILY_PLAN_KEY = 'english-garden:daily-plan'
const PLACEMENT_QUESTIONS = getPlacementQuestions()

type SettingsState = { dailyCount: number }
type SessionState = { mode: 'daily' | 'review'; wordIds?: string[]; reviewReason?: SessionReviewReason; reviewContextByWordId?: ReviewContextByWordId; snapshot?: ActiveSessionSnapshot } | { mode: 'placement' } | { mode: 'sentences'; lessons?: readonly (typeof sentenceLessons)[number][] } | null
const KNOWN_WORD_IDS = new Set(words.map(word => word.id))

type InitialStorage = {
  placementProfile: PlacementProfile | null; progress: Record<string, WordProgress>; settings: SettingsState; reviewHistory: ReviewEvent[]; learningHistory: LearningDayRecord[]; readerInteractions: ReaderWordInteraction[]
  dailyPlan: unknown; dailyCompletion: unknown; activeSession: unknown; manualSession: ActiveSessionSnapshot | null; readerDocument: unknown; readerReviewPack: unknown; migrations: { key: string; value: unknown }[]
}

function readInitialStorage(safety: StorageSafety): InitialStorage {
  const migrations: { key: string; value: unknown }[] = []
  const read = <T,>(field: string, key: string, fallback: T, legacyKey?: string) => {
    const result = safety.read(key, fallback, (value): value is T => isSyncStateField(field, value), legacyKey)
    if (result.migration) migrations.push(result.migration)
    return result.value
  }
  return {
    placementProfile: read('placementProfile', STORAGE_KEYS.placementProfile, null),
    progress: read('progress', STORAGE_KEYS.progress, {}, LEGACY_PROGRESS_KEY),
    settings: read('settings', STORAGE_KEYS.settings, { dailyCount: 8 }, LEGACY_SETTINGS_KEY),
    reviewHistory: read('reviewHistory', STORAGE_KEYS.reviewHistory, []),
    learningHistory: read('learningHistory', STORAGE_KEYS.learningHistory, []),
    readerInteractions: read('readerInteractions', STORAGE_KEYS.readerInteractions, []),
    dailyPlan: read('dailyPlan', STORAGE_KEYS.dailyPlan, null, LEGACY_DAILY_PLAN_KEY),
    dailyCompletion: read('dailyCompletion', STORAGE_KEYS.dailyCompletion, null),
    activeSession: read('activeSession', STORAGE_KEYS.activeSession, null),
    manualSession: safety.read(STORAGE_KEYS.manualSession, null, (value): value is ActiveSessionSnapshot | null =>
      value === null || (isActiveSessionSnapshot(value) && value.mode === 'review' && value.reviewReason === 'manual')).value,
    readerDocument: read('readerDocument', STORAGE_KEYS.readerDocument, undefined),
    readerReviewPack: read('readerReviewPack', STORAGE_KEYS.readerReviewPack, undefined),
    migrations
  }
}

type ResultContext = Pick<ActiveSessionSnapshot, 'mode' | 'reviewReason'>

type WordGroup = { level: TypingLevel; count: number; index: number; words: Word[] }

function wordGroup(level: TypingLevel = 'all', count = 10, index = 0): WordGroup {
  const pool = getTypingPool(words, level)
  const start = count * index
  return { level, count, index, words: pool.slice(start, start + count) }
}

function sessionWordIds(snapshot: ActiveSessionSnapshot) {
  return [...new Set([...Object.keys(snapshot.results), ...snapshot.queue.map(item => item.wordId)])]
}

function groupForDraft(snapshot: ActiveSessionSnapshot | null): WordGroup {
  if (!snapshot) return wordGroup()
  const ids = sessionWordIds(snapshot)
  // Restore a catalogue group without expanding the versioned snapshot schema.
  for (const level of ['all', 'A1', 'A2', 'B1'] as const) {
    const pool = getTypingPool(words, level)
    const start = pool.findIndex(word => word.id === ids[0])
    if (start < 0) continue
    for (const count of [10, 5, 20]) {
      if (start % count !== 0) continue
      const selected = pool.slice(start, start + count)
      if (selected.length === ids.length && selected.every((word, i) => word.id === ids[i])) return { level, count, index: start / count, words: selected }
    }
  }
  // A filtered list (or an old one-off exercise) isn't a catalogue group.
  return { ...wordGroup(), index: -1, words: words.filter(word => ids.includes(word.id)) }
}

function HomePracticeSession({ snapshot, group, onNext, ...props }: Omit<ComponentProps<typeof LearnSession>, 'mode' | 'initialSnapshot' | 'dueWords'> & {
  snapshot: ActiveSessionSnapshot | null
  group: WordGroup
  onNext: (group: WordGroup) => void
}) {
  // Keep the initial queue frozen during answers, completion and retry.
  const [initial] = useState(() => ({ snapshot, group }))
  const { level, count, index } = initial.group
  const next = wordGroup(level, count, index + 1)
  const following = next.words.length ? next : wordGroup()
  return <LearnSession {...props} mode="review" reviewReason="manual" dueWords={initial.group.words}
    initialSnapshot={initial.snapshot ?? undefined}
    nextGroup={{ number: following.index + 1, start: () => onNext(following) }}/>
}

export default function App() {
  const safetyRef = useRef<StorageSafety | null>(null)
  if (!safetyRef.current) safetyRef.current = createStorageSafety()
  const safety = safetyRef.current
  const bootstrapRef = useRef<InitialStorage | null>(null)
  if (!bootstrapRef.current) bootstrapRef.current = readInitialStorage(safety)
  const bootstrap = bootstrapRef.current
  const [, setStorageSafetyVersion] = useState(0)
  const [page, setPage] = useState<Page>('home')
  const [routeReady, setRouteReady] = useState(false)
  const [session, setSession] = useState<SessionState>(null)
  const [studyKey, setStudyKey] = useState(0)
  const [workflowKey, setWorkflowKey] = useState(0)
  const [conflict, setConflict] = useState<{ launch: () => void } | null>(null)
  const [discardOpen, setDiscardOpen] = useState(false)
  const [discardError, setDiscardError] = useState(false)
  const [dayChanged, setDayChanged] = useState(false)
  const [externalChanges, setExternalChanges] = useState(false)
  const readerStarted = useRef<(() => void) | undefined>(undefined)
  const [studyOpen, setStudyOpen] = useState(false)
  const [studyInitial, setStudyInitial] = useState<StudyLoad | null>(null)
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false)
  const [onboardingOpen, setOnboardingOpen] = useState(() => !safety.read(STORAGE_KEYS.onboardingComplete, false, (value): value is boolean => typeof value === 'boolean').value)
  const [onboardingSession, setOnboardingSession] = useState(0)
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [quickAddType, setQuickAddType] = useState<'word' | 'sentence'>('word')
  const resetTriggerRef = useRef<HTMLButtonElement>(null)
  const resetCancelRef = useRef<HTMLButtonElement>(null)
  const keepCurrentDraftRef = useRef<HTMLButtonElement>(null)
  const [clockNow, setClockNow] = useState(() => new Date())
  const [placementProfile, setPlacementProfile] = useState<PlacementProfile | null>(bootstrap.placementProfile)
  const [progress, setProgress] = useState<Record<string, WordProgress>>(bootstrap.progress)
  const [settings, setSettings] = useState<SettingsState>(bootstrap.settings)
  const [reviewHistory, setReviewHistory] = useState<ReviewEvent[]>(bootstrap.reviewHistory)
  const [learningHistory, setLearningHistory] = useState<LearningDayRecord[]>(bootstrap.learningHistory)
  const [readerInteractions, setReaderInteractions] = useState<ReaderWordInteraction[]>(bootstrap.readerInteractions)
  const [unsavedReaderSnapshot, setUnsavedReaderSnapshot] = useState<{ document: ReaderDocument; reviewPack: ArticleReviewPack | null } | null>(null)
  const dailyCount = clampDailyCount(settings.dailyCount, words.length)
  const readerPriorityIds = useMemo(() => readerInteractions.filter(item => item.savedToVocabulary && item.wordId).map(item => item.wordId!), [readerInteractions])
  const [initialDailyState] = useState(() => {
    const reconciled = reconcileDailyState({
      now: new Date(),
      plan: bootstrap.dailyPlan,
      completion: bootstrap.dailyCompletion,
      dailyCount,
      progress,
      readerPriorityIds,
      placementProfile,
      allWords: words
    })
    return reconciled
  })
  const [dailyPlan, setDailyPlan] = useState<DailyPlan>(() => initialDailyState.plan)
  const [dailyCompletion, setDailyCompletion] = useState<DailyCompletion>(() => initialDailyState.completion)
  const progressRef = useRef(progress)
  const settingsRef = useRef(settings)
  const reviewHistoryRef = useRef(reviewHistory)
  const learningHistoryRef = useRef(learningHistory)
  const readerInteractionsRef = useRef(readerInteractions)
  const dailyPlanRef = useRef(dailyPlan)
  const dailyCompletionRef = useRef(dailyCompletion)
  const [storedSession] = useState(() => restoreActiveSession(bootstrap.activeSession, clockNow, KNOWN_WORD_IDS))
  const legacyManual = storedSession?.mode === 'review' && storedSession.reviewReason === 'manual' ? storedSession : null
  const [activeSession, setActiveSession] = useState<ActiveSessionSnapshot | null>(() =>
    !legacyManual && storedSession?.queue.length ? storedSession : null)
  const [manualSession, setManualSession] = useState(() => {
    const current = restoreActiveSession(bootstrap.manualSession, clockNow, KNOWN_WORD_IDS)
    const draft = current && (!legacyManual || current.updatedAt >= legacyManual.updatedAt) ? current : legacyManual
    return draft?.queue.length ? draft : null
  })
  const [manualGroup, setManualGroup] = useState(() => groupForDraft(manualSession))
  const [manualKey, setManualKey] = useState(0)
  const [manualSelected, setManualSelected] = useState(false)
  const [readerSnapshot, setReaderSnapshot] = useState(() => ({ document: bootstrap.readerDocument, reviewPack: bootstrap.readerReviewPack }))

  const persist = (key: string, value: unknown) => {
    if (safety.isWritePaused() || !saveJson(key, value)) {
      safety.reportWriteFailure(key)
      setStorageSafetyVersion(value => value + 1)
      return false
    }
    return true
  }

  const clearStoredValue = (key: string) => {
    try {
      if (safety.isWritePaused()) throw new Error()
      localStorage.removeItem(key)
      return true
    } catch {
      safety.reportWriteFailure(key)
      setStorageSafetyVersion(value => value + 1)
      return false
    }
  }

  const commitProgress = (next: Record<string, WordProgress>) => { progressRef.current = next; persist(STORAGE_KEYS.progress, next); setProgress(next) }
  const commitSettings = (next: SettingsState) => { settingsRef.current = next; persist(STORAGE_KEYS.settings, next); setSettings(next) }
  const commitReviewHistory = (next: ReviewEvent[]) => { reviewHistoryRef.current = next; persist(STORAGE_KEYS.reviewHistory, next); setReviewHistory(next) }
  const commitLearningHistory = (next: LearningDayRecord[]) => { learningHistoryRef.current = next; persist(STORAGE_KEYS.learningHistory, next); setLearningHistory(next) }
  const commitReaderInteractions = (next: ReaderWordInteraction[]) => { readerInteractionsRef.current = next; persist(STORAGE_KEYS.readerInteractions, next); setReaderInteractions(next) }
  const commitDailyPlan = (next: DailyPlan) => { dailyPlanRef.current = next; persist(STORAGE_KEYS.dailyPlan, next); setDailyPlan(next) }
  const commitDailyCompletion = (next: DailyCompletion) => { dailyCompletionRef.current = next; persist(STORAGE_KEYS.dailyCompletion, next); setDailyCompletion(next) }

  useEffect(() => {
    if (safety.isWritePaused()) return
    if (legacyManual) {
      let migrated = false
      try { migrated = migrateLegacyManualSession(localStorage) } catch { /* storage access denied */ }
      if (!migrated) {
        safety.reportWriteFailure(STORAGE_KEYS.manualSession)
        setStorageSafetyVersion(value => value + 1)
        return
      }
    } else if (bootstrap.activeSession !== null && !activeSession) clearStoredValue(STORAGE_KEYS.activeSession)
    if ((bootstrap.manualSession || legacyManual) && !manualSession) clearStoredValue(STORAGE_KEYS.manualSession)
    for (const migration of bootstrap.migrations) if (!persist(migration.key, migration.value)) return
    if (initialDailyState.changed) {
      if (!persist(STORAGE_KEYS.dailyPlan, initialDailyState.plan)) return
      persist(STORAGE_KEYS.dailyCompletion, initialDailyState.completion)
    }
  // Initial bootstrap is intentionally committed only after every field has been preflighted.
  }, [])

  useEffect(() => {
    if (safety.isWritePaused()) return
    const updateClock = () => setClockNow(new Date())
    const localUiKeys = new Set<string>([STORAGE_KEYS.theme, STORAGE_KEYS.vocabularyFilters, STORAGE_KEYS.syncServiceUrl, STORAGE_KEYS.syncEtag])
    const keys = new Set<string>(Object.values(STORAGE_KEYS).filter(key => !localUiKeys.has(key)))
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea && event.storageArea !== window.localStorage) return
      if (event.key === null || (keys.has(event.key) && event.oldValue !== event.newValue)) setExternalChanges(true)
    }
    window.addEventListener('storage', onStorage)
    const timer = window.setInterval(updateClock, 60_000)
    document.addEventListener('visibilitychange', updateClock)
    return () => { window.removeEventListener('storage', onStorage); window.clearInterval(timer); document.removeEventListener('visibilitychange', updateClock) }
  }, [])

  useEffect(() => {
    const reconciled = reconcileDailyState({ now: clockNow, plan: dailyPlan, completion: dailyCompletion, dailyCount, progress, readerPriorityIds, placementProfile, allWords: words })
    if (!reconciled.changed) return
    if (reconciled.plan !== dailyPlan) commitDailyPlan(reconciled.plan)
    if (reconciled.completion !== dailyCompletion) commitDailyCompletion(reconciled.completion)
  }, [clockNow, dailyCompletion, dailyCount, dailyPlan, placementProfile, progress, readerPriorityIds])

  useEffect(() => {
    if (safety.isWritePaused()) return
    if (activeSession?.mode !== 'daily' || activeSession.date === todayKey(clockNow)) return
    clearStoredValue(STORAGE_KEYS.activeSession)
    setActiveSession(null)
    setConflict(null)
    setDayChanged(true)
    if (session?.mode === 'daily') {
      setSession(null)
      setPage('my')
      replaceHashRoute({ kind: 'page', page: 'my' })
    }
  }, [activeSession, clockNow, session])

  // Reader owns these keys. Refresh only when the sync controls become visible.
  useEffect(() => {
    if (page !== 'my' || session || studyOpen || safety.isWritePaused()) return
    const document = safety.read(STORAGE_KEYS.readerDocument, undefined, (value): value is unknown => isSyncStateField('readerDocument', value)).value
    const reviewPack = safety.read(STORAGE_KEYS.readerReviewPack, undefined, (value): value is unknown => isSyncStateField('readerReviewPack', value)).value
    setReaderSnapshot({ document, reviewPack })
  }, [page, safety, session, studyOpen])

  const dailyWords = useMemo(() => dailyPlan.wordIds.map(id => words.find(word => word.id === id)).filter((word): word is Word => Boolean(word)), [dailyPlan])
  const dueWords = useMemo(() => getDueWords(words, progress, clockNow), [clockNow, progress])
  const { document: currentReaderDocument, reviewPack: currentReaderReviewPack } = unsavedReaderSnapshot ?? readerSnapshot
  const syncSnapshot = useMemo<SyncState>(() => ({
    version: 1,
    placementProfile,
    progress,
    settings,
    dailyPlan,
    dailyCompletion,
    reviewHistory,
    learningHistory,
    readerInteractions,
    ...(currentReaderDocument && typeof currentReaderDocument === 'object' && !Array.isArray(currentReaderDocument) ? { readerDocument: currentReaderDocument } : {}),
    ...(currentReaderReviewPack !== undefined ? { readerReviewPack: currentReaderReviewPack } : {}),
    activeSession
  }), [activeSession, currentReaderDocument, currentReaderReviewPack, dailyCompletion, dailyPlan, learningHistory, page, placementProfile, progress, readerInteractions, reviewHistory, settings])
  const today = todayKey(clockNow)
  const completedToday = dailyCompletion.date === today && dailyCompletion.completed
  const dailyRunning = activeSession?.mode === 'daily' && activeSession.date === today
  const dailyLabel = completedToday ? '今日学习已完成' : dailyRunning ? `继续今日学习（${activeSession.completedCore}/${activeSession.coreTotal}）` : '开始今日学习'
  const selectedReviewWords = useMemo(() => {
    if (!session || session.mode !== 'review' || !session.wordIds?.length) return dueWords
    return session.wordIds.map(id => words.find(word => word.id === id)).filter((word): word is Word => Boolean(word))
  }, [session, dueWords])

  const persistProgress = (updater: (prev: Record<string, WordProgress>) => Record<string, WordProgress>) => {
    commitProgress(updater(progressRef.current))
  }

  const recordLearning = (delta: Parameters<typeof recordLearningDay>[2]) => {
    commitLearningHistory(recordLearningDay(learningHistoryRef.current, todayKey(clockNow), delta))
  }

  const recordResult = (word: Word, correct: boolean, item: SessionItem, evidence?: PracticeEvidence, context?: ResultContext) => {
    // Reader review enters through the practice queue so its history remains
    // distinguishable from scheduled review. It is still a real SRS handoff,
    // unlike an ad-hoc manual practice run, so successful answers must schedule
    // the word's next review.
    const resultContext = context ?? session
    const isLegacyManualRetry = item.source === 'retry' && item.reviewReason === undefined && resultContext?.mode === 'review' && resultContext.reviewReason === 'manual'
    const isManualPractice = (
      (item.source === 'practice' && item.reviewReason === 'manual') ||
      (item.source === 'retry' && (item.reviewReason === 'manual' || isLegacyManualRetry))
    )
    if (!isManualPractice) {
      const rateSource: WordSessionSource = item.source === 'retry' ? 'retry' : item.reviewReason === 'reader' || item.source === 'scheduled-review' || item.source === 'due' || item.source === 'new' ? 'scheduled-review' : 'practice'
      persistProgress(prev => ({ ...prev, [word.id]: rateWord(prev[word.id], correct, clockNow, rateSource) }))
    }
    {
      const event: ReviewEvent = {
        id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${word.id}-${item.attempt}`,
        wordId: word.id,
        at: new Date().toISOString(),
        source: item.source,
        ...(item.reviewReason ? { reviewReason: item.reviewReason } : isManualPractice ? { reviewReason: 'manual' as const } : {}),
        exerciseType: item.exerciseType,
        ...(item.skill ? { skill: item.skill } : {}),
        result: correct ? 'pass' : 'fail',
        attempt: item.source === 'retry' ? item.attempt : 0,
        ...(evidence && isManualPractice ? evidence : {})
      }
      commitReviewHistory(appendReviewEvent(reviewHistoryRef.current, event))
    }
    if (!isManualPractice) recordLearning({ coreExercises: item.core ? 1 : 0, reviewEvents: item.source === 'new' ? 0 : 1, learnedWordId: item.source === 'new' && correct ? word.id : undefined })
  }

  const updateSettings = (patch: Partial<SettingsState>) => {
    commitSettings({ ...settingsRef.current, ...patch })
  }

  const updateDailyCount = (value: number) => {
    const nextCount = clampDailyCount(value, words.length)
    updateSettings({ dailyCount: nextCount })
    if (completedToday || dailyRunning) return
    const reconciled = reconcileDailyState({
      now: clockNow,
      plan: dailyPlan.date === todayKey(clockNow) ? null : dailyPlan,
      completion: dailyCompletion,
      dailyCount: nextCount,
      progress,
      readerPriorityIds,
      placementProfile,
      allWords: words
    })
    commitDailyPlan(reconciled.plan)
    if (reconciled.completion !== dailyCompletion) {
      commitDailyCompletion(reconciled.completion)
    }
  }

  const completeDailySession = () => {
    const completion = { date: todayKey(clockNow), completed: true }
    commitDailyCompletion(completion)
  }

  const saveReaderInteraction = (interaction: ReaderWordInteraction) => {
    commitReaderInteractions(upsertReaderInteraction(readerInteractionsRef.current, interaction))
  }

  const saveReaderWord = (word: Word, interaction: ReaderWordInteraction) => {
    saveReaderInteraction({ ...interaction, savedToVocabulary: true, wordId: word.id })
    recordLearning({ readerWordId: word.id })
    if (completedToday || dailyRunning || (progress[word.id] && progress[word.id].status !== 'new')) return
    const plan = dailyPlanRef.current
    if (plan.date !== todayKey(clockNow) || plan.wordIds.includes(word.id)) return
    commitDailyPlan({ ...plan, wordIds: [word.id, ...plan.wordIds.filter(id => id !== word.id)].slice(0, dailyCount) })
  }

  const clearStoredActiveSession = () => {
    if (!clearStoredValue(STORAGE_KEYS.activeSession)) return false
    setActiveSession(null)
    return true
  }

  const clearStoredManualSession = () => {
    clearStoredValue(STORAGE_KEYS.manualSession)
    setManualSession(null)
    setManualSelected(false)
  }

  const beginWorkflow = (next: NonNullable<SessionState>) => {
    setStudyOpen(false)
    setWorkflowKey(key => key + 1)
    setSession(next)
    pushHashRoute({ kind: next.mode === 'placement' || next.mode === 'sentences' ? next.mode : 'session' })
  }

  const replaceSrs = (launch: () => void) => {
    setDiscardError(false)
    if (activeSession) setConflict({ launch })
    else launch()
  }

  const retakePlacement = () => replaceSrs(() => beginWorkflow({ mode: 'placement' }))

  const startReview = (wordIds?: string[], reviewReason: SessionReviewReason = 'scheduled', reviewContextByWordId?: ReviewContextByWordId, onStarted?: () => void) => {
    const ids = [...new Set((wordIds ?? dueWords.map(word => word.id)).filter(id => KNOWN_WORD_IDS.has(id)))]
    if (!ids.length) return
    if (reviewReason === 'manual') { startManualPractice(ids); return }
    if (activeSession?.mode === 'review' && activeSession.reviewReason === reviewReason) {
      const originalIds = sessionWordIds(activeSession)
      const sameWords = originalIds.length === ids.length && ids.every(id => originalIds.includes(id))
      const sameContext = activeSession.queue.every(item => item.source === 'retry' || item.context?.sentence === reviewContextByWordId?.[item.wordId]?.sentence)
      if (sameWords && sameContext) {
        readerStarted.current = onStarted
        resumeActiveSession(activeSession)
        return
      }
    }
    replaceSrs(() => {
      readerStarted.current = onStarted
      beginWorkflow({ mode: 'review', wordIds: ids, reviewReason, reviewContextByWordId })
    })
  }

  const startSentences = (count = sentenceLessons.length, index = 0) => {
    beginWorkflow({ mode: 'sentences', lessons: sentenceLessons.slice(index * count, (index + 1) * count) })
  }

  const startTyping = (mode: 'words' | 'sentences', level: TypingLevel, count: number, groupIndex = 0) => {
    const safeCount = Math.max(1, count)
    const pool = getTypingPool(words, level)
    const selectedPool = mode === 'sentences' ? sentenceLessons : pool
    const safeGroup = Math.max(0, Math.min(groupIndex, Math.max(0, Math.ceil(selectedPool.length / safeCount) - 1)))
    const selected = pool.slice(safeGroup * safeCount, safeGroup * safeCount + safeCount)
    const incoming: StudyEntry[] = mode === 'sentences'
      ? sentenceLessons.slice(safeGroup * safeCount, safeGroup * safeCount + safeCount).map(lesson => ({ id: makeStudyId(), type: 'sentence', en: lesson.en, zh: lesson.cn, context: lesson.note }))
      : selected.map(word => ({ id: makeStudyId(), type: 'word', en: word.en, zh: word.zh, context: word.example, sourceWordId: word.id }))
    const loaded = loadStudy()
    if (loaded.writeBlocked) setStudyInitial(loaded)
    else {
      const merged = mergeStudyEntries(loaded.snapshot.entries, incoming)
      const next = { ...loaded.snapshot, entries: merged.entries }
      const result = merged.added ? saveStudy(next, undefined, loaded.snapshot) : null
      if (result && !result.ok) setStudyInitial({ ...loaded, issue: result.message })
      else setStudyInitial({ snapshot: next, writeBlocked: false, issue: `已加入 ${merged.added} 条，跳过重复 ${merged.duplicates} 条。${merged.overflow ? `超过上限，未加入 ${merged.overflow} 条。` : ''}` })
    }
    showStudy()
  }

  const showStudy = () => {
    setSession(null)
    setStudyKey(key => key + 1)
    setStudyOpen(true)
    pushHashRoute({ kind: 'study' })
  }

  const openStudy = () => { setStudyInitial(loadStudy()); showStudy() }
  const openQuickAdd = (type: 'word' | 'sentence' = 'word') => { setQuickAddType(type); setQuickAddOpen(true) }
  const finishOnboarding = () => {
    persist(STORAGE_KEYS.onboardingComplete, true)
    setOnboardingOpen(false)
  }
  const refreshStudy = () => { if (studyOpen) setStudyInitial(loadStudy()) }
  const openAddedStudy = () => {
    if (onboardingOpen) finishOnboarding()
    setQuickAddOpen(false)
    openStudy()
  }

  const openReaderReview = (wordIds?: string[], contextByWordId?: ReviewContextByWordId, onStarted?: () => void) => {
    const validIds = wordIds?.filter(id => words.some(word => word.id === id))
    const validContextByWordId = validIds?.reduce<ReviewContextByWordId>((contexts, wordId) => {
      const context = contextByWordId?.[wordId]
      if (context && typeof context.sentence === 'string' && typeof context.answer === 'string') contexts[wordId] = context
      return contexts
    }, {})
    if (validIds?.length) startReview(validIds, 'reader', validContextByWordId, onStarted)
    else navigatePage('review')
  }

  const handleSessionSnapshot = (snapshot: ActiveSessionSnapshot) => {
    const now = new Date()
    const liveDay = todayKey(now)
    if (todayKey(clockNow) !== liveDay) setClockNow(now)
    // Reject an expired daily snapshot before grading; the clock rollover effect changes the view.
    const restored = restoreActiveSession(snapshot, now, KNOWN_WORD_IDS)
    if (!restored) return false
    if (safety.isWritePaused()) return false
    const manual = restored.mode === 'review' && restored.reviewReason === 'manual'
    const key = manual ? STORAGE_KEYS.manualSession : STORAGE_KEYS.activeSession
    let saved = false
    try { saved = saveActiveSession(localStorage, restored) } catch { /* storage access denied */ }
    if (!saved) {
      safety.reportWriteFailure(key)
      setStorageSafetyVersion(value => value + 1)
      return false
    }
    if (manual) setManualSession(restored)
    else {
      setActiveSession(restored)
      if (restored.reviewReason === 'reader' && readerStarted.current) {
        const started = readerStarted.current
        readerStarted.current = undefined
        started()
      }
    }
    return true
  }

  const handleSessionComplete = () => {
    if (session?.mode === 'daily') completeDailySession()
    clearStoredActiveSession()
  }

  const applySyncState = async (state: SyncState, signal?: AbortSignal) => {
    const parsed = parseSyncState(state)
    if (!parsed) throw new Error('同步状态校验失败，未应用任何远程数据。')
    signal?.throwIfAborted()
    const { applySyncStorage } = await import('./features/backup')
    signal?.throwIfAborted()
    if (safety.isWritePaused()) throw new Error('本地存储当前需要恢复，未应用同步数据。')
    const nextSession = parsed.activeSession === undefined ? undefined
      : restoreActiveSession(parsed.activeSession, new Date(), KNOWN_WORD_IDS)
    const usableSession = nextSession?.queue.length ? nextSession : null
    const manualDraft = usableSession?.mode === 'review' && usableSession.reviewReason === 'manual' ? usableSession : undefined
    const storedState = nextSession === undefined ? parsed : { ...parsed, activeSession: manualDraft ? null : usableSession }
    applySyncStorage(storedState, manualDraft)

    if (parsed.progress !== undefined) setProgress(progressRef.current = parsed.progress as Record<string, WordProgress>)
    if (parsed.settings !== undefined) setSettings(settingsRef.current = parsed.settings as SettingsState)
    if (parsed.dailyPlan !== undefined) setDailyPlan(dailyPlanRef.current = parsed.dailyPlan as DailyPlan)
    if (parsed.dailyCompletion !== undefined) setDailyCompletion(dailyCompletionRef.current = parsed.dailyCompletion as DailyCompletion)
    if (parsed.reviewHistory !== undefined) setReviewHistory(reviewHistoryRef.current = parsed.reviewHistory as ReviewEvent[])
    if (parsed.learningHistory !== undefined) setLearningHistory(learningHistoryRef.current = parsed.learningHistory as LearningDayRecord[])
    if (parsed.readerInteractions !== undefined) setReaderInteractions(readerInteractionsRef.current = parsed.readerInteractions as ReaderWordInteraction[])
    if (parsed.placementProfile === null || isPlacementProfile(parsed.placementProfile)) setPlacementProfile(parsed.placementProfile)
    if (parsed.readerDocument !== undefined || parsed.readerReviewPack !== undefined) {
      setReaderSnapshot(previous => ({
        document: parsed.readerDocument !== undefined ? parsed.readerDocument ?? undefined : previous.document,
        reviewPack: parsed.readerReviewPack !== undefined ? parsed.readerReviewPack ?? undefined : previous.reviewPack
      }))
    }
    if (nextSession !== undefined) {
      setActiveSession(manualDraft ? null : usableSession)
      if (manualDraft) {
        setManualSession(manualDraft)
        setManualGroup(groupForDraft(manualDraft))
      } else if (usableSession?.reviewReason === 'reader' && readerStarted.current) {
        const started = readerStarted.current
        readerStarted.current = undefined
        started()
      }
    }
  }

  const restoreStartupBackup = async (file: BackupFile, skipRecovery?: boolean, signal?: AbortSignal) => {
    signal?.throwIfAborted()
    const { applyBackup } = await import('./features/backup')
    signal?.throwIfAborted()
    applyBackup(file, 'replace', localStorage, { skipRecovery })
    location.reload()
  }

  const updatePlacementGoal = (goal: PlacementGoal) => {
    if (!placementProfile || placementProfile.goal === goal) return
    const ratios = goal === 'daily' ? { dailyRatio: 100, examRatio: 0 } : goal === 'exam' ? { dailyRatio: 0, examRatio: 100 } : { dailyRatio: 60, examRatio: 40 }
    const nextProfile = { ...placementProfile, goal, ...ratios, primaryTrack: ratios.dailyRatio >= ratios.examRatio ? 'daily' as const : 'exam' as const }
    setPlacementProfile(nextProfile)
    persist(STORAGE_KEYS.placementProfile, nextProfile)
    if (dailyRunning) return
    if (!completedToday) {
      const reconciled = reconcileDailyState({ now: clockNow, plan: null, completion: dailyCompletion, dailyCount, progress, readerPriorityIds, placementProfile: nextProfile, allWords: words })
      commitDailyPlan(reconciled.plan)
    }
  }

  const resumeActiveSession = (snapshot = activeSession) => {
    if (!snapshot) return
    beginWorkflow({ mode: snapshot.mode, wordIds: snapshot.queue.map(item => item.wordId), reviewReason: snapshot.reviewReason, snapshot })
  }

  const selectGroup = (group: WordGroup) => {
    if (!group.words.length || !clearStoredValue(STORAGE_KEYS.manualSession)) return
    setManualSession(null)
    setManualGroup(group)
    setManualSelected(true)
    setManualKey(key => key + 1)
    navigatePage('home')
  }

  const startManualPractice = (ids: string[]) => {
    const selected = ids.map(id => words.find(word => word.id === id)).filter((word): word is Word => Boolean(word))
    selectGroup({ ...wordGroup(), words: selected, index: -1 })
  }

  const startDaily = () => {
    if (completedToday) return
    if (dailyRunning) {
      if (session?.mode !== 'daily') resumeActiveSession()
      return
    }
    replaceSrs(() => beginWorkflow(placementProfile ? { mode: 'daily', reviewReason: 'scheduled' } : { mode: 'placement' }))
  }

  const navigatePage = (nextPage: Page) => {
    setStudyOpen(false)
    setSession(null)
    setPage(nextPage)
    pushHashRoute({ kind: 'page', page: nextPage })
  }

  const hashRouteHandlerRef = useRef<() => void>(() => undefined)
  const routesEnabled = !safety.isWritePaused()
  useLayoutEffect(() => {
    // Read current workflow state without replacing the browser listener after every answer.
    hashRouteHandlerRef.current = () => {
      const route = readHashRoute()
      if (window.location.hash !== hashForRoute(route)) replaceHashRoute(route)
      if (route.kind === 'page') {
        setStudyOpen(false)
        setSession(null)
        setPage(route.page)
        return
      }
      if (route.kind === 'study') {
        setSession(null)
        if (!studyOpen) {
          setStudyInitial(loadStudy())
          setStudyOpen(true)
        }
        return
      }
      if (route.kind === 'session') {
        setStudyOpen(false)
        if (session?.mode === 'daily' || session?.mode === 'review') return
        if (activeSession) { resumeActiveSession(activeSession); return }
        setSession(null)
        setPage('home')
        replaceHashRoute({ kind: 'page', page: 'home' })
        return
      }
      setStudyOpen(false)
      if (session?.mode !== route.kind) setSession(route.kind === 'placement' ? { mode: 'placement' } : { mode: 'sentences' })
    }
  })
  useEffect(() => {
    if (!routesEnabled) return
    const applyHashRoute = () => hashRouteHandlerRef.current()
    applyHashRoute()
    setRouteReady(true)
    window.addEventListener('hashchange', applyHashRoute)
    return () => window.removeEventListener('hashchange', applyHashRoute)
  }, [routesEnabled])

  const resetAll = () => {
    const keys: string[] = [...Object.values(STORAGE_KEYS), LEGACY_PROGRESS_KEY, LEGACY_SETTINGS_KEY, LEGACY_DAILY_PLAN_KEY]
    for (const key of keys) if (key !== STORAGE_KEYS.theme) localStorage.removeItem(key)
    try { sessionStorage.removeItem(SESSION_STORAGE_KEYS.placementDraft) } catch { /* optional draft may be inaccessible */ }
    location.reload()
  }

  if (safety.isWritePaused()) return <StorageSafetyNotice
    issues={safety.issues()}
    rawEntries={safety.rawEntries().filter(entry => Object.values(STORAGE_KEYS).includes(entry.key as typeof STORAGE_KEYS[keyof typeof STORAGE_KEYS]) || [LEGACY_PROGRESS_KEY, LEGACY_SETTINGS_KEY, LEGACY_DAILY_PLAN_KEY].includes(entry.key))}
    snapshot={syncSnapshot}
    onRestore={restoreStartupBackup}
    onReset={resetAll}
  />

  // Resolve an explicit URL before mounting Home's automatic practice session.
  if (!routeReady) return <PageLoadingFallback/>

  const completePlacement = (profile: PlacementProfile) => {
    const reconciled = reconcileDailyState({ now: clockNow, plan: null, completion: null, dailyCount, progress, readerPriorityIds, placementProfile: profile, allWords: words })
    setPlacementProfile(profile)
    persist(STORAGE_KEYS.placementProfile, profile)
    commitDailyPlan(reconciled.plan)
    commitDailyCompletion(reconciled.completion)
    beginWorkflow({ mode: 'daily', reviewReason: 'scheduled' })
  }

  const requestReset = (trigger: HTMLButtonElement) => {
    resetTriggerRef.current = trigger
    setResetConfirmOpen(true)
  }

  const renderCourseConfiguration = (guard: (navigate: () => void) => void = navigate => navigate()) => <Home
    dueCount={dueWords.length} newWords={dailyWords} progress={progress} completedToday={completedToday} allWords={words}
    onStart={() => guard(startDaily)} onReview={() => guard(() => navigatePage('review'))} onSettings={() => guard(() => navigatePage('my'))}
    onStudy={() => guard(openStudy)} onStartTyping={(...args) => guard(() => startTyping(...args))}
    onSelectWordGroup={(level, count, index) => guard(() => selectGroup(wordGroup(level, count, index)))}
    onStartSentences={(...args) => guard(() => startSentences(...args))}/>
  const courseConfiguration = renderCourseConfiguration()
  const sidebar = <Sidebar page={studyOpen ? 'study' : session?.mode === 'sentences' ? 'sentences' : page} onChange={navigatePage}
    placementProfile={placementProfile} onDaily={startDaily} dailyLabel={dailyLabel} completedToday={completedToday}
    onSentences={() => startSentences()} onStudy={openStudy} courseConfiguration={courseConfiguration}/>
  const currentMenuPage = studyOpen ? 'study' : session ? session.mode : page
  const navigation = {
    items: [
      { label: '跟打练习', current: currentMenuPage === 'home', onSelect: () => navigatePage('home') },
      { label: '句子打字', current: currentMenuPage === 'sentences', onSelect: () => startSentences() },
      { label: dailyLabel, current: currentMenuPage === 'daily', disabled: completedToday, onSelect: startDaily },
      { label: '单词学习', current: currentMenuPage === 'words', onSelect: () => navigatePage('words') },
      { label: '阅读练习', current: currentMenuPage === 'reader', onSelect: () => navigatePage('reader') },
      { label: '复习巩固', current: currentMenuPage === 'review', onSelect: () => navigatePage('review') },
      { label: '学习统计 / 全局设置', current: currentMenuPage === 'my', onSelect: () => navigatePage('my') },
      { label: '录入学习内容', current: currentMenuPage === 'study', onSelect: openStudy }
    ],
    courseConfiguration,
    renderCourseConfiguration,
    onOpenOnboarding: () => { setQuickAddOpen(false); setOnboardingSession(value => value + 1); setOnboardingOpen(true) },
    onOpenAddContent: openQuickAdd,
    fallbackMenu: sidebar
  }

  const dialogs = <>
    <Modal open={Boolean(conflict)} onClose={() => setConflict(null)} labelledBy="session-conflict-title" className="confirmationDialog">
      <h2 id="session-conflict-title">要切换学习任务吗？</h2>
      <p>上次{activeSession?.mode === 'daily' ? '今日学习' : '复习'}尚未完成。开始新任务会放弃上次的剩余进度，已记录的作答不会删除。</p>
      {discardError && <p role="alert">未能清除上次进度，原任务仍保留。请检查本地存储后重试。</p>}
      <div className="confirmationActions">
        <Button type="button" onClick={() => { setConflict(null); resumeActiveSession() }}>继续原进度</Button>
        <Button type="button" variant="destructive" onClick={() => {
          if (!clearStoredActiveSession()) { setDiscardError(true); return }
          setConflict(null)
          conflict?.launch()
        }}>放弃并开始新任务</Button>
      </div>
    </Modal>
    <Modal open={discardOpen} onClose={() => setDiscardOpen(false)} labelledBy="discard-review-title" className="confirmationDialog">
      <h2 id="discard-review-title">放弃上次复习进度？</h2>
      <p>已记录的作答会保留。</p>
      {discardError && <p role="alert">未能清除上次进度，原任务仍保留。请检查本地存储后重试。</p>}
      <div className="confirmationActions">
        <Button type="button" onClick={() => setDiscardOpen(false)}>取消</Button>
        <Button type="button" variant="destructive" onClick={() => { if (clearStoredActiveSession()) setDiscardOpen(false); else setDiscardError(true) }}>确认放弃</Button>
      </div>
    </Modal>
    <Modal open={dayChanged} onClose={() => setDayChanged(false)} labelledBy="new-day-title" className="confirmationDialog">
      <h2 id="new-day-title">新的一天开始了</h2>
      <p>昨天的每日学习已结束，已作答的记录仍然保留。今天的计划已更新，手动练习不受影响。</p>
      <Button type="button" onClick={() => setDayChanged(false)}>知道了</Button>
    </Modal>
    <Modal open={externalChanges} onClose={() => setExternalChanges(false)} labelledBy="external-change-title" className="confirmationDialog" initialFocusRef={keepCurrentDraftRef}>
      <h2 id="external-change-title">其他标签页更改了学习数据</h2>
      <p>建议刷新以读取最新进度。继续在此页面操作可能覆盖其他标签页的更改；刷新将丢失未提交的输入。</p>
      <div className="confirmationActions">
        <Button type="button" onClick={() => location.reload()}>刷新页面</Button>
        <Button ref={keepCurrentDraftRef} type="button" variant="secondary" onClick={() => setExternalChanges(false)}>暂不刷新</Button>
      </div>
    </Modal>
  </>
  const optionalDialog = (key: string, label: string, dismiss: () => void, content: ReactNode) => <PageLoadBoundary key={key}
    failure={<Modal open onClose={dismiss} ariaLabel={label} className="confirmationDialog">
      <div role="alert"><h2>页面暂时无法加载</h2><p>请重新加载页面后再试。已保存的学习进度不会被清除。</p></div>
      <div className="confirmationActions"><Button variant="secondary" type="button" onClick={dismiss}>返回练习</Button><Button type="button" onClick={() => location.reload()}>重新加载页面</Button></div>
    </Modal>}>
    <Suspense fallback={<Modal open onClose={dismiss} ariaLabel={label}><PageLoadingFallback/></Modal>}>{content}</Suspense>
  </PageLoadBoundary>
  const withNavigation = (content: ReactNode) => <AppPracticeNavigationContext.Provider value={navigation}>{content}{dialogs}
    {onboardingOpen && optionalDialog('onboarding', '新手引导', () => setOnboardingOpen(false),
      <OnboardingWizard open={!quickAddOpen} sessionKey={onboardingSession} onClose={finishOnboarding} onAdd={openQuickAdd}/>)}
    {quickAddOpen && optionalDialog('quick-add', '快速添加学习内容', () => setQuickAddOpen(false),
      <QuickStudyAddPanel open initialType={quickAddType} onClose={() => setQuickAddOpen(false)} onSaved={refreshStudy} onPractice={openAddedStudy}/>)}
  </AppPracticeNavigationContext.Provider>

  if (studyOpen && studyInitial) return withNavigation(<PageLoadBoundary key={`study-${studyKey}`}><Suspense fallback={<PageLoadingFallback/>}><Study initial={studyInitial.snapshot} initialIssue={studyInitial.issue} writeBlocked={studyInitial.writeBlocked} onExit={() => navigatePage('home')}/></Suspense></PageLoadBoundary>)
  if (session?.mode === 'placement') return withNavigation(<PageLoadBoundary key="placement"><Suspense fallback={<PageLoadingFallback/>}><PlacementOnboarding questions={PLACEMENT_QUESTIONS} onComplete={completePlacement} onExit={() => navigatePage('home')}/></Suspense></PageLoadBoundary>)

  if (session?.mode === 'sentences') return withNavigation(<PageLoadBoundary key="sentences"><Suspense fallback={<PageLoadingFallback/>}><TypingSentences key={workflowKey} lessons={session.lessons} onExit={() => navigatePage('home')}/></Suspense></PageLoadBoundary>)

  if (session) return withNavigation(<LearnSession key={workflowKey}
    mode={session.mode}
    allWords={words}
    dueWords={session.mode === 'review' ? selectedReviewWords : dueWords}
    newWords={session.mode === 'daily' ? dailyWords : []}
    onExit={() => navigatePage('home')}
    onDiscard={clearStoredActiveSession}
    onRate={recordResult}
    initialSnapshot={session.snapshot}
    reviewReason={session.reviewReason}
    onSessionSnapshot={handleSessionSnapshot}
    onSessionComplete={handleSessionComplete}
    reviewHistory={reviewHistory}
    reviewContextByWordId={session.reviewContextByWordId}
  />)

  if (page === 'home') return withNavigation(<HomePracticeSession key={manualKey} snapshot={manualSession} group={manualGroup}
    allWords={words} newWords={[]} manualGroupSelected={manualSelected} onNext={selectGroup}
    onExit={() => navigatePage('my')} onDiscard={clearStoredManualSession}
    onRate={(word, correct, item, evidence) => recordResult(word, correct, item, evidence, { mode: 'review', reviewReason: 'manual' })}
    onSessionSnapshot={handleSessionSnapshot} reviewHistory={reviewHistory} onSessionComplete={clearStoredManualSession}/>)

  return withNavigation(<><div className="appShell" data-page-theme={page}>{sidebar}<main className="mainArea">

    {page === 'words' && <PageLoadBoundary key="words"><Suspense fallback={<PageLoadingFallback/>}><Vocabulary allWords={words} onPractice={startManualPractice} progress={progress} history={reviewHistory}/></Suspense></PageLoadBoundary>}
    {page === 'review' && <PageLoadBoundary key="review"><Suspense fallback={<PageLoadingFallback/>}><Review allWords={words} progress={progress} history={reviewHistory} dueWords={dueWords} readerInteractions={readerInteractions} onStart={startReview} activeSession={activeSession} onResume={() => resumeActiveSession()} onDiscard={() => { setDiscardError(false); setDiscardOpen(true) }} onGoReader={() => navigatePage('reader')} onGoWords={() => navigatePage('words')}/></Suspense></PageLoadBoundary>}
    {page === 'reader' && <PageLoadBoundary key="reader"><Suspense fallback={<PageLoadingFallback/>}><Reader allWords={words} progress={progress} interactions={readerInteractions} onInteraction={saveReaderInteraction} onSaveWord={saveReaderWord} onGoReview={openReaderReview} onPersistenceFailure={snapshot => { setUnsavedReaderSnapshot(snapshot); safety.reportWriteFailure(STORAGE_KEYS.readerDocument); setStorageSafetyVersion(value => value + 1) }}/></Suspense></PageLoadBoundary>}
    {page === 'my' && <PageLoadBoundary key="my"><Suspense fallback={<PageLoadingFallback/>}><My allWords={words} progress={progress} reviewHistory={reviewHistory} learningHistory={learningHistory} dailyCount={dailyCount} maxDaily={words.length} placementProfile={placementProfile} onCount={updateDailyCount} onReset={requestReset} onStartToday={startDaily} completedToday={completedToday} dailyLabel={dailyLabel} onGoReader={() => navigatePage('reader')} onRetakePlacement={retakePlacement} onAdjustGoals={updatePlacementGoal} syncSnapshot={syncSnapshot} onSyncDownload={applySyncState}/></Suspense></PageLoadBoundary>}
  </main></div><Modal open={resetConfirmOpen} onClose={() => setResetConfirmOpen(false)} triggerRef={resetTriggerRef} initialFocusRef={resetCancelRef} labelledBy="reset-learning-title" className="confirmationDialog"><h2 id="reset-learning-title">重置学习记录？</h2><p>这会清除 Lexora 与旧版本 English Garden 保存在此浏览器中的学习记录、设置、自定义学习库与句子阅读记录。保留外观主题。此操作无法撤销。</p><div className="confirmationActions"><Button ref={resetCancelRef} variant="secondary" type="button" onClick={() => setResetConfirmOpen(false)}>取消</Button><Button variant="destructive" type="button" onClick={resetAll}>重置学习记录</Button></div></Modal></>)
}
