import { useEffect, useRef } from 'react'
import type { Word } from '../../features/words/types'
import { getExampleAnalysis } from '../../features/sentences/exampleAnalysis'
import { cancelSpeechRequest, speakWithRequest } from '../../lib/speech'
import { SpeechButton } from '../audio/SpeechButton'
import { SentenceReadingPanel } from './SentenceReadingPanel'

export function WordPracticeFeedback({ word, autoPronounce = false, suppressAuto = false, revealedTarget }: { word: Word; autoPronounce?: boolean; suppressAuto?: boolean; revealedTarget?: { english: string; chinese?: string } | null }) {
  const autoTimer = useRef<number | undefined>(undefined)
  const autoRequest = useRef<number | undefined>(undefined)
  const analysis = getExampleAnalysis(word.example)
  const cancelAuto = () => {
    if (autoTimer.current !== undefined) window.clearTimeout(autoTimer.current)
    autoTimer.current = undefined
    if (autoRequest.current !== undefined) cancelSpeechRequest(autoRequest.current)
    autoRequest.current = undefined
  }
  useEffect(() => {
    if (!autoPronounce || suppressAuto) return
    autoTimer.current = window.setTimeout(() => { autoTimer.current = undefined; autoRequest.current = speakWithRequest(word.en)?.token }, 180)
    return cancelAuto
  }, [autoPronounce, suppressAuto, word.en])
  useEffect(() => () => { cancelAuto() }, [])
  return <div className="wordPracticeFeedback">
    <div className="wordPracticeFeedbackWord"><div><div className="wordPracticeStaticSlots" aria-label={`参考单词 ${word.en}`}>{Array.from(word.en).map((letter, index) => <i key={`${letter}-${index}`}>{letter}</i>)}</div><span>{word.zh}</span></div><SpeechButton text={word.en} size="small" onActivate={cancelAuto}/></div>
    {revealedTarget && <aside className="followupRevealedTarget" aria-label="当前目标参考"><div><span>参考表达</span><b lang="en">{revealedTarget.english}</b>{revealedTarget.chinese && <p>{revealedTarget.chinese}</p>}</div><SpeechButton text={revealedTarget.english} size="small" onActivate={cancelAuto}/></aside>}
    {word.example && <div className="wordPracticeExample"><SentenceReadingPanel key={word.example} sentence={word.example} chinese={word.exampleZh} analysis={analysis} highlightWord={word.en}/><SpeechButton text={word.example} size="small" onActivate={cancelAuto}/></div>}
    <details className="feedbackExplain wordReadingDetails"><summary>为什么？</summary><div className="feedbackExplainBody">
      <div><b lang="en">{word.en}</b><span>{word.level}</span><span>{word.category}</span>{word.meanings?.[0]?.partOfSpeech && <span>{word.meanings[0].partOfSpeech}</span>}</div>
      <p>{word.zh}</p>{word.meanings?.[0]?.usageNote && <p className="feedbackUsage">{word.meanings[0].usageNote}</p>}
      {word.meanings && word.meanings.length > 1 && <details className="feedbackMeanings"><summary>更多释义</summary><ol>{word.meanings.slice(1).map(meaning => <li key={meaning.text}>{meaning.text}{meaning.usageNote && <small>{meaning.usageNote}</small>}</li>)}</ol></details>}
      {word.collocations?.length ? <p className="feedbackUsage">常见搭配：{word.collocations.slice(0, 2).join('、')}</p> : null}
      {word.example && <blockquote><span lang="en">{word.example}</span><span>{word.exampleZh}</span></blockquote>}
    </div></details>
  </div>
}
