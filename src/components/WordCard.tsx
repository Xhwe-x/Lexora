import type { Word, WordProgress } from '../features/words/types'
import { SpeechButton } from './audio/SpeechButton'
import { getWordStatusLabel } from '../features/words/presentation'

export function WordCard({ word, progress }: { word: Word; progress?: WordProgress }) {
  const label = getWordStatusLabel(progress)
  const primaryMeaning = word.meanings?.[0]
  const dailyExample = word.dailyExample ?? word.example
  const dailyExampleZh = word.dailyExampleZh ?? word.exampleZh
  return <article className="wordCard vocabularyWordCard" data-status={progress?.status ?? 'new'}>
    <div className="wordMeta"><span className="vocabBadge">{word.level}</span><span className="vocabBadge">{word.category}</span>{word.track && <span className={`vocabBadge wordTrackTag ${word.track}`}>{word.track === 'exam' ? '考试' : word.track === 'daily' ? '日常' : '共享'}</span>}<span className={`vocabBadge ${progress?.status === 'known' ? 'knownTag' : ''}`}>{label}</span></div>
    <div className="wordTitleRow"><div><h3 lang="en">{word.en}</h3><p>{word.zh}</p>{primaryMeaning?.partOfSpeech && <span className="wordPartOfSpeech">{primaryMeaning.partOfSpeech}</span>}</div><SpeechButton text={word.en} size="small"/></div>
    {word.collocations?.length ? <p className="wordCollocations"><span>常见搭配</span><b lang="en">{word.collocations.slice(0, 2).join(' · ')}</b></p> : null}
    {word.meanings && word.meanings.length > 1 && <details className="wordMeanings"><summary>更多释义</summary><ol>{word.meanings.slice(1).map(meaning => <li key={meaning.text}><strong>{meaning.text}</strong>{meaning.partOfSpeech && <span>{meaning.partOfSpeech}</span>}{meaning.usageNote && <small>{meaning.usageNote}</small>}</li>)}</ol></details>}
    <div className="example"><p lang="en">{dailyExample}</p><span>{dailyExampleZh}</span></div>
    {word.examExample && <details className="wordMoreContext"><summary>查看考试语境</summary><p lang="en">{word.examExample}</p><span>{word.examExampleZh}</span></details>}
  </article>
}
