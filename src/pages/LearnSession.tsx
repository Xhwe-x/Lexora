import { Check, RotateCcw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ChoiceExercise } from '../components/exercise/ChoiceExercise'
import { ExerciseShell } from '../components/exercise/ExerciseShell'
import { IntroExercise } from '../components/exercise/IntroExercise'
import { WordTypingInput } from '../components/typing/WordTypingInput'
import { ContextChoiceExercise } from '../components/exercise/ContextChoiceExercise'
import { ClozeExercise } from '../components/exercise/ClozeExercise'
import { ExerciseFeedback } from '../components/feedback/ExerciseFeedback'
import { PracticeControls } from '../components/typing/PracticeControls'
import { usePracticePreferences } from '../components/typing/usePracticePreferences'
import { playTypingSound, prepareTypingSounds, setTypingFeedbackSoundEnabled, setTypingSoundEnabled, setTypingSoundVolume, type TypingSound } from '../components/typing/typingSounds'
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
import { ASSIST_LABELS, isPracticeEvidence, makePracticeEvidence, mergeUsedAssists, type AssistKind, type CurrentAssistance, type PracticeEvidence } from '../learning/practiceEvidence'
import { setSpeechRate } from '../lib/speech'
import type { ImmersiveAttemptMeta } from '../components/typing/SentenceTyper'
import type { AttemptResult } from '../features/typing/attemptResult'
import { ImmersivePracticeLayout } from '../components/typing/ImmersivePracticeLayout'
import { WordPracticeFeedback } from '../components/typing/WordPracticeFeedback'
import { todayKey } from '../lib/calendar'

function buildInitialQueue(mode: 'daily' | 'review', dueWords: Word[], newWords: Word[], reviewReason?: SessionReviewReason, reviewHistory?: ReviewEvent[], reviewContextByWordId?: ReviewContextByWordId) {
  return mode === 'review' ? createReviewSessionItems(dueWords, { reason: reviewReason, history: reviewHistory, contextByWordId: reviewContextByWordId }) : createDailySessionItems(dueWords, newWords)
}

function manualAssistLabel(event: ReviewEvent) {
  const hasEvidence = event.assists !== undefined || event.independent !== undefined || event.revealed !== undefined
  if (!hasEvidence) return '未记录'
  const evidence = { assists: event.assists, independent: event.independent, revealed: event.revealed }
  if (!isPracticeEvidence(evidence) || (event.result !== 'pass' && event.result !== 'fail')
    || evidence.independent !== (event.result === 'pass' && evidence.assists.length === 0 && !evidence.revealed)) return '辅助详情不可用'
  if (evidence.revealed) return '已显示答案'
  if (evidence.assists.length > 0) return `使用辅助：${evidence.assists.map(assist => ASSIST_LABELS[assist]).join('、')}`
  return evidence.independent ? '独立' : '未使用辅助'
}

export function LearnSession({ mode, allWords, dueWords, newWords, onExit, onDiscard, nextGroup, manualGroupSelected = false, onComplete, onRate, initialSnapshot, onSnapshotChange, reviewReason = initialSnapshot?.reviewReason, onSessionSnapshot, onSessionComplete, reviewHistory = [], reviewContextByWordId }: {
  mode: 'daily' | 'review'
  allWords: Word[]
  dueWords: Word[]
  newWords: Word[]
  onExit: () => void
  onDiscard?: () => void
  nextGroup?: { number: number; start: () => void }
  manualGroupSelected?: boolean
  onComplete?: () => void
  onRate: (word: Word, correct: boolean, item: SessionItem, evidence?: PracticeEvidence) => void
  initialSnapshot?: ActiveSessionSnapshot
  onSnapshotChange?: (snapshot: ActiveSessionSnapshot | null) => void | boolean
  reviewReason?: SessionReviewReason
  /** Compatibility aliases used by the current app integration. */
  onSessionSnapshot?: (snapshot: ActiveSessionSnapshot) => void | boolean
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
  const exitButtonRef = useRef<HTMLButtonElement>(null)
  const exitCancelButtonRef = useRef<HTMLButtonElement>(null)
  const restoredFeedbackIdRef = useRef(initialSnapshot?.pendingFeedback?.itemId)
  const [queue, setQueue] = useState<SessionItem[]>(initial)
  const [coreTotal, setCoreTotal] = useState(() => initialSnapshot?.coreTotal ?? initial.filter(item => item.core).length)
  const [completedCore, setCompletedCore] = useState(() => initialSnapshot?.completedCore ?? 0)
  const [savedStep, setStep] = useState(() => initialSnapshot?.step ?? 0)
  // A retry gap is spacing between other exercises, never an extra user action.
  const step = queue.length ? Math.max(savedStep, Math.min(...queue.map(item => item.earliestStep))) : savedStep
  const [lastWordId, setLastWordId] = useState<string | undefined>(() => initialSnapshot?.lastWordId)
  const [answer, setAnswer] = useState('')
  const [selected, setSelected] = useState<string>()
  const [pendingFeedback, setPendingFeedback] = useState<ActiveSessionSnapshot['pendingFeedback']>(() => initialSnapshot?.pendingFeedback)
  const [results, setResults] = useState<SessionResults>(() => initialSnapshot?.results ?? {})
  const [finished, setFinished] = useState(false)
  const [focusedRetry, setFocusedRetry] = useState(false)
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false)
  const [inputError, setInputError] = useState('')
  const [currentAssistance, setCurrentAssistance] = useState<CurrentAssistance | undefined>(() => initialSnapshot?.currentAssistance)
  const assistanceRef = useRef<CurrentAssistance | undefined>(initialSnapshot?.currentAssistance)
  const immersiveAttemptRef = useRef<ImmersiveAttemptMeta | undefined>(undefined)
  const sessionDateRef = useRef(initialSnapshot?.date ?? todayKey())
  const frozenQueue = useRef(initial)
  const outcomeRef = useRef<{ itemId: string; correct: boolean; results: SessionResults } | undefined>(initialSnapshot?.pendingFeedback ? { itemId: initialSnapshot.pendingFeedback.itemId, correct: initialSnapshot.pendingFeedback.result === 'right', results: initialSnapshot.results } : undefined)

  useEffect(() => {
    setTypingSoundEnabled(preferences.soundEnabled)
    setTypingSoundVolume(preferences.soundVolume)
    setTypingFeedbackSoundEnabled(preferences.feedbackSoundEnabled)
    setSpeechRate(preferences.speechRate)
  }, [preferences.feedbackSoundEnabled, preferences.soundEnabled, preferences.soundVolume, preferences.speechRate])

  const current = useMemo(() => selectNextItem(queue, step, lastWordId), [queue, step, lastWordId])
  const word = current ? allWords.find(item => item.id === current.wordId) : undefined
  const options = useMemo(() => word ? createChoiceOptions(word, allWords) : [], [word, allWords])
  const summary = useMemo(() => summarizeSessionResults(results), [results])
  const weakWords = useMemo(() => summary.weakWordIds.map(id => allWords.find(wordItem => wordItem.id === id)).filter((item): item is Word => Boolean(item)), [summary.weakWordIds, allWords])
  const manualRecent = useMemo(() => reviewReason === 'manual' ? reviewHistory.filter(event => event.reviewReason === 'manual').slice(-8).reverse() : [], [reviewHistory, reviewReason])
  const manualAttemptEntries = manualRecent.length > 0 ? <dl>{manualRecent.map(event => { const loggedWord = allWords.find(item => item.id === event.wordId); return <div key={event.id}><dt lang="en">{loggedWord?.en ?? event.wordId}</dt><dd>{event.result === 'pass' ? '答对' : '未答对'} · {manualAssistLabel(event)}</dd></div> })}</dl> : null
  const manualLog = manualAttemptEntries ? <details className="manualAttemptLog"><summary>最近手动作答</summary>{manualAttemptEntries}</details> : null
  const progressLabel = mode === 'daily' ? '今日学习' : reviewReason === 'manual' ? '打字练习' : '本轮复习'

  const publishSnapshot = (nextQueue = queue, nextCoreTotal = coreTotal, nextCompletedCore = completedCore, nextStep = step, nextLastWordId = lastWordId, nextResults = results, nextPendingFeedback: ActiveSessionSnapshot['pendingFeedback'] | null = pendingFeedback, nextAssistance: CurrentAssistance | null = currentAssistance ?? null) => {
    const snapshot: ActiveSessionSnapshot = {
      version: 1,
      id: sessionIdRef.current,
      date: sessionDateRef.current,
      mode,
      ...(reviewReason ? { reviewReason } : {}),
      queue: nextQueue,
      coreTotal: nextCoreTotal,
      completedCore: nextCompletedCore,
      step: nextStep,
      ...(nextLastWordId ? { lastWordId: nextLastWordId } : {}),
      results: nextResults,
      ...(nextAssistance ? { currentAssistance: nextAssistance } : {}),
      ...(nextPendingFeedback ? { pendingFeedback: nextPendingFeedback } : {}),
      startedAt: startedAtRef.current,
      updatedAt: new Date().toISOString()
    }
    try {
      if (onSessionSnapshot?.(snapshot) === false || onSnapshotChange?.(snapshot) === false) return false
      return true
    } catch { return false }
  }

  useEffect(() => {
    if (reviewReason === 'manual' && !initialSnapshot && !manualGroupSelected && !focusedRetry && !currentAssistance && !pendingFeedback && !step) return
    if (!finished && queue.length > 0) publishSnapshot()
  // Persist stable session state only; draft answers are intentionally excluded.
  }, [queue, coreTotal, completedCore, step, lastWordId, results, pendingFeedback, currentAssistance, finished, manualGroupSelected, focusedRetry])

  useEffect(() => {
    if (queue.length !== 0) return
    setFinished(true)
    onSnapshotChange?.(null)
    if (!completionNotifiedRef.current) {
      completionNotifiedRef.current = true
      completionHandler?.()
    }
  }, [completionHandler, onSnapshotChange, queue.length])

  const resetAnswerState = () => { setAnswer(''); setSelected(undefined); setPendingFeedback(undefined); setInputError(''); immersiveAttemptRef.current = undefined; outcomeRef.current = undefined }

  const isManualTyping = Boolean(current && mode === 'review' && current.exerciseType === 'typing' && (
    (current.source === 'practice' && current.reviewReason === 'manual') ||
    (current.source === 'retry' && (current.reviewReason === 'manual' || (current.reviewReason === undefined && reviewReason === 'manual')))
  ))
  const usedAssists = isManualTyping && currentAssistance && currentAssistance.itemId === current?.id ? currentAssistance.assists : []
  const showAssist = (assist: AssistKind) => {
    if (!current || !isManualTyping || pendingFeedback) return
    const next = { itemId: current.id, assists: mergeUsedAssists(assistanceRef.current?.itemId === current.id ? assistanceRef.current.assists : undefined, [assist]) }
    assistanceRef.current = next
    setCurrentAssistance(previous => {
      if (previous?.itemId === current.id && previous.assists.includes(assist)) return previous
      return next
    })
  }

  const advance = (correct?: boolean) => {
    if (!current) return false
    let remaining = queue.filter(item => item.id !== current.id)
    const nextStep = step + 1
    if (correct === false) remaining = enqueueRetry(remaining, current, nextStep)
    const nextCompletedCore = completedCore + (current.core ? 1 : 0)
    const nextResults = outcomeRef.current?.itemId === current.id ? outcomeRef.current.results : results
    if (!publishSnapshot(remaining, coreTotal, nextCompletedCore, nextStep, current.wordId, nextResults, null, null)) { setInputError('当前进度未能保存，请检查存储后重试。'); return false }
    setQueue(remaining)
    setCompletedCore(nextCompletedCore)
    setStep(nextStep)
    setLastWordId(current.wordId)
    setCurrentAssistance(undefined)
    assistanceRef.current = undefined
    resetAnswerState()
    if (remaining.length === 0) setFinished(true)
    return true
  }

  const judge = (correct: boolean, evidence?: PracticeEvidence, finalAnswer?: string) => {
    if (!current || !word) return false
    if (outcomeRef.current?.itemId === current.id || pendingFeedback) return true
    const nextResults = recordSessionAttempt(results, current, correct)
    const submittedAnswer = current.exerciseType === 'choice' || current.exerciseType === 'context-choice' ? selected : current.exerciseType === 'typing' || current.exerciseType === 'cloze' ? finalAnswer ?? answer : undefined
    const nextPendingFeedback = { itemId: current.id, result: correct ? 'right' as const : 'wrong' as const, ...(submittedAnswer ? { submittedAnswer } : {}), ...(evidence ? { evidence } : {}) }
    if (!publishSnapshot(queue, coreTotal, completedCore, step, lastWordId, nextResults, nextPendingFeedback, null)) { setInputError('本次作答未能保存，请检查存储后按 Enter 重试。'); return false }
    outcomeRef.current = { itemId: current.id, correct, results: nextResults }
    const rated: SessionItem = current.exerciseType === 'typing'
      ? { ...current, skill: immersiveAttemptRef.current?.answerMode === 'free' ? 'spelling' : 'recall' }
      : current
    if (evidence) onRate(word, correct, rated, evidence)
    else onRate(word, correct, rated)
    setResults(nextResults)
    setPendingFeedback(nextPendingFeedback)
    setCurrentAssistance(undefined)
    assistanceRef.current = undefined
    return true
  }

  const choose = (value: string) => {
    if (!word || pendingFeedback) return
    setSelected(value)
  }

  const submitChoice = () => {
    if (!word || !selected || pendingFeedback) return
    judge(selected === (current?.context?.answer ?? word.en))
  }

  const submitTyping = (immersiveMeta?: ImmersiveAttemptMeta): AttemptResult => {
    const finalAnswer = (immersiveMeta?.answer ?? answer).trim()
    if (!word || (!finalAnswer && !immersiveMeta?.revealed)) { if (isManualTyping) setInputError('请先输入英文单词，再检查答案。'); return { kind: 'empty' } }
    const committed: AttemptResult = { kind: immersiveMeta?.revealed ? 'revealed' : 'accepted' }
    if (outcomeRef.current?.itemId === current?.id || pendingFeedback) return committed
    immersiveAttemptRef.current = immersiveMeta
    setAnswer(finalAnswer)
    const correct = !immersiveMeta?.revealed && isTypingCorrect(finalAnswer, current?.context?.answer ?? word.en)
    const trackedAssistance = assistanceRef.current
    const currentUsedAssists = trackedAssistance && trackedAssistance.itemId === current?.id ? trackedAssistance.assists : []
    const evidence = isManualTyping ? immersiveMeta ? makePracticeEvidence(correct, immersiveMeta.assists, immersiveMeta.revealed) : makePracticeEvidence(correct, currentUsedAssists) : undefined
    return judge(correct, evidence, finalAnswer) ? committed : { kind: 'storage' }
  }

  const requestExit = () => {
    if (!step && !pendingFeedback && !currentAssistance && !answer && !selected && !initialSnapshot && !manualGroupSelected) onExit()
    else setExitConfirmOpen(true)
  }

  const retryWeakWords = () => {
    if (!weakWords.length) return
    const next = createReviewSessionItems(weakWords, { reason: reviewReason === 'manual' ? 'manual' : 'mistake', history: reviewHistory })
    sessionIdRef.current = globalThis.crypto?.randomUUID?.() ?? `session-${Date.now()}`
    startedAtRef.current = new Date().toISOString()
    sessionDateRef.current = todayKey()
    completionNotifiedRef.current = false
    restoredFeedbackIdRef.current = undefined
    frozenQueue.current = next
    setQueue(next)
    setCoreTotal(next.filter(item => item.core).length)
    setCompletedCore(0)
    setStep(0)
    setLastWordId(undefined)
    setResults({})
    setCurrentAssistance(undefined)
    assistanceRef.current = undefined
    setFocusedRetry(true)
    setFinished(false)
    resetAnswerState()
  }

  if (finished || (!current && queue.length === 0)) return <ExerciseShell completed={coreTotal} total={coreTotal} onExit={onExit} progressLabel={progressLabel} progressTitle={progressLabel}>
    <section className="sessionSummary exerciseCard">
      <div className="summaryIcon"><Check size={28}/></div>
      <h1>{focusedRetry ? '错词加练完成了' : mode === 'daily' ? '今天这一组完成了' : reviewReason === 'manual' ? '本组练习完成了' : '本轮复习完成了'}</h1>
      <p className="summaryLead">{reviewReason === 'manual' ? `${completedCore} 个练习步骤已经完成。这里不会改动单词的长期复习安排。` : `${completedCore} 个核心步骤已经完成。错误也已经进入后续复习记录，不需要为了数字继续反复刷题。`}</p>
      <div className="summaryMetrics" aria-label="本轮学习总结">
        <div><strong>{summary.firstPassCorrect}</strong><span>首次答对</span></div>
        <div><strong>{summary.wordsWithErrors}</strong><span>曾答错</span></div>
        <div><strong>{summary.retryAttempts}</strong><span>已重试</span></div>
      </div>
      {weakWords.length > 0 && <div className="summaryWeak"><span>需要再留意</span><p lang="en">{weakWords.slice(0, 5).map(item => item.en).join('、')}</p></div>}
      {manualLog}
      <div className="summaryActions">
        {reviewReason === 'manual' && nextGroup && <Button type="button" className="sessionPrimary" onClick={nextGroup.start}>下一组（第 {nextGroup.number} 组）</Button>}
        {weakWords.length > 0 && <Button type="button" variant="secondary" className="summaryRetry" onClick={retryWeakWords}><RotateCcw size={16}/>再练错词</Button>}
        <Button type="button" variant={reviewReason === 'manual' && nextGroup ? 'secondary' : 'default'} onClick={onExit}>{reviewReason === 'manual' ? '前往我的学习' : '返回今日'}</Button>
      </div>
    </section>
  </ExerciseShell>

  if (!current || !word) return <ExerciseShell completed={completedCore} total={coreTotal} onExit={requestExit} progressLabel={progressLabel} progressTitle={progressLabel}>
    <section className="sessionWaiting exerciseCard" aria-live="polite"><span className="exerciseKicker">内容不可用</span><h1>这组内容已更新。</h1><p>当前词条暂时无法加载，请返回后重新开始。</p><Button className="sessionPrimary" type="button" onClick={onExit}>返回今日</Button></section>
  </ExerciseShell>

  const feedback = pendingFeedback?.itemId === current.id ? pendingFeedback.result : undefined
  const submittedAnswer = feedback ? pendingFeedback?.submittedAnswer : current.exerciseType === 'choice' || current.exerciseType === 'context-choice' ? selected : current.exerciseType === 'typing' || current.exerciseType === 'cloze' ? answer : undefined
  const playInputSound = (sound: TypingSound) => { if (preferences.soundEnabled && preferences.soundVolume > 0) playTypingSound(sound, preferences.soundVolume, preferences.soundStyle) }
  const helpers = { length: preferences.wordLengthHint, firstLetter: preferences.firstLetterHint, liveColor: preferences.liveColorHint }
  const preferenceControls = <PracticeControls preferences={preferences} onChange={{ soundEnabled: preferences.setSoundEnabled, soundVolume: preferences.setSoundVolume, soundStyle: preferences.setSoundStyle, feedbackSoundEnabled: preferences.setFeedbackSoundEnabled, autoPronounce: preferences.setAutoPronounce, speechRate: preferences.setSpeechRate, wordLengthHint: preferences.setWordLengthHint, firstLetterHint: preferences.setFirstLetterHint, liveColorHint: preferences.setLiveColorHint }} wordMode={isManualTyping} portalHostId="session-practice-panel-host" onCloseFocus={() => { const target = feedback ? document.querySelector<HTMLElement>('.exerciseWithFeedback .wordFollowup input:not(:disabled), .exerciseWithFeedback .wordFollowup textarea:not(:disabled)') ?? document.querySelector<HTMLButtonElement>('.exerciseWithFeedback [data-followup-primary]') ?? document.querySelector<HTMLButtonElement>('.exerciseWithFeedback .feedbackContinue') : document.getElementById('word-typing-input') ?? document.getElementById('typing-surface-input'); target?.focus() }}/>

  const sessionView = <><ExerciseShell completed={completedCore} total={coreTotal} onExit={requestExit} exitButtonRef={exitButtonRef} progressLabel={progressLabel} progressTitle={progressLabel} headerEnd={preferenceControls}>
    <div className={`exerciseWithFeedback ${feedback ? 'hasFeedback' : ''}${isManualTyping ? ' manualFlow' : ''}`} onPointerDownCapture={() => { if (preferences.soundEnabled) prepareTypingSounds() }}>
      {!feedback && current.exerciseType === 'intro' && <IntroExercise word={word} onContinue={() => advance()}/>}
      {!feedback && current.exerciseType === 'choice' && <ChoiceExercise word={word} options={options} selected={selected} disabled={false} onSelect={choose} onSubmit={submitChoice}/>}
      {!feedback && current.exerciseType === 'typing' && <WordTypingInput key={current.id} itemKey={current.id} expected={word.en} sourceWordId={word.id} reviewChinese={word.zh} value={answer} disabled={exitConfirmOpen} onChange={value => { setAnswer(value); if (inputError) setInputError('') }} onAttemptSubmit={submitTyping} onSound={playInputSound} inputError={inputError} usedAssists={usedAssists} onAssistShown={showAssist} onReveal={() => undefined} helpers={helpers} immersive/>}
      {!feedback && current.exerciseType === 'context-choice' && current.context && <ContextChoiceExercise word={word} context={current.context} options={options} selected={selected} disabled={false} onSelect={choose} onSubmit={submitChoice}/>}
      {!feedback && current.exerciseType === 'cloze' && current.context && <ClozeExercise word={word} context={current.context} value={answer} disabled={false} onChange={setAnswer} onSubmit={submitTyping} onSound={playInputSound}/>}
      {feedback && isManualTyping && <section className="manualFeedbackPrompt"><span className="exerciseKicker">主动回忆</span><h1>{word.zh}</h1>{word.exampleZh && <p className="typingHint">语境：{word.exampleZh.replace(/[。]+$/, '')}</p>}</section>}
      {feedback && <ExerciseFeedback key={current.id} onSound={playInputSound} result={feedback} word={word} submittedAnswer={submittedAnswer} item={current} evidence={pendingFeedback?.evidence} helpers={helpers} onContinue={() => advance(feedback === 'right')} soundEnabled={preferences.feedbackSoundEnabled} soundVolume={preferences.soundVolume} soundStyle={preferences.soundStyle} suppressSound={restoredFeedbackIdRef.current === current.id} autoPronounce={isManualTyping && preferences.autoPronounce && immersiveAttemptRef.current?.answerMode !== 'follow'}/>}
    </div>
  </ExerciseShell>
  <Modal open={exitConfirmOpen} onClose={() => setExitConfirmOpen(false)} triggerRef={exitButtonRef} initialFocusRef={exitCancelButtonRef} ariaLabel="确认退出学习" className="sessionExitDialog">
    <h2>退出当前学习？</h2>
    <p>已提交的学习记录会保留。保留进度会记住当前题目，但不会保存未提交的输入。</p>
    <div className="sessionExitDialogActions"><Button ref={exitCancelButtonRef} variant="secondary" type="button" onClick={() => setExitConfirmOpen(false)}>继续学习</Button><Button type="button" onClick={onExit}>保留进度退出</Button><Button type="button" variant="ghost" onClick={() => { if (onDiscard) onDiscard(); else onSnapshotChange?.(null); onExit() }}>放弃本轮进度</Button></div>
  </Modal></>
  if (current.exerciseType !== 'typing') return sessionView
  const practiceEntries = [...new Map([...frozenQueue.current, ...queue].filter(item => item.exerciseType === 'typing').map(item => {
    const target = allWords.find(candidate => candidate.id === item.wordId)
    return [item.id, { id: item.id, text: target?.en ?? '', zh: target?.zh ?? '', type: 'word' as const, sourceWordId: item.wordId }] as const
  })).values()].filter(entry => entry.text)
  return <ImmersivePracticeLayout retry={current.source === 'retry'} id={current.id} title={progressLabel} chinese={word.zh} expected={word.en} sourceWordId={word.id} completed={completedCore} total={coreTotal} entries={practiceEntries} audioPreferences={preferences} paused={exitConfirmOpen} submitted={Boolean(feedback)} previousAnswer={feedback ? submittedAnswer : undefined} recentAttempts={manualAttemptEntries} onExit={requestExit} status={inputError ? <p role="status">{inputError}</p> : undefined} reading={<WordPracticeFeedback word={word} suppressAuto/>} onNavigate={direction => {
    if (direction === 'next' && outcomeRef.current?.itemId === current.id) advance(outcomeRef.current.correct)
  }}>{sessionView}</ImmersivePracticeLayout>
}
