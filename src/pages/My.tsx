import { BookOpen, Brain, CheckCircle2, Flame, Languages, Sparkles } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { CollapsedPageTitle } from '../components/common/CollapsedPageTitle'
import { Settings } from '../components/Settings'
import type { Word, WordProgress } from '../features/words/types'
import { calculateStreak, getWeekActivity, type LearningDayRecord } from '../learning/learningHistory'
import { isEffectiveReview, type ReviewEvent } from '../learning/reviewHistory'
import type { SyncDownloadHandler, SyncState } from '../features/sync/client'
import type { BackupControlsProps } from '../components/backup/BackupControls'
import { applyBackup, readBackupSnapshot, restoreBackupRecovery } from '../features/backup'
import type { PlacementGoal, PlacementProfile } from '../learning/placement'
import { buildSkillInsights } from '../learning/skillInsights'
import { SkillInsights } from '../components/common/SkillInsights'
import { SegmentedControl } from '../components/common/SegmentedControl'
import { Button } from '../components/ui/button'
import { todayKey } from '../lib/calendar'

const DAY_LABELS = ['一', '二', '三', '四', '五', '六', '日']

const defaultBackup: BackupControlsProps = {
  getSnapshot: () => readBackupSnapshot(),
  onApply: (file, mode, fingerprint) => {
    applyBackup(file, mode, localStorage, { expectedCurrentFingerprint: fingerprint })
    location.reload()
  },
  onRestore: () => { restoreBackupRecovery(); location.reload() }
}

function findSevenDayMilestone(history: LearningDayRecord[]) {
  const active = history.filter(record => record.coreExercises > 0 || record.reviewEvents > 0 || record.learnedWordIds.length > 0 || record.readerWordIds.length > 0).map(record => record.date).sort()
  let streak = 0
  let previous = ''
  for (const date of active) {
    if (!previous) streak = 1
    else {
      const prev = new Date(`${previous}T12:00:00`); prev.setDate(prev.getDate() + 1)
      streak = todayKey(prev) === date ? streak + 1 : 1
    }
    if (streak >= 7) return date
    previous = date
  }
  return undefined
}

function formatDate(date?: string) {
  if (!date) return ''
  return new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' }).format(new Date(`${date}T12:00:00`))
}

export function My({ allWords, progress, reviewHistory, learningHistory, dailyCount, maxDaily, placementProfile, onCount, onReset, dailyLabel = '开始今日学习', completedToday = false, onStartToday, onGoReader, syncSnapshot, onSyncDownload, onRetakePlacement, onAdjustGoals, backup }: {
  allWords: Word[]
  progress: Record<string, WordProgress>
  reviewHistory: ReviewEvent[]
  learningHistory: LearningDayRecord[]
  dailyCount: number
  maxDaily: number
  placementProfile?: PlacementProfile | null
  onCount: (value: number) => void
  onReset: (trigger: HTMLButtonElement) => void
  dailyLabel?: string
  completedToday?: boolean
  onStartToday: () => void
  onGoReader: () => void
  syncSnapshot?: SyncState
  onSyncDownload?: SyncDownloadHandler
  onRetakePlacement?: () => void
  onAdjustGoals?: (goal: PlacementGoal) => void
  backup?: BackupControlsProps
}) {
  const titleRef = useRef<HTMLHeadingElement>(null)
  const week = useMemo(() => getWeekActivity(learningHistory), [learningHistory])
  const today = new Date()
  const currentDayKey = todayKey(today)
  const [selectedDay, setSelectedDay] = useState(() => week.find(day => day.date === currentDayKey)?.date ?? week[0]?.date)
  const selectedRecord = learningHistory.find(record => record.date === selectedDay)
  const streak = calculateStreak(learningHistory)
  const learned = allWords.filter(word => progress[word.id]?.status === 'learning' || progress[word.id]?.status === 'known').length
  const learning = allWords.filter(word => progress[word.id]?.status === 'learning').length
  const stable = allWords.filter(word => progress[word.id]?.status === 'known').length
  const unlearned = Math.max(0, allWords.length - learned)
  const effectiveReviews = reviewHistory.filter(isEffectiveReview).length
  const activeDays = week.filter(day => day.active).length
  const firstSession = learningHistory.find(record => record.coreExercises > 0)?.date
  const sevenDayDate = findSevenDayMilestone(learningHistory)
  const recallEvents = reviewHistory.filter(event => event.exerciseType === 'typing' && event.result === 'pass')
  const milestones = [
    firstSession ? { title: '记录第一次练习', date: firstSession } : undefined,
    sevenDayDate ? { title: '连续学习 7 天', date: sevenDayDate } : undefined,
    recallEvents.length >= 100 ? { title: '完成 100 次主动回忆', date: todayKey(new Date(recallEvents[99].at)) } : undefined
  ].filter((item): item is { title: string; date: string } => Boolean(item))
  const suggestedMinutes = Math.max(6, Math.ceil(dailyCount * 1.1))
  const skillInsights = buildSkillInsights(reviewHistory, placementProfile)

  return <div className="myPage pageEnter">
    <CollapsedPageTitle title="我的学习" headingRef={titleRef}/>
    <section className="profileHero">
      <div className="profileIdentity"><div><h1 ref={titleRef}>我的学习</h1><p>这里汇总你真实的学习记录与当前计划。</p></div></div>
      <div className="profileStats">
        <div><Flame aria-hidden="true" size={18}/><strong>{streak}</strong><span>{streak > 0 ? '连续学习天' : '连续学习'}</span></div>
        <div><Languages aria-hidden="true" size={18}/><strong>{learned}</strong><span>已学习词</span></div>
        <div><Brain aria-hidden="true" size={18}/><strong>{effectiveReviews}</strong><span>有效复习</span></div>
        <div><CheckCircle2 aria-hidden="true" size={18}/><strong>{activeDays}</strong><span>本周学习天</span></div>
      </div>
    </section>

    <section className="mySection weeklySection"><div className="sectionHeading"><div><h2>本周学习</h2></div><span>{activeDays ? `已经学习 ${activeDays} 天` : '这周还没有学习记录'}</span></div>
      <div className="weekStrip">{week.map((day, index) => <button key={day.date} type="button" aria-pressed={selectedDay === day.date} aria-label={`${day.date} 星期${DAY_LABELS[index]}${day.active ? '，有学习记录' : ''}`} className={`${day.active ? 'active' : ''} ${selectedDay === day.date ? 'selected' : ''}`} onClick={() => setSelectedDay(day.date)}><span>{DAY_LABELS[index]}</span><i/><small>{day.date.slice(8)}</small></button>)}</div>
      <div className="dayDetail">{selectedRecord ? <><strong>{formatDate(selectedRecord.date)}</strong><span>{selectedRecord.coreExercises} 个核心练习 · {selectedRecord.reviewEvents} 次复习{selectedRecord.readerWordIds.length ? ` · ${selectedRecord.readerWordIds.length} 个阅读生词` : ''}</span></> : <><strong>这一天没有学习记录</strong><span>一次中断不会抹掉长期进步。</span></>}</div>
    </section>

    <div className="myTwoColumn">
      <section className="mySection learningPlanCard"><div className="sectionHeading"><div><h2>学习计划</h2></div></div><div className="planNumber"><strong>{dailyCount}</strong><span>个新词 / 天</span></div><p>按当前计划，建议为每日学习预留约 {suggestedMinutes} 分钟。实际用时由你的节奏决定，不作为考核。</p>{placementProfile && <div className="planProfile"><strong>{placementProfile.level === 'B1' ? 'A2 主线 · B1 挑战' : `${placementProfile.level} 主线`}</strong><span>{placementProfile.goal === 'daily' ? '日常英语' : placementProfile.goal === 'exam' ? '考试英语' : '日常 + 考试'} · 日常 {placementProfile.dailyRatio}% / 考试 {placementProfile.examRatio}%</span></div>}<Button className="planStart" disabled={completedToday} onClick={onStartToday}>{dailyLabel}</Button>{(onRetakePlacement || (onAdjustGoals && placementProfile)) && <div className="planActions">{onRetakePlacement && <Button variant="ghost" type="button" onClick={onRetakePlacement}>重新测评</Button>}{onAdjustGoals && placementProfile && <div className="goalAdjust"><span>调整目标</span><SegmentedControl className="goalSegmentedControl" ariaLabel="调整学习目标" value={placementProfile.goal} onChange={onAdjustGoals} items={[{ value: 'daily', label: '日常' }, { value: 'exam', label: '考试' }, { value: 'both', label: '两者' }]}/></div>}</div>}</section>
      <section className="mySection vocabularyGrowth"><div className="sectionHeading"><div><h2>词汇成长</h2></div></div><GrowthRow state="unlearned" label="未学习" count={unlearned} total={allWords.length}/><GrowthRow state="learning" label="学习中" count={learning} total={allWords.length}/><GrowthRow state="stable" label="较稳定" count={stable} total={allWords.length}/><Button variant="ghost" onClick={onGoReader}><BookOpen aria-hidden="true" size={15}/> 去阅读中遇见更多词</Button></section>
    </div>

    <section className="mySection"><div className="sectionHeading"><div><h2>近期练习信号</h2></div><span>只根据可观察的练习记录判断。</span></div><SkillInsights insights={skillInsights}/></section>

    {milestones.length > 0 && <section className="mySection milestones"><div className="sectionHeading"><div><h2>最近里程碑</h2></div></div><div className="milestoneList">{milestones.slice(-3).reverse().map(item => <div className="milestoneRow" key={item.title}><span className="milestoneIcon"><Sparkles aria-hidden="true" size={17}/></span><div><strong>{item.title}</strong><span>{formatDate(item.date)} 达成</span></div></div>)}</div></section>}

    <Settings dailyCount={dailyCount} max={maxDaily} onCount={onCount} onReset={onReset} syncSnapshot={syncSnapshot} onSyncDownload={onSyncDownload} backup={backup ?? defaultBackup}/>
  </div>
}

function GrowthRow({ label, count, total, state }: { label: string; count: number; total: number; state: 'unlearned' | 'learning' | 'stable' }) {
  const width = total > 0 ? count / total * 100 : 0
  return <div className="growthRow" data-state={state}><div><span>{label}</span><strong>{count}</strong></div><div aria-hidden="true"><span style={{ width: `${width}%` }}/></div></div>
}
