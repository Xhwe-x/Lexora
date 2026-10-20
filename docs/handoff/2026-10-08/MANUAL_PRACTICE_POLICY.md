# 手动练习策略验收记录

日期：2026-10-08。此记录对应当前工作区中 `src/App.tsx`、`src/components/Review.tsx`、`src/App.manualPractice.test.tsx` 与 `src/components/Review.test.tsx` 的改动；尚未提交或推送。

## 当前策略

手动单词练习的核心尝试与同一手动会话中的重试，无论答对或答错，都不调用单词评分以修改 `WordProgress` 或 SRS。保留的行为是尝试历史记录、错题留在当前会话中等待重试，以及手动活动会话的恢复。Daily、定时 Review、Reader 复习及其他非手动来源仍维持原有评分和排程语义。

为兼容旧快照，只有“来源是 `retry`、项目未带 `reviewReason`、且所属会话明确为 `manual`”的情况才按手动重试处理；`reviewReason` 未定义的旧 Review 会话仍可继续恢复。Review 页面不再把手动练习快照显示成可恢复的复习工作。

## 已验证结果

- ESLint、领域测试 145/145、服务端测试 9/9、模块测试 12/12、Vitest 159/159（31 个文件）、`tsc -b` 与 Vite 生产构建均已通过；测试合计 325 项。
- 本轮新增 14 个手动练习策略回归测试。16 个聚焦测试包含其中的 14 项，以及 2 个既有 Review 测试。
- 主线程在 1280×720 下采集截图并读取 DOM：恢复“正确待确认、完成数 0/10”的会话后，点击“继续”才使顶部进度变成 1/10；输入 `accp` 失败后可退出并在确认后保留手动快照；Review 显示“今天没有到期复习”而非“上次复习”；失败后词汇状态仍显示学习中 0、较稳定 0，并保留 2 次可观察到的练习；“我的”页显示未学习 76、已学习 0。存储中原有进度对象保持不变的断言由集成测试覆盖，不由截图单独证明。

![恢复的正确待确认会话](manual-policy-screenshots/01-restored-correct-zero-progress.jpg)

![手动失败仍可重试](manual-policy-screenshots/02-manual-fail-still-retries.jpg)

![Review 不再恢复手动练习](manual-policy-screenshots/03-review-not-manual-resume.jpg)

![手动失败不修改单词进度](manual-policy-screenshots/04-manual-fail-no-word-progress.jpg)

## 已知限制

- 外部 Claude 参考链接仍受登录页阻挡，浏览器抓取也发生超时，因此未看见该外部 UI。
- 未实际听到音频输出。
- 本轮没有实现单输入模式、`assists[]`、角色标注或完整视觉重设计。
- 旧统计界面仍将部分手动作答统计称为“复习”；这不代表手动练习已更新 SRS，统计文案整理尚未实施。
- 上述截图是 QA 状态证据，不会复制进外部参考 ZIP；ZIP 也不包含个人状态。

## 子代理分工

- `current_typing_audit`：确认手动来源、重试来源与非手动 SRS 边界。
- `manual_practice_policy`：修改 App 的手动进度守卫及 Review 的恢复卡片条件。
- `manual_policy_tests`：新增回归测试并实际运行完整 verify。
- `prototype_reference_bundle`：生成转交资料、校验 ZIP，并更新说明文档。
- 主线程：方案与边界决策、代码审查、实际浏览器操作与截图、最终整合。
