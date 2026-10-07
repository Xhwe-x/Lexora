import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type RefObject } from 'react'
import { Button } from '../ui/button'

type TypingSurfaceProps = { value: string; expected: string; disabled?: boolean; label: string; placeholder?: string; mode?: 'word' | 'sentence'; onChange: (value: string) => void; onSubmit: () => void }

export function TypingSurface({ value, expected, disabled = false, label, placeholder, mode = 'word', onChange, onSubmit }: TypingSurfaceProps) {
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null)
  const [composing, setComposing] = useState(false)
  useEffect(() => { if (!disabled) inputRef.current?.focus() }, [disabled, expected])
  let characterIndex = 0
  const words = expected.split(' ')
  return <form hidden={disabled} className={`glass typingSurface typingSurface-${mode}`} onSubmit={event => {
    event.preventDefault()
    if (!composing && value.trim() && !disabled) onSubmit()
  }}>
    {mode === 'word' && <div className="typingSlots" aria-hidden="true">
      {words.map((word, wordIndex) => {
        const start = characterIndex
        characterIndex += word.length + 1
        return <span className="typingSlotWord" key={`${word}-${wordIndex}`}>{word.split('').map((letter, index) => {
          const typed = value[start + index] ?? ''
          return <span className="typingSlot" key={index}>{typed}</span>
        })}</span>
      })}
    </div>}
    <label className="srOnly" htmlFor="typing-surface-input">{label}</label>
    {mode === 'sentence'
      ? <textarea id="typing-surface-input" ref={inputRef as RefObject<HTMLTextAreaElement>} className="typingSurfaceInput typingSurfaceTextarea" value={value} disabled={disabled} onChange={(event: ChangeEvent<HTMLTextAreaElement>) => onChange(event.target.value)} onKeyDown={(event: KeyboardEvent<HTMLTextAreaElement>) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing && !composing) { event.preventDefault(); if (value.trim() && !disabled) onSubmit() } }} onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)} placeholder={placeholder} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} lang="en" rows={2}/>
      : <input id="typing-surface-input" ref={inputRef as RefObject<HTMLInputElement>} className="typingSurfaceInput" value={value} disabled={disabled} onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value)} onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => { if (event.key === 'Enter' && (event.nativeEvent.isComposing || composing)) event.preventDefault() }} onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)} placeholder={placeholder} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} lang="en"/>}
    {!disabled && <><Button type="submit" className="typingSubmit" disabled={!value.trim()} aria-keyshortcuts="Enter">检查答案 <kbd>Enter</kbd></Button>
    <p className="typingKeyboardHelp">按 Enter 检查答案</p></>}
  </form>
}
