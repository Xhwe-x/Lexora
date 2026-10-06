import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, BookOpenCheck, CheckCircle2, RotateCcw, XCircle } from 'lucide-react'
import type { ArticleReviewPack as ArticleReviewPackData } from '../../features/reader/reviewPack'
import { buildReviewContextByWordId } from '../../features/reader/reviewPack'
import type { Word } from '../../features/words/types'
import type { ReviewContextByWordId } from '../../learning/sessionQueue'

function normalizeAnswer(value: string) {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase()
}

function labelFor(type: ArticleReviewPackData['prompts'][number]['type']) {
  return type === 'comprehension' ? '理解回顾' : type === 'cloze' ? '语境填空' : type === 'recall' ? '主动回忆' : '回忆提示'
}

export function ArticleReviewPack({ pack, savedWords = [], onBack, onOpenReview }: {
  pack: ArticleReviewPackData
  savedWords?: Word[]
  onBack: () => void
  onOpenReview: (contextByWordId?: ReviewContextByWordId) => void
}) {
  const [index, setIndex] = useState(0)
  const [answer, setAnswer] = useState('')
  const [result, setResult] = useState<'idle' | 'correct' | 'incorrect'>('idle')
  const inputRef = useRef<HTMLInputElement>(null)
  const prompt = pack.prompts[index]
  const finalPrompt = index >= pack.prompts.length
  const gradedPrompt = Boolean(prompt?.answer) && (prompt?.type === 'cloze' || prompt?.type === 'recall')
  const canOpenReview = savedWords.length > 0

  useEffect(() => {
    setIndex(0)
    setAnswer('')
    setResult('idle')
  }, [pack.contentId, pack.completedAt])

  useEffect(() => {
    if (!prompt || !gradedPrompt) return
    inputRef.current?.focus()
  }, [gradedPrompt, index, prompt])

  const next = () => {
    setIndex(value => value + 1)
    setAnswer('')
    setResult('idle')
  }

  const submit = () => {
    if (!prompt?.answer || !answer.trim()) return
    setResult(normalizeAnswer(answer) === normalizeAnswer(prompt.answer) ? 'correct' : 'incorrect')
  }

  return <div className="articleReviewPack pageEnter">
    <button className="textButton articleReviewBack" type="button" onClick={onBack}><ArrowLeft size={16}/> 返回文章</button>
    <section className="articleReviewHero">
      <div className="readerCompletionIcon"><BookOpenCheck size={23}/></div>
      <span className="eyebrow">ARTICLE REVIEW</span><h1>{pack.title}</h1>
      <p>用几道简短练习回到文章语境；完成后，已保存的词会进入统一复习。</p>
      <div className="articleReviewMeta"><span>{Math.min(index + 1, pack.prompts.length)} / {pack.prompts.length} 提示</span>{pack.elapsedSeconds !== undefined && <span>本次用时 {pack.elapsedSeconds} 秒</span>}</div>
    </section>
    {!finalPrompt && prompt ? <section className="articleReviewSection" aria-live="polite">
      <div className="sectionHeading"><div><span className="eyebrow">{labelFor(prompt.type)}</span><h2>{gradedPrompt ? '回到这句语境' : '先想一想文章内容'}</h2></div><span>{index + 1} / {pack.prompts.length}</span></div>
      {!gradedPrompt ? <>
        <p className="articleReviewPrompt">{prompt.prompt}</p>
        <p className="articleReviewUngraded">这是一条非评分回顾提示。你可以在心里回答，或直接继续。</p>
        <button className="secondaryButton" type="button" onClick={next}>跳过 / 继续</button>
      </> : <>
        <p className="articleReviewPrompt">{prompt.prompt}</p>
        <label className="articleReviewAnswer">你的答案
          <input ref={inputRef} value={answer} onChange={event => { setAnswer(event.target.value); setResult('idle') }} onKeyDown={event => { if (event.key === 'Enter') submit() }} placeholder="输入英文答案" autoComplete="off" />
        </label>
        {result === 'idle' ? <button className="primaryButton" type="button" onClick={submit} disabled={!answer.trim()}>检查答案</button> : <div className={`feedback ${result === 'correct' ? 'good' : 'bad'}`}><span>{result === 'correct' ? <CheckCircle2 size={17}/> : <XCircle size={17}/>}</span><div><strong>{result === 'correct' ? '正确。' : '再看一次原句。'}</strong>{result === 'incorrect' && prompt.answer && <p>答案：{prompt.answer}</p>}</div><button className="secondaryButton" type="button" onClick={next}>继续</button></div>}
      </>}
    </section> : <section className="articleReviewSection">
      <div className="sectionHeading"><div><span className="eyebrow">READY FOR REVIEW</span><h2>把这些词带回复习</h2></div></div>
      <p className="articleReviewPrompt">本页不会另存一套学习进度。进入复习后，答题结果会由 Lexora 的统一复习流程记录。</p>
      {savedWords.length > 0 && <div className="articleReviewWords">{savedWords.map(word => <span key={word.id}>{word.en}</span>)}</div>}
      <button className="primaryButton" type="button" disabled={!canOpenReview} onClick={() => onOpenReview(buildReviewContextByWordId(pack, savedWords))}><RotateCcw size={16}/>完成并进入复习</button>
    </section>}
  </div>
}
