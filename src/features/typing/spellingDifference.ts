import { normalizeAnswer } from '../../learning/exercises'

/** A concrete retry hint, with the same case/whitespace normalization as grading. */
export function spellingDifference(expected: string, submitted: string, punctuationOptional = false): string {
  const normalize = (value: string) => normalizeAnswer(punctuationOptional ? value.replace(/\p{P}/gu, '') : value)
  const reference = normalize(expected).split(/\s+/).filter(Boolean)
  const answer = normalize(submitted).split(/\s+/).filter(Boolean)
  if (answer.length < reference.length) return `少了 ${reference.length - answer.length} 个单词，请补全后再试。`
  if (answer.length > reference.length) return `多了 ${answer.length - reference.length} 个单词，请检查后再试。`
  const index = reference.findIndex((word, index) => word !== answer[index])
  return index < 0 ? '' : `第 ${index + 1} 个单词与参考不同，请检查拼写。`
}
