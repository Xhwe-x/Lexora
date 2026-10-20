import type { StudyEntry, StudyRun } from '../../features/study/library'
import { STUDY_TYPE_LABELS } from '../../features/study/library'
import { SpeechButton } from '../audio/SpeechButton'
import { StudyComparison } from './StudyComparison'

export function StudyResults({ run }: { run: StudyRun }) {
  const linkedTo = (entry: StudyEntry, word: StudyEntry) => entry.type !== 'word' && !!entry.sourceWordId &&
    (entry.sourceWordId === word.id || entry.sourceWordId === word.sourceWordId)
  const resultCard = (entry: StudyEntry) => {
    const result = run.results.find(result => result.id === entry.id)
    return result && <article className="studyResult" key={entry.id}><StudyComparison entry={entry} result={result}/><SpeechButton text={entry.en} size="small"/></article>
  }
  const words = run.entries.filter(entry => entry.type === 'word')
  const standalone = run.entries.filter(entry => entry.type !== 'word' && !words.some(word => linkedTo(entry, word)))
  return <>
    <p className="studyTotals">共 {run.entries.length} 题 · 答对 {run.results.filter(result => result.correct).length} 题 · 答错或查看答案 {run.results.filter(result => !result.correct).length} 题</p>
    {words.map(word => <section className="studyWordResults" key={word.id}>
      <h2>单词拼写</h2>{resultCard(word)}
      <h3>该词所在短语的拼写</h3>
      {run.entries.filter(entry => entry.type === 'phrase' && linkedTo(entry, word)).map(resultCard)}
      {!run.entries.some(entry => entry.type === 'phrase' && linkedTo(entry, word)) && <p>本次未录入关联短语。</p>}
      <h3>该词所在例句的拼写</h3>
      {run.entries.filter(entry => entry.type === 'sentence' && linkedTo(entry, word)).map(resultCard)}
      {!run.entries.some(entry => entry.type === 'sentence' && linkedTo(entry, word)) && <p>本次未录入关联例句。</p>}
    </section>)}
    {standalone.length > 0 && <section><h2>其他短语与句子</h2>{standalone.map(entry => <div key={entry.id}><h3>{STUDY_TYPE_LABELS[entry.type]}拼写</h3>{resultCard(entry)}</div>)}</section>}
  </>
}
