import { characterDiff } from '../../features/typing/characterDiff'
import { spellingDifference } from '../../features/typing/spellingDifference'
import { wordDiff } from '../typing/wordDiff'
import { ASSIST_LABELS } from '../../learning/practiceEvidence'
import type { StudyEntry, StudyResult } from '../../features/study/library'
import { capitalizeSentenceInitial } from '../../lib/text'

export function StudyComparison({ entry, result }: { entry: StudyEntry; result: StudyResult }) {
  const displayExpected = entry.type === 'sentence' ? capitalizeSentenceInitial(entry.en) : entry.en
  const characters = entry.type === 'word' ? characterDiff(entry.en, result.answer) : undefined
  const words = entry.type !== 'word' ? wordDiff(displayExpected, result.answer) : undefined
  return <div className="studyComparison">
    <p>{result.revealed ? '已查看答案' : result.correct ? '回答正确' : spellingDifference(entry.en, result.answer, entry.type !== 'word')}</p>
    <div><span>你的答案</span><p lang="en">{!result.answer ? '（未输入）' : characters
      ? characters.segments.map((part, index) => part.kind === 'equal' ? part.submitted : <mark key={index}>{part.submitted}</mark>)
      : words?.submitted.map((part, index) => part.different ? <mark key={index}>{part.text}</mark> : part.text)}</p></div>
    <div><span>参考表达</span><p lang="en">{characters
      ? characters.segments.map((part, index) => part.kind === 'equal' ? part.expected : <mark key={index}>{part.expected}</mark>)
      : words?.expected.map((part, index) => part.different ? <mark key={index}>{part.text}</mark> : part.text)}</p></div>
    <p>{entry.zh}</p>
    {result.assists.length > 0 && <small>使用辅助：{result.assists.map(assist => ASSIST_LABELS[assist]).join('、')}</small>}
  </div>
}
