import { useEffect, useRef } from 'react'
import type { Word } from '../../features/words/types'
import { makeClozePrompt } from '../../learning/contextExercises'
import type { ContextExercisePayload } from '../../learning/types'
import { Button } from '../ui/button'
import { getTypingKeySound } from '../typing/typingKeySound'
import type { TypingSound } from '../typing/typingSounds'

export function ClozeExercise({ word, context, value, disabled, onChange, onSubmit, onSound }: { word: Word; context: ContextExercisePayload; value: string; disabled?: boolean; onChange: (value: string) => void; onSubmit: () => void; onSound?: (sound: TypingSound) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const composingRef = useRef(false)
  useEffect(() => { if (!disabled) ref.current?.focus() }, [disabled, word.id])
  return <section className="exerciseCard typingExercise contextExercise">
    <div className="exerciseKicker">语境回忆</div>
    <p className="exerciseInstruction">补全原句中的词。</p>
    <h1 className="exercisePrompt">{makeClozePrompt(context)}</h1>
    <form onSubmit={event => { event.preventDefault(); if (!composingRef.current && value.trim() && !disabled) onSubmit() }}>
      <input ref={ref} className="sessionInput" value={value} disabled={disabled} onChange={event => onChange(event.target.value)} onCompositionStart={() => { composingRef.current = true }} onCompositionEnd={() => { composingRef.current = false }} onKeyDown={event => { const sound = getTypingKeySound({ key: event.key, repeat: event.repeat, ctrlKey: event.ctrlKey, metaKey: event.metaKey, altKey: event.altKey, isComposing: event.nativeEvent.isComposing, compositionActive: composingRef.current }); if (sound) onSound?.(sound); if (event.key === 'Enter' && (event.repeat || event.nativeEvent.isComposing || composingRef.current)) event.preventDefault() }} aria-label="补全句子的英文单词" placeholder="输入英文单词" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} lang="en"/>
      <Button className="sessionPrimary" type="submit" disabled={!value.trim() || disabled}>检查答案</Button>
    </form>
  </section>
}
