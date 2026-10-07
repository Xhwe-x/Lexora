import { Check, RotateCcw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ChoiceExercise } from '../components/exercise/ChoiceExercise'
import { ExerciseShell } from '../components/exercise/ExerciseShell'
import { IntroExercise } from '../components/exercise/IntroExercise'
import { TypingExercise } from '../components/exercise/TypingExercise'
import { ContextChoiceExercise } from '../components/exercise/ContextChoiceExercise'
import { ClozeExercise } from '../components/exercise/ClozeExercise'
import { ExerciseFeedback } from '../components/feedback/ExerciseFeedback'
import { PracticeControls } from '../components/typing/PracticeControls'
import { usePracticePreferences } from '../components/typing/usePracticePreferences'
import { playTypingSound, prepareTypingSounds } from '../components/typing/typingSounds'
import { useTypingViewport } from '../components/typing/useTypingViewport'
import { Button } from '../components/ui/button'
import { Modal } from '../components/common/Modal'
import type { Word } from '../features/words/types'
import { createChoiceOptions, isTypingCorrect } from '../learning/exercises'
import type { ActiveSessionSnapshot } from '../learning/activeSession'
import { recordSessionAttempt, summarizeSessionResults, type SessionResults } from '../learning/sessionResults'
import { createDailySessionItems, createReviewSessionItems, enqueueRetry, selectNextItem, type ReviewContextByWordId } from '../learning/sessionQueue'
import type { SessionItem, SessionReviewReason } from '../learning/types'
import type { ReviewEvent } from '../learning/reviewHistory'

function buildInitialQueue(mode: 'daily' | 'review', dueWords: Word[], newWords: Word[], reviewReason?: SessionReviewReason, reviewHistory?: ReviewEvent[], reviewContextByWordId?: ReviewContextByWordId) {
  return mode === 'review' ? createReviewSessionItems(dueWords, { reason: reviewReason, history: reviewHistory, contextByWordId: reviewContextByWordId }) : createDailySessionItems(dueWords, newWords)
}

function localDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function LearnSession({ mode, allWords, dueWords, newWords, onExit, onComplete, onRate, initialSnapshot, onSnapshotChange, reviewReason, onSessionSnapshot, onSessionComplete, reviewHistory = [], reviewContextByWordId }: {
  mode: 'daily' | 'review'
  allWords: Word[]
  dueWords: Word[]
  newWords: Word[]
  onExit: () => void
  onComplete?: () => void
  onRate: (word: Word, correct: boolean, item: SessionItem) => void
  initialSnapshot?: ActiveSessionSnapshot
  onSnapshotChange?: (snapshot: ActiveSessionSnapshot | null) => void
  reviewReason?: SessionReviewReason
  /** Compatibility aliases used by the current app integration. */
  onSessionSnapshot?: (snapshot: ActiveSessionSnapshot) => void
  onSessionComplete?: () => void
  reviewHistory?: ReviewEvent[]
  reviewContextByWordId?: ReviewContextByWordId
}) {
  useTypingViewport()
  const preferences = usePracticePreferences()
  const completionHandler = onSessionComplete ?? onComplete
  const initial = useMemo(() => initialSnapshot?.queue ?? buildInitialQueue(mode, dueWords, newWords, reviewReason, reviewHistory, reviewContextByWordId), [initialSnapshot, mode, dueWords, newWords, reviewReason, reviewHistory, reviewContextByWordId])
  const sessionIdRef = useRef(initialSnapshot?.id ?? globalThis.crypto?.randomUUID?.() ?? `session-${Date.now()}`)
  const startedAtRef = useRef(initialSnapshot?.startedAt ?? new Date().toISOString())
  const completionNotifiedRef = useRef(false)
  const waitingButtonRef = useRef<HTMLButtonElement>(null)
  const exitButtonRef = useRef<HTMLButtonElement>(null)
  const exitCancelButtonRef = useRef<HTMLButtonElement>(null)
  const restoredFeedbackIdRef = useRef(initialSnapshot?.pendingFeedback?.itemId)
  const [queue, setQueue] = useState<SessionItem[]>(initial)
  const [coreTotal, setCoreTotal] = useState(() => initialSnapshot?.coreTotal ?? initial.filter(item => item.core).length)
  const [completedCore, setCompletedCore] = useState(() => initialSnapshot?.completedCore ?? 0)
  const [step, setStep] = useState(() => initialSnapshot?.step ?? 0)
  const [lastWordId, setLastWordId] = useState<string | undefined>(() => initialSnapshot?.lastWordId)
  const [answer, setAnswer] = useState('')
  const [selected, setSelected] = useState<string>()
  const [pendingFeedback, setPendingFeedback] = useState<ActiveSessionSnapshot['pendingFeedback']>(() => initialSnapshot?.pendingFeedback)
  const [results, setResults] = useState<SessionResults>(() => initialSnapshot?.results ?? {})
  const [finished, setFinished] = useState(false)
  const [focusedRetry, setFocusedRetry] = useState(false)
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false)

  const current = useMemo(() => selectNextItem(queue, step, lastWordId), [queue, step, lastWordId])
  const word = current ? allWords.find(item => item.id === current.wordId) : undefined
  const options = useMemo(() => word ? createChoiceOptions(word, allWords) : [], [word, allWords])
  const summary = useMemo(() => summarizeSessionResults(results), [results])
  const weakWords = useMemo(() => summary.weakWordIds.map(id => allWords.find(wordItem => wordItem.id === id)).filter((item): item is Word => Boolean(item)), [summary.weakWordIds, allWords])
  const progressLabel = mode === 'daily' ? '今日学习' : reviewReason === 'manual' ? '打字练习' : '本轮复习'

  const publishSnapshot = (nextQueue = queue, nextCoreTotal = coreTotal, nextCompletedCore = completedCore, nextStep = step, nextLastWordId = lastWordId, nextResults = results, nextPendingFeedback = pendingFeedback) => {
    const snapshot: ActiveSessionSnapshot = {
      version: 1,
      id: sessionIdRef.current,
      date: initialSnapshot?.date ?? localDateKey(),
      mode,
      ...(reviewReason ? { reviewReason } : {}),
      queue: nextQueue,
      coreTotal: nextCoreTotal,
      completedCore: nextCompletedCore,
      step: nextStep,
      ...(nextLastWordId ? { lastWordId: nextLastWordId } : {}),
      results: nextResults,
      ...(nextPendingFeedback ? { pendingFeedback: nextPendingFeedback } : {}),
      startedAt: startedAtRef.current,
      updatedAt: new Date().toISOString()
    }
    onSessionSnapshot?.(snapshot)
    onSnapshotChange?.(snapshot)
  }

  useEffect(() => {
    if (!finished && queue.length > 0) publishSnapshot()
  // Persist stable session state only; draft answers are intentionally excluded.
  }, [queue, coreTotal, completedCore, step, lastWordId, results, pendingFeedback, finished])

  useEffect(() => {
    if (queue.length !== 0) return
    setFinished(true)
    onSnapshotChange?.(null)
    if (!completionNotifiedRef.current) {
      completionNotifiedRef.current = true
      completionHandler?.()
    }
  }, [completionHandler, onSnapshotChange, queue.length])

  useEffect(() => {
    if (!current && queue.length > 0) waitingButtonRef.current?.focus()
  }, [current, queue.length])

  const resetAnswerState = () => { setAnswer(''); setSelected(undefined); setPendingFeedback(undefined) }

  const advance = (correct?: boolean) => {
    if (!current) return
    let remaining = queue.filter(item => item.id !== current.id)
    const nextStep = step + 1
    if (correct === false) remaining = enqueueRetry(remaining, current, nextStep)
    const nextCompletedCore = completedCore + (current.core ? 1 : 0)
    setQueue(remaining)
    setCompletedCore(nextCompletedCore)
    setStep(nextStep)
    setLastWordId(current.wordId)
    resetAnswerState()
    publishSnapshot(remaining, coreTotal, nextCompletedCore, nextStep, current.wordId, results, undefined)
    if (remaining.length === 0) setFinished(true)
  }

  const judge = (correct: boolean) => {
    if (!current || !word || pendingFeedback) return
    const nextResults = recordSessionAttempt(results, current, correct)
    onRate(word, correct, current)
    setResults(nextResults)
    const submittedAnswer = current.exerciseType === 'choice' || current.exerciseType === 'context-choice' ? selected : current.exerciseType === 'typing' || current.exerciseType === 'cloze' ? answer : undefined
    const nextPendingFeedback = { itemId: current.id, result: correct ? 'right' as const : 'wrong' as const, ...(submittedAnswer ? { submittedAnswer } : {}) }
    setPendingFeedback(nextPendingFeedback)
    publishSnapshot(queue, coreTotal, completedCore, step, lastWordId, nextResults, nextPendingFeedback)
  }

  const choose = (value: string) => {
    if (!word || pendingFeedback) return
    setSelected(value)
  }

  const submitChoice = () => {
    if (!word || !selected || pendingFeedback) return
    judge(selected === (current?.context?.answer ?? word.en))
  }

  const submitTyping = () => {
    if (!word || !answer.trim() || pendingFeedback) return
    judge(isTypingCorrect(answer, current?.context?.answer ?? word.en))
  }

  const requestExit = () => {
    if (step === 0) onExit()
    else setExitConfirmOpen(true)
  }

  const retryWeakWords = () => {
    if (!weakWords.length) return
    const next = createReviewSessionItems(weakWords, { reason: 'mistake', history: reviewHistory })
    sessionIdRef.current = globalThis.crypto?.randomUUID?.() ?? `session-${Date.now()}`
    startedAtRef.current = new Date().toISOString()
    setQueue(next)
    setCoreTotal(next.filter(item => item.core).length)
    setCompletedCore(0)
    setStep(0)
    setLastWordId(undefined)
    setResults({})
    setFocusedRetry(true)
    setFinished(false)
    resetAnswerState()
  }

  if (finished || (!current && queue.length === 0)) return <ExerciseShell completed={coreTotal} total={coreTotal} onExit={onExit} progressLabel={progressLabel} progressTitle={progressLabel}>
    <section className="sessionSummary exerciseCard">
      <div className="summaryIcon"><Check size={28}/></div>
      <h1>{focusedRetry ? '错词加练完成了' : mode === 'daily' ? '今天这一组完成了' : '本轮复习完成了'}</h1>
      <p className="summaryLead">{completedCore} 个核心步骤已经完成。错误也已经进入后续复习记录，不需要为了数字继续反复刷题。</p>
      <div className="summaryMetrics" aria-label="本轮学习总结">
        <div><strong>{summary.firstPassCorrect}</strong><span>首次答对</span></div>
        <div><strong>{summary.wordsWithErrors}</strong><span>曾答错</span></div>
        <div><strong>{summary.retryAttempts}</strong><span>已重试</span></div>
      </div>
      {weakWords.length > 0 && <div className="summaryWeak"><span>需要再留意</span><p lang="en">{weakWords.slice(0, 5).map(item => item.en).join('、')}</p></div>}
      <div className="summaryActions"><Button className="sessionPrimary" onClick={onExit}>返回今日</Button>{weakWords.length > 0 && <Button variant="secondary" className="summaryRetry" onClick={retryWeakWords}><RotateCcw size={16}/>再练错词</Button>}</div>
    </section>
  </ExerciseShell>

  if (!current) return <ExerciseShell completed={completedCore} total={coreTotal} onExit={requestExit} progressLabel={progressLabel} progressTitle={progressLabel}>
    <section className="sessionWaiting exerciseCard" aria-live="polite">
      <span className="exerciseKicker">稍后再练</span>
      <h1>下一步正在准备。</h1>
      <p>错词会在合适的步骤再次出现。</p>
      <Button ref={waitingButtonRef} className="sessionPrimary" type="button" aria-keyshortcuts="Enter" onClick={() => { setStep(value => value + 1); setLastWordId(undefined) }}>继续 <kbd>Enter</kbd></Button>
    </section>
  </ExerciseShell>

  if (!word) return <ExerciseShell completed={completedCore} total={coreTotal} onExit={requestExit} progressLabel={progressLabel} progressTitle={progressLabel}>
    <section className="sessionWaiting exerciseCard" aria-live="polite"><span className="exerciseKicker">内容不可用</span><h1>这组内容已更新。</h1><p>当前词条暂时无法加载，请返回后重新开始。</p><Button className="sessionPrimary" type="button" onClick={onExit}>返回今日</Button></section>
  </ExerciseShell>

  const feedback = pendingFeedback?.itemId === current.id ? pendingFeedback.result : undefined
  const submittedAnswer = feedback ? pendingFeedback?.submittedAnswer : current.exerciseType === 'choice' || current.exerciseType === 'context-choice' ? selected : current.exerciseType === 'typing' || current.exerciseType === 'cloze' ? answer : undefined
  const playInputSound = (sound: 'key' | 'backspace') => { if (preferences.soundEnabled && preferences.soundVolume > 0) playTypingSound(sound, preferences.soundVolume) }

  return <><ExerciseShell completed={completedCore} total={coreTotal} onExit={requestExit} exitButtonRef={exitButtonRef} progressLabel={progressLabel} progressTitle={progressLabel}>
    <div className={`exerciseWithFeedback ${feedback ? 'hasFeedback' : ''}`} onPointerDownCapture={() => { if (preferences.soundEnabled) prepareTypingSounds() }}>
      <div className="sessionPracticeControls"><PracticeControls soundEnabled={preferences.soundEnabled} soundVolume={preferences.soundVolume} onSoundEnabledChange={preferences.setSoundEnabled} onSoundVolumeChange={preferences.setSoundVolume} showInputMode={false}/></div>
      {current.exerciseType === 'intro' && <IntroExercise word={word} onContinue={() => advance()}/>}
      {current.exerciseType === 'choice' && <ChoiceExercise word={word} options={options} selected={selected} disabled={Boolean(feedback)} onSelect={choose} onSubmit={submitChoice}/>}
      {current.exerciseType === 'typing' && <TypingExercise word={word} value={answer} disabled={Boolean(feedback)} onChange={setAnswer} onSubmit={submitTyping} onSound={playInputSound}/>}
      {current.exerciseType === 'context-choice' && current.context && <ContextChoiceExercise word={word} context={current.context} options={options} selected={selected} disabled={Boolean(feedback)} onSelect={choose} onSubmit={submitChoice}/>}
      {current.exerciseType === 'cloze' && current.context && <ClozeExercise word={word} context={current.context} value={answer} disabled={Boolean(feedback)} onChange={setAnswer} onSubmit={submitTyping} onSound={playInputSound}/>}
      {feedback && <ExerciseFeedback result={feedback} word={word} submittedAnswer={submittedAnswer} item={current} onContinue={() => advance(feedback === 'right')} soundEnabled={preferences.soundEnabled} soundVolume={preferences.soundVolume} suppressSound={restoredFeedbackIdRef.current === current.id}/>}
    </div>
  </ExerciseShell>
  <Modal open={exitConfirmOpen} onClose={() => setExitConfirmOpen(false)} triggerRef={exitButtonRef} initialFocusRef={exitCancelButtonRef} ariaLabel="确认退出学习" className="sessionExitDialog">
    <h2>退出当前学习？</h2>
    <p>已提交的学习记录会保留。</p>
    <div className="sessionExitDialogActions"><Button ref={exitCancelButtonRef} variant="secondary" type="button" onClick={() => setExitConfirmOpen(false)}>继续学习</Button><Button type="button" onClick={onExit}>退出学习</Button></div>
  </Modal></>
}
