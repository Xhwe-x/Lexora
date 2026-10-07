import { AlertCircle, Check, RotateCcw, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { SpeechButton } from '../components/audio/SpeechButton'
import { SegmentedControl } from '../components/common/SegmentedControl'
import { PracticeControls } from '../components/typing/PracticeControls'
import { TypingSurface } from '../components/typing/TypingSurface'
import { getSentenceAnalysis } from '../components/typing/sentenceAnalysis'
import { playTypingSound } from '../components/typing/typingSounds'
import { usePracticePreferences } from '../components/typing/usePracticePreferences'
import { useTypingViewport } from '../components/typing/useTypingViewport'
import { wordDiff } from '../components/typing/wordDiff'
import { Button } from '../components/ui/button'
import { sentenceLessons } from '../features/sentences/data'
import { normalizeAnswer } from '../learning/exercises'

type Attempt = { lesson: number; retry: boolean }

export function TypingSentences({ onExit }: { onExit: () => void }) {
  useTypingViewport()
  const preferences = usePracticePreferences()
  const [queue, setQueue] = useState<Attempt[]>(() => sentenceLessons.map((_, lesson) => ({ lesson, retry: false })))
  const [answer, setAnswer] = useState('')
  const [result, setResult] = useState<'right' | 'wrong' | null>(null)
  const [correct, setCorrect] = useState(0)
  const [wrong, setWrong] = useState(0)
  const [reveal, setReveal] = useState<'comparison' | 'analysis'>('comparison')
  const [completedCore, setCompletedCore] = useState(0)
  const nextRef = useRef<HTMLButtonElement>(null)
  const attempt = queue[0]
  const lesson = attempt ? sentenceLessons[attempt.lesson] : undefined

  useEffect(() => { if (result) nextRef.current?.focus() }, [result])
  useEffect(() => {
    if (result && preferences.soundEnabled) playTypingSound(result === 'right' ? 'success' : 'error', preferences.soundVolume)
  }, [result])
  const check = () => {
    if (!lesson || !answer.trim() || result) return
    const right = normalizeAnswer(answer) === normalizeAnswer(lesson.en)
    setResult(right ? 'right' : 'wrong')
    if (right) setCorrect(value => value + 1)
    else setWrong(value => value + 1)
    if (!attempt.retry) setCompletedCore(value => Math.min(sentenceLessons.length, value + 1))
  }
  const next = () => {
    if (!attempt || !result) return
    setQueue(previous => result === 'wrong' && !attempt.retry ? [...previous.slice(1), { ...attempt, retry: true }] : previous.slice(1))
    setAnswer(''); setResult(null); setReveal('comparison')
  }
  const restart = () => {
    setQueue(sentenceLessons.map((_, lessonIndex) => ({ lesson: lessonIndex, retry: false })))
    setAnswer(''); setResult(null); setReveal('comparison'); setCorrect(0); setWrong(0); setCompletedCore(0)
  }

  if (!lesson) return <main className="typingSentences"><header><Button type="button" variant="secondary" onClick={onExit}><X size={18}/>退出</Button></header><section className="typingSentenceSummary"><h1>句子练习完成</h1><p>答对 {correct} 次，出现不同表达 {wrong} 次。参考表达已在每次提交后显示。</p><Button type="button" variant="secondary" onClick={restart}><RotateCcw size={17}/>再练一轮</Button><Button type="button" className="typingSummaryExit" onClick={onExit}>返回主页</Button></section></main>

  const difference = result ? wordDiff(lesson.en, answer) : undefined

  const analysis = getSentenceAnalysis(lesson.en)
  const playInputSound = (sound: 'key' | 'backspace') => { if (preferences.soundEnabled) playTypingSound(sound, preferences.soundVolume) }

  return <main className="typingSentences">
    <header><Button type="button" variant="secondary" onClick={onExit}><X size={18}/>退出</Button><div className="typingSentenceLegend"><span>句子打字</span><b>{completedCore} / {sentenceLessons.length}</b></div><PracticeControls soundEnabled={preferences.soundEnabled} soundVolume={preferences.soundVolume} onSoundEnabledChange={preferences.setSoundEnabled} onSoundVolumeChange={preferences.setSoundVolume} sentenceInputMode={preferences.sentenceInputMode} onSentenceInputModeChange={preferences.setSentenceInputMode}/></header>
    <div className="typingSentenceProgress" aria-label={`已完成 ${completedCore} / ${sentenceLessons.length}`}><i style={{ transform: `scaleX(${completedCore / sentenceLessons.length})` }}/></div>
    <section className={`typingSentenceStage${result ? ` is-${result}` : ''}`}>
      {attempt.retry && <p className="typingSentenceKicker">再试一次</p>}
      <h1>{lesson.cn}</h1>
      <p className="typingSentenceInstruction">输入目标句；提交后将显示与目标句一致的参考表达。</p>
      <TypingSurface mode="sentence" sentenceInputMode={preferences.sentenceInputMode} value={answer} expected={lesson.en} label="输入英文目标句" placeholder="输入英文句子" disabled={Boolean(result)} onChange={setAnswer} onSubmit={check} onSound={playInputSound}/>
      {result && <div className={`typingSentenceReveal ${result}`} role="status" aria-live="polite"><div className="typingSentenceResult"><span className="typingSentenceResultIcon" aria-hidden="true">{result === 'right' ? <Check size={18}/> : <AlertCircle size={18}/>}</span><strong>{result === 'right' ? '与目标句一致' : '与参考表达不同'}</strong></div><SegmentedControl className="typingRevealTabs" ariaLabel="提交后的学习内容" value={reveal} onChange={setReveal} items={[{ value: 'comparison', label: '对照' }, { value: 'analysis', label: '句子拆解', disabled: !analysis }]}/>{reveal === 'comparison' ? <><div className="typingSentenceComparison">{result === 'wrong' && <div><span>你的答案</span><p lang="en">{difference?.submitted.map((part, index) => part.different ? <mark className="typingWordDifference" key={index}>{part.text}</mark> : part.text)}</p></div>}<div><span>参考表达</span><p lang="en">{difference?.expected.map((part, index) => part.different ? <mark className="typingWordDifference" key={index}>{part.text}</mark> : part.text)}</p></div></div><small>{lesson.note}</small></> : analysis && <ol className="sentenceAnalysis">{analysis.map(part => <li key={part.text}><b lang="en">{part.text}</b><span>{part.role}</span><em>{part.meaning}</em></li>)}</ol>}<div className="typingSentenceRevealActions"><SpeechButton text={lesson.en} size="small"/><Button ref={nextRef} type="button" onClick={next} aria-keyshortcuts="Enter">下一句</Button></div></div>}
    </section>
  </main>
}
