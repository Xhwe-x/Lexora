import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { Button } from '../ui/button'

type TypingSurfaceProps = { value: string; expected: string; disabled?: boolean; label: string; placeholder?: string; onChange: (value: string) => void; onSubmit: () => void }

export function TypingSurface({ value, expected, disabled = false, label, placeholder, onChange, onSubmit }: TypingSurfaceProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [composing, setComposing] = useState(false)
  useEffect(() => { if (!disabled) inputRef.current?.focus() }, [disabled, expected])
  let characterIndex = 0
  const words = expected.split(' ')
  return <form className="typingSurface" onSubmit={event => {
    event.preventDefault()
    if (!composing && value.trim() && !disabled) onSubmit()
  }}>
    <div className="typingSlots" aria-hidden="true">
      {words.map((word, wordIndex) => {
        const start = characterIndex
        characterIndex += word.length + 1
        return <span className="typingSlotWord" key={`${word}-${wordIndex}`}>{word.split('').map((letter, index) => {
          const typed = value[start + index] ?? ''
          const state = !typed ? 'empty' : typed.toLowerCase() === letter.toLowerCase() ? 'right' : 'wrong'
          return <span className={`typingSlot ${state}`} key={`${letter}-${index}`}>{typed}</span>
        })}</span>
      })}
    </div>
    <label className="srOnly" htmlFor="typing-surface-input">{label}</label>
    <input id="typing-surface-input" ref={inputRef} className="typingSurfaceInput" value={value} disabled={disabled} onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value)} onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => { if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault() }} onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)} placeholder={placeholder} autoComplete="off" autoCapitalize="none" spellCheck={false}/>
    <Button type="submit" className="typingSubmit" disabled={disabled || !value.trim()} aria-keyshortcuts="Enter">检查答案 <kbd>Enter</kbd></Button>
    <p className="typingKeyboardHelp">按 Enter 检查答案 · 支持退格与粘贴</p>
  </form>
}
