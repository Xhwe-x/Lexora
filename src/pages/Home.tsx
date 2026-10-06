import { ArrowRight, BookOpen, Brain, Clock3, Languages, UserRound } from 'lucide-react'
import { useState } from 'react'
import { ThemeToggle } from '../components/common/ThemeToggle'
import { Button } from '../components/ui/button'
import { GlassSelect } from '../components/common/GlassSelect'
import { SegmentedControl } from '../components/common/SegmentedControl'
import type { Word, WordProgress } from '../features/words/types'
import type { PlacementProfile } from '../learning/placement'
import type { ActiveSessionSnapshot } from '../learning/activeSession'
import type { ReviewEvent } from '../learning/reviewHistory'
import { getWeekActivity, type LearningDayRecord } from '../learning/learningHistory'
import { getTypingPool, type TypingLevel } from '../features/typing/pool'

export function dateLabel(now: Date) {
  const weekdays = ['日', '一', '二', '三', '四', '五', '六']
  return `${now.getMonth() + 1}月${now.getDate()}日 · 星期${weekdays[now.getDay()]}`
}

type HomeProps = {
  now?: Date; dueCount: number; newWords: Word[]; progress: Record<string, WordProgress>; reviewHistory?: ReviewEvent[]
  learningHistory?: LearningDayRecord[]; completedToday: boolean; placementProfile?: PlacementProfile | null; activeSession?: ActiveSessionSnapshot | null
  onResume?: () => void; onStart: () => void; onReview: () => void; onSettings: () => void; onGoWords?: () => void; onGoReader?: () => void
  onGoReview?: () => void; onGoMy?: () => void; onStartTyping?: (mode: 'words' | 'sentences', level: TypingLevel, count: number, groupIndex?: number) => void; allWords?: Word[]
}

export function Home({ now = new Date(), dueCount, newWords, completedToday, placementProfile, activeSession, onResume, onStart, onReview, onSettings, onGoWords, onGoReader, onGoReview, onGoMy, onStartTyping, allWords = [], learningHistory = [] }: HomeProps) {
  const [mode, setMode] = useState<'words' | 'sentences'>('words')
  const [level, setLevel] = useState<TypingLevel>('all')
  const [count, setCount] = useState('10')
  const [groupIndex, setGroupIndex] = useState(0)
  const hasActive = Boolean(activeSession)
  const week = getWeekActivity(learningHistory, now)
  const pool = getTypingPool(allWords.length ? allWords : newWords, level)
  const groupSize = Number(count)
  const groupCount = Math.max(1, Math.ceil(pool.length / groupSize))
  const activeGroup = Math.min(groupIndex, groupCount - 1)
  const groupWords = pool.slice(activeGroup * groupSize, activeGroup * groupSize + groupSize)
  const previewWord = groupWords[0]
  const modules = [
    { label: '单词学习', detail: '管理今天的词汇', icon: Languages, onClick: onGoWords },
    { label: '阅读练习', detail: '在语境中学习', icon: BookOpen, onClick: onGoReader },
    { label: '复习巩固', detail: '把记忆留得更久', icon: Brain, onClick: onGoReview },
    { label: '学习统计', detail: '看看你的进展', icon: UserRound, onClick: onGoMy ?? onSettings }
  ]
  const launch = () => {
    if (hasActive) { onResume?.(); return }
    if (onStartTyping) {
      if (activeGroup === 0) onStartTyping(mode, level, groupSize)
      else onStartTyping(mode, level, groupSize, activeGroup)
    }
    else onStart()
  }
  const todayAction = hasActive ? onResume : completedToday ? onReview : onStart
  const todayLabel = hasActive ? '继续今日学习' : completedToday ? '自由复习' : placementProfile ? '开始今日学习' : '开始第一次学习'

  return <div className="typingHome pageEnter">
    <header className="typingHomeHeader">
      <div>
        <p>{dateLabel(now)}</p>
        <h1>把英语，打进脑海里</h1>
        <span>从中文线索出发，用键盘完成一次清晰的主动回忆。</span>
      </div>
      <div className="flex items-center gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={onSettings}>每日设置</Button>
        <ThemeToggle/>
      </div>
    </header>

    <section className="typingHomeStage" aria-labelledby="typing-home-title">
      <div className="typingHomeStageTop"><span>今天的练习</span><small>{hasActive ? '请先继续你保留的练习' : mode === 'words' ? `${newWords.length} 个新词 · ${dueCount} 个待复习` : '6 句固定目标句'}</small></div>
      <h2 id="typing-home-title">今天想练什么？</h2>
      <SegmentedControl className="typingHomeModes" ariaLabel="打字练习模式" value={mode} onChange={setMode} items={[{ value: 'words', label: '单词' }, { value: 'sentences', label: '句子' }]}/>
      {mode === 'words' && !hasActive && <div className="typingHomeControls">
        <label>难度 <GlassSelect label="练习难度" value={level} onChange={value => { setLevel(value as TypingLevel); setGroupIndex(0) }} options={[{ value: 'all', label: '全部难度' }, { value: 'A1', label: 'A1' }, { value: 'A2', label: 'A2' }, { value: 'B1', label: 'B1' }]}/></label>
        <label>数量 <GlassSelect label="练习数量" value={count} onChange={value => { setCount(value); setGroupIndex(0) }} options={[{ value: '5', label: '5 个' }, { value: '10', label: '10 个' }, { value: '20', label: '20 个' }]}/></label>
      </div>}
      {mode === 'words' && !hasActive && <aside className="typingHomePreview" aria-label="练习预览"><span>练习预览</span><b>{previewWord?.zh ?? '当前筛选没有可练单词'}</b><small>{pool.length ? `第 ${activeGroup + 1} / ${groupCount} 组 · 本组 ${groupWords.length} 个` : '请调整难度后再开始'} · 英文答案会在提交前保持隐藏</small>{groupCount > 1 && <div className="typingGroupControl"><button type="button" onClick={() => setGroupIndex(value => Math.max(0, value - 1))} disabled={activeGroup === 0}>上一组</button><button type="button" onClick={() => setGroupIndex(value => Math.min(groupCount - 1, value + 1))} disabled={activeGroup === groupCount - 1}>下一组</button></div>}</aside>}
      {hasActive && <button type="button" className="typingResumeNotice" onClick={onResume}>继续今日学习 · {activeSession?.completedCore} / {activeSession?.coreTotal}</button>}
      <Button type="button" size="lg" className="typingHomeStart" onClick={launch}>{hasActive ? '继续上次练习' : mode === 'words' ? '打字记单词' : '打字练句子'} <ArrowRight size={20}/></Button>
      <p className="typingHomeNote">{hasActive ? '当前选择会在完成或退出这段练习后再生效。' : mode === 'words' ? '中文提示在上，答案在你打出来之前保持隐藏。' : '输入目标句，完成后查看参考表达。句子练习不会影响单词复习计划。'}</p>
    </section>

    <section className="typingHomeRail" aria-label="其他学习入口">
      <button type="button" onClick={todayAction}><Clock3 size={18}/><span><b>{todayLabel}</b><small>今日主路径</small></span><ArrowRight size={16}/></button>
      {modules.map(({ label, detail, icon: Icon, onClick }) => <button type="button" key={label} onClick={onClick} aria-label={`${label}，${detail}`}><Icon size={18}/><span><b>{label}</b><small>{detail}</small></span><ArrowRight size={16}/></button>)}
      <div className="typingHomeWeek" aria-label="本周学习记录">{week.map(day => <div key={day.date} className={`typingWeekDay${day.active ? ' is-active' : ''}${day.date === `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}` ? ' is-today' : ''}`}><b>{Number(day.date.slice(-2))}</b></div>)}</div>
    </section>
  </div>
}
