import { useEffect, useRef } from 'react'
import type { Word } from '../../features/words/types'
import { Button } from '../ui/button'

export function ChoiceExercise({ word, options, selected, disabled, onSelect, onSubmit }: { word: Word; options: string[]; selected?: string; disabled?: boolean; onSelect: (value: string) => void; onSubmit: () => void }) {
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  useEffect(() => { if (!disabled) optionRefs.current[0]?.focus() }, [disabled, word.id])

  return <section className="exerciseCard" onKeyDown={event => {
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
    <div className="exerciseKicker">识别</div>
    <p className="exerciseInstruction">选择最符合中文含义的英文表达。</p>
    <h1 className="exercisePrompt">“{word.zh}”</h1>
    <form onSubmit={event => { event.preventDefault(); if (selected && !disabled) onSubmit() }}>
      <div className="choiceGrid" role="group" aria-label="英文选项">{options.map((option, index) => <button key={option} ref={node => { optionRefs.current[index] = node }} type="button" disabled={disabled} aria-pressed={selected === option} aria-keyshortcuts={index < 4 ? String(index + 1) : undefined} className={`choiceButton ${selected === option ? 'selected' : ''}`} onClick={() => onSelect(option)}><span>{index + 1}</span>{option}</button>)}</div>
      <div className="exerciseFooter"><Button className="sessionPrimary" type="submit" aria-keyshortcuts="Enter" disabled={!selected || disabled}>确认答案 · Enter</Button></div>
    </form>
  </section>
}
