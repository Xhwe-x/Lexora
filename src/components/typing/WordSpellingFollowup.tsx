import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { Word } from '../../features/words/types'
import { normalizeAnswer } from '../../learning/exercises'
import { getWordSpellingSteps } from '../../features/typing/wordSpellingSteps'
import { spellingDifference } from '../../features/typing/spellingDifference'
import { Button } from '../ui/button'
import { TypingSurface } from './TypingSurface'
import { WordPracticeFeedback } from './WordPracticeFeedback'
import type { TypingSound } from './typingSounds'
import { useImmersivePracticeController } from './ImmersivePracticeContext'
import type { ImmersiveAttemptMeta } from './SentenceTyper'
import type { AttemptResult } from '../../features/typing/attemptResult'

type Props = { startInSpelling?: boolean; word: Word; onContinue: () => void; onSound?: (sound: TypingSound) => void; autoPronounce?: boolean; suppressAuto?: boolean; helpers?: { length: boolean; firstLetter: boolean; liveColor: boolean } }

export function WordSpellingFollowup({ word, onContinue, onSound, autoPronounce = false, suppressAuto = false, helpers, startInSpelling = false }: Props) {
  const owner = useImmersivePracticeController()
  const registerStageActions = owner?.registerStageActions
  const actionsRef = owner?.actionsRef
  const steps = useMemo(() => getWordSpellingSteps(word), [word])
  const [index, setIndex] = useState(0)
  const [phase, setPhase] = useState<'preview' | 'spell' | 'reading'>(() => steps.length ? startInSpelling ? 'spell' : 'preview' : 'reading')
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState('')
  const [revealedTarget, setRevealedTarget] = useState<{ english: string; chinese?: string } | null>(null)
  const [retryWord, setRetryWord] = useState(false)
  const rootRef = useRef<HTMLElement>(null)
  const completedImmersive = useRef(false)
  const step = retryWord ? { kind: 'word', label: '单词拼写', english: word.en, chinese: word.zh } : steps[index]
  useEffect(() => { setIndex(0); setPhase(steps.length ? startInSpelling ? 'spell' : 'preview' : 'reading'); setAnswer(''); setError(''); setRetryWord(false); setRevealedTarget(null) }, [startInSpelling, steps.length, word.id])
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const selector = phase === 'spell' ? 'input:not(:disabled), textarea:not(:disabled)' : '[data-followup-primary]'
      rootRef.current?.querySelector<HTMLElement>(selector)?.focus()
    })
    return () => window.clearTimeout(timer)
  }, [index, phase, retryWord])
  const submit = ({ answer: finalValue, revealed, answerMode }: ImmersiveAttemptMeta): AttemptResult => {
    if (!step) return { kind: 'empty' }
    if (revealed) { setRevealedTarget({ english: step.english, chinese: step.chinese }); setPhase('reading'); return { kind: 'revealed' } }
    if (!finalValue.trim()) return { kind: 'empty' }
    setAnswer(finalValue)
    if (normalizeAnswer(finalValue) !== normalizeAnswer(step.english)) { setError(spellingDifference(step.english, finalValue)); return { kind: 'mismatch' } }
    completedImmersive.current = answerMode === 'follow'
    setAnswer(''); setError('')
    if (retryWord) {
      setRetryWord(false); setIndex(0); setPhase(steps.length ? startInSpelling ? 'spell' : 'preview' : 'reading')
    } else if (index + 1 < steps.length) { setIndex(value => value + 1); setPhase(startInSpelling ? 'spell' : 'preview') }
    else setPhase('reading')
    return { kind: 'accepted' }
  }
  const retry = useCallback(() => { completedImmersive.current = false; setRevealedTarget(null); setAnswer(''); setError(''); setIndex(0); setRetryWord(true); setPhase('spell') }, [])
  useEffect(() => {
    if (!registerStageActions) return
    const focus = () => rootRef.current?.querySelector<HTMLElement>('[data-followup-primary]')?.focus()
    if (phase === 'spell') return registerStageActions({ check: () => actionsRef?.current?.check(), reveal: () => actionsRef?.current?.reveal(), focus: () => actionsRef?.current?.focus(), checkLabel: '提交', revealLabel: '显示答案', useInputReviewActions: true })
    if (phase === 'preview') return registerStageActions({ check: () => setPhase('spell'), reveal: () => setPhase('reading'), focus, checkLabel: '开始拼写', revealLabel: '跳过到品读' })
    return registerStageActions({ check: onContinue, reveal: retry, focus, checkLabel: '下一题', revealLabel: '再来一次' })
  }, [actionsRef, onContinue, phase, registerStageActions, retry])
  const readingKey = (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement
    if ((event.repeat || event.nativeEvent.isComposing || event.keyCode === 229) && (event.key === 'Enter' || (event.ctrlKey && event.key === ';'))) { event.preventDefault(); return }
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229 || target.closest('input, textarea, select, [contenteditable="true"], form, [data-reading-edit-control]')) return
    if (event.ctrlKey && event.key === ';') { event.preventDefault(); retry() }
    else if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !event.altKey && (!target.closest('button, summary') || target.closest('[data-followup-primary]'))) { event.preventDefault(); onContinue() }
  }
  if (phase === 'reading') return <section ref={rootRef} className="wordFollowup wordFollowup-reading" aria-label="品读" onKeyDown={readingKey}>
    <span className="exerciseKicker">品读</span><div className="followupStageContent"><WordPracticeFeedback revealedTarget={revealedTarget} word={word} autoPronounce={autoPronounce} suppressAuto={suppressAuto || completedImmersive.current}/></div>
    <div className="readingFooter"><Button type="button" variant="secondary" onClick={retry} aria-keyshortcuts="Control+;">再来一次 <kbd>Ctrl + ;</kbd></Button><Button data-followup-primary type="button" onClick={onContinue} aria-keyshortcuts="Enter">下一题 <kbd>Enter</kbd></Button></div>
  </section>
  if (!step) return null
  const cue = step.kind === 'collocation' ? `单词释义：${word.zh}` : step.chinese
  if (phase === 'preview') return <section ref={rootRef} className="wordFollowup" aria-label={step.label}>
    <span className="exerciseKicker">{step.label}</span><div className="followupStageContent">{step.chinese ? <p>{step.chinese}</p> : <><p>先记住这组搭配，再开始拼写。</p><h3 lang="en">{step.english}</h3></>}</div>
    <div className="wordFollowupActions"><Button type="button" variant="secondary" onClick={() => setPhase('reading')}>跳过到品读</Button><Button data-followup-primary type="button" onClick={() => setPhase('spell')}>开始拼写</Button></div>
  </section>
  return <section ref={rootRef} className="wordFollowup" aria-label={step.label}>
    <div className="wordFollowupStageHeading"><span className="exerciseKicker followupTitle">{step.label}</span><Button type="button" variant="secondary" onClick={() => setPhase('reading')}>跳过到品读</Button></div><p className="wordFollowupInstruction">{cue || '请根据参考表达完成拼写。'}</p>{step.kind === 'collocation' && !step.chinese && <details className="followupInlinePreview"><summary>查看搭配参考</summary><p lang="en">{step.english}</p></details>}
    <div className="followupStageContent followupSpellingContent"><TypingSurface immersive localPractice immersiveTitle={step.label} immersiveChinese={cue ?? '拼写参考表达'} mode={step.kind === 'word' ? 'word' : 'sentence'} practiceType={step.kind === 'collocation' ? 'phrase' : undefined} displaySentenceInitial={step.kind === 'example'} targetLabel={step.kind === 'word' ? '请拼写单词' : step.kind === 'collocation' ? '请拼写短语' : '请拼写整句'} value={answer} expected={step.english} label={`输入${step.label}`} placeholder="输入英文表达" inputError={error} helpers={helpers} onChange={value => { setAnswer(value); if (error) setError('') }} onAttemptSubmit={submit} onSound={onSound}/></div>
  </section>
}


