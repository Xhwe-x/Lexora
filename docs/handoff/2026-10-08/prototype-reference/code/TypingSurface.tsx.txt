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
