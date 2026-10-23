import { useRef, useState } from 'react'
import { CollapsedPageTitle } from '../components/common/CollapsedPageTitle'
import { ThemeToggle } from '../components/common/ThemeToggle'
import { Button } from '../components/ui/button'
import { CountStepper } from '../components/common/CountStepper'
import { GlassSelect } from '../components/common/GlassSelect'
import { SegmentedControl } from '../components/common/SegmentedControl'
import type { Word, WordProgress } from '../features/words/types'
import type { PlacementProfile } from '../learning/placement'
import type { ActiveSessionSnapshot } from '../learning/activeSession'
import type { ReviewEvent } from '../learning/reviewHistory'
import { getWeekActivity, type LearningDayRecord } from '../learning/learningHistory'
import { getTypingPool, type TypingLevel } from '../features/typing/pool'
import { sentenceLessons } from '../features/sentences/data'
import { todayKey } from '../lib/calendar'

export function dateLabel(now: Date) {
  const weekdays = ['日', '一', '二', '三', '四', '五', '六']
  return `${now.getMonth() + 1}月${now.getDate()}日 · 星期${weekdays[now.getDay()]}`
}

type HomeProps = {
  now?: Date; dueCount: number; newWords: Word[]; progress: Record<string, WordProgress>; reviewHistory?: ReviewEvent[]
  learningHistory?: LearningDayRecord[]; completedToday: boolean; placementProfile?: PlacementProfile | null; activeSession?: ActiveSessionSnapshot | null
  onResume?: () => void; onStart: () => void; onReview: () => void; onSettings: () => void; onGoWords?: () => void; onGoReader?: () => void
  onGoReview?: () => void; onGoMy?: () => void; onStudy?: () => void; onStartTyping?: (mode: 'words' | 'sentences', level: TypingLevel, count: number, groupIndex?: number) => void; onStartManualPractice?: (ids: string[]) => void; allWords?: Word[]
}

export function Home({ now = new Date(), dueCount, newWords, completedToday, placementProfile, activeSession, onResume, onStart, onReview, onSettings, onGoWords, onGoReader, onGoReview, onGoMy, onStudy, onStartTyping, onStartManualPractice, allWords = [], learningHistory = [] }: HomeProps) {
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [mode, setMode] = useState<'words' | 'sentences'>('words')
  const [level, setLevel] = useState<TypingLevel>('all')
  const [count, setCount] = useState(10)
  const [sentenceCount, setSentenceCount] = useState(6)
  const [groupIndex, setGroupIndex] = useState(0)
  const hasActive = Boolean(activeSession)
  const week = getWeekActivity(learningHistory, now)
  const pool = getTypingPool(allWords.length ? allWords : newWords, level)
  const isSentenceMode = mode === 'sentences'
  const practicePool = isSentenceMode ? sentenceLessons : pool
  const groupSize = isSentenceMode ? sentenceCount : count
  const groupCount = Math.max(1, Math.ceil(practicePool.length / groupSize))
  const activeGroup = Math.min(groupIndex, groupCount - 1)
  const groupWords = pool.slice(activeGroup * groupSize, activeGroup * groupSize + groupSize)
  const groupSentenceCount = sentenceLessons.slice(activeGroup * groupSize, activeGroup * groupSize + groupSize).length
  const activeGroupCount = isSentenceMode ? groupSentenceCount : groupWords.length
  const emptyWordPool = !isSentenceMode && pool.length === 0
  const todayAction = hasActive ? onResume : completedToday ? onReview : onStart
  const todayLabel = hasActive ? '继续今日学习' : completedToday ? '自由复习' : placementProfile ? '开始今日学习' : '开始第一次学习'

  const launch = () => {
    if (emptyWordPool) return
    if (onStartTyping) {
      onStartTyping(mode, level, groupSize, activeGroup)
      return
    }
    onStart()
  }

  return <div className="typingHome pageEnter">
    <CollapsedPageTitle title="练习" headingRef={titleRef}/>
    <header className="typingHomeHeader">
      <div><h1 ref={titleRef}>练习</h1><p>{hasActive ? '保留的练习优先继续。' : '选择练习方式，然后开始。'}</p></div>
      <ThemeToggle/>
    </header>

    <section className="typingHomeMain" aria-label="练习配置">
      {onStudy && <Button type="button" variant="secondary" className="typingHomeEntry" onClick={onStudy}>录入学习内容</Button>}
      {hasActive && <section className="typingActiveSession" aria-labelledby="typing-home-resume-title">
        <h2 id="typing-home-resume-title">继续上次练习</h2>
        <p>已完成 {activeSession?.completedCore} / {activeSession?.coreTotal}</p>
        <Button type="button" size="lg" className="typingHomeStart" onClick={onResume}>继续练习</Button>
      </section>}
      <section className="typingHomeConfig" aria-labelledby="typing-home-title">
        <h2 id="typing-home-title">配置练习</h2>
        <SegmentedControl className="typingHomeModes" ariaLabel="打字练习模式" value={mode} onChange={setMode} items={[{ value: 'words', label: '单词' }, { value: 'sentences', label: '句子' }]}/>
        {!isSentenceMode && <div className="typingHomeControls">
          <label>难度<GlassSelect label="练习难度" value={level} onChange={value => { setLevel(value as TypingLevel); setGroupIndex(0) }} options={[{ value: 'all', label: '全部' }, { value: 'A1', label: 'A1' }, { value: 'A2', label: 'A2' }, { value: 'B1', label: 'B1' }]}/></label>
          <label>数量<CountStepper ariaLabel="练习数量" value={count} values={[5, 10, 20]} onChange={value => { setCount(value); setGroupIndex(0) }}/></label>
        </div>}
        {isSentenceMode && <div className="typingHomeControls typingSentenceControls"><label>数量<CountStepper ariaLabel="句子练习数量" value={sentenceCount} values={[2, 4, 6]} onChange={value => { setSentenceCount(value); setGroupIndex(0) }}/></label><p>内置 {sentenceLessons.length} 句 · 未分级</p></div>}
        {practicePool.length > 0 && <div className="typingGroupControl" aria-label={`第 ${activeGroup + 1} / ${groupCount} 组，本组 ${activeGroupCount} ${isSentenceMode ? '句' : '个'}`}><button type="button" onClick={() => setGroupIndex(value => Math.max(0, value - 1))} disabled={activeGroup === 0}>上一组</button><span>第 {activeGroup + 1} / {groupCount} 组</span><span>本组 {activeGroupCount} {isSentenceMode ? '句' : '个'}</span><button type="button" onClick={() => setGroupIndex(value => Math.min(groupCount - 1, value + 1))} disabled={activeGroup === groupCount - 1}>下一组</button></div>}
        {emptyWordPool && <p className="typingHomeRecovery" role="status">这个难度暂时没有可练单词。<button type="button" onClick={() => { setLevel('all'); setGroupIndex(0) }}>查看全部难度</button></p>}
        <Button type="button" size="lg" className="typingHomeStart" onClick={launch} disabled={emptyWordPool}>加入学习列表</Button>
        {!isSentenceMode && groupWords.length > 0 && onStartManualPractice && <Button type="button" variant="secondary" onClick={() => onStartManualPractice(groupWords.map(word => word.id))}>词库补练</Button>}
        <p className="typingHomeNote">{isSentenceMode ? '输入目标句，完成后查看参考表达。' : '英文答案会在提交前保持隐藏。'}</p>
      </section>

      <button type="button" className="typingHomeDaily" onClick={todayAction}>{todayLabel}{dueCount > 0 ? ` · ${dueCount} 个待复习` : ''}</button>
      <nav className="typingHomeLinks" aria-label="其他学习入口">
        <button type="button" onClick={onGoWords}>单词学习</button>
        <button type="button" onClick={onGoReader}>阅读练习</button>
        <button type="button" onClick={onGoReview}>复习巩固{dueCount > 0 ? `（${dueCount}）` : ''}</button>
        <button type="button" onClick={onGoMy ?? onSettings}>学习统计</button>
      </nav>
      <section className="typingHomeWeek" aria-label="本周学习记录"><span>本周</span>{week.map(day => <div key={day.date} className={`typingWeekDay${day.active ? ' is-active' : ''}${day.date === todayKey(now) ? ' is-today' : ''}`}><b>{Number(day.date.slice(-2))}</b></div>)}</section>
    </section>
  </div>
}
