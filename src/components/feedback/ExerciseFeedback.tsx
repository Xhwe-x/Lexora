import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Check, ChevronDown, ChevronUp, RotateCcw } from 'lucide-react'
import type { Word } from '../../features/words/types'
import type { SessionItem } from '../../learning/types'
import { Button } from '../ui/button'
import type { TypingSound, TypingSoundStyle } from '../typing/typingSounds'
import { playTypingSound } from '../typing/typingSounds'
import { ASSIST_LABELS, type PracticeEvidence } from '../../learning/practiceEvidence'
import { WordSpellingFollowup } from '../typing/WordSpellingFollowup'
import { characterDiff } from '../../features/typing/characterDiff'
import { useImmersivePracticeController } from '../typing/ImmersivePracticeContext'

function differenceHint(answer: string, expected: string) {
  if (!answer) return ''
  const a = answer.trim().toLowerCase()
  const e = expected.trim().toLowerCase()
  let prefix = 0
  while (prefix < a.length && prefix < e.length && a[prefix] === e[prefix]) prefix += 1
  if (a.length + 1 === e.length && a.slice(prefix) === e.slice(prefix + 1)) return `这里少了 “${e[prefix]}”`
  if (a.length === e.length + 1 && a.slice(prefix + 1) === e.slice(prefix)) return `这里多了 “${a[prefix]}”`
  if (prefix < a.length && prefix < e.length) return `这里应为 “${e[prefix]}”，你写成了 “${a[prefix]}”`
  return ''
}

export function ExerciseFeedback({ result, word, submittedAnswer, item, evidence, onContinue, soundEnabled = false, soundVolume = .32, soundStyle = 'soft', suppressSound = false, autoPronounce = false, helpers, onSound }: {
  result: 'right' | 'wrong'
  word: Word
  submittedAnswer?: string
  item: SessionItem
  evidence?: Omit<PracticeEvidence, 'assists'> & { assists: Readonly<PracticeEvidence['assists']> }
  onContinue: () => void
  soundEnabled?: boolean
  soundVolume?: number
  soundStyle?: TypingSoundStyle
  suppressSound?: boolean
  autoPronounce?: boolean
  onSound?: (sound: TypingSound) => void
  helpers?: { length: boolean; firstLetter: boolean; liveColor: boolean }
}) {
  const [expanded, setExpanded] = useState(false)
  const owner = useImmersivePracticeController()
  const registerStageActions = owner?.registerStageActions
  const [manualPhase, setManualPhase] = useState<'comparison' | 'followup'>('comparison')
  const continueRef = useRef<HTMLButtonElement>(null)
  const playedFeedbackRef = useRef<string | undefined>(undefined)
  const wrong = result === 'wrong'
  const manualWordPractice = item.exerciseType === 'typing' && Boolean(evidence) && (item.source === 'practice' || item.source === 'retry')
  const diff = manualWordPractice && wrong ? characterDiff(word.en, submittedAnswer ?? '') : undefined
  const hint = wrong && item.exerciseType === 'typing' && !manualWordPractice ? differenceHint(submittedAnswer ?? '', word.en) : ''
  const retryMessage = item.source === 'retry' && item.attempt >= 2 ? '系统会在后续复习再次安排这个词' : '稍后会再次练到这个词'
  const manualRetryMessage = item.source === 'retry' && item.attempt >= 2 ? '本轮已结束该词重试；可稍后自行再练。' : retryMessage
  const feedbackTitle = evidence?.revealed ? '已显示答案' : evidence && result === 'right' ? evidence.independent ? '独立回忆答对' : '辅助答对' : wrong ? '与参考表达不同' : '回忆正确'
  const followup = manualWordPractice && manualPhase === 'followup'

  useEffect(() => {
    if (followup || !registerStageActions) return
    return registerStageActions({ check: manualWordPractice ? () => setManualPhase('followup') : onContinue, focus: () => continueRef.current?.focus(), checkLabel: '继续', revealLabel: '答案已显示' })
  }, [followup, manualWordPractice, onContinue, registerStageActions])
  useEffect(() => { if (!followup) continueRef.current?.focus() }, [followup, item.id, result])
  useEffect(() => {
    const identity = `${item.id}:${result}`
    if (playedFeedbackRef.current === identity) return
    playedFeedbackRef.current = identity
    if (suppressSound || !soundEnabled || soundVolume <= 0) return
    playTypingSound(result === 'right' ? 'success' : 'error', soundVolume, soundStyle)
  }, [item.id, result, soundEnabled, soundVolume, soundStyle, suppressSound])

  if (followup) return <section className="feedbackStage manualFlowStage" aria-live="polite"><p className="followupPreviousAnswer">刚才的答案 <b lang="en">{submittedAnswer || '（未输入）'}</b></p><WordSpellingFollowup startInSpelling word={word} helpers={helpers} onContinue={onContinue} autoPronounce={autoPronounce && (result === 'right' || Boolean(evidence?.revealed))} suppressAuto={suppressSound} onSound={onSound}/></section>
  if (manualWordPractice) return <section className={`feedbackDock manualComparison manualFlowStage ${result}`} role="status" aria-live="polite">
    <p className="followupPreviousAnswer is-reserved" aria-hidden="true">{'\u00a0'}</p>
    <div className="manualStageScroll"><div className="answerCompare"><div><span>你的答案</span><strong lang="en">{diff ? diff.segments.map((part, index) => <mark className={`characterDiff is-${part.kind}`} key={index}>{part.submitted || (part.kind === 'delete' ? '∅' : '')}</mark>) : submittedAnswer || '（未输入）'}</strong></div><div><span>参考表达</span><strong lang="en">{diff ? diff.segments.map((part, index) => <mark className={`characterDiff is-${part.kind}`} key={index}>{part.expected || (part.kind === 'insert' ? '∅' : '')}</mark>) : word.en}</strong></div></div>
    {(diff?.truncated || diff?.simplified) && <small className="diffTruncated">{diff.truncated ? '对照仅显示前 512 个字符' : '文本较长，已简化差异对照'}；评分仍使用完整输入。</small>}
    {wrong && <p className="retryPromise"><RotateCcw size={15}/>{manualRetryMessage}</p>}
    {!wrong && <p>{feedbackTitle}</p>}
    </div><Button ref={continueRef} className="feedbackContinue" type="button" aria-keyshortcuts="Enter" onClick={() => setManualPhase('followup')} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); if (!event.repeat && !event.nativeEvent.isComposing && event.keyCode !== 229) setManualPhase('followup') } }}>继续 <kbd>Enter</kbd></Button>
  </section>
  return <section className={`feedbackDock ${result}${evidence?.revealed ? ' revealed' : ''}`} role="status" aria-live="polite">
    <div className="feedbackDockMain">
      <div className="feedbackStateIcon" aria-hidden="true">{wrong ? <AlertCircle size={20}/> : <Check size={20}/>}</div>
      <div className="feedbackDockBody">
        <h2>{feedbackTitle}</h2>
        {!wrong ? (!manualWordPractice && <p className="feedbackWordLine"><b lang="en">{word.en}</b><span>{word.zh}</span></p>) : <>
          <div className="answerCompare">
            <div><span>你的答案</span><strong lang="en" className="answerWrong">{diff ? diff.segments.map((part, index) => <mark className={`characterDiff is-${part.kind}`} key={`${part.kind}-${index}`}>{part.submitted || (part.kind === 'delete' ? '∅' : '')}</mark>) : submittedAnswer || '未选择正确答案'}</strong></div>
            <div><span>参考表达</span><strong lang="en" className={item.exerciseType === 'typing' ? 'answerReferenceDifference' : undefined}>{diff ? diff.segments.map((part, index) => <mark className={`characterDiff is-${part.kind}`} key={`${part.kind}-${index}`}>{part.expected || (part.kind === 'insert' ? '∅' : '')}</mark>) : word.en}</strong></div>
          </div>
          {(diff?.truncated || diff?.simplified) && <p className="diffTruncated">{diff.truncated ? '对照仅显示前 512 个字符' : '文本较长，已简化差异对照'}；评分仍使用完整输入。</p>}
          {hint && <p className="differenceHint">{hint}</p>}
          {evidence?.revealed && <p className="manualRevealNotice">非独立按未答对记录。</p>}
          <p className="retryPromise"><RotateCcw size={15}/>{manualWordPractice ? manualRetryMessage : retryMessage}</p>
        </>}
        {evidence && !evidence.independent && !evidence.revealed && result === 'right' && <p className="assistSummary">使用辅助：{evidence.assists.map(assist => ASSIST_LABELS[assist]).join('、')}</p>}
      </div>
      <Button ref={continueRef} className="feedbackContinue" type="button" aria-keyshortcuts="Enter" onClick={onContinue} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); if (!event.repeat && !event.nativeEvent.isComposing && event.keyCode !== 229) onContinue() } }}>继续 <kbd>Enter</kbd></Button>
    </div>
    {wrong && !manualWordPractice && <div className="feedbackExplain">
      <button type="button" className="feedbackExplainToggle" onClick={() => setExpanded(value => !value)} aria-expanded={expanded}>为什么？ {expanded ? <ChevronUp size={16}/> : <ChevronDown size={16}/>}</button>
      {expanded && <div className="feedbackExplainBody"><div><b lang="en">{word.en}</b><span>{word.level}</span><span>{word.category}</span>{word.meanings?.[0]?.partOfSpeech && <span>{word.meanings[0].partOfSpeech}</span>}</div><p>{word.zh}</p>{word.meanings?.[0]?.usageNote && <p className="feedbackUsage">{word.meanings[0].usageNote}</p>}{word.meanings && word.meanings.length > 1 && <details className="feedbackMeanings"><summary>更多释义</summary><ol>{word.meanings.slice(1).map(meaning => <li key={meaning.text}>{meaning.text}{meaning.usageNote && <small>{meaning.usageNote}</small>}</li>)}</ol></details>}{word.collocations?.length ? <p className="feedbackUsage">常见搭配：{word.collocations.slice(0, 2).join('、')}</p> : null}<blockquote><span lang="en">{word.example}</span><span>{word.exampleZh}</span></blockquote></div>}
    </div>}
  </section>
}
