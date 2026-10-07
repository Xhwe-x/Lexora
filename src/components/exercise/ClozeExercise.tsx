import { useEffect, useRef } from 'react'
import type { Word } from '../../features/words/types'
import { makeClozePrompt } from '../../learning/contextExercises'
import type { ContextExercisePayload } from '../../learning/types'

export function ClozeExercise({ word, context, value, disabled, onChange, onSubmit, onSound }: { word: Word; context: ContextExercisePayload; value: string; disabled?: boolean; onChange: (value: string) => void; onSubmit: () => void; onSound?: (sound: 'key' | 'backspace') => void }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (!disabled) ref.current?.focus() }, [disabled, word.id])
  return <section className="exerciseCard typingExercise contextExercise">
    <div className="exerciseKicker">语境回忆</div>
    <p className="exerciseInstruction">补全原句中的词。</p>
    <h1 className="exercisePrompt">{makeClozePrompt(context)}</h1>
    <form onSubmit={event => { event.preventDefault(); if (value.trim() && !disabled) onSubmit() }}>
      <input ref={ref} className="sessionInput" value={value} disabled={disabled} onChange={event => onChange(event.target.value)} onKeyDown={event => { if (event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.key === 'Process') return; if (event.key === 'Backspace') onSound?.('backspace'); else if (event.key.length === 1) onSound?.('key') }} placeholder="输入英文单词" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} lang="en"/>
      <button className="primaryButton sessionPrimary" type="submit" disabled={!value.trim() || disabled}>检查答案</button>
    </form>
  </section>
}
