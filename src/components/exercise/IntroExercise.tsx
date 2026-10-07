import { ArrowRight } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { Word } from '../../features/words/types'
import { SpeechButton } from '../audio/SpeechButton'
import { Button } from '../ui/button'

export function IntroExercise({ word, onContinue }: { word: Word; onContinue: () => void }) {
  const continueRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    continueRef.current?.focus()
  }, [word.id])

  return <section className="exerciseCard introExercise">
    <div className="exerciseKicker">先理解，不用急着记住</div>
    <div className="introWordRow"><div><h1>{word.en}</h1><p>{word.zh}</p>{word.meanings?.[0]?.partOfSpeech && <span className="wordPartOfSpeech">{word.meanings[0].partOfSpeech}</span>}</div><SpeechButton text={word.en} size="large"/></div>
    {word.collocations?.length ? <p className="studyCollocations"><span>常见搭配</span>{word.collocations.slice(0, 2).join(' · ')}</p> : null}
    <div className="studyExample"><p>{word.example}</p><span>{word.exampleZh}</span></div>
    <div className="exerciseFooter"><Button ref={continueRef} className="sessionPrimary" type="button" aria-keyshortcuts="Enter" onClick={onContinue}>继续 · Enter <ArrowRight size={18}/></Button></div>
  </section>
}
