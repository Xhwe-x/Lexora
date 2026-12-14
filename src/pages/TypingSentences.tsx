import { Modal } from '../components/common/Modal'
import { useImmersivePracticeController } from '../components/typing/ImmersivePracticeContext'
import { Check, RotateCcw, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { SpeechButton } from '../components/audio/SpeechButton'
import { PracticeControls } from '../components/typing/PracticeControls'
import type { ImmersiveAttemptMeta } from '../components/typing/SentenceTyper'
import type { AttemptResult } from '../features/typing/attemptResult'
import { TypingSurface } from '../components/typing/TypingSurface'
import { SentenceReadingPanel } from '../components/typing/SentenceReadingPanel'
import { spellingDifference } from '../features/typing/spellingDifference'
import { playTypingSound, setTypingFeedbackSoundEnabled, setTypingSoundEnabled, setTypingSoundVolume, type TypingSound } from '../components/typing/typingSounds'
import { usePracticePreferences } from '../components/typing/usePracticePreferences'
import { useTypingViewport } from '../components/typing/useTypingViewport'
import { wordDiff } from '../components/typing/wordDiff'
import { Button } from '../components/ui/button'
import { sentenceLessons } from '../features/sentences/data'
import { getSentenceAnalysis } from '../components/typing/sentenceAnalysis'
import { normalizeAnswer } from '../learning/exercises'
import { setSpeechRate, speakWithRequest } from '../lib/speech'
import { ImmersivePracticeLayout } from '../components/typing/ImmersivePracticeLayout'

type Attempt = { lesson: number; retry: boolean }

function SentenceStageActions({ reading, retry, next, focus }: { reading: boolean; retry: () => void; next: () => void; focus: () => void }) {
  const register = useImmersivePracticeController()?.registerStageActions
  const actions = useRef({ retry, next, focus })
  actions.current = { retry, next, focus }
  useEffect(() => register?.({
    check: () => reading ? actions.current.next() : actions.current.retry(),
    reveal: reading ? () => actions.current.retry() : undefined,
    checkLabel: reading ? '下一题' : '继续',
    revealLabel: reading ? '再来一次' : '答案已显示',
    focus: () => actions.current.focus()
  }), [register, reading])
  return null
}

export function TypingSentences({ onExit, lessons = sentenceLessons }: { onExit: () => void; lessons?: readonly (typeof sentenceLessons)[number][] }) {
  const [confirmExit, setConfirmExit] = useState(false)
  const cancelExit = useRef<HTMLButtonElement>(null)
  const pendingExit = useRef<(() => void) | null>(null)
  useTypingViewport()
  const preferences = usePracticePreferences()
  const [queue, setQueue] = useState<Attempt[]>(() => lessons.map((_, lesson) => ({ lesson, retry: false })))
  const [answer, setAnswer] = useState('')
  const [answerExposed, setAnswerExposed] = useState(false)
  const [result, setResult] = useState<'right' | 'wrong' | null>(null)
  const resultRef = useRef<'right' | 'wrong' | null>(null)
  const [correct, setCorrect] = useState(0)
  const [wrong, setWrong] = useState(0)
  const [phase, setPhase] = useState<'typing' | 'comparison' | 'followup' | 'reading'>('typing')
  const phaseRef = useRef(phase)
  const [localError, setLocalError] = useState('')
  const [previousAnswer, setPreviousAnswer] = useState('')
  const [completedCore, setCompletedCore] = useState(0)
  const nextRef = useRef<HTMLButtonElement>(null)
  const stageRef = useRef<HTMLElement>(null)
  const lastPracticeInputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null)
  const attempt = queue[0]
  const lesson = attempt ? lessons[attempt.lesson] : undefined

  useEffect(() => {
    setTypingSoundEnabled(preferences.soundEnabled)
    setTypingSoundVolume(preferences.soundVolume)
    setTypingFeedbackSoundEnabled(preferences.feedbackSoundEnabled)
    setSpeechRate(preferences.speechRate)
  }, [preferences.feedbackSoundEnabled, preferences.soundEnabled, preferences.soundVolume, preferences.speechRate])
  useEffect(() => { if (phase === 'comparison' || phase === 'reading') nextRef.current?.focus() }, [phase])
  useEffect(() => {
    if (result && preferences.feedbackSoundEnabled) playTypingSound(result === 'right' ? 'success' : 'error', preferences.soundVolume, preferences.soundStyle)
  }, [preferences.feedbackSoundEnabled, preferences.soundStyle, preferences.soundVolume, result])
  const check = ({ answer: finalValue, revealed, answerMode }: ImmersiveAttemptMeta): AttemptResult => {
    if (!lesson || (!finalValue.trim() && !revealed)) return { kind: 'empty' }
    const right = !revealed && normalizeAnswer(finalValue) === normalizeAnswer(lesson.en)
    const pronounce = () => { if (right && answerMode === 'free' && preferences.autoPronounce) speakWithRequest(lesson.en) }
    if (phase === 'followup') {
      setAnswer(finalValue)
      if (revealed || right) { setLocalError(''); setPhase('reading'); phaseRef.current = 'reading'; pronounce(); return { kind: revealed ? 'revealed' : 'accepted' } }
      setLocalError(spellingDifference(lesson.en, finalValue))
      return { kind: 'mismatch' }
    }
    if (resultRef.current) return { kind: revealed ? 'revealed' : 'accepted' }
    setAnswer(finalValue); setPreviousAnswer(finalValue)
    resultRef.current = right ? 'right' : 'wrong'
    phaseRef.current = right ? 'reading' : 'comparison'
    setResult(right ? 'right' : 'wrong'); setPhase(right ? 'reading' : 'comparison')
    if (right) { setCorrect(value => value + 1); pronounce() }
    else setWrong(value => value + 1)
    if (!attempt.retry) setCompletedCore(value => Math.min(lessons.length, value + 1))
    return { kind: revealed ? 'revealed' : 'accepted' }
  }
  const retryLocal = () => { setAnswer(''); setAnswerExposed(false); setLocalError(''); setPhase('followup'); phaseRef.current = 'followup' }
  const next = () => {
    if (!attempt || !resultRef.current) return
    const outcome = resultRef.current
    setQueue(previous => outcome === 'wrong' && !attempt.retry ? [...previous.slice(1), { ...attempt, retry: true }] : previous.slice(1))
    resultRef.current = null
    phaseRef.current = 'typing'
    setAnswer(''); setAnswerExposed(false); setResult(null); setPhase('typing'); setLocalError('')
  }
  const restart = () => {
    resultRef.current = null
    phaseRef.current = 'typing'
    setQueue(lessons.map((_, lessonIndex) => ({ lesson: lessonIndex, retry: false })))
    setAnswer(''); setAnswerExposed(false); setResult(null); setPhase('typing'); setLocalError(''); setCorrect(0); setWrong(0); setCompletedCore(0)
  }

  const requestLeave = (navigate: () => void) => {
    if (result || correct || wrong || answer || answerExposed) { pendingExit.current = navigate; setConfirmExit(true) }
    else navigate()
  }
  const requestExit = () => requestLeave(onExit)
  const cancelLeave = () => { pendingExit.current = null; setConfirmExit(false) }
  const confirmLeave = () => { const navigate = pendingExit.current; cancelLeave(); navigate?.() }
  if (!lesson) return <main className="typingSentences"><header><Button type="button" variant="secondary" onClick={onExit}><X size={18}/>退出</Button></header><section className="typingSentenceSummary">
    <div className="summaryIcon"><Check size={28}/></div><h1>句子练习完成</h1>
    <div className="summaryMetrics" aria-label="句子练习总结">
      <div><strong>{completedCore}</strong><span>已练句子</span></div>
      <div><strong>{correct}</strong><span>答对次数</span></div>
      <div><strong>{wrong}</strong><span>不同表达</span></div>
    </div><p>答对 {correct} 次，出现不同表达 {wrong} 次。参考表达已在每次提交后显示。</p><Button type="button" variant="secondary" onClick={restart}><RotateCcw size={17}/>再练一轮</Button><Button type="button" className="typingSummaryExit" onClick={onExit}>返回主页</Button></section></main>

  const difference = result ? wordDiff(lesson.en, previousAnswer) : undefined

  const analysis = getSentenceAnalysis(lesson.en)
  const playInputSound = (sound: TypingSound) => { if (preferences.soundEnabled) playTypingSound(sound, preferences.soundVolume, preferences.soundStyle) }
  const restorePracticeFocus = () => {
    const editable = (element: HTMLInputElement | HTMLTextAreaElement | null) => Boolean(element?.isConnected && !element.disabled && !element.readOnly)
    const firstEditable = stageRef.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>('input:not(:disabled):not([readonly]), textarea:not(:disabled):not([readonly])') ?? null
    const target = phase === 'comparison' ? nextRef.current : phase === 'reading' ? firstEditable ?? nextRef.current : (editable(lastPracticeInputRef.current) ? lastPracticeInputRef.current : firstEditable)
    ;(target ?? nextRef.current ?? document.querySelector<HTMLButtonElement>('.practicePreferencesTrigger'))?.focus()
  }

  const navigate = (direction: 'previous' | 'next') => {
    if (direction !== 'next' || !resultRef.current) return
    if (phaseRef.current === 'comparison') retryLocal()
    else if (phaseRef.current === 'reading') next()
  }
  const entryId = (index: number) => `sentence-${sentenceLessons.findIndex(entry => entry.en === lessons[index].en)}-${index === attempt.lesson && attempt.retry ? 'retry' : 'core'}`
  return <ImmersivePracticeLayout id={entryId(attempt.lesson)} retry={attempt.retry} paused={confirmExit} title="句子打字" submitted={Boolean(result)} previousAnswer={phase === 'followup' ? previousAnswer : undefined} hidePrevious={phase === 'comparison'} chinese={lesson.cn} expected={lesson.en} type="sentence" completed={attempt.retry ? completedCore : attempt.lesson} total={lessons.length} onExit={requestExit} onBeforeNavigate={requestLeave} audioPreferences={preferences} entries={lessons.map((entry, index) => ({ id: entryId(index), text: entry.en, zh: entry.cn, type: 'sentence' as const }))} reading={<SentenceReadingPanel key={lesson.en} sentence={lesson.en} chinese={lesson.cn} analysis={analysis}/>} onNavigate={navigate}><main className="typingSentences">
    <header><Button type="button" variant="secondary" onClick={requestExit}><X size={18}/>退出</Button><div className="typingSentenceLegend"><span>句子打字</span><b>{completedCore} / {lessons.length}</b></div><PracticeControls preferences={preferences} onChange={{ soundEnabled: preferences.setSoundEnabled, soundVolume: preferences.setSoundVolume, soundStyle: preferences.setSoundStyle, feedbackSoundEnabled: preferences.setFeedbackSoundEnabled, autoPronounce: preferences.setAutoPronounce, speechRate: preferences.setSpeechRate, wordLengthHint: preferences.setWordLengthHint, firstLetterHint: preferences.setFirstLetterHint, liveColorHint: preferences.setLiveColorHint }} portalHostId="typing-sentence-panel-host" onCloseFocus={restorePracticeFocus}/></header>
    <div className="typingSentenceProgress" aria-label={`已完成 ${completedCore} / ${lessons.length}`}><i style={{ transform: `scaleX(${completedCore / lessons.length})` }}/></div>
    <section ref={stageRef} onKeyDown={event => {
      if (phase === 'reading' && (event.repeat || event.nativeEvent.isComposing || event.keyCode === 229) && (event.key === 'Enter' || (event.ctrlKey && event.key === ';'))) { event.preventDefault(); return }
      if (phase !== 'reading' || event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229 || (event.target as HTMLElement).closest('input, textarea, select, form, [contenteditable="true"], [data-reading-edit-control]')) return
      if (event.ctrlKey && event.key === ';') { event.preventDefault(); retryLocal() }
      else if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !event.altKey && (!(event.target as HTMLElement).closest('button') || (event.target as HTMLElement).closest('[data-reading-next]'))) { event.preventDefault(); next() }
    }} onFocusCapture={event => { const target = event.target; if ((target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) && !target.disabled && !target.readOnly) lastPracticeInputRef.current = target }} className={`typingSentenceStage${result ? ` is-${result}` : ''}`}>
      {(phase === 'comparison' || phase === 'reading') && <SentenceStageActions reading={phase === 'reading'} retry={retryLocal} next={next} focus={() => nextRef.current?.focus()}/>}
      {attempt.retry && <p className="typingSentenceKicker">再试一次</p>}
      <h1>{lesson.cn}</h1>
      <p className="typingSentenceInstruction">{phase === 'reading' ? '品读参考表达' : '根据中文，拼写整句。'}</p>
      <div className="typingSentenceContent">
      {phase !== 'followup' && <p className="sentencePreviousSpacer" aria-hidden="true">{'\u00a0'}</p>}
      {(phase === 'typing' || phase === 'followup') && <>
        {phase === 'followup' && <p className="followupPreviousAnswer">刚才的答案 <b lang="en">{previousAnswer || '（未输入）'}</b></p>}
        <TypingSurface mode="sentence" immersive immersiveTitle="句子拼写" immersiveChinese={lesson.cn} immersiveProgress={{ completed: completedCore, total: lessons.length }} helpers={{ length: preferences.wordLengthHint, firstLetter: preferences.firstLetterHint, liveColor: preferences.liveColorHint }} value={answer} expected={lesson.en} label="输入英文目标句" placeholder="输入英文句子" inputError={localError} usedAssists={answerExposed ? ['answer'] : []} onAssistShown={assist => { if (assist === 'answer') setAnswerExposed(true) }} onChange={value => { setAnswer(value); setLocalError('') }} onAttemptSubmit={check} localPractice={phase === 'followup'} onSound={playInputSound}/>
      </>}
      {phase === 'comparison' && <div className="typingSentenceReveal wrong" role="status" aria-live="polite">
        <div className="typingSentenceCompareScroll"><div className="typingSentenceComparison"><div><span>你的答案</span><p lang="en">{previousAnswer ? difference?.submitted.map((part, index) => part.different ? <mark className="typingWordDifference" key={index}>{part.text}</mark> : part.text) : '（未输入）'}</p></div><div><span>参考表达</span><p lang="en">{lesson.en}</p></div></div>
        <p className="differenceHint">{spellingDifference(lesson.en, previousAnswer)}</p><small>{attempt.retry ? '此句本轮重试结束。' : '稍后会再次练到这个句子。'}</small></div>
        <Button ref={nextRef} type="button" onKeyDown={event => { if (event.key === 'Enter' && (event.repeat || event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault() }} onClick={retryLocal} aria-keyshortcuts="Enter">继续 <kbd>Enter</kbd></Button>
      </div>}
      {phase === 'reading' && <div className="typingSentenceReveal sentenceReadingStage">
        <div className="followupStageContent"><SentenceReadingPanel key={lesson.en} sentence={lesson.en} chinese={lesson.cn} analysis={analysis}/><small>{lesson.note}</small><SpeechButton text={lesson.en} size="small"/></div>
        <div className="readingFooter"><Button type="button" variant="secondary" onClick={retryLocal} aria-keyshortcuts="Control+;">再来一次 <kbd>Ctrl + ;</kbd></Button><Button ref={nextRef} data-reading-next type="button" onClick={next} aria-keyshortcuts="Enter">下一题 <kbd>Enter</kbd></Button></div>
      </div>}
      </div>
    </section>
    <div id="typing-sentence-panel-host" className="practicePanelHost"/>
    <Modal open={confirmExit} ariaLabel="确认退出句子练习" initialFocusRef={cancelExit} onClose={cancelLeave}>
      <h2>退出句子练习？</h2><p>本轮进度不会保存。已编辑的翻译和练习标记会保留。</p>
      <div className="sessionExitDialogActions">
        <Button type="button" ref={cancelExit} onClick={cancelLeave}>继续练习</Button>
        <Button type="button" variant="secondary" onClick={confirmLeave}>退出练习</Button>
      </div>
    </Modal>
  </main></ImmersivePracticeLayout>
}
