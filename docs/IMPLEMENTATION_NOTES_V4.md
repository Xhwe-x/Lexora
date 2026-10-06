# Lexora V4 实施记录

> 历史实施记录：下文的阶段与测试数量属于 V4，不代表当前 V1 的验收结果。当时的外部方案文件未随仓库收录；当前实现和验证说明见 [TYPING_PRIMARY_IMPLEMENTATION.md](TYPING_PRIMARY_IMPLEMENTATION.md)。

## 范围

本轮按 `LEXORA_V4_FULL_OPTIMIZATION_IMPLEMENTATION_PLAN.md` 的 P0 → P1 → P2 顺序完成核心学习逻辑、Reader、同步边界、页面交互和样式拆分。现有用户未提交的 `.codex/agents/` 删除项及 `docs/LEXORA_HOME_AND_PAGE_LAYOUT_REFINEMENT.md` 未被本轮改动。

## P0

- Placement profile 现在参与每日选词：A1 优先 A1，A2 优先 A2，高分 B1 以 A2 主线并加入有限 B1 挑战；当目标等级内容不足时安全降级。
- 测评题库保持 24 题、每项技能 6 题且题目唯一；提交前不显示答案解释。
- Daily Plan 以本地日期重建，应用启动、每分钟时钟和页面重新可见时都会重新核对跨午夜状态。
- 修改每日新词数不会撤销当天完成状态，也不会静默替换进行中的 Session。
- Active Session 保存队列、步骤、结果、重试和时间；同日恢复，跨日 daily session、未知词条和非法快照 fail closed。
- Review reason 与 session source 分开表达；练习答对不推进长期 SRS，练习错误和 retry 使用短间隔。
- 统一 storage key registry，重置覆盖迁移键、Reader 文档、复习包、同步备份和 Active Session。
- Reader 词汇使用字符偏移定位；重复字幕 cue 按文本出现顺序定位；阅读进度与收听进度分离；音频进度约一秒持久化并在暂停、结束、隐藏和卸载时 flush。

## P1 / P2

- Session 统计拆分核心步骤、graded attempts、首次答对、错误和重试；Vocabulary 增加查询、状态、等级、方向和排序筛选。
- Home、Review、My、Settings、Reader 的主 CTA、状态文案、移动布局、焦点恢复和弹层 Escape 行为统一。
- 新增通用 Modal focus trap；Reader 词汇按钮支持 roving tabindex 和方向键操作。
- 同步导入增加版本和结构校验，下载前确认并保存本地备份；token 只存在当前页面，服务地址可持久化。
- 样式拆分为 tokens/base/shell/home/session/reader/review/my/placement，入口文件只保留导入。

## 验证

运行 `npm run verify` 通过：领域 124、服务端 9、模块 12、前端 15；另运行 `npm run lint` 通过；TypeScript build 与 Vite production build 通过。人工检查覆盖首页、学习 Session、选择题键盘提交、反馈、刷新恢复、My/每日目标刷新持久化、Reader 重复词、Reader 设置弹层及 1440/1024/768/390/360/320 视口；新增测试覆盖新用户完成 24 题 Placement 后生成今日学习计划。

## 已知限制

- lint 已配置为可复现的 ESLint flat config，覆盖 `src/`、`tests/`、`server/` 与 `modules/`，并通过 `npm run lint`。
- V4 阶段将 Vitest 从 2.x 升级到 3.2.7，清理了旧版嵌套 Vite/esbuild。2026-10-06 发布检查中，`npm audit --omit=dev` 为 0 vulnerabilities；完整审计仍有 5 项开发依赖告警（2 critical、2 high、1 moderate），详见当前实施说明。
- `node_modules`、`dist` 和 TypeScript 增量产物属于本地验证产物，不应提交或打包。
