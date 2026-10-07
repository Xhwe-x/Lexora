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
    <p className="guidedSentenceAssist">逐词辅助：每个空格对应一个单词。</p>
    <div className="guidedSentenceFields">
      {Array.from({ length: Math.max(words.length, parts.length) }, (_, index) => <input key={index} ref={element => { fields.current[index] = element }} className="guidedSentenceField" value={parts[index] ?? ''} disabled={disabled} aria-label={`第 ${index + 1} 个单词`} onChange={(event: ChangeEvent<HTMLInputElement>) => update(index, event.target.value)} onKeyDown={event => keyDown(event, index)} onCompositionStart={() => setComposition(true)} onCompositionEnd={() => setComposition(false)} onBlur={() => emit(parts)} placeholder="输入单词" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} lang="en" />)}
    </div>
  </div>
}
