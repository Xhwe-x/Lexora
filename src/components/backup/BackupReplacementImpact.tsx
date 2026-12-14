import type { describeBackupReplacement } from '../../features/backup'

export function BackupReplacementImpact({ impact }: { impact: ReturnType<typeof describeBackupReplacement> }) {
  return <ul aria-label="备份覆盖影响">
    <li>将覆盖：{impact.overwrite.join('、') || '无'}。</li>
    <li>将清除：{impact.clear.join('、') || '无'}。</li>
    <li>保留不变：{impact.keep.join('、') || '无'}。</li>
  </ul>
}
