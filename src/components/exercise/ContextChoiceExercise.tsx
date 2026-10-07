import { useEffect, useRef } from 'react'
import type { Word } from '../../features/words/types'
import { makeClozePrompt } from '../../learning/contextExercises'
import type { ContextExercisePayload } from '../../learning/types'
import { Button } from '../ui/button'

export function ContextChoiceExercise({ word, context, options, selected, disabled, onSelect, onSubmit }: { word: Word; context: ContextExercisePayload; options: string[]; selected?: string; disabled?: boolean; onSelect: (value: string) => void; onSubmit: () => void }) {
  const firstOptionRef = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (!disabled) firstOptionRef.current?.focus() }, [disabled, word.id])
  return <section className="exerciseCard contextExercise">
    <div className="exerciseKicker">语境理解</div>
    <p className="exerciseInstruction">根据这句话选择最合适的词。</p>
    <h1 className="exercisePrompt">{makeClozePrompt(context)}</h1>
    <form onSubmit={event => { event.preventDefault(); if (selected && !disabled) onSubmit() }}>
      <div className="choiceGrid" role="group" aria-label="语境选项">{options.map((option, index) => <button key={option} ref={index === 0 ? firstOptionRef : undefined} type="button" disabled={disabled} aria-pressed={selected === option} className={`choiceButton ${selected === option ? 'selected' : ''}`} onClick={() => onSelect(option)}><span>{index + 1}</span>{option}</button>)}</div>
      <div className="exerciseFooter"><Button className="sessionPrimary" type="submit" disabled={!selected || disabled}>确认答案</Button></div>
    </form>
  </section>
}
