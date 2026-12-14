# Lexora File Manifest — v1.0.0

此清单描述当前工作树的主要职责，而非逐文件 API 参考；本地分支更新不代表已经公开上传。

## 应用与界面

- `src/App.tsx` — 应用状态、页面路由、localStorage 持久化、Daily/Review 会话与可恢复活动会话。
- `src/pages/Home.tsx` — 导航抽屉内的单词/句子课程配置与分组；首页实际练习由 App 挂载 LearnSession。
- `src/pages/LearnSession.tsx` — 单词学习与复习会话。
- `src/pages/TypingSentences.tsx` — 固定目标句打字练习。
- `src/pages/Vocabulary.tsx`、`src/pages/My.tsx` — 单词浏览、学习统计与设置入口。
- `src/components/` — 阅读、复习、导航、测评、反馈、音频与通用界面组件。
- `src/styles/` — 应用主题、页面与响应式样式；`tailwind.css` 只引入 Tailwind 主题与工具层，不启用 Preflight。

## 学习与数据

- `src/data/words.ts` — 内置词汇目录与词条内容。
- `src/features/typing/` — Item/Chunk 契约、共用逐词 typerReducer、快捷键映射、分组与本地词卡适配。
- `src/features/typing/chunks.ts` — 不可信 `Chunk[]` 的严格解析与防御性复制；typing 的唯一 Chunk/Item 契约仍在 `types.ts`。
- `src/features/study/library.ts`、`import.ts` — StudySnapshot v1、学习条目合并及传统/快捷导入；快捷导入只产生待确认条目。
- `src/ai/` — 可替换的 `AiPort`、本地无网络拆分器、唯一 `getAi()` 注册点和不可信草稿校验；不保存密钥，也不直接发网络请求。
- `src/features/words/` — 词汇类型、筛选、展示与 SRS 调度。
- `src/features/reader/` — 阅读内容、导入、音频、阅读状态与文章复习包。
- `src/features/sentences/` — 固定句子课程数据，以及句子成分 span/目标位置的审核门禁；草稿分析不作为已审核语法结论。
- `src/features/sync/` — 可选同步状态的客户端与校验；保留条件写入的 ETag、取消信号及冲突通知。
- `src/features/backup/` — 本地 JSON 备份封套（当前 v2，兼容 v1）、严格 schema 校验、导入预览、恢复点和紧急恢复保护栏；备份不含可选同步的 ETag。
- `src/learning/` — 每日计划、会话队列、测评、历史、复习与活动会话领域逻辑。
- `src/lib/` — 存储、文本、语音和通用工具。
- `src/lib/platform.ts` — 唯一桌面平台识别入口，使用 Tauri 官方 isTauri；共用快捷键按网页/桌面映射。
- `src/components/typing/` — 共用输入、逐词辅助、视口适配、独立界面偏好、本地按键音效、词级对照、六级手动提示与固定句子的静态拆解格式示例；normal 练习默认空槽，显示提示字母可由设置开启；句子成分提示由人工审核门禁控制，草稿拆解不能作为已审核的语法结论。
- `src/components/common/` — 自定义 GlassSelect/Listbox、滑动分段控件、Modal 焦点边界、离散数量步进器、收缩标题与玻璃弹层协调。
- `src/components/onboarding/OnboardingWizard.tsx`、`src/components/study/QuickStudyAddPanel.tsx` — 首次引导、学习库快捷添加与确认前预览；`src/styles/onboarding.css` 提供其局部样式。

## 服务与可复用模块

- `src-tauri/` — Windows Tauri 2 壳、NSIS `embedBootstrapper` 配置、最小窗口能力、Rust 单实例/窗口状态与应用图标；已完成锁定构建与有限 QA，完整 Windows 验收仍在进行。

- `server/` — 可选本地 Node 服务：受限文本/字幕导入、手动同步、紧凑 JSON 存储及同一 Node 进程内按用户串行处理 ETag 条件写入；使用说明见 `server/README.md`。
- `modules/` — 可独立测试的基础核心、阅读器与句子训练模块。

## 测试与质量

- `src/**/*.test.ts?(x)` — Vitest 组件、页面与特性测试。
- `tests/learning/*.node.ts` — 无 Vite 依赖的学习领域测试。
- `tests/server/*.mjs` — 服务端测试。
- `modules/*/tests/*.test.mjs` — 模块测试。
- `package.json` — 唯一声明的开发、构建、测试和验证命令。

## 文档与许可

- `README.md` — 使用入口、行为边界、开发命令与公开说明。
- `CHANGELOG.md` — 当前发布记录。
- `docs/TYPING_PRIMARY_IMPLEMENTATION.md` — 打字优先改动的实现、验证与限制。
- `docs/WEB_PHASE1_AUDIT.md`、`docs/WEB_PHASE1_ACCEPTANCE.md`、`docs/screenshots/web-phase1/` — 2026-10-26 网页优化的审计、指标、分工、测试和截图；该网页阶段记录时桌面打包与 AI 尚未开始。
- `docs/DESKTOP.md`、`docs/DESKTOP_PHASE2_STATUS.md` — Tauri 2 Windows 桌面端的构建身份、产物哈希、本机安装与有限原生实证、验收清单、CSP 网络边界及同口径 +303 / −5 代码统计（不含锁、文档、图标）；截至 2026-10-27 不表示完整运行时或干净系统验收已完成。
- `docs/APPLE_LIQUID_GLASS_IMPLEMENTATION.md`、`docs/screenshots/apple-glass/` — 本地 Apple Glass 更新的代码、实际截图、测试、兼容性与未验证项。
- `docs/STAGE0_BACKUP_IMPLEMENTATION.md`、`docs/screenshots/backup-stage0/` — Stage 0 本地备份的实现边界、真实浏览器验收截图、验证结果与未验证项。
- `docs/TYPING_STAGE_IMPLEMENTATION.md`、`docs/screenshots/typing-stage/` — 2026-10-10 当前打字阶段的实施边界、自动化与视觉证据，以及明确的未验证项；它不表示后续练习包或 AI 功能已经完成。
- `docs/TYPING_PHASE1_ACCEPTANCE.md`、`docs/screenshots/typing-phase1/` — Stage 1 的已确认行为、接受的 IAB Chromium 截图、最终自动化验证与设备未验证边界；它不接受 Phase 2 的语法审核、Hint 6、SRS 映射、ECDICT、AI 或练习包。
- `docs/TYPING_PHASE2_IMPLEMENTATION.md`、`docs/screenshots/typing-phase2/` — Phase 2 的六级提示、审核门禁、首页截图、自动化验证及人工内容／真实设备未完成项。
- `docs/AI-ADAPTER.md` — AI 适配器、草稿结构、校验和未来 Rust 网络边界。
- `docs/ONBOARDING_ACCEPTANCE_2026-10-28.md`、`docs/screenshots/desktop-onboarding/` — 首次引导、快捷添加与本地分析的变更清单、测试/浏览器证据、截图及产物指标。
- [第三批终审](docs/LEXORA_BATCH3_FINAL_REVIEW_2026-12-13.md)与[验收摘要及代表截图索引](docs/screenshots/batch3-final/web-evidence.json)：终审自动化 1,042 项、Chrome 定向复测 12 个场景、主入口 265.26 kB。完整过程截图与原始矩阵留在本机。
- [第二批验收](docs/LEXORA_BATCH2_ACCEPTANCE_2026-12-13.md)与[第三批改前基线](docs/LEXORA_BATCH3_ACCEPTANCE_2026-12-13.md)：保留各批次数据及构建哈希。第三批原有 1,032 项自动化、154 个 Chrome 场景，不能重复计入终审。
- [Windows 人工签收](docs/LEXORA_BATCH2_WINDOWS_MANUAL_2026-12-13.md)：切后台、微软拼音和 Tauri 共 11 项待实测。
- `docs/` — 架构、设计与历史实施记录。
- `LICENSE`、`LICENSES/`、`SOURCES.md`、`docs/LICENSE-NOTES.md` — 许可与来源边界。
