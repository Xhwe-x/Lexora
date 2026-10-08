# Stage 0：本地备份实施与验收记录

## STATUS

**整体状态：PARTIAL。** Phase 0 的本地 JSON 文件备份与导入保护栏已通过本轮范围内验收；这不是完整的阶段 1–6 交付。实际 IndexedDB 迁移尚未实施（按当前阶段刻意保持禁用），其余阶段仍待完成。

## CONFIRMED FACTS

- 分支：`codex/apple-liquid-glass`；本地代码提交为 `9ef8bd9`，基线为 `93b3424`。已本地提交，未 push/PR。
- 当前客户端日期为 2026-10-08（Asia/Shanghai）。备份封套为 `lexora-backup`、`schemaVersion: 1`，含 `exportedAt`、完整且严格校验的当前同步状态，以及可选的练习界面偏好。
- 备份涵盖 Learning 的设置/偏好、Reader 当前文档与进度、历史记录和活动会话。同步配置 URL 与 token 不会导出；新的辅助 SRS 映射、packs、`updatedAt` 和 IndexedDB 均未实现。既有 SRS 行为不变，并已通过 145/145 领域回归测试。
- 六条固定句子的练习进度只在内存中保存，不会导出，也不会在刷新后恢复。
- 本地备份是独立于既有 Remote Sync 的文件恢复功能；既有 remote-sync apply 路径未改为新的事务保护模型。

## IMPLEMENTATION

### 文件与导入流程

用户可明确请求下载本地备份，再通过真实文件选择器导入相同文件。文件大小上限为 10 MiB，完整解析与校验发生在预览之前；备份 blob 不会上传到网络。预览使用指纹防止陈旧预览被应用。

备份 JSON 为明文，可能包含私人阅读文本，不应公开分享。新设备若要恢复完整配置，可选择覆盖；合并会保留本地冲突设置。过期活动会话、跨日日计划及未提交的临时输入仍遵循既有行为，不承诺恢复每一种临时界面状态。

导入支持 Merge 与 Replace，并在需要时提供恢复确认。取消、Escape 与默认取消操作均不会应用变更；焦点会返回到 Continue。成功后的恢复只执行一次，并由 `App` 负责页面刷新。

### 合并与恢复边界

- 旧版单词进度缺少 `updatedAt`：明确标为 **LOCAL** 冲突。
- 不同日期的行会并集；同一天的计数不会相加。
- Review ID 合并为并集，保留最新 500 条并按时间戳排序。
- 队列与单篇文档不会被拼接（grafted）。
- 新元数据或恢复键会随全部记录一同清除；练习偏好的既有 reset 行为没有改变。
- 只有 pending（未解决）的原始 journal 会阻止新的导入；READY 的既有恢复点不会阻止导入，真实浏览器中已在 READY 后完成 Merge。失败时按每个键尽力回滚，不能承诺原子性、跨标签页一致性或磁盘级保证。
- 若导出或合并缺少原始 `dailyPlan`/`dailyCompletion`，会失败并要求 reload，而不会声称内存数据已被恢复；Restore 会单独校验部分 raw 数据。

### 迁移与后续阶段

当前 migration gate 始终关闭。30 天提醒以 `now - lastConfirmed` 计算，不能证明用户选择的文件身份；因此 Phase 3 的迁移仍需要新的、已验证的完整快照。

## CHANGED FILES

本记录对应的文档和视觉证据为：

- `src/App.tsx`、`src/App.test.tsx` — 应用接线与覆盖。
- `src/components/Settings.tsx`、`src/pages/My.tsx`、`src/styles/my.css` — 设置/个人页入口与样式。
- `src/lib/storageKeys.ts` — 本地存储键。
- `src/components/backup/BackupControls.tsx`、`src/components/backup/BackupControls.test.tsx` — 备份控件与覆盖。
- `src/features/backup/index.ts`、`src/features/backup/index.test.ts` — 备份领域实现与覆盖。
- `README.md` — 本地备份使用说明、与 Remote Sync 的边界及最新验证摘要。
- `MANIFEST.md` — 备份功能、验收报告和截图路径索引。
- `docs/STAGE0_BACKUP_IMPLEMENTATION.md` — 本实施/验收记录。
- `docs/screenshots/backup-stage0/` — 下列十张真实浏览器截图。

| 截图 | 证据 |
| --- | --- |
| [01-export-requested-desktop.jpg](screenshots/backup-stage0/01-export-requested-desktop.jpg) | 桌面端导出请求 |
| [02-import-preview-desktop.jpg](screenshots/backup-stage0/02-import-preview-desktop.jpg) | 桌面端导入预览 |
| [03-merge-confirm-desktop.jpg](screenshots/backup-stage0/03-merge-confirm-desktop.jpg) | 桌面端合并确认 |
| [04-replace-confirm-desktop.jpg](screenshots/backup-stage0/04-replace-confirm-desktop.jpg) | 桌面端替换确认 |
| [05-restore-confirm-desktop.jpg](screenshots/backup-stage0/05-restore-confirm-desktop.jpg) | 桌面端恢复确认 |
| [06-persistence-result-desktop.jpg](screenshots/backup-stage0/06-persistence-result-desktop.jpg) | 桌面端持久化结果 |
| [07-import-preview-mobile.jpg](screenshots/backup-stage0/07-import-preview-mobile.jpg) | 移动端导入预览 |
| [08-merge-sheet-mobile.jpg](screenshots/backup-stage0/08-merge-sheet-mobile.jpg) | 移动端合并底部面板 |
| [09-merge-sheet-320.jpg](screenshots/backup-stage0/09-merge-sheet-320.jpg) | 320 px 宽移动端合并面板 |
| [10-merge-confirm-dark.jpg](screenshots/backup-stage0/10-merge-confirm-dark.jpg) | 深色模式合并确认 |

## VISUAL VERIFICATION

在 IAB 的新 origin `http://127.0.0.1:4181` 做了真实浏览器验收。导出的 `C:/Users/Xh/Downloads/lexora-backup-2026-10-08.json` 为 697 bytes；已检查文件头且确认其中没有 token。下载监听 API 超时，但文件系统实际存在该文件，因此不能据此宣称导出失败。

该文件只含隔离测试地址的数据，不是用户常用地址的进度备份。验收后已移至未入库的 `.impeccable/review/backup-stage0-oct8/qa-export-2026-10-08.json`，避免与真实备份混淆；未删除用户文件。

随后通过真实文件选择器选择该同一文件：导入预览没有改变 Daily Count（9）；Escape 取消后仍为 9 且焦点回到 Continue；Replace 应用为 8 并刷新；Restore 恢复为 9；Merge 真实应用后仍保持 9。仅此 QA origin 的记录被更改，旧 URL 的用户数据保持不变，也未触碰用户通常使用的 `5173`/`4180` origin 记录。

已在原生 720 高度的 1280 宽视口、390 × 844 和 320 × 844 视口检查 `scrollWidth === clientWidth`，并检查浅色和深色的确认对话框截图。

## TESTS

截至 2026-10-08，已完成并通过的代码验证为：

- ESLint：PASS（不以测试数计）。
- 领域测试：145/145。
- 服务端测试：9/9。
- 模块测试：12/12。
- Vitest：30 个文件，145/145 测试。
- `tsc -b` 与 Vite 生产构建。
- 总计 311；聚焦测试：33 项（备份 19、UI 11〔含 StrictMode〕、App 3）。

下载测试日志有 jsdom 不支持导航的提示；断言通过，实际浏览器文件保存也已另行验证。此提示不是应用导出失败的证据。

真实浏览器还发现并修复了 StrictMode effect replay 将 ref 标记为 false、导致全部文件预览被丢弃的问题；先添加失败测试，再修复，并完成上述全量验证。

## PERFORMANCE

本轮没有运行性能审计或给出性能指标。导入在客户端完整解析、校验后才显示预览；10 MiB 限制减小了单次导入的资源上限，但不是性能保证。

## ACCESSIBILITY

已实际验证取消/Escape/默认取消不会变更数据、焦点返回 Continue，以及所列视口没有横向溢出。未进行实体键盘、触摸、NVDA、系统媒体偏好回退的实机验证；不能把截图或 DOM 检查当作这些验证的替代品。

## UNVERIFIED

- 新的辅助 SRS 映射、packs、`updatedAt` 与 IndexedDB 均未实现；既有 SRS 未改变，并已通过 145/145 领域回归测试。
- 不能保证失败回滚的原子性、跨标签页一致性或磁盘持久化。
- “Persisted” 的实际浏览器结果为 **FALSE**；仅有 granted/unsupported 的单元测试覆盖，不能据此承诺浏览器持久化。
- 应用未自动验证用户确认的文件身份或内容新旧；本轮 QA 已使用同一个真实导出文件完成往返验证。
- 未在用户通常的 5173/4180 origin、实体键盘、触摸、NVDA、性能审计或系统媒体偏好回退中验收；没有对下载剩余容量、所有浏览器、真实设备或键盘行为作保证。

## AGENTS / NEXT PHASE

本轮证据来自：`backup_stage0_tests`（TDD 与全量验证）、`backup_domain_finish`（领域修复）、`backup_ui_finish`（UI 接线与 StrictMode）、`backup_stage0_review`（独立只读审查）、`backup_stage0_docs`（归档）以及 ROOT（集成与真实浏览器）。Code Review skill 促成了额外安全检查；实现复用了既有 Apple 视觉 tokens/UI，未添加依赖。

下一步按已批准的顺序进入 Phase 1：扩大桌面端打字体验、加入 10 条静态句子并完成辅助事件映射；随后才是 Phase 2 路由，以及 Phase 3 packs/IndexedDB 与新的完整备份快照。这些内容均未在 Stage 0 完成。
