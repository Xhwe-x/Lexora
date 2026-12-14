import { useState } from 'react'
import { Button } from '../components/ui/button'
import { CountStepper } from '../components/common/CountStepper'
import { GlassSelect } from '../components/common/GlassSelect'
import { SegmentedControl } from '../components/common/SegmentedControl'
import type { Word, WordProgress } from '../features/words/types'
import type { PlacementProfile } from '../learning/placement'
import type { ActiveSessionSnapshot } from '../learning/activeSession'
import type { LearningDayRecord } from '../learning/learningHistory'
import type { ReviewEvent } from '../learning/reviewHistory'
import { getTypingPool, type TypingLevel } from '../features/typing/pool'
import { sentenceLessons } from '../features/sentences/data'

export function dateLabel(now: Date) {
  const weekdays = ['日', '一', '二', '三', '四', '五', '六']
  return `${now.getMonth() + 1}月${now.getDate()}日 · 星期${weekdays[now.getDay()]}`
}

type HomeProps = {
  now?: Date; dueCount: number; newWords: Word[]; progress: Record<string, WordProgress>; reviewHistory?: ReviewEvent[]
  learningHistory?: LearningDayRecord[]; completedToday: boolean; placementProfile?: PlacementProfile | null; activeSession?: ActiveSessionSnapshot | null
  onResume?: () => void; onStart: () => void; onReview: () => void; onSettings: () => void; onGoWords?: () => void; onGoReader?: () => void
  onGoReview?: () => void; onGoMy?: () => void; onStudy?: () => void; onStartTyping?: (mode: 'words' | 'sentences', level: TypingLevel, count: number, groupIndex?: number) => void; onStartManualPractice?: (ids: string[]) => void; onSelectWordGroup?: (level: TypingLevel, count: number, group: number) => void; onStartSentences?: (count: number, group: number) => void; allWords?: Word[]
}

/** Course configuration is rendered only inside the navigation drawer. */
export function Home({ newWords, onStart, onStudy, onStartTyping, onStartManualPractice, onSelectWordGroup, onStartSentences, allWords = [] }: HomeProps) {
  const [mode, setMode] = useState<'words' | 'sentences'>('words')
  const [level, setLevel] = useState<TypingLevel>('all')
  const [count, setCount] = useState(10)
  const [sentenceCount, setSentenceCount] = useState(6)
  const [groupIndex, setGroupIndex] = useState(0)
  const pool = getTypingPool(allWords.length ? allWords : newWords, level)
  const isSentenceMode = mode === 'sentences'
  const practicePool = isSentenceMode ? sentenceLessons : pool
  const groupSize = isSentenceMode ? sentenceCount : count
  const groupCount = Math.max(1, Math.ceil(practicePool.length / groupSize))
  const activeGroup = Math.min(groupIndex, groupCount - 1)
  const groupWords = pool.slice(activeGroup * groupSize, activeGroup * groupSize + groupSize)
  const activeGroupCount = practicePool.slice(activeGroup * groupSize, activeGroup * groupSize + groupSize).length
  return <section className="typingCourseConfig" aria-label="课程与练习设置">
    {onStudy && <Button type="button" variant="secondary" onClick={onStudy}>录入学习内容</Button>}
    <SegmentedControl ariaLabel="打字练习模式" value={mode} onChange={value => { setMode(value); setGroupIndex(0) }} items={[{ value: 'words', label: '单词' }, { value: 'sentences', label: '句子' }]}/>
    {!isSentenceMode && <label>难度<GlassSelect label="练习难度" value={level} onChange={value => { setLevel(value as TypingLevel); setGroupIndex(0) }} options={[{ value: 'all', label: '全部' }, { value: 'A1', label: 'A1' }, { value: 'A2', label: 'A2' }, { value: 'B1', label: 'B1' }]}/></label>}
    <label>数量<CountStepper ariaLabel={isSentenceMode ? '句子练习数量' : '练习数量'} value={groupSize} values={isSentenceMode ? [2, 4, 6] : [5, 10, 20]} onChange={value => { if (isSentenceMode) setSentenceCount(value); else setCount(value); setGroupIndex(0) }}/></label>
    {isSentenceMode && <p>内置 {sentenceLessons.length} 句 · 未分级</p>}
    <div className="typingGroupControl"><button type="button" onClick={() => setGroupIndex(value => Math.max(0, value - 1))} disabled={activeGroup === 0}>上一组</button><span>第 {activeGroup + 1} / {groupCount} 组</span><span>本组 {activeGroupCount} {isSentenceMode ? '句' : '个'}</span><button type="button" onClick={() => setGroupIndex(value => Math.min(groupCount - 1, value + 1))} disabled={activeGroup === groupCount - 1}>下一组</button></div>
    {activeGroupCount === 0 && <p className="typingHomeRecovery" role="status">这个难度暂时没有可练单词。<button type="button" onClick={() => { setLevel('all'); setGroupIndex(0) }}>查看全部难度</button></p>}
    <Button type="button" disabled={!activeGroupCount} onClick={() => onStartTyping ? onStartTyping(mode, level, groupSize, activeGroup) : onStart()}>加入学习列表</Button>
    {isSentenceMode && onStartSentences && <Button type="button" variant="secondary" disabled={!activeGroupCount} onClick={() => onStartSentences(groupSize, activeGroup)}>直接练习这一组句子</Button>}
    {!isSentenceMode && (onStartManualPractice || onSelectWordGroup) && <Button type="button" variant="secondary" disabled={!activeGroupCount} onClick={() => onSelectWordGroup ? onSelectWordGroup(level, groupSize, activeGroup) : onStartManualPractice?.(groupWords.map(word => word.id))}>练习这一组单词</Button>}
    <p>加入列表后可在学习内容中继续。句子练习不改变单词复习安排。</p>
  </section>
}
