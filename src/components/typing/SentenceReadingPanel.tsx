import { useId, useRef, useState } from 'react'
import { Pencil } from 'lucide-react'
import { loadSentenceReading, saveSentenceReading } from '../../features/sentences/reading'
import { generateSentenceParts } from '../../features/sentences/parts'
import type { SentenceAnalysis } from '../../features/sentences/analysis'
import { SentenceAnswerCards } from './SentenceAnswerCards'
import { Button } from '../ui/button'

/** Local reading edits never alter the frozen exercise or its grading answer. */
export function SentenceReadingPanel({ sentence, chinese, analysis, highlightWord, displaySentenceInitial = true }: { sentence: string; chinese?: string; analysis?: SentenceAnalysis; highlightWord?: string; displaySentenceInitial?: boolean }) {
  const [saved, setSaved] = useState(() => loadSentenceReading(sentence))
  const translation = saved.translationEdited ? saved.translation ?? '' : chinese || saved.translation || ''
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(translation)
  const [message, setMessage] = useState('')
  const [unsupported, setUnsupported] = useState(false)
  const [conflict, setConflict] = useState(false)
  const cancel = () => {
    setEditing(false); setMessage(''); composing.current = false; commitUntil.current = 0
    window.setTimeout(() => editRef.current?.focus())
  }
  const composing = useRef(false)
  const commitUntil = useRef(0)
  const editRef = useRef<HTMLButtonElement>(null)
  const id = useId()
  const save = () => {
    if (composing.current) return
    const result = saveSentenceReading(sentence, { translation: draft.trim() }, undefined, saved)
    if (!result.ok) {
      setConflict(result.code === 'conflict')
      setMessage('保存失败，已保留输入内容。' + result.message)
      return
    }
    setSaved(loadSentenceReading(sentence)); setConflict(false); setEditing(false); setMessage('翻译已保存到本浏览器。')
    window.setTimeout(() => editRef.current?.focus())
  }
  const generate = () => {
    const generated = generateSentenceParts(sentence)
    if (!generated.ok) { setUnsupported(true); return }
    const result = saveSentenceReading(sentence, { sentenceParts: generated.record.sentenceParts, source: generated.record.source }, undefined, saved)
    if (!result.ok) {
      setConflict(result.code === 'conflict')
      setMessage('保存失败，未保存分析；已保留翻译输入内容。' + result.message); return
    }
    setSaved(loadSentenceReading(sentence)); setConflict(false); setMessage('成分分析已生成并保存到本浏览器。')
  }
  const reloadConflict = () => {
    const latest = loadSentenceReading(sentence)
    setSaved(latest)
    setConflict(Boolean(latest.writeBlocked))
    setMessage(latest.issue || (editing ? '已刷新本地记录，未保存的输入仍保留。请核对后再保存。' : '已刷新本地记录。'))
  }
  return <div className="sentenceReadingPanel">
    <SentenceAnswerCards sentence={sentence} analysis={analysis} parts={saved.sentenceParts} source={saved.source} highlightWord={highlightWord} displaySentenceInitial={displaySentenceInitial}/>
    {editing ? <form className="sentenceTranslationEditor" onSubmit={event => { event.preventDefault(); save() }} onKeyDown={event => {
      if (event.key === 'Tab') return
      event.stopPropagation()
      if (event.key === 'Escape' && !event.repeat && !composing.current && !event.nativeEvent.isComposing && event.keyCode !== 229) {
        event.preventDefault(); cancel(); return
      }
      if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); if (!composing.current && !event.nativeEvent.isComposing && event.keyCode !== 229 && !event.repeat && performance.now() >= commitUntil.current) save() }
    }}>
      <label htmlFor={id}>整句中文</label><textarea id={id} onCompositionStart={() => { composing.current = true }} onCompositionEnd={() => { composing.current = false; commitUntil.current = performance.now() + 80 }} autoFocus rows={3} value={draft} onChange={event => { setDraft(event.target.value); setMessage('') }}/>
      <div className="sentenceTranslationActions"><Button type="submit">保存翻译</Button><Button type="button" variant="secondary" onClick={cancel}>取消</Button></div>
    </form> : <div className="sentenceTranslation"><p>{translation || '暂无中文翻译'}</p><Button ref={editRef} data-reading-edit-control type="button" variant="ghost" aria-label="编辑整句中文" onClick={() => { setDraft(translation); setEditing(true); setMessage('') }}><Pencil size={16}/></Button></div>}
    {!saved.sentenceParts?.length && <Button type="button" variant="secondary" disabled={unsupported} aria-describedby={unsupported ? id + '-unsupported' : undefined} onClick={generate}>生成成分分析</Button>}
    {unsupported && <p className="sentenceReadingMessage" id={id + '-unsupported'} role="status"><span>暂时无法分析</span>。离线分析仅支持内置例句和部分简单句型，可继续品读或编辑翻译。</p>}
    {(message || saved.issue) && <p className="sentenceReadingMessage" role="status">{message || saved.issue}</p>}
    {conflict && <Button type="button" variant="secondary" onClick={reloadConflict}>刷新本地记录</Button>}
  </div>
}
