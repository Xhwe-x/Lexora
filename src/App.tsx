import { useEffect, useMemo, useRef, useState } from 'react'
import { Sidebar, type Page } from './components/Sidebar'
import { Vocabulary } from './pages/Vocabulary'
import { Review } from './components/Review'
import { Reader } from './components/Reader'
import { PlacementOnboarding } from './components/PlacementOnboarding'
import { Home } from './pages/Home'
import { Study } from './pages/Study'
import { loadStudy, saveStudy, type StudyLoad } from './features/study/storage'
import { makeStudyId, mergeStudyEntries, type StudyEntry } from './features/study/library'
import { sentenceLessons } from './features/sentences/data'
import { TypingSentences } from './pages/TypingSentences'
import { LearnSession } from './pages/LearnSession'
import type { PracticeEvidence } from './learning/practiceEvidence'
import { My } from './pages/My'
import { words } from './data/words'
import { clampDailyCount, getDueWords, rateWord, type WordSessionSource } from './features/words/scheduler'
import type { Word, WordProgress } from './features/words/types'
import { upsertReaderInteraction, type ReaderWordInteraction } from './features/reader/state'
import type { SessionItem, SessionReviewReason } from './learning/types'
import type { ReviewContextByWordId } from './learning/sessionQueue'
import { appendReviewEvent, type ReviewEvent } from './learning/reviewHistory'
import { recordLearningDay, type LearningDayRecord } from './learning/learningHistory'
import { getPlacementQuestions, isPlacementProfile, type PlacementGoal, type PlacementProfile } from './learning/placement'
import { loadJson, loadMigratedJson, saveJson, todayKey } from './lib/storage'
import { STORAGE_KEYS } from './lib/storageKeys'
import type { SyncState } from './features/sync/client'
import { parseSyncState } from './features/sync/schema'
import { reconcileDailyState, type DailyCompletion, type DailyPlan } from './learning/dailyState'
import { clearActiveSession, restoreActiveSession, saveActiveSession, type ActiveSessionSnapshot } from './learning/activeSession'
import { getTypingPool, type TypingLevel } from './features/typing/pool'
import { Modal } from './components/common/Modal'
import { Button } from './components/ui/button'
import { applyBackup, readBackupSnapshot, restoreBackupRecovery, type BackupApplyMode, type BackupFile } from './features/backup'

const LEGACY_PROGRESS_KEY = 'english-garden:word-progress'
const LEGACY_SETTINGS_KEY = 'english-garden:settings'
const LEGACY_DAILY_PLAN_KEY = 'english-garden:daily-plan'
const PLACEMENT_QUESTIONS = getPlacementQuestions()

type SettingsState = { dailyCount: number }
type SessionState = { mode: 'daily' | 'review'; wordIds?: string[]; reviewReason?: SessionReviewReason; reviewContextByWordId?: ReviewContextByWordId; snapshot?: ActiveSessionSnapshot } | { mode: 'placement' } | { mode: 'sentences' } | null
const KNOWN_WORD_IDS = new Set(words.map(word => word.id))

export default function App() {
  const [page, setPage] = useState<Page>('home')
  const [session, setSession] = useState<SessionState>(null)
  const [studyOpen, setStudyOpen] = useState(false)
  const [studyInitial, setStudyInitial] = useState<StudyLoad | null>(null)
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false)
  const resetTriggerRef = useRef<HTMLButtonElement>(null)
  const resetCancelRef = useRef<HTMLButtonElement>(null)
  const [clockNow, setClockNow] = useState(() => new Date())
  const [placementProfile, setPlacementProfile] = useState<PlacementProfile | null>(() => {
    const stored = loadJson<unknown>(STORAGE_KEYS.placementProfile, null)
    return isPlacementProfile(stored) ? stored : null
  })
  const [progress, setProgress] = useState<Record<string, WordProgress>>(() => loadMigratedJson(STORAGE_KEYS.progress, LEGACY_PROGRESS_KEY, {}))
  const [settings, setSettings] = useState<SettingsState>(() => loadMigratedJson(STORAGE_KEYS.settings, LEGACY_SETTINGS_KEY, { dailyCount: 8 }))
  const [reviewHistory, setReviewHistory] = useState<ReviewEvent[]>(() => loadJson(STORAGE_KEYS.reviewHistory, []))
  const [learningHistory, setLearningHistory] = useState<LearningDayRecord[]>(() => loadJson(STORAGE_KEYS.learningHistory, []))
  const [readerInteractions, setReaderInteractions] = useState<ReaderWordInteraction[]>(() => loadJson(STORAGE_KEYS.readerInteractions, []))
  const dailyCount = clampDailyCount(settings.dailyCount, words.length)
  const readerPriorityIds = useMemo(() => readerInteractions.filter(item => item.savedToVocabulary && item.wordId).map(item => item.wordId!), [readerInteractions])
  const [initialDailyState] = useState(() => {
    const reconciled = reconcileDailyState({
      now: new Date(),
      plan: loadMigratedJson<unknown>(STORAGE_KEYS.dailyPlan, LEGACY_DAILY_PLAN_KEY, null),
      completion: loadJson<unknown>(STORAGE_KEYS.dailyCompletion, null),
      dailyCount,
      progress,
      readerPriorityIds,
      placementProfile,
      allWords: words
    })
    saveJson(STORAGE_KEYS.dailyPlan, reconciled.plan)
    saveJson(STORAGE_KEYS.dailyCompletion, reconciled.completion)
    return reconciled
  })
  const [dailyPlan, setDailyPlan] = useState<DailyPlan>(() => initialDailyState.plan)
  const [dailyCompletion, setDailyCompletion] = useState<DailyCompletion>(() => initialDailyState.completion)
  const [activeSession, setActiveSession] = useState<ActiveSessionSnapshot | null>(() => {
    const restored = restoreActiveSession(loadJson<unknown>(STORAGE_KEYS.activeSession, null), new Date(), KNOWN_WORD_IDS)
    if (!restored) clearActiveSession(localStorage)
    return restored
  })

  useEffect(() => {
    const updateClock = () => setClockNow(new Date())
    const timer = window.setInterval(updateClock, 60_000)
    document.addEventListener('visibilitychange', updateClock)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', updateClock) }
  }, [])

  useEffect(() => {
    const reconciled = reconcileDailyState({ now: clockNow, plan: dailyPlan, completion: dailyCompletion, dailyCount, progress, readerPriorityIds, placementProfile, allWords: words })
    if (!reconciled.changed) return
    if (reconciled.plan !== dailyPlan) setDailyPlan(reconciled.plan)
    if (reconciled.completion !== dailyCompletion) setDailyCompletion(reconciled.completion)
    saveJson(STORAGE_KEYS.dailyPlan, reconciled.plan)
    saveJson(STORAGE_KEYS.dailyCompletion, reconciled.completion)
  }, [clockNow, dailyCompletion, dailyCount, dailyPlan, placementProfile, progress, readerPriorityIds])

  useEffect(() => {
    if (!activeSession) return
    if (restoreActiveSession(activeSession, clockNow, KNOWN_WORD_IDS)) return
    clearActiveSession(localStorage)
    setActiveSession(null)
    if (session?.mode === 'daily') setSession(null)
  }, [activeSession, clockNow, session])

  const dailyWords = useMemo(() => dailyPlan.wordIds.map(id => words.find(word => word.id === id)).filter((word): word is Word => Boolean(word)), [dailyPlan])
  const dueWords = useMemo(() => getDueWords(words, progress, clockNow), [clockNow, progress])
  const storedReaderDocument = loadJson<unknown>(STORAGE_KEYS.readerDocument, undefined)
  const storedReaderReviewPack = loadJson<unknown>(STORAGE_KEYS.readerReviewPack, undefined)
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
    ...(storedReaderDocument && typeof storedReaderDocument === 'object' && !Array.isArray(storedReaderDocument) ? { readerDocument: storedReaderDocument } : {}),
    ...(storedReaderReviewPack !== undefined ? { readerReviewPack: storedReaderReviewPack } : {}),
    activeSession
  }), [activeSession, dailyCompletion, dailyPlan, learningHistory, page, placementProfile, progress, readerInteractions, reviewHistory, settings, storedReaderDocument, storedReaderReviewPack])
  const today = todayKey(clockNow)
  const completedToday = dailyCompletion.date === today && dailyCompletion.completed
  const selectedReviewWords = useMemo(() => {
    if (!session || session.mode !== 'review' || !session.wordIds?.length) return dueWords
    return session.wordIds.map(id => words.find(word => word.id === id)).filter((word): word is Word => Boolean(word))
  }, [session, dueWords])

  const persistProgress = (updater: (prev: Record<string, WordProgress>) => Record<string, WordProgress>) => {
    setProgress(prev => { const next = updater(prev); saveJson(STORAGE_KEYS.progress, next); return next })
  }

  const recordLearning = (delta: Parameters<typeof recordLearningDay>[2]) => {
    setLearningHistory(prev => { const next = recordLearningDay(prev, todayKey(clockNow), delta); saveJson(STORAGE_KEYS.learningHistory, next); return next })
  }

  const recordResult = (word: Word, correct: boolean, item: SessionItem, evidence?: PracticeEvidence) => {
    // Reader review enters through the practice queue so its history remains
    // distinguishable from scheduled review. It is still a real SRS handoff,
    // unlike an ad-hoc manual practice run, so successful answers must schedule
    // the word's next review.
    const isLegacyManualRetry = item.source === 'retry' && item.reviewReason === undefined && session?.mode === 'review' && session.reviewReason === 'manual'
    const isManualPractice = (
      (item.source === 'practice' && item.reviewReason === 'manual') ||
      (item.source === 'retry' && (item.reviewReason === 'manual' || isLegacyManualRetry))
    )
    if (!isManualPractice) {
      const rateSource: WordSessionSource = item.source === 'retry' ? 'retry' : item.reviewReason === 'reader' || item.source === 'scheduled-review' || item.source === 'due' || item.source === 'new' ? 'scheduled-review' : 'practice'
      persistProgress(prev => ({ ...prev, [word.id]: rateWord(prev[word.id], correct, clockNow, rateSource) }))
    }
    setReviewHistory(prev => {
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
      const next = appendReviewEvent(prev, event)
      saveJson(STORAGE_KEYS.reviewHistory, next)
      return next
    })
    recordLearning({ coreExercises: item.core ? 1 : 0, reviewEvents: item.source === 'new' ? 0 : 1, learnedWordId: item.source === 'new' && correct ? word.id : undefined })
  }

  const updateSettings = (patch: Partial<SettingsState>) => {
    setSettings(prev => { const next = { ...prev, ...patch }; saveJson(STORAGE_KEYS.settings, next); return next })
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
    setDailyPlan(reconciled.plan)
    saveJson(STORAGE_KEYS.dailyPlan, reconciled.plan)
    if (reconciled.completion !== dailyCompletion) {
      setDailyCompletion(reconciled.completion)
      saveJson(STORAGE_KEYS.dailyCompletion, reconciled.completion)
    }
  }

  const completeDailySession = () => {
    const completion = { date: todayKey(clockNow), completed: true }
    setDailyCompletion(completion)
    saveJson(STORAGE_KEYS.dailyCompletion, completion)
  }

  const saveReaderInteraction = (interaction: ReaderWordInteraction) => {
    setReaderInteractions(prev => { const next = upsertReaderInteraction(prev, interaction); saveJson(STORAGE_KEYS.readerInteractions, next); return next })
  }

  const saveReaderWord = (word: Word, interaction: ReaderWordInteraction) => {
    saveReaderInteraction({ ...interaction, savedToVocabulary: true, wordId: word.id })
    recordLearning({ readerWordId: word.id })
    if (completedToday || (progress[word.id] && progress[word.id].status !== 'new')) return
    setDailyPlan(prev => {
      if (prev.date !== todayKey(clockNow) || prev.wordIds.includes(word.id)) return prev
      const plan = { ...prev, wordIds: [word.id, ...prev.wordIds.filter(id => id !== word.id)].slice(0, dailyCount) }
      saveJson(STORAGE_KEYS.dailyPlan, plan)
      return plan
    })
  }

  const clearStoredActiveSession = () => {
    clearActiveSession(localStorage)
    setActiveSession(null)
  }

  const retakePlacement = () => {
    clearStoredActiveSession()
    setSession({ mode: 'placement' })
  }

  const startReview = (wordIds?: string[], reviewReason: SessionReviewReason = 'manual', reviewContextByWordId?: ReviewContextByWordId) => {
    const validIds = wordIds?.filter(id => words.some(word => word.id === id))
    clearStoredActiveSession()
    setSession({ mode: 'review', wordIds: validIds?.length ? validIds : undefined, reviewReason, reviewContextByWordId })
  }

  const startTyping = (mode: 'words' | 'sentences', level: TypingLevel, count: number, groupIndex = 0) => {
    const safeCount = Math.max(1, count)
    const pool = getTypingPool(words, level)
    const safeGroup = Math.max(0, Math.min(groupIndex, Math.max(0, Math.ceil(pool.length / safeCount) - 1)))
    const selected = pool.slice(safeGroup * safeCount, safeGroup * safeCount + safeCount)
    const incoming: StudyEntry[] = mode === 'sentences'
      ? sentenceLessons.map(lesson => ({ id: makeStudyId(), type: 'sentence', en: lesson.en, zh: lesson.cn }))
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
  }

  const openStudy = () => { setStudyInitial(loadStudy()); setStudyOpen(true) }

  const openReaderReview = (wordIds?: string[], contextByWordId?: ReviewContextByWordId) => {
    const validIds = wordIds?.filter(id => words.some(word => word.id === id))
    const validContextByWordId = validIds?.reduce<ReviewContextByWordId>((contexts, wordId) => {
      const context = contextByWordId?.[wordId]
      if (context && typeof context.sentence === 'string' && typeof context.answer === 'string') contexts[wordId] = context
      return contexts
    }, {})
    if (validIds?.length) startReview(validIds, 'reader', validContextByWordId)
    else setPage('review')
  }

  const handleSessionSnapshot = (snapshot: ActiveSessionSnapshot) => {
    const restored = restoreActiveSession(snapshot, clockNow, KNOWN_WORD_IDS)
    if (!restored) return false
    try { if (!saveActiveSession(localStorage, restored)) return false } catch { return false }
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
    saveJson(STORAGE_KEYS.syncBackup, syncSnapshot)
    if (parsed.progress !== undefined) { setProgress(parsed.progress as Record<string, WordProgress>); saveJson(STORAGE_KEYS.progress, parsed.progress) }
    if (parsed.settings !== undefined) { setSettings(parsed.settings as SettingsState); saveJson(STORAGE_KEYS.settings, parsed.settings) }
    if (parsed.dailyPlan !== undefined) { setDailyPlan(parsed.dailyPlan as DailyPlan); saveJson(STORAGE_KEYS.dailyPlan, parsed.dailyPlan) }
    if (parsed.dailyCompletion !== undefined) { setDailyCompletion(parsed.dailyCompletion as DailyCompletion); saveJson(STORAGE_KEYS.dailyCompletion, parsed.dailyCompletion) }
    if (parsed.reviewHistory !== undefined) { setReviewHistory(parsed.reviewHistory as ReviewEvent[]); saveJson(STORAGE_KEYS.reviewHistory, parsed.reviewHistory) }
    if (parsed.learningHistory !== undefined) { setLearningHistory(parsed.learningHistory as LearningDayRecord[]); saveJson(STORAGE_KEYS.learningHistory, parsed.learningHistory) }
    if (parsed.readerInteractions !== undefined) { setReaderInteractions(parsed.readerInteractions as ReaderWordInteraction[]); saveJson(STORAGE_KEYS.readerInteractions, parsed.readerInteractions) }
    if (parsed.placementProfile !== undefined) {
      if (parsed.placementProfile === null) localStorage.removeItem(STORAGE_KEYS.placementProfile)
      else if (isPlacementProfile(parsed.placementProfile)) { setPlacementProfile(parsed.placementProfile); saveJson(STORAGE_KEYS.placementProfile, parsed.placementProfile) }
    }
    if (parsed.readerDocument !== undefined) saveJson(STORAGE_KEYS.readerDocument, parsed.readerDocument)
    if (parsed.readerReviewPack !== undefined) {
      if (parsed.readerReviewPack === null) localStorage.removeItem(STORAGE_KEYS.readerReviewPack)
      else saveJson(STORAGE_KEYS.readerReviewPack, parsed.readerReviewPack)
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
    saveJson(STORAGE_KEYS.placementProfile, nextProfile)
    if (activeSession || session) return
    if (!completedToday) {
      const reconciled = reconcileDailyState({ now: clockNow, plan: null, completion: dailyCompletion, dailyCount, progress, readerPriorityIds, placementProfile: nextProfile, allWords: words })
      setDailyPlan(reconciled.plan)
      saveJson(STORAGE_KEYS.dailyPlan, reconciled.plan)
    }
  }

  const resumeActiveSession = (snapshot = activeSession) => {
    if (!snapshot) return
    setSession({ mode: snapshot.mode, wordIds: snapshot.queue.map(item => item.wordId), reviewReason: snapshot.reviewReason, snapshot })
  }

  const startDaily = () => {
    if (activeSession?.mode === 'daily') {
      resumeActiveSession(activeSession)
      return
    }
    clearStoredActiveSession()
    setSession(placementProfile ? { mode: 'daily', reviewReason: 'scheduled' } : { mode: 'placement' })
  }

  const completePlacement = (profile: PlacementProfile) => {
    const reconciled = reconcileDailyState({ now: clockNow, plan: null, completion: null, dailyCount, progress, readerPriorityIds, placementProfile: profile, allWords: words })
    setPlacementProfile(profile)
    saveJson(STORAGE_KEYS.placementProfile, profile)
    setDailyPlan(reconciled.plan)
    saveJson(STORAGE_KEYS.dailyPlan, reconciled.plan)
    setDailyCompletion(reconciled.completion)
    saveJson(STORAGE_KEYS.dailyCompletion, reconciled.completion)
    setSession({ mode: 'daily', reviewReason: 'scheduled' })
    setPage('home')
  }

  const resetAll = () => {
    ;[...Object.values(STORAGE_KEYS), LEGACY_PROGRESS_KEY, LEGACY_SETTINGS_KEY, LEGACY_DAILY_PLAN_KEY].forEach(key => localStorage.removeItem(key))
    location.reload()
  }

  const requestReset = (trigger: HTMLButtonElement) => {
    resetTriggerRef.current = trigger
    setResetConfirmOpen(true)
  }

  if (studyOpen && studyInitial) return <Study initial={studyInitial.snapshot} initialIssue={studyInitial.issue} writeBlocked={studyInitial.writeBlocked} onExit={() => setStudyOpen(false)}/>
  if (session?.mode === 'placement') return <PlacementOnboarding questions={PLACEMENT_QUESTIONS} onComplete={completePlacement} onExit={() => setSession(null)}/>

  if (session?.mode === 'sentences') return <TypingSentences onExit={() => { setSession(null); setPage('home') }}/>

  if (session) return <LearnSession
    mode={session.mode}
    allWords={words}
    dueWords={session.mode === 'review' ? selectedReviewWords : dueWords}
    newWords={session.mode === 'daily' ? dailyWords : []}
    onExit={() => { setSession(null); setPage('home') }}
    onComplete={handleSessionComplete}
    onRate={recordResult}
    initialSnapshot={session.snapshot}
    reviewReason={session.reviewReason}
    onSessionSnapshot={handleSessionSnapshot}
    onSessionComplete={handleSessionComplete}
    reviewHistory={reviewHistory}
    reviewContextByWordId={session.reviewContextByWordId}
  />

  return <><div className={`appShell${page === 'home' ? ' appShell--home' : ''}`} data-page-theme={page}><Sidebar page={page} onChange={setPage} placementProfile={placementProfile}/><main className="mainArea">
    {page === 'home' && <Home now={clockNow} dueCount={dueWords.length} newWords={dailyWords} progress={progress} reviewHistory={reviewHistory} learningHistory={learningHistory} completedToday={completedToday} placementProfile={placementProfile} activeSession={activeSession} onResume={() => resumeActiveSession()} onStart={startDaily} onReview={() => dueWords.length > 0 ? startReview(dueWords.map(word => word.id), 'scheduled') : setPage('review')} onSettings={() => setPage('my')} onGoWords={() => setPage('words')} onGoReader={() => setPage('reader')} onGoReview={() => setPage('review')} onGoMy={() => setPage('my')} onStudy={openStudy} onStartTyping={startTyping} allWords={words}/>}
    {page === 'words' && <Vocabulary allWords={words} progress={progress} history={reviewHistory}/>}
    {page === 'review' && <Review allWords={words} progress={progress} history={reviewHistory} dueWords={dueWords} readerInteractions={readerInteractions} onStart={startReview} activeSession={activeSession} onResume={() => resumeActiveSession()} onGoReader={() => setPage('reader')} onGoWords={() => setPage('words')}/>}
    {page === 'reader' && <Reader allWords={words} progress={progress} interactions={readerInteractions} onInteraction={saveReaderInteraction} onSaveWord={saveReaderWord} onGoReview={openReaderReview}/>}
    {page === 'my' && <My allWords={words} progress={progress} reviewHistory={reviewHistory} learningHistory={learningHistory} dailyCount={dailyCount} maxDaily={words.length} placementProfile={placementProfile} onCount={updateDailyCount} onReset={requestReset} onStartToday={startDaily} onGoReader={() => setPage('reader')} onRetakePlacement={retakePlacement} onAdjustGoals={updatePlacementGoal} syncSnapshot={syncSnapshot} onSyncDownload={applySyncState} backup={{ getSnapshot: getBackupSnapshot, onApply: applyLocalBackup, onRestore: restoreLocalBackup }}/>}
  </main></div><Modal open={resetConfirmOpen} onClose={() => setResetConfirmOpen(false)} triggerRef={resetTriggerRef} initialFocusRef={resetCancelRef} labelledBy="reset-learning-title" className="confirmationDialog"><h2 id="reset-learning-title">重置学习记录？</h2><p>这会清除 Lexora 与旧版本 English Garden 保存在此浏览器中的学习记录和设置。此操作无法撤销。</p><div className="confirmationActions"><Button ref={resetCancelRef} variant="secondary" type="button" onClick={() => setResetConfirmOpen(false)}>取消</Button><Button variant="destructive" type="button" onClick={resetAll}>重置学习记录</Button></div></Modal></>
}
