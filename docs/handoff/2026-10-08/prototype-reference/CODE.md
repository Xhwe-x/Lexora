# Code reference

These are verbatim snapshots from the listed source paths at commit `6c257d9b2864dcbe440e4e4c5dbbe372c2ffb17b`. The component parameter types inline in each exported function are the relevant props reference. Dependencies are intentionally not included as application/business implementation.

## TypingExercise.tsx

Source: `src/components/exercise/TypingExercise.tsx`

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

## TypingSurface.tsx

Source: `src/components/typing/TypingSurface.tsx`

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

## GuidedSentenceInput.tsx

Source: `src/components/typing/GuidedSentenceInput.tsx`

```tsx
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'

function toParts(value: string) { return value.replace(/\r\n?|\n|\t/g, ' ').split(' ') }

export function GuidedSentenceInput({ value, expected, disabled, label, onChange, onSubmit = () => undefined, onComposingChange = () => undefined, onSound }: { value: string; expected: string; disabled: boolean; label: string; onChange: (value: string) => void; onSubmit?: () => void; onComposingChange?: (composing: boolean) => void; onSound?: (sound: 'key' | 'backspace') => void }) {
  const fields = useRef<Array<HTMLInputElement | null>>([])
  const composingChangeRef = useRef(onComposingChange)
  composingChangeRef.current = onComposingChange
  const lastEmitted = useRef(value)
  const [parts, setParts] = useState(() => toParts(value))
  const [composing, setComposing] = useState(false)
  const words = useMemo(() => expected.split(/\s+/), [expected])
  useEffect(() => {
    if (value !== lastEmitted.current) {
      lastEmitted.current = value
      setParts(toParts(value))
    }
  }, [value])
  useEffect(() => {
    if (!disabled && !document.activeElement?.closest('[role="dialog"]')) fields.current[0]?.focus()
  }, [disabled, expected])
  useEffect(() => () => composingChangeRef.current(false), [])

  const emit = (next: string[]) => {
    const aggregate = next.join(' ')
    lastEmitted.current = aggregate
    setParts(next)
    onChange(aggregate)
  }
  const move = (index: number) => fields.current[index]?.focus()
  const update = (index: number, next: string) => {
    if (/\s/.test(next)) {
      const pasted = next.split(/\s+/).filter(Boolean)
      const result = [...parts]
      pasted.forEach((part, offset) => { result[index + offset] = part })
      emit(result)
      return
    }
    const result = [...parts]
    result[index] = next
    emit(result)
  }
  const setComposition = (next: boolean) => { setComposing(next); onComposingChange(next) }
  const keyDown = (event: KeyboardEvent<HTMLInputElement>, index: number) => {
    if (event.nativeEvent.isComposing || composing || event.key === 'Process') { if (event.key === 'Enter' || event.key === ' ') event.preventDefault(); return }
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === 'Enter') { event.preventDefault(); onSubmit(); return }
    if (event.key === ' ') { event.preventDefault(); if (event.currentTarget.value) move(index + 1); return }
    if (event.key === 'Backspace') { onSound?.('backspace'); if (!event.currentTarget.value && index > 0) move(index - 1); return }
    if (event.key.length === 1) onSound?.('key')
  }
  return <div className="guidedSentenceInput" role="group" aria-label={label}>
    <p className="guidedSentenceAssist">空格进入下一个单词，Enter 检查答案。</p>
    <div className="guidedSentenceFields">
      {Array.from({ length: Math.max(words.length, parts.length) }, (_, index) => <input key={index} ref={element => { fields.current[index] = element }} className="guidedSentenceField" value={parts[index] ?? ''} disabled={disabled} aria-label={`第 ${index + 1} 个单词`} onChange={(event: ChangeEvent<HTMLInputElement>) => update(index, event.target.value)} onKeyDown={event => keyDown(event, index)} onCompositionStart={() => setComposition(true)} onCompositionEnd={() => setComposition(false)} onBlur={() => emit(parts)} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} lang="en" />)}
    </div>
  </div>
}
```

## PracticeControls.tsx

Source: `src/components/typing/PracticeControls.tsx`

```tsx
import { Settings2, Volume2, VolumeX, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { Modal } from '../common/Modal'
import { SegmentedControl } from '../common/SegmentedControl'
import { Button } from '../ui/button'
import type { SentenceInputMode } from './usePracticePreferences'
import { prepareTypingSounds, setTypingSoundEnabled, setTypingSoundVolume } from './typingSounds'

export function PracticeControls({ soundEnabled, soundVolume, onSoundEnabledChange, onSoundVolumeChange, sentenceInputMode, onSentenceInputModeChange, showInputMode = true }: { soundEnabled: boolean; soundVolume: number; onSoundEnabledChange: (enabled: boolean) => void; onSoundVolumeChange: (volume: number) => void; sentenceInputMode?: SentenceInputMode; onSentenceInputModeChange?: (mode: SentenceInputMode) => void; showInputMode?: boolean }) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  return <><div className="practiceControls glass" aria-label="练习偏好">
    <Button type="button" variant="icon" className="practiceSoundToggle" aria-label={soundEnabled ? '关闭按键音效' : '开启按键音效'} aria-pressed={soundEnabled} onClick={() => { if (!soundEnabled) prepareTypingSounds?.(); setTypingSoundEnabled?.(!soundEnabled); onSoundEnabledChange(!soundEnabled) }}>{soundEnabled ? <Volume2 size={19}/> : <VolumeX size={19}/>}</Button>
    <Button ref={triggerRef} type="button" variant="icon" aria-label="练习偏好" onClick={() => setOpen(true)}><Settings2 size={19}/></Button>
  </div><Modal open={open} onClose={() => setOpen(false)} triggerRef={triggerRef} ariaLabel="练习偏好" className="practicePreferencesDialog">
      <div className="practicePreferencesTitle"><h2>练习偏好</h2><Button type="button" variant="icon" aria-label="关闭练习偏好" onClick={() => setOpen(false)}><X size={18}/></Button></div>
      <p>音效仅在你按键或点击后播放；重置学习记录不会重置此偏好。</p>
      <label className="practiceVolume"><span>音量</span><input type="range" min="0" max="1" step="0.05" value={soundVolume} onChange={event => { const next = Number(event.target.value); setTypingSoundVolume?.(next); onSoundVolumeChange(next) }}/></label>
      {showInputMode && sentenceInputMode && onSentenceInputModeChange && <div className="practiceInputMode"><span>句子输入</span><SegmentedControl ariaLabel="句子输入方式" value={sentenceInputMode} onChange={onSentenceInputModeChange} items={[{ value: 'full', label: '整句' }, { value: 'guided', label: '逐词引导' }]}/></div>}
    </Modal></>
}
```

