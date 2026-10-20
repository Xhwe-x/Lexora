import { WordTypingInput } from './WordTypingInput'
import type { TypingSound } from './typingSounds'

/** Compatibility entry point; the native buffer and cell rendering have one owner. */
export function GuidedSentenceInput({ value, expected, disabled, label, onChange, onSubmit = () => undefined, onComposingChange, onSound }: { value: string; expected: string; disabled: boolean; label: string; onChange: (value: string) => void; onSubmit?: (finalValue: string) => void; onComposingChange?: (composing: boolean) => void; onSound?: (sound: TypingSound) => void }) {
  return <WordTypingInput value={value} expected={expected} disabled={disabled} label={label} targetLabel="请拼写整句" inputId="guided-sentence-input"
    helpers={{ length: true, firstLetter: false, liveColor: false }} usedAssists={[]} showHelperStatus={false} showReveal={false}
    onChange={onChange} onSubmit={onSubmit} onReveal={() => undefined} onAssistShown={() => undefined} onSound={onSound} onComposingChange={onComposingChange}/>
}
