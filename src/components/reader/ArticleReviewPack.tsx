import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, BookOpenCheck, CheckCircle2, RotateCcw, XCircle } from 'lucide-react'
import type { ArticleReviewPack as ArticleReviewPackData } from '../../features/reader/reviewPack'
import { buildReviewContextByWordId, recallPromptText } from '../../features/reader/reviewPack'
import type { Word } from '../../features/words/types'
import type { ReviewContextByWordId } from '../../learning/sessionQueue'
import { Button } from '../ui/button'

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
  const continueRef = useRef<HTMLButtonElement>(null)
  const composingRef = useRef(false)
  const prompt = pack.prompts[index]
  const finalPrompt = index >= pack.prompts.length
  const gradedPrompt = Boolean(prompt?.answer) && (prompt?.type === 'cloze' || prompt?.type === 'recall')
  const canOpenReview = savedWords.length > 0
  // Older V1 packs stored the unmasked sentence. Never display that legacy prompt.
  const question = prompt?.type === 'recall' && prompt.contextSentence && prompt.answer && !prompt.prompt.includes('_____')
    ? recallPromptText(prompt.contextSentence, prompt.answer, savedWords.find(word => word.id === prompt.wordId)?.zh)
    : prompt?.prompt

  useEffect(() => {
    setIndex(0)
    setAnswer('')
    setResult('idle')
  }, [pack.contentId, pack.completedAt])

  useEffect(() => {
    if (!prompt || !gradedPrompt) return
    if (result === 'idle') inputRef.current?.focus()
    else continueRef.current?.focus()
  }, [gradedPrompt, index, prompt, result])

  const next = () => {
    setIndex(value => value + 1)
    setAnswer('')
    setResult('idle')
  }

  const submit = () => {
    if (composingRef.current || !prompt?.answer || !answer.trim()) return
    setResult(normalizeAnswer(answer) === normalizeAnswer(prompt.answer) ? 'correct' : 'incorrect')
  }

  return <div className="articleReviewPack pageEnter">
    <Button className="articleReviewBack" variant="ghost" type="button" onClick={onBack}><ArrowLeft size={16}/> 返回文章</Button>
    <section className="articleReviewHero">
      <div className="readerCompletionIcon"><BookOpenCheck size={23}/></div>
      <h1 lang="en">{pack.title}</h1>
      <p>用几道简短练习回到文章语境；完成后，已保存的词会进入统一复习。</p>
      <div className="articleReviewMeta"><span>{Math.min(index + 1, pack.prompts.length)} / {pack.prompts.length} 提示</span>{pack.elapsedSeconds !== undefined && <span>本次用时 {pack.elapsedSeconds} 秒</span>}</div>
    </section>
    {!finalPrompt && prompt ? <section className="articleReviewSection" aria-live="polite">
      <div className="sectionHeading"><div><h2>{labelFor(prompt.type)}：{gradedPrompt ? '回到这句语境' : '先想一想文章内容'}</h2></div><span>{index + 1} / {pack.prompts.length}</span></div>
      {!gradedPrompt ? <>
        <p className="articleReviewPrompt">{prompt.prompt}</p>
        <p className="articleReviewUngraded">这是一条非评分回顾提示。你可以在心里回答，或直接继续。</p>
        <Button variant="secondary" type="button" onClick={next}>跳过 / 继续</Button>
      </> : <>
        <p className="articleReviewPrompt">{question}</p>
        <label className="articleReviewAnswer">你的答案
          <input ref={inputRef} value={answer} onCompositionStart={() => { composingRef.current = true }} onCompositionEnd={() => { composingRef.current = false }} onChange={event => { setAnswer(event.target.value); setResult('idle') }} onKeyDown={event => { if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.keyCode === 229 || composingRef.current) return
            event.preventDefault()
            if (event.repeat) return
            if (result === 'idle') submit()
            else next() }} placeholder="输入英文答案" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} lang="en" />
        </label>
        {result === 'idle' ? <Button type="button" onClick={submit} disabled={!answer.trim()}>检查答案</Button> : <div className={`feedback ${result === 'correct' ? 'good' : 'bad'}`}><span>{result === 'correct' ? <CheckCircle2 size={17}/> : <XCircle size={17}/>}</span><div><strong>{result === 'correct' ? '正确。' : '再看一次原句。'}</strong>{result === 'incorrect' && prompt.answer && <p>答案：{prompt.answer}</p>}</div><Button ref={continueRef} variant="secondary" type="button" onClick={next} onKeyDown={event => {
          if (event.key === 'Enter' && (event.repeat || event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault()
        }}>继续</Button></div>}
      </>}
    </section> : <section className="articleReviewSection">
      <div className="sectionHeading"><div><h2>把这些词带回复习</h2></div></div>
      <p className="articleReviewPrompt">本页不会另存一套学习进度。进入复习后，答题结果会由 Lexora 的统一复习流程记录。</p>
      {savedWords.length > 0 && <div className="articleReviewWords">{savedWords.map(word => <span key={word.id}>{word.en}</span>)}</div>}
      <Button type="button" disabled={!canOpenReview} onClick={() => onOpenReview(buildReviewContextByWordId(pack, savedWords))}><RotateCcw size={16}/>完成并进入复习</Button>
    </section>}
  </div>
}
