import { useEffect, useRef } from 'react'
import type { Word } from '../../features/words/types'
import { makeClozePrompt } from '../../learning/contextExercises'
import type { ContextExercisePayload } from '../../learning/types'
import { Button } from '../ui/button'

export function ContextChoiceExercise({ word, context, options, selected, disabled, onSelect, onSubmit }: { word: Word; context: ContextExercisePayload; options: string[]; selected?: string; disabled?: boolean; onSelect: (value: string) => void; onSubmit: () => void }) {
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  useEffect(() => { if (!disabled) optionRefs.current[0]?.focus() }, [disabled, word.id])
  return <section className="exerciseCard contextExercise" onKeyDown={event => {
    if (event.defaultPrevented || disabled || event.repeat || event.nativeEvent.isComposing || event.keyCode === 229 || event.altKey || event.ctrlKey || event.metaKey) return
    if (/^[1-4]$/.test(event.key)) {
      const index = Number(event.key) - 1
      const choice = options[index]
      if (choice === undefined) return
      event.preventDefault()
      onSelect(choice)
      optionRefs.current[index]?.focus()
      return
    }
    // Enter on an unselected option still chooses it via the native button click.
    const unselectedOption = event.target instanceof Element && event.target.closest('.choiceButton[aria-pressed="false"]')
    if (event.key === 'Enter' && selected && !unselectedOption) {
      event.preventDefault()
      onSubmit()
    }
  }}>
    <div className="exerciseKicker">语境理解</div>
    <p className="exerciseInstruction">根据这句话选择最合适的词。</p>
    <h1 className="exercisePrompt">{makeClozePrompt(context)}</h1>
    <form onSubmit={event => { event.preventDefault(); if (selected && !disabled) onSubmit() }}>
      <div className="choiceGrid" role="group" aria-label="语境选项">{options.map((option, index) => <button key={option} ref={node => { optionRefs.current[index] = node }} type="button" disabled={disabled} aria-pressed={selected === option} aria-keyshortcuts={index < 4 ? String(index + 1) : undefined} className={`choiceButton ${selected === option ? 'selected' : ''}`} onClick={() => onSelect(option)}><span>{index + 1}</span>{option}</button>)}</div>
      <div className="exerciseFooter"><Button className="sessionPrimary" type="submit" aria-keyshortcuts="Enter" disabled={!selected || disabled}>确认答案 · Enter</Button></div>
    </form>
  </section>
}
