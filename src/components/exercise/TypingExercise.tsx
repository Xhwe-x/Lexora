import type { Word } from '../../features/words/types'
import { TypingSurface } from '../typing/TypingSurface'
import { WordTypingInput } from '../typing/WordTypingInput'
import { stripTrailingChineseFullStops } from '../../lib/text'
import type { AssistKind } from '../../learning/practiceEvidence'
import type { TypingSound } from '../typing/typingSounds'
import { getExampleAnalysis } from '../../features/sentences/exampleAnalysis'
import { PracticeHints } from '../typing/PracticeHints'
import { ImmersivePracticeLayout } from '../typing/ImmersivePracticeLayout'
import type { ImmersiveAttemptMeta } from '../typing/SentenceTyper'

export function TypingExercise({ word, value, disabled, onChange, onSubmit, onSound, manualPractice = false, inputError, usedAssists = [], onAssistShown, onReveal, helpers = { length: true, firstLetter: false, liveColor: false }, immersive = false, immersiveProgress, onAttemptComplete }: { word: Word; value: string; disabled?: boolean; onChange: (value: string) => void; onSubmit: (finalValue: string) => void; onSound?: (sound: TypingSound) => void; manualPractice?: boolean; inputError?: string; usedAssists?: readonly AssistKind[]; onAssistShown?: (assist: AssistKind) => void; onReveal?: () => void; helpers?: { length: boolean; firstLetter: boolean; liveColor: boolean }; immersive?: boolean; immersiveProgress?: { completed: number; total: number }; onAttemptComplete?: (meta: ImmersiveAttemptMeta) => void }) {
  const immersiveInput = <WordTypingInput itemKey={word.id} value={value} expected={word.en} disabled={disabled} inputError={inputError} usedAssists={usedAssists} onChange={onChange} onSubmit={onSubmit} onReveal={() => undefined} onAssistShown={onAssistShown ?? (() => undefined)} onSound={onSound} helpers={helpers} immersive onAttemptComplete={onAttemptComplete}/>
  if (immersive) return <ImmersivePracticeLayout id={word.id} title="拼写练习" chinese={word.zh} expected={word.en} sourceWordId={word.id} completed={immersiveProgress?.completed} total={immersiveProgress?.total}>{immersiveInput}</ImmersivePracticeLayout>
  return <section className="typingExercise">
    <div className="exerciseKicker">主动回忆</div>
    <h1 className="exercisePrompt">{word.zh}</h1>
    {word.exampleZh && <p className="typingHint">语境：{stripTrailingChineseFullStops(word.exampleZh)}</p>}
    {!manualPractice && <p className="typingHint typingPartOfSpeech">{word.meanings?.[0]?.partOfSpeech ? `目标词性：${word.meanings[0].partOfSpeech}` : '\u00a0'}</p>}
    {manualPractice && onAssistShown && onReveal
      ? <>
        <div className="manualFlowStage manualInputStage"><p className="followupPreviousAnswer is-reserved" aria-hidden="true">{'\u00a0'}</p><WordTypingInput itemKey={word.id} value={value} expected={word.en} disabled={disabled} inputError={inputError} usedAssists={usedAssists} onChange={onChange} onSubmit={onSubmit} onReveal={onReveal} onAssistShown={onAssistShown} onSound={onSound} helpers={helpers}/></div>
        <PracticeHints word={word} analysis={getExampleAnalysis(word.example)} disabled={disabled} onAssistShown={onAssistShown} onReveal={onReveal}/>
      </>
      : <TypingSurface helpers={helpers} onReveal={onReveal} value={value} expected={word.en} disabled={disabled} label="输入英文单词" placeholder="输入英文单词" onChange={onChange} onSubmit={onSubmit} onSound={onSound}/>}
  </section>
}
