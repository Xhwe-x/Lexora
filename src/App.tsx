import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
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
import { STORAGE_KEYS } from './lib/storageKeys'
import type { SyncState } from './features/sync/client'
import { isSyncStateField, parseSyncState } from './features/sync/schema'
import { reconcileDailyState, type DailyCompletion, type DailyPlan } from './learning/dailyState'
import { restoreActiveSession, saveActiveSession, type ActiveSessionSnapshot } from './learning/activeSession'
import { getTypingPool, type TypingLevel } from './features/typing/pool'
import { Modal } from './components/common/Modal'
import { Button } from './components/ui/button'
import { applyBackup, readBackupSnapshot, restoreBackupRecovery, type BackupApplyMode, type BackupFile } from './features/backup'
import { StorageSafetyNotice } from './components/common/StorageSafetyNotice'
import { createStorageSafety, type StorageSafety } from './lib/storageSafety'
import { PageLoadBoundary, PageLoadingFallback } from './components/common/PageLoadBoundary'
import { hashForRoute, pushHashRoute, readHashRoute, replaceHashRoute } from './navigation/hashRoute'
import { OnboardingWizard } from './components/onboarding/OnboardingWizard'
import { QuickStudyAddPanel } from './components/study/QuickStudyAddPanel'

const Vocabulary = lazy(() => import('./pages/Vocabulary').then(module => ({ default: module.Vocabulary })))
const Review = lazy(() => import('./components/Review').then(module => ({ default: module.Review })))
const Reader = lazy(() => import('./components/Reader').then(module => ({ default: module.Reader })))
const PlacementOnboarding = lazy(() => import('./components/PlacementOnboarding').then(module => ({ default: module.PlacementOnboarding })))
const Study = lazy(() => import('./pages/Study').then(module => ({ default: module.Study })))
const TypingSentences = lazy(() => import('./pages/TypingSentences').then(module => ({ default: module.TypingSentences })))
const My = lazy(() => import('./pages/My').then(module => ({ default: module.My })))

const LEGACY_PROGRESS_KEY = 'english-garden:word-progress'
const LEGACY_SETTINGS_KEY = 'english-garden:settings'
const LEGACY_DAILY_PLAN_KEY = 'english-garden:daily-plan'
const PLACEMENT_QUESTIONS = getPlacementQuestions()

type SettingsState = { dailyCount: number }
type SessionState = { mode: 'daily' | 'review'; wordIds?: string[]; reviewReason?: SessionReviewReason; reviewContextByWordId?: ReviewContextByWordId; snapshot?: ActiveSessionSnapshot } | { mode: 'placement' } | { mode: 'sentences' } | null
const KNOWN_WORD_IDS = new Set(words.map(word => word.id))

type InitialStorage = {
  placementProfile: PlacementProfile | null; progress: Record<string, WordProgress>; settings: SettingsState; reviewHistory: ReviewEvent[]; learningHistory: LearningDayRecord[]; readerInteractions: ReaderWordInteraction[]
  dailyPlan: unknown; dailyCompletion: unknown; activeSession: unknown; readerDocument: unknown; readerReviewPack: unknown; migrations: { key: string; value: unknown }[]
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
    readerDocument: read('readerDocument', STORAGE_KEYS.readerDocument, undefined),
    readerReviewPack: read('readerReviewPack', STORAGE_KEYS.readerReviewPack, undefined),
    migrations
  }
}

type ResultContext = Pick<ActiveSessionSnapshot, 'mode' | 'reviewReason'>

function HomePracticeSession({ snapshot, onFinish, onRateInContext, ...props }: Omit<ComponentProps<typeof LearnSession>, 'mode' | 'initialSnapshot' | 'onSessionComplete' | 'onRate'> & { snapshot: ActiveSessionSnapshot | null; onFinish: (mode: 'daily' | 'review') => void; onRateInContext: (context: ResultContext, ...args: Parameters<ComponentProps<typeof LearnSession>['onRate']>) => void }) {
  const initial = useRef(snapshot)
  const mode = initial.current?.mode ?? 'review'
  const reviewReason = initial.current ? initial.current.reviewReason : 'manual'
  return <LearnSession {...props} mode={mode} initialSnapshot={initial.current ?? undefined} reviewReason={reviewReason} onRate={(...args) => onRateInContext({ mode, reviewReason }, ...args)} onSessionComplete={() => onFinish(mode)}/>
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
  const [studyOpen, setStudyOpen] = useState(false)
  const [studyInitial, setStudyInitial] = useState<StudyLoad | null>(null)
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false)
  const [onboardingOpen, setOnboardingOpen] = useState(() => !safety.read(STORAGE_KEYS.onboardingComplete, false, (value): value is boolean => typeof value === 'boolean').value)
  const [onboardingSession, setOnboardingSession] = useState(0)
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [quickAddType, setQuickAddType] = useState<'word' | 'sentence'>('word')
  const resetTriggerRef = useRef<HTMLButtonElement>(null)
  const resetCancelRef = useRef<HTMLButtonElement>(null)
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
  const needsActiveSessionClearRef = useRef(false)
  const defaultHomeSessionIdRef = useRef<string | null>(null)
  const [activeSession, setActiveSession] = useState<ActiveSessionSnapshot | null>(() => {
    if (safety.isWritePaused()) return null
    const restored = restoreActiveSession(bootstrap.activeSession, new Date(), KNOWN_WORD_IDS)
    needsActiveSessionClearRef.current = bootstrap.activeSession !== null && restored === null
    return restored
  })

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
    if (safety.isWritePaused()) return
    for (const migration of bootstrap.migrations) if (!persist(migration.key, migration.value)) return
    persist(STORAGE_KEYS.dailyPlan, initialDailyState.plan)
    persist(STORAGE_KEYS.dailyCompletion, initialDailyState.completion)
  // Initial bootstrap is intentionally committed only after every field has been preflighted.
  }, [])

  useEffect(() => {
    if (safety.isWritePaused()) return
    const updateClock = () => setClockNow(new Date())
    const timer = window.setInterval(updateClock, 60_000)
    document.addEventListener('visibilitychange', updateClock)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', updateClock) }
  }, [])

  useEffect(() => {
    const reconciled = reconcileDailyState({ now: clockNow, plan: dailyPlan, completion: dailyCompletion, dailyCount, progress, readerPriorityIds, placementProfile, allWords: words })
    if (!reconciled.changed) return
    if (reconciled.plan !== dailyPlan) commitDailyPlan(reconciled.plan)
    if (reconciled.completion !== dailyCompletion) commitDailyCompletion(reconciled.completion)
  }, [clockNow, dailyCompletion, dailyCount, dailyPlan, placementProfile, progress, readerPriorityIds])

  useEffect(() => {
    if (safety.isWritePaused()) return
    if (needsActiveSessionClearRef.current) {
      needsActiveSessionClearRef.current = false
      clearStoredValue(STORAGE_KEYS.activeSession)
      return
    }
    if (!activeSession) return
    if (restoreActiveSession(activeSession, clockNow, KNOWN_WORD_IDS)) return
    clearStoredValue(STORAGE_KEYS.activeSession)
    setActiveSession(null)
    if (session?.mode === 'daily') setSession(null)
  }, [activeSession, clockNow, session])

  const dailyWords = useMemo(() => dailyPlan.wordIds.map(id => words.find(word => word.id === id)).filter((word): word is Word => Boolean(word)), [dailyPlan])
  const dueWords = useMemo(() => getDueWords(words, progress, clockNow), [clockNow, progress])
  const currentReaderDocument = unsavedReaderSnapshot ? unsavedReaderSnapshot.document : safety.read(STORAGE_KEYS.readerDocument, undefined, (value): value is unknown => isSyncStateField('readerDocument', value)).value
  const currentReaderReviewPack = unsavedReaderSnapshot ? unsavedReaderSnapshot.reviewPack : safety.read(STORAGE_KEYS.readerReviewPack, undefined, (value): value is unknown => isSyncStateField('readerReviewPack', value)).value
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
        ...(item.reviewReason ? { reviewReason: item.reviewReason } : evidence && isManualPractice ? { reviewReason: 'manual' as const } : {}),
        exerciseType: item.exerciseType,
        ...(item.skill ? { skill: item.skill } : {}),
        result: correct ? 'pass' : 'fail',
        attempt: item.source === 'retry' ? item.attempt : 0,
        ...(evidence && isManualPractice ? evidence : {})
      }
      commitReviewHistory(appendReviewEvent(reviewHistoryRef.current, event))
    }
    recordLearning({ coreExercises: item.core ? 1 : 0, reviewEvents: item.source === 'new' ? 0 : 1, learnedWordId: item.source === 'new' && correct ? word.id : undefined })
  }

  const updateSettings = (patch: Partial<SettingsState>) => {
    commitSettings({ ...settingsRef.current, ...patch })
  }

  const updateDailyCount = (value: number) => {
    const nextCount = clampDailyCount(value, words.length)
    updateSettings({ dailyCount: nextCount })
    if (completedToday || activeSession || session) return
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
    if (completedToday || (progress[word.id] && progress[word.id].status !== 'new')) return
    const plan = dailyPlanRef.current
    if (plan.date !== todayKey(clockNow) || plan.wordIds.includes(word.id)) return
    commitDailyPlan({ ...plan, wordIds: [word.id, ...plan.wordIds.filter(id => id !== word.id)].slice(0, dailyCount) })
  }

  const clearStoredActiveSession = () => {
    clearStoredValue(STORAGE_KEYS.activeSession)
    setActiveSession(null)
  }

  const retakePlacement = () => {
    clearStoredActiveSession()
    setSession({ mode: 'placement' })
    pushHashRoute({ kind: 'placement' })
  }

  const isUnstartedHomePractice = () => activeSession?.id === defaultHomeSessionIdRef.current && activeSession?.step === 0 && !activeSession?.pendingFeedback

  const startReview = (wordIds?: string[], reviewReason: SessionReviewReason = 'manual', reviewContextByWordId?: ReviewContextByWordId) => {
    if (activeSession && !isUnstartedHomePractice()) { resumeActiveSession(activeSession); return }
    const validIds = wordIds?.filter(id => words.some(word => word.id === id))
    clearStoredActiveSession()
    setSession({ mode: 'review', wordIds: validIds?.length ? validIds : undefined, reviewReason, reviewContextByWordId })
    pushHashRoute({ kind: 'session' })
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
      if (merged.added && !saveStudy(next, undefined, loaded.snapshot)) setStudyInitial({ ...loaded, issue: '浏览器未能保存，或列表已在其他页面改变；所选内容未加入学习列表。' })
      else setStudyInitial({ snapshot: next, writeBlocked: false, issue: `已加入 ${merged.added} 条，跳过重复 ${merged.duplicates} 条。${merged.overflow ? `超过上限，未加入 ${merged.overflow} 条。` : ''}` })
    }
    setStudyOpen(true)
    pushHashRoute({ kind: 'study' })
  }

  const openStudy = () => { setStudyInitial(loadStudy()); setStudyOpen(true); pushHashRoute({ kind: 'study' }) }
  const openQuickAdd = (type: 'word' | 'sentence' = 'word') => { setQuickAddType(type); setQuickAddOpen(true) }
  const finishOnboarding = () => {
    persist(STORAGE_KEYS.onboardingComplete, true)
    setOnboardingOpen(false)
  }
  const refreshStudy = () => { if (studyOpen) setStudyInitial(loadStudy()) }
  const openAddedStudy = () => { setQuickAddOpen(false); setStudyInitial(loadStudy()); setStudyOpen(true); pushHashRoute({ kind: 'study' }) }

  const openReaderReview = (wordIds?: string[], contextByWordId?: ReviewContextByWordId) => {
    const validIds = wordIds?.filter(id => words.some(word => word.id === id))
    const validContextByWordId = validIds?.reduce<ReviewContextByWordId>((contexts, wordId) => {
      const context = contextByWordId?.[wordId]
      if (context && typeof context.sentence === 'string' && typeof context.answer === 'string') contexts[wordId] = context
      return contexts
    }, {})
    if (validIds?.length) startReview(validIds, 'reader', validContextByWordId)
    else navigatePage('review')
  }

  const handleSessionSnapshot = (snapshot: ActiveSessionSnapshot) => {
    const restored = restoreActiveSession(snapshot, clockNow, KNOWN_WORD_IDS)
    if (!restored) return false
    if (safety.isWritePaused()) return false
    try { if (!saveActiveSession(localStorage, restored)) { safety.reportWriteFailure(STORAGE_KEYS.activeSession); setStorageSafetyVersion(value => value + 1); return false } } catch { safety.reportWriteFailure(STORAGE_KEYS.activeSession); setStorageSafetyVersion(value => value + 1); return false }
    setActiveSession(restored)
    return true
  }

  const handleSessionComplete = () => {
    if (session?.mode === 'daily') completeDailySession()
    clearStoredActiveSession()
  }

  const applySyncState = (state: SyncState) => {
    const parsed = parseSyncState(state)
    if (!parsed) throw new Error('同步状态校验失败，未应用任何远程数据。')
    persist(STORAGE_KEYS.syncBackup, syncSnapshot)
    if (parsed.progress !== undefined) commitProgress(parsed.progress as Record<string, WordProgress>)
    if (parsed.settings !== undefined) commitSettings(parsed.settings as SettingsState)
    if (parsed.dailyPlan !== undefined) commitDailyPlan(parsed.dailyPlan as DailyPlan)
    if (parsed.dailyCompletion !== undefined) commitDailyCompletion(parsed.dailyCompletion as DailyCompletion)
    if (parsed.reviewHistory !== undefined) commitReviewHistory(parsed.reviewHistory as ReviewEvent[])
    if (parsed.learningHistory !== undefined) commitLearningHistory(parsed.learningHistory as LearningDayRecord[])
    if (parsed.readerInteractions !== undefined) commitReaderInteractions(parsed.readerInteractions as ReaderWordInteraction[])
    if (parsed.placementProfile !== undefined) {
      if (parsed.placementProfile === null) clearStoredValue(STORAGE_KEYS.placementProfile)
      else if (isPlacementProfile(parsed.placementProfile)) { setPlacementProfile(parsed.placementProfile); persist(STORAGE_KEYS.placementProfile, parsed.placementProfile) }
    }
    if (parsed.readerDocument !== undefined) persist(STORAGE_KEYS.readerDocument, parsed.readerDocument)
    if (parsed.readerReviewPack !== undefined) {
      if (parsed.readerReviewPack === null) clearStoredValue(STORAGE_KEYS.readerReviewPack)
      else persist(STORAGE_KEYS.readerReviewPack, parsed.readerReviewPack)
    }
    if (parsed.activeSession !== undefined) {
      if (parsed.activeSession === null) clearStoredActiveSession()
      else {
        const restored = restoreActiveSession(parsed.activeSession, clockNow, KNOWN_WORD_IDS)
        if (!restored || !saveActiveSession(localStorage, restored)) clearStoredActiveSession()
        else setActiveSession(restored)
      }
    }
  }

  const getBackupSnapshot = () => {
    return readBackupSnapshot()
  }
  const applyLocalBackup = (file: BackupFile, mode: BackupApplyMode, fingerprint: string) => {
    applyBackup(file, mode, localStorage, { expectedCurrentFingerprint: fingerprint })
    location.reload()
  }
  const restoreLocalBackup = () => { restoreBackupRecovery(); location.reload() }

  const updatePlacementGoal = (goal: PlacementGoal) => {
    if (!placementProfile || placementProfile.goal === goal) return
    const ratios = goal === 'daily' ? { dailyRatio: 100, examRatio: 0 } : goal === 'exam' ? { dailyRatio: 0, examRatio: 100 } : { dailyRatio: 60, examRatio: 40 }
    const nextProfile = { ...placementProfile, goal, ...ratios, primaryTrack: ratios.dailyRatio >= ratios.examRatio ? 'daily' as const : 'exam' as const }
    setPlacementProfile(nextProfile)
    persist(STORAGE_KEYS.placementProfile, nextProfile)
    if (activeSession || session) return
    if (!completedToday) {
      const reconciled = reconcileDailyState({ now: clockNow, plan: null, completion: dailyCompletion, dailyCount, progress, readerPriorityIds, placementProfile: nextProfile, allWords: words })
      commitDailyPlan(reconciled.plan)
    }
  }

  const resumeActiveSession = (snapshot = activeSession) => {
    if (!snapshot) return
    setSession({ mode: snapshot.mode, wordIds: snapshot.queue.map(item => item.wordId), reviewReason: snapshot.reviewReason, snapshot })
    pushHashRoute({ kind: 'session' })
  }

  const startManualPractice = (wordIds: string[]) => startReview(wordIds, 'manual')

  const startDaily = () => {
    if (activeSession && !isUnstartedHomePractice()) {
      resumeActiveSession(activeSession)
      return
    }
    clearStoredActiveSession()
    setSession(placementProfile ? { mode: 'daily', reviewReason: 'scheduled' } : { mode: 'placement' })
    pushHashRoute(placementProfile ? { kind: 'session' } : { kind: 'placement' })
  }

  const navigatePage = (nextPage: Page) => {
    setStudyOpen(false)
    setSession(null)
    setPage(nextPage)
    pushHashRoute({ kind: 'page', page: nextPage })
  }

  useEffect(() => {
    if (safety.isWritePaused()) return
    const applyHashRoute = () => {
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
    applyHashRoute()
    setRouteReady(true)
    window.addEventListener('hashchange', applyHashRoute)
    return () => window.removeEventListener('hashchange', applyHashRoute)
  }, [activeSession, safety, session, studyOpen])

  if (safety.isWritePaused()) return <StorageSafetyNotice
    issues={safety.issues()}
    rawEntries={safety.rawEntries().filter(entry => Object.values(STORAGE_KEYS).includes(entry.key as typeof STORAGE_KEYS[keyof typeof STORAGE_KEYS]) || [LEGACY_PROGRESS_KEY, LEGACY_SETTINGS_KEY, LEGACY_DAILY_PLAN_KEY].includes(entry.key))}
    snapshot={syncSnapshot}
    onRestore={file => { applyBackup(file, 'replace', localStorage); location.reload() }}
  />

  // Resolve an explicit URL before mounting Home's automatic practice session.
  if (!routeReady) return <PageLoadingFallback/>

  const completePlacement = (profile: PlacementProfile) => {
    const reconciled = reconcileDailyState({ now: clockNow, plan: null, completion: null, dailyCount, progress, readerPriorityIds, placementProfile: profile, allWords: words })
    setPlacementProfile(profile)
    persist(STORAGE_KEYS.placementProfile, profile)
    commitDailyPlan(reconciled.plan)
    commitDailyCompletion(reconciled.completion)
    setSession({ mode: 'daily', reviewReason: 'scheduled' })
    pushHashRoute({ kind: 'session' })
  }

  const resetAll = () => {
    ;[...Object.values(STORAGE_KEYS), LEGACY_PROGRESS_KEY, LEGACY_SETTINGS_KEY, LEGACY_DAILY_PLAN_KEY].forEach(key => localStorage.removeItem(key))
    location.reload()
  }

  const requestReset = (trigger: HTMLButtonElement) => {
    resetTriggerRef.current = trigger
    setResetConfirmOpen(true)
  }

  const courseConfiguration = <Home dueCount={dueWords.length} newWords={dailyWords} progress={progress} completedToday={completedToday} onStart={startDaily} onReview={() => navigatePage('review')} onSettings={() => navigatePage('my')} onStudy={openStudy} onStartTyping={startTyping} onStartManualPractice={startManualPractice} allWords={words}/>
  const navigation = {
    items: [
      { label: '跟打练习', onSelect: () => navigatePage('home') },
      { label: '每日学习 / 继续进度', onSelect: startDaily },
      { label: '单词学习', onSelect: () => navigatePage('words') },
      { label: '阅读练习', onSelect: () => navigatePage('reader') },
      { label: '复习巩固', onSelect: () => navigatePage('review') },
      { label: '学习统计 / 全局设置', onSelect: () => navigatePage('my') },
      { label: '录入学习内容', onSelect: openStudy }
    ],
    courseConfiguration,
    onOpenOnboarding: () => { setQuickAddOpen(false); setOnboardingSession(value => value + 1); setOnboardingOpen(true) },
    onOpenAddContent: openQuickAdd,
    fallbackMenu: <Sidebar page={page} onChange={navigatePage} placementProfile={placementProfile} onDaily={startDaily} onStudy={openStudy} courseConfiguration={courseConfiguration}/>
  }
  const withNavigation = (content: ReactNode) => <AppPracticeNavigationContext.Provider value={navigation}>{content}<OnboardingWizard open={onboardingOpen && !quickAddOpen} sessionKey={onboardingSession} onClose={finishOnboarding} onAdd={openQuickAdd}/><QuickStudyAddPanel open={quickAddOpen} initialType={quickAddType} onClose={() => setQuickAddOpen(false)} onSaved={refreshStudy} onPractice={openAddedStudy}/></AppPracticeNavigationContext.Provider>

  if (studyOpen && studyInitial) return withNavigation(<PageLoadBoundary key="study"><Suspense fallback={<PageLoadingFallback/>}><Study initial={studyInitial.snapshot} initialIssue={studyInitial.issue} writeBlocked={studyInitial.writeBlocked} onExit={() => navigatePage('home')}/></Suspense></PageLoadBoundary>)
  if (session?.mode === 'placement') return <><PageLoadBoundary key="placement"><Suspense fallback={<PageLoadingFallback/>}><PlacementOnboarding questions={PLACEMENT_QUESTIONS} onComplete={completePlacement} onExit={() => navigatePage('home')}/></Suspense></PageLoadBoundary><OnboardingWizard open={onboardingOpen && !quickAddOpen} sessionKey={onboardingSession} onClose={finishOnboarding} onAdd={openQuickAdd}/><QuickStudyAddPanel open={quickAddOpen} initialType={quickAddType} onClose={() => setQuickAddOpen(false)} onSaved={refreshStudy} onPractice={openAddedStudy}/></>

  if (session?.mode === 'sentences') return withNavigation(<PageLoadBoundary key="sentences"><Suspense fallback={<PageLoadingFallback/>}><TypingSentences onExit={() => navigatePage('home')}/></Suspense></PageLoadBoundary>)

  if (session) return withNavigation(<LearnSession key={session.snapshot?.id ?? 'explicit-session'}
    mode={session.mode}
    allWords={words}
    dueWords={session.mode === 'review' ? selectedReviewWords : dueWords}
    newWords={session.mode === 'daily' ? dailyWords : []}
    onExit={() => navigatePage('home')}
    onComplete={handleSessionComplete}
    onRate={recordResult}
    initialSnapshot={session.snapshot}
    reviewReason={session.reviewReason}
    onSessionSnapshot={handleSessionSnapshot}
    onSessionComplete={handleSessionComplete}
    reviewHistory={reviewHistory}
    reviewContextByWordId={session.reviewContextByWordId}
  />)

  if (page === 'home') return withNavigation(<HomePracticeSession snapshot={activeSession} allWords={words} dueWords={words.slice(0, 10)} newWords={[]} onExit={() => navigatePage('my')} onRateInContext={(context, ...args) => recordResult(...args, context)} onSessionSnapshot={snapshot => { if (!activeSession) defaultHomeSessionIdRef.current = snapshot.id; return handleSessionSnapshot(snapshot) }} reviewHistory={reviewHistory} onFinish={mode => { if (mode === 'daily') completeDailySession(); clearStoredActiveSession() }}/>)

  return withNavigation(<><div className="appShell" data-page-theme={page}><Sidebar page={page} onChange={navigatePage} placementProfile={placementProfile} onDaily={startDaily} onStudy={openStudy} courseConfiguration={courseConfiguration}/><main className="mainArea">

    {page === 'words' && <PageLoadBoundary key="words"><Suspense fallback={<PageLoadingFallback/>}><Vocabulary allWords={words} progress={progress} history={reviewHistory}/></Suspense></PageLoadBoundary>}
    {page === 'review' && <PageLoadBoundary key="review"><Suspense fallback={<PageLoadingFallback/>}><Review allWords={words} progress={progress} history={reviewHistory} dueWords={dueWords} readerInteractions={readerInteractions} onStart={startReview} activeSession={activeSession} onResume={() => resumeActiveSession()} onGoReader={() => navigatePage('reader')} onGoWords={() => navigatePage('words')}/></Suspense></PageLoadBoundary>}
    {page === 'reader' && <PageLoadBoundary key="reader"><Suspense fallback={<PageLoadingFallback/>}><Reader allWords={words} progress={progress} interactions={readerInteractions} onInteraction={saveReaderInteraction} onSaveWord={saveReaderWord} onGoReview={openReaderReview} onPersistenceFailure={snapshot => { setUnsavedReaderSnapshot(snapshot); safety.reportWriteFailure(STORAGE_KEYS.readerDocument); setStorageSafetyVersion(value => value + 1) }}/></Suspense></PageLoadBoundary>}
    {page === 'my' && <PageLoadBoundary key="my"><Suspense fallback={<PageLoadingFallback/>}><My allWords={words} progress={progress} reviewHistory={reviewHistory} learningHistory={learningHistory} dailyCount={dailyCount} maxDaily={words.length} placementProfile={placementProfile} onCount={updateDailyCount} onReset={requestReset} onStartToday={startDaily} onGoReader={() => navigatePage('reader')} onRetakePlacement={retakePlacement} onAdjustGoals={updatePlacementGoal} syncSnapshot={syncSnapshot} onSyncDownload={applySyncState} backup={{ getSnapshot: getBackupSnapshot, onApply: applyLocalBackup, onRestore: restoreLocalBackup }}/></Suspense></PageLoadBoundary>}
  </main></div><Modal open={resetConfirmOpen} onClose={() => setResetConfirmOpen(false)} triggerRef={resetTriggerRef} initialFocusRef={resetCancelRef} labelledBy="reset-learning-title" className="confirmationDialog"><h2 id="reset-learning-title">重置学习记录？</h2><p>这会清除 Lexora 与旧版本 English Garden 保存在此浏览器中的学习记录和设置。此操作无法撤销。</p><div className="confirmationActions"><Button ref={resetCancelRef} variant="secondary" type="button" onClick={() => setResetConfirmOpen(false)}>取消</Button><Button variant="destructive" type="button" onClick={resetAll}>重置学习记录</Button></div></Modal></>)
}
