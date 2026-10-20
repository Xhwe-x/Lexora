import type { Word } from '../../features/words/types'
import { TypingSurface } from '../typing/TypingSurface'
import { stripTrailingChineseFullStops } from '../../lib/text'

export function TypingExercise({ word, value, disabled, onChange, onSubmit, onSound }: { word: Word; value: string; disabled?: boolean; onChange: (value: string) => void; onSubmit: () => void; onSound?: (sound: 'key' | 'backspace') => void }) {
  return <section className="typingExercise">
    <div className="exerciseKicker">主动回忆</div>
    <p className="exerciseInstruction">输入单词。英文答案会在提交后显示。</p>
    <h1 className="exercisePrompt">{word.zh}</h1>
    {word.exampleZh && <p className="typingHint">语境：{stripTrailingChineseFullStops(word.exampleZh)}</p>}
    {word.meanings?.[0]?.partOfSpeech && <p className="typingHint">目标词性：{word.meanings[0].partOfSpeech}</p>}
    <TypingSurface value={value} expected={word.en} disabled={disabled} label="输入英文单词" placeholder="输入英文单词" onChange={onChange} onSubmit={onSubmit} onSound={onSound}/>
  </section>
}
