# Current code excerpts — 2026-10-08

These are source-faithful copies at handoff time. They are documentation only.

## `src/components/exercise/TypingExercise.tsx`

```tsx
import type { Word } from '../../features/words/types'
import { TypingSurface } from '../typing/TypingSurface'
import { stripTrailingChineseFullStops } from '../../lib/text'

export function TypingExercise({ word, value, disabled, onChange, onSubmit, onSound }: { word: Word; value: string; disabled?: boolean; onChange: (value: string) => void; onSubmit: () => void; onSound?: (sound: 'key' | 'backspace') => void }) {
  return <section className="typingExercise">
    <div className="exerciseKicker">主动回忆</div>
    <p className="exerciseInstruction">输入单词。英文答案会在提交后显示。</p>
    <h1 className="exercisePrompt">{word.zh}</h1>
    {word.exampleZh && <p className="typingHint">语境：{stripTrailingChineseFullStops(word.exampleZh)}</p>}
    {word.meanings?.[0]?.partOfSpeech && <p className="typingHint">目标词性：{word.meanings[0].partOfSpeech}</p>}
    <TypingSurface value={value} expected={word.en} disabled={disabled} label="输入英文单词" placeholder="输入英文单词" onChange={onChange} onSubmit={onSubmit} onSound={onSound}/>
  </section>
}
```

## `src/components/typing/TypingSurface.tsx`

```tsx
import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type RefObject } from 'react'
import { Button } from '../ui/button'
import { GuidedSentenceInput } from './GuidedSentenceInput'
import { prepareTypingSounds } from './typingSounds'

type TypingSurfaceProps = { value: string; expected: string; disabled?: boolean; label: string; placeholder?: string; mode?: 'word' | 'sentence'; sentenceInputMode?: 'full' | 'guided'; onChange: (value: string) => void; onSubmit: () => void; onSound?: (sound: 'key' | 'backspace') => void }

export function TypingSurface({ value, expected, disabled = false, label, placeholder, mode = 'word', sentenceInputMode = 'full', onChange, onSubmit, onSound }: TypingSurfaceProps) {
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null)
  const [composing, setComposing] = useState(false)
  const composingRef = useRef(false)
  const lastSoundAt = useRef(0)
  useEffect(() => { if (!disabled) inputRef.current?.focus() }, [disabled, expected])
  let characterIndex = 0
  const words = expected.split(' ')
  const setComposition = (next: boolean) => { composingRef.current = next; setComposing(next) }
  const submit = () => { if (!composingRef.current && value.trim() && !disabled) { prepareTypingSounds(); onSubmit() } }
  const playKeySound = (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || composing || event.key === 'Process' || event.ctrlKey || event.metaKey || event.altKey) return
    const sound = event.key === 'Backspace' ? 'backspace' : event.key.length === 1 ? 'key' : undefined
    if (!sound || (event.repeat && Date.now() - lastSoundAt.current < 72)) return
    lastSoundAt.current = Date.now()
    onSound?.(sound)
  }
  return <form hidden={disabled} className={`glass typingSurface typingSurface-${mode}`} onSubmit={event => {
    event.preventDefault()
    submit()
  }}>
    {mode === 'word' && <div className="typingSlots" aria-hidden="true">
      {words.map((word, wordIndex) => {
        const start = characterIndex
        characterIndex += word.length + 1
        return <span className="typingSlotWord" key={`${word}-${wordIndex}`}>{word.split('').map((letter, index) => {
          const typed = value[start + index] ?? ''
          return <span className={`typingSlot${typed ? ' isFilled' : ''}`} key={`${index}-${typed}`}>{typed}</span>
        })}</span>
      })}
    </div>}
    {!(mode === 'sentence' && sentenceInputMode === 'guided') && <label className="srOnly" htmlFor="typing-surface-input">{label}</label>}
    {mode === 'sentence'
      ? sentenceInputMode === 'guided'
        ? <GuidedSentenceInput value={value} expected={expected} disabled={disabled} label={label} onChange={onChange} onSubmit={submit} onComposingChange={setComposition} onSound={onSound}/>
        : <textarea id="typing-surface-input" ref={inputRef as RefObject<HTMLTextAreaElement>} className="typingSurfaceInput typingSurfaceTextarea" value={value} disabled={disabled} onChange={(event: ChangeEvent<HTMLTextAreaElement>) => onChange(event.target.value)} onKeyDown={(event: KeyboardEvent<HTMLTextAreaElement>) => { playKeySound(event); if (event.key === 'Enter' && !event.nativeEvent.isComposing && !composing) { event.preventDefault(); submit() } }} onCompositionStart={() => setComposition(true)} onCompositionEnd={() => setComposition(false)} placeholder={placeholder} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} lang="en" rows={2}/>
      : <input id="typing-surface-input" ref={inputRef as RefObject<HTMLInputElement>} className="typingSurfaceInput" value={value} disabled={disabled} onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value)} onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => { playKeySound(event); if (event.key === 'Enter' && (event.nativeEvent.isComposing || composing)) event.preventDefault() }} onCompositionStart={() => setComposition(true)} onCompositionEnd={() => setComposition(false)} placeholder={placeholder} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} lang="en"/>}
    {!disabled && <><Button type="submit" className="typingSubmit" disabled={!value.trim()} aria-keyshortcuts="Enter">检查答案 <kbd>Enter</kbd></Button>
    <p className="typingKeyboardHelp">按 Enter 检查答案</p></>}
  </form>
}
```

## `src/features/words/scheduler.ts`: interval and `rateWord`

```ts
const REVIEW_INTERVALS_MS = [
  10 * 60 * 1000,
  24 * 60 * 60 * 1000,
  3 * 24 * 60 * 60 * 1000,
  7 * 24 * 60 * 60 * 1000,
  14 * 24 * 60 * 60 * 1000,
  30 * 24 * 60 * 60 * 1000
]

export function rateWord(
  progress: WordProgress | undefined,
  correct: boolean,
  now = new Date(),
  source: WordSessionSource = 'scheduled-review'
): WordProgress {
  const base = progress ?? { status: 'new', correct: 0, wrong: 0 }
  if (source === 'practice' && correct) return base
  const correctCount = base.correct + (correct ? 1 : 0)
  const wrongCount = base.wrong + (correct ? 0 : 1)
  const previousStreak = base.correctStreak ?? (base.status === 'known' ? 4 : Math.min(base.correct, 3))
  const correctStreak = source === 'retry' && correct ? 1 : correct ? previousStreak + 1 : 0
  const status: WordProgress['status'] = correct && correctStreak >= 4 ? 'known' : 'learning'
  const interval = source === 'retry'
    ? REVIEW_INTERVALS_MS[0]
    : correct
    ? REVIEW_INTERVALS_MS[Math.min(Math.max(correctStreak - 1, 0), REVIEW_INTERVALS_MS.length - 1)]
    : REVIEW_INTERVALS_MS[0]
  const next = new Date(now.getTime() + interval)

  return {
    ...base,
    status,
    correct: correctCount,
    wrong: wrongCount,
    correctStreak,
    lastReviewedAt: now.toISOString(),
    nextReviewAt: next.toISOString()
  }
}

export default getDailyNewWordsForProfile
```

## Container CSS pieces

```css
/* src/styles/shell.css */
.appShell { min-width: 0; min-height: 100vh; display: grid; grid-template-columns: 216px minmax(0, 1fr); }
.appShell--home .mainArea { min-width: 0; width: 100%; max-width: none; }
.mainArea { min-width: 0; max-width: 1240px; width: 100%; margin: 0 auto; padding: 44px 52px 84px; }
.appShell { grid-template-columns: 244px minmax(0, 1fr); padding: 14px; gap: 14px; }
.mainArea { padding: 36px 44px 76px; }

/* src/styles/home-glass.css contains a 1400px Home rule, but is not imported
   by src/styles/index.css and is therefore inactive at runtime. */

/* src/styles/home.css */
.appShell--home { background: transparent; }
.typingHome { width: min(100%, 780px); margin: 0; padding: 0; color: var(--ink); background: transparent; }
@media (max-width: 620px) { .typingHome { width: 100%; } }

/* src/styles/typing.css */
.typingExercise { width: min(100%, 720px); margin: auto; text-align: center; }
.typingSurface { width: min(100%, 640px); margin: 28px auto 0; padding: 20px; border-radius: 26px; }
@media (max-width: 620px) { .typingSurface { padding: 16px; border-radius: 24px; } }
:root[data-typing-compact] .typingSurface { margin-top: 12px; padding: 12px; }
@media (max-width: 320px) { .typingSurface { padding: 14px; } }
```

