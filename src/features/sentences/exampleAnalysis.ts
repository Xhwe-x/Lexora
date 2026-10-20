import type { SentenceAnalysis, SentenceRoleKind, SentenceRoleSpan } from './analysis'

export type ExampleRoleKind = SentenceRoleKind
export type ExampleAnalysis = SentenceAnalysis

function span(id: string, start: number, end: number, sentence: string, kind: SentenceRoleKind, meaning?: string): SentenceRoleSpan {
  return { id, start, end, text: sentence.slice(start, end), kind, meaning }
}

function analysis(sentence: string, spans: readonly SentenceRoleSpan[]): ExampleAnalysis { return { sentence, reviewed: false, spans } }

/** User-reference annotations only; these are deliberately not grammar-review claims. */
export const exampleAnalysisBySentence: Readonly<Record<string, ExampleAnalysis>> = {
  'Practice improves your ability to speak.': analysis('Practice improves your ability to speak.', [
    span('subject', 0, 8, 'Practice improves your ability to speak.', 'subject'), span('predicate', 9, 17, 'Practice improves your ability to speak.', 'predicate'), span('object', 18, 30, 'Practice improves your ability to speak.', 'object'), span('modifier', 31, 40, 'Practice improves your ability to speak.', 'modifier')
  ]),
  'I accept your suggestion.': analysis('I accept your suggestion.', [
    span('subject', 0, 1, 'I accept your suggestion.', 'subject'), span('predicate', 2, 8, 'I accept your suggestion.', 'predicate'), span('object', 9, 25, 'I accept your suggestion.', 'object')
  ]),
  'Small steps help you achieve big goals.': analysis('Small steps help you achieve big goals.', [
    span('subject', 0, 11, 'Small steps help you achieve big goals.', 'subject'), span('predicate', 12, 16, 'Small steps help you achieve big goals.', 'predicate'), span('object', 17, 20, 'Small steps help you achieve big goals.', 'object'), span('complement', 21, 39, 'Small steps help you achieve big goals.', 'complement')
  ]),
  'She gave me useful advice.': analysis('She gave me useful advice.', [
    span('subject', 0, 3, 'She gave me useful advice.', 'subject'), span('predicate', 4, 8, 'She gave me useful advice.', 'predicate'), span('indirect-object', 9, 11, 'She gave me useful advice.', 'indirect-object'), span('direct-object', 12, 26, 'She gave me useful advice.', 'direct-object')
  ]),
  'Do not be afraid to make mistakes.': analysis('Do not be afraid to make mistakes.', [
    span('predicate', 0, 9, 'Do not be afraid to make mistakes.', 'predicate'), span('predicative', 10, 16, 'Do not be afraid to make mistakes.', 'predicative'), span('complement', 17, 34, 'Do not be afraid to make mistakes.', 'complement')
  ]),
  'I agree with your idea.': analysis('I agree with your idea.', [
    span('subject', 0, 1, 'I agree with your idea.', 'subject'), span('predicate', 2, 7, 'I agree with your idea.', 'predicate'), span('complement', 8, 23, 'I agree with your idea.', 'complement')
  ])
}

export function getExampleAnalysis(sentence: string): SentenceAnalysis | undefined {
  return Object.prototype.hasOwnProperty.call(exampleAnalysisBySentence, sentence) ? exampleAnalysisBySentence[sentence] : undefined
}
