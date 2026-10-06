import { ArrowRight, RotateCcw, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { SpeechButton } from '../components/audio/SpeechButton'
import { TypingSurface } from '../components/typing/TypingSurface'
import { sentenceLessons } from '../features/sentences/data'
import { normalizeAnswer } from '../learning/exercises'

type Attempt = { lesson: number; retry: boolean }

export function TypingSentences({ onExit }: { onExit: () => void }) {
  const [queue, setQueue] = useState<Attempt[]>(() => sentenceLessons.map((_, lesson) => ({ lesson, retry: false })))
  const [answer, setAnswer] = useState('')
  const [result, setResult] = useState<'right' | 'wrong' | null>(null)
  const [correct, setCorrect] = useState(0)
  const [wrong, setWrong] = useState(0)
  const [completedCore, setCompletedCore] = useState(0)
  const nextRef = useRef<HTMLButtonElement>(null)
  const attempt = queue[0]
  const lesson = attempt ? sentenceLessons[attempt.lesson] : undefined

  useEffect(() => { if (result) nextRef.current?.focus() }, [result])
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
    setAnswer(''); setResult(null)
  }
  const restart = () => {
    setQueue(sentenceLessons.map((_, lessonIndex) => ({ lesson: lessonIndex, retry: false })))
    setAnswer(''); setResult(null); setCorrect(0); setWrong(0); setCompletedCore(0)
  }

  if (!lesson) return <main className="typingSentences"><header><button type="button" onClick={onExit}><X size={18}/> 退出</button></header><section className="typingSentenceSummary"><span>SESSION COMPLETE</span><h1>句子练习完成</h1><p>答对 {correct} 次，出现不同表达 {wrong} 次。参考表达已在每次提交后显示。</p><button type="button" onClick={restart}><RotateCcw size={17}/> 再练一轮</button><button type="button" className="typingSummaryExit" onClick={onExit}>返回主页 <ArrowRight size={17}/></button></section></main>

  return <main className="typingSentences">
    <header><button type="button" onClick={onExit}><X size={18}/> 退出</button><div><span>句子打字</span><b>{completedCore} / {sentenceLessons.length}</b></div></header>
    <div className="typingSentenceProgress" aria-label={`已完成 ${completedCore} / ${sentenceLessons.length}`}><i style={{ transform: `scaleX(${completedCore / sentenceLessons.length})` }}/></div>
    <section className={`typingSentenceStage${result ? ` is-${result}` : ''}`}>
      <p className="typingSentenceKicker">FIXED TARGET · {attempt.retry ? '再试一次' : '参考表达'}</p>
      <h1>{lesson.cn}</h1>
      <p className="typingSentenceInstruction">输入目标句；提交后将显示与目标句一致的参考表达。</p>
      <TypingSurface value={answer} expected={lesson.en} label="输入英文目标句" placeholder="Type the English sentence" disabled={Boolean(result)} onChange={setAnswer} onSubmit={check}/>
      {result && <div className="typingSentenceReveal" role="status"><strong>{result === 'right' ? '与目标句一致。' : '这是固定目标句的参考表达。'}</strong><p>{lesson.en}</p><small>{lesson.note}</small><SpeechButton text={lesson.en} size="small"/><button ref={nextRef} type="button" onClick={next}>下一句 <ArrowRight size={17}/></button><em>已聚焦“下一句”，按 Enter 可继续。</em></div>}
    </section>
  </main>
}
