# Desktop Onboarding Acceptance Record

日期：2026-10-28。范围为 `feat/desktop-onboarding`（基线 `ad4278a`）。本地改动未提交、未推送。

## 变更范围

- 首次引导、学习模式入口与完成状态：`src/App.tsx`、`src/components/onboarding/OnboardingWizard.tsx`、`src/lib/storageKeys.ts`、`src/styles/onboarding.css`。
- 练习导航入口与 chunks 透传：`src/components/typing/AppPracticeNavigation.tsx`、`ImmersivePracticeLayout.tsx`、`ImmersivePracticePanels.tsx`、`WordTypingInput.tsx`、`useImmersivePractice.ts`、`src/features/typing/reviewCards.ts`；输入算法和练习样式未改。
- 学习库和快捷导入：`src/pages/Study.tsx`、`src/components/study/StudyEntryEditor.tsx`、`QuickStudyAddPanel.tsx`、`src/features/study/library.ts`、`import.ts`、`src/features/typing/chunks.ts`。
- Reader 与设置的桌面适配：`src/components/Settings.tsx`、`src/components/reader/ReaderAudioControls.tsx`、`ReaderImportDialog.tsx`、`ReaderLibrary.tsx`、`src/styles/index.css`。
- 本地 AI 草稿边界：`src/ai/AiPort.ts`、`LocalAnalyzer.ts`、`index.ts`、`validation.ts`；无 fetch、Rust 命令或密钥处理。
- 测试与测试支撑：`src/App*.test.tsx`、`src/components/Settings.test.tsx`、`src/components/reader/ReaderDesktop.test.tsx`、`src/components/study/QuickStudyAddPanel.test.tsx`、`src/features/study/{library,quickImport}.test.ts`、`src/features/typing/{chunks,reviewCards}.test.ts`、`src/ai/analyzer.test.ts`、`src/pages/{Home,Study}.test.tsx`、`src/phase1TestUtils.ts`。

上述分组覆盖 43 个源代码与测试文件：生产代码 25 个（+377/−36 行），测试与支撑 18 个（+956/−13 行）；合计 +1333/−49 行。不含文档、资源、生成文件、锁文件或 `Temp/`。

## 数据与兼容性

- 沿用既有 `StudySnapshot` v1 与 `STORAGE_KEYS.studyLibrary`；词条上限为 500。
- word 类型的 `zh` 可为精确空字符串；`chunks` 为可选、严格校验的 canonical `Chunk[]`。旧快照未含 chunks 仍有效。
- 新增键仅为 `onboardingComplete`。AI/快捷导入草稿仅在内存，必须由用户确认才写入。
- 合并更新保留既有 ID；冻结 run 不变。SRS、Daily、备份和同步范围保持不变，studyLibrary 仍不进入既有备份/同步范围。
- typing 的 CSS 和输入核心逻辑未改动，增加 chunks 数据传递与模态导航保护。分析预览收起录入区，可返回添加；取消和丢弃不导入。重开面板清除临时草稿，已保存条目保留。未来模型尚未连接。

## 自动化与构建证据

| 检查 | 结果 |
| --- | --- |
| `npm run verify` | PASS，显式退出码 0 |
| 测试总数 | 762：领域 159、server 9、modules 12、Vitest 582（92 文件）；基线 705，新增 57 |
| 生产构建 | PASS，1,722 modules |
| 依赖 | runtime 10、dev 14，均未变更 |
| 差异检查 | `git diff --check` PASS |

ESLint 的 3 条旧警告、jsdom 的 2 条 navigation 与 3 条 `HTMLMediaElement.pause` 警告，以及 Vite chunk-size 建议均属既有警告类别，未作为通过的功能证据。

## 产物与原生构建

- gzip（逐文件 `zlib.gzipSync`，17 个 dist 文件含 HTML/SVG）总计：242,905 B → 248,406 B，+5,501 B（约 5.37 KiB / 2.26%）；raw：836,357 B → 852,877 B。
- `npm run desktop:build -- -- --locked` 显式退出码 0。
- NSIS 安装器：`src-tauri/target/release/bundle/nsis/Lexora_1.0.0_x64-setup.exe`，3,941,667 B（约 3.76 MiB），SHA-256 `CA5856E3CA06DF680AC7C446A652997FC5DBB13E4775EB5FB694E14EC0A63C10`。
- 未执行新一轮安装或原生运行时 QA；Rust、Tauri 配置、capabilities、CSP、package 与锁文件均未变更。

## 浏览器验收与截图

Playwright CLI + Chrome 对最终生产构建验收，1366×768；独立配置文件与测试端口，不读取或清空日常浏览器学习记录。

- PASS：首次启动四步引导、Enter 前进、完成后刷新不重复、更多重开、Esc/跳过后刷新不重复；两个“现在添加”打开正确标签，关闭后回到下一步。
- PASS：单词去重和缺释义预览、301 字符禁止保存、全角竖线句子预览、保存后进入学习列表，单词和句子都能开始测试。
- PASS：本地分析来源提示、逐项编辑/接受/丢弃、返回添加、确认导入；完成句子后显示 Give / me / a minute 三张词卡。输入测试前后 word-progress、daily-plan、daily-completion、review-history 原始记录未变。
- PASS：关闭分析后重新添加时不回到旧草稿，保存条目仍在；此后引导中的单词/句子“现在添加”都能正常打开。
- PASS：1366×768 练习无页面溢出；390 宽引导在视口内；深色和 reduced-motion 渲染检查。原单词/句子练习样式文件无差异，主页“能力”题布局与基线一致。
- PASS：控制台无错误；生产流程请求记录仅为本机静态资源，没有模型或外站请求。取消/迟到响应、500/501 行与模拟非法 AI 输出等边界另由自动化覆盖。

截图均为本轮验收，旧阻塞尝试的图片未作为交付证据：

| 引导 | 添加与分析 |
| --- | --- |
| [第 1 步](screenshots/desktop-onboarding/onboarding-step1-1366x768.png) | [添加单词](screenshots/desktop-onboarding/add-content-word-1366x768.png) |
| [第 2 步](screenshots/desktop-onboarding/onboarding-step2-1366x768.png) | [添加句子](screenshots/desktop-onboarding/add-content-sentence-1366x768.png) |
| [第 3 步](screenshots/desktop-onboarding/onboarding-step3-1366x768.png) | [分析预览](screenshots/desktop-onboarding/analysis-preview-1366x768.png) |
| [第 4 步](screenshots/desktop-onboarding/onboarding-step4-1366x768.png) | [导入后的词卡](screenshots/desktop-onboarding/custom-chunk-review-1366x768.png) |

[主页练习](screenshots/desktop-onboarding/after-home-word-1366x768.png) · [句子练习](screenshots/desktop-onboarding/after-sentence-1366x768.png) · [深色/减少动画](screenshots/desktop-onboarding/onboarding-dark-reduced-1366x768.png) · [390 宽引导](screenshots/desktop-onboarding/onboarding-mobile-390.png)。基线图片同目录 `before-word-1366x768.png`、`before-sentence-1366x768.png`。

## 审查与协作

- `onboarding_storage_map` / `onboarding_ui_map` 定位存储与导航；`onboarding_domain` 实现解析、AI 边界及适配文档；`onboarding_frontend` / `onboarding_data_fix` 实现界面与数据完整性修复。
- `onboarding_domain_tests` 编写回归测试；`onboarding_domain_review` 独立只读复审；`onboarding_baseline` 提供基线与初轮浏览器记录；`onboarding_desktop_build` 验证原生构建。主线程完成最终布局修正、重开回归、生产浏览器截图、文档与安装包收尾。
- 复审发现的 4 个数据回归已修复，并加入 inert backdrop 导航保护；最终浏览器发现的弹窗宽度/重开草稿问题亦已修复。
- 当前没有待用户确认项；未来远程模型接入另行设计，不属于本任务。
