import { RECENT_WINDOW, type SkillInsight } from '../../learning/skillInsights'

const labels = { meaning: '词义', context: '语境', recall: '主动回忆', spelling: '拼写' }
const states = { insufficient: '样本不足', 'needs-work': '需要练习', developing: '正在发展', stable: '较稳定' }

export function SkillInsights({ insights }: { insights: SkillInsight[] }) {
  return <div className="skillInsights" aria-label="近期练习信号">
    {insights.map(insight => <div className="skillInsight" key={insight.skill}>
      <span>{labels[insight.skill]}</span>
      <strong>{states[insight.state]}</strong>
      <div className="skillEvidenceTrack" role="meter" aria-label={`${labels[insight.skill]}样本量`}
        aria-valuemin={0} aria-valuemax={RECENT_WINDOW} aria-valuenow={insight.evidenceCount}
        aria-valuetext={`最近 ${RECENT_WINDOW} 次中已有 ${insight.evidenceCount} 次可观察练习`}>
        {insight.evidenceCount > 0 && <span style={{ width: `${100 * insight.evidenceCount / RECENT_WINDOW}%` }}/>}
      </div>
      {insight.state === 'insufficient' && insight.initialHint
        ? <small>来自起点测评的参考</small>
        : <small>{insight.evidenceCount} 次可观察练习（最多 {RECENT_WINDOW} 次）</small>}
      {insight.skill === 'spelling' && insight.state === 'insufficient' && <small>在练习设置中切换「自由输入」可积累拼写样本</small>}
    </div>)}
  </div>
}
