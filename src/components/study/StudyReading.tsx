import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { StudyEntry } from '../../features/study/library'
import { gradeStudy, STUDY_MAX_ANSWER, STUDY_TYPE_LABELS } from '../../features/study/library'
import { spellingDifference } from '../../features/typing/spellingDifference'
import { getExampleAnalysis } from '../../features/sentences/exampleAnalysis'
import { SentenceReadingPanel } from '../typing/SentenceReadingPanel'
import { WordTypingInput } from '../typing/WordTypingInput'
import type { TypingSound } from '../typing/typingSounds'
import { SpeechButton } from '../audio/SpeechButton'
import { Button } from '../ui/button'
import type { ImmersiveAttemptMeta } from '../typing/SentenceTyper'

type Helpers = { length: boolean; firstLetter: boolean; liveColor: boolean }
type Props = { entries: StudyEntry[]; helpers?: Helpers; onSound?: (sound: TypingSound) => void; onReadingComplete?: () => void }
const neutralHelpers: Helpers = { length: false, firstLetter: false, liveColor: false }

/** Local reading retries leave the frozen test entries and recorded results untouched. */
export function StudyReading({ entries, helpers = neutralHelpers, onSound, onReadingComplete }: Props) {
  const cards = useRef(new Map<string, HTMLElement>())
  useEffect(() => { if (entries[0]) cards.current.get(entries[0].id)?.focus() }, [entries])
  const next = (index: number) => {
    const nextCard = entries[index + 1] && cards.current.get(entries[index + 1].id)
    if (nextCard) { nextCard.focus({ preventScroll: true }); nextCard.scrollIntoView?.({ block: 'start' }) }
    else onReadingComplete?.()
  }
  return <div className="studyReading">{entries.map((entry, index) => <StudyReadingEntry key={entry.id} entry={entry} helpers={helpers} onSound={onSound}
    register={element => { if (element) cards.current.set(entry.id, element); else cards.current.delete(entry.id) }} onNext={() => next(index)}/>)}</div>
}

function StudyReadingEntry({ entry, helpers, onSound, onNext, register }: { entry: StudyEntry; helpers: Helpers; onSound?: (sound: TypingSound) => void; onNext: () => void; register: (element: HTMLElement | null) => void }) {
  const [retrying, setRetrying] = useState(false)
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const nextRef = useRef<HTMLButtonElement>(null)
  const attemptMeta = useRef<ImmersiveAttemptMeta | undefined>(undefined)
  useEffect(() => { if (!retrying && notice) nextRef.current?.focus() }, [notice, retrying])
  const retry = () => { attemptMeta.current = undefined; setAnswer(''); setError(''); setNotice(''); setRetrying(true) }
  const submit = (finalValue: string) => {
    setAnswer(finalValue)
    if (finalValue.length > STUDY_MAX_ANSWER) return false
    if (attemptMeta.current?.revealed) { setNotice('已显示本次参考答案。'); setRetrying(false); return true }
    if (!gradeStudy(entry.en, finalValue, entry.type)) { setError(spellingDifference(entry.en, finalValue, entry.type !== 'word')); return false }
    setNotice('本次练习完成。'); setRetrying(false)
    return true
  }
  const readingKey = (event: KeyboardEvent<HTMLElement>) => {
    if (retrying || event.defaultPrevented) return
    const target = event.target as HTMLElement
    if (target.closest('input, textarea, select, form, [contenteditable="true"], [data-reading-edit-control]')) return
    if (event.key !== 'Enter' && !(event.ctrlKey && event.key === ';')) return
    if (event.repeat || event.nativeEvent.isComposing || event.keyCode === 229) { event.preventDefault(); return }
    if (event.ctrlKey && event.key === ';') { event.preventDefault(); retry() }
    else if (!event.ctrlKey && !event.metaKey && !event.altKey && (!target.closest('button, summary') || target.closest('[data-study-reading-next]'))) { event.preventDefault(); onNext() }
  }
  const tooLong = answer.length > STUDY_MAX_ANSWER
  return <article ref={register} tabIndex={-1} className="studyResult studyReadingEntry" aria-label={`${STUDY_TYPE_LABELS[entry.type]}品读：${entry.zh}`} onKeyDown={readingKey}>
    <small>{STUDY_TYPE_LABELS[entry.type]}</small>
    <div className="studyReadingContent">
    {retrying ? <><h2>{entry.zh}</h2><p className="studyInstruction">根据中文，再拼写一次；本次练习不改变测试结果。</p>
      <WordTypingInput immersive localPractice value={answer} expected={entry.en} displaySentenceInitial={entry.type === 'sentence'} punctuationOptional={entry.type !== 'word'} inputId={`study-reading-input-${entry.id}`} helpers={helpers} usedAssists={[]}
        targetLabel={entry.type === 'sentence' ? '请拼写整句' : entry.type === 'phrase' ? '请拼写短语' : '请拼写单词'} label={`输入英文${STUDY_TYPE_LABELS[entry.type]}`}
        inputError={tooLong ? `输入最多 ${STUDY_MAX_ANSWER} 字符，当前 ${answer.length} 字符。内容已完整保留，请缩短后再检查。` : error} submitDisabled={tooLong}
        onChange={value => { setAnswer(value); setError('') }} onAttemptComplete={meta => { attemptMeta.current = meta }} onSubmit={submit} onReveal={() => { setNotice('已显示本次参考答案。'); setRetrying(false) }} onAssistShown={() => undefined} onSound={onSound} showHelperStatus={false}/>
      <Button type="button" variant="secondary" onClick={() => { setNotice('已返回品读。'); setRetrying(false) }}>返回品读</Button>
    </> : <>
      {entry.type === 'word' ? <><h2 lang="en">{entry.en}</h2><p>{entry.zh}</p></> : <SentenceReadingPanel key={entry.en} sentence={entry.en} chinese={entry.zh} analysis={getExampleAnalysis(entry.en)} displaySentenceInitial={entry.type === 'sentence'}/>}
      <SpeechButton text={entry.en} size="small"/>
      {entry.context && <p className="studyContext">语境：{entry.context}</p>}
      {notice && <p role="status" className="studyReadingNotice">{notice}</p>}
    </>}
    </div>
    {!retrying && <div className="readingFooter"><Button type="button" variant="secondary" onClick={retry} aria-keyshortcuts="Control+;">再来一次 <kbd>Ctrl + ;</kbd></Button><Button ref={nextRef} data-study-reading-next type="button" onClick={onNext} aria-keyshortcuts="Enter">下一题 <kbd>Enter</kbd></Button></div>}
  </article>
}


