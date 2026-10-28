# 沉浸式逐词打字验收记录（2026-10-15）

## 结果与范围

已在 Lexora 现有的单词、句子和学习列表拼写入口中交付沉浸式逐词打字界面。它保留既有课程路由、阅读/品读入口、学习数据结构和其他练习类型；本次是已批准的局部练习扩展，未迁移 validator、schema、SRS 算法、重试上限或重试间隔，也未改动全局设计契约。

输入按字符即时推进：正确字符进入当前词位，错误字符红色反馈并在 150ms 后清除；一个词完成后转入下一词，Backspace 在空词位回到前一词。整句完成时只触发一次完成朗读；“自动下一题”开启时，300ms 后先提交、再前进，关闭时停留并等待 Enter/底部前进操作。输入法组合期间不提交。

默认偏好是 `normal` 和 `autoNext: true`。模式按“简单 → 普通 → 困难 → 简单”循环：简单提供完整提示，普通提供首字母，困难在累计三次错误后提示当前字符。设置面板可切换自动下一题、按键/反馈音、音量、音效风格、完成后朗读和语速。

## 实装文件

| 文件 | 交付内容 |
| --- | --- |
| [src/features/typing/immersiveTyping.ts](../src/features/typing/immersiveTyping.ts) | 逐词拆分、字符接受/拒绝、可选标点恢复、退格和提交答案缓冲的纯逻辑。 |
| [src/features/typing/immersivePreferences.ts](../src/features/typing/immersivePreferences.ts) | `easy`/`normal`/`hard` 与自动下一题的读取、校验和本地保存；默认普通/开启。 |
| [src/components/typing/SentenceTyper.tsx](../src/components/typing/SentenceTyper.tsx) | 隐藏原生输入缓冲、逐字符交互、IME 防护、辅助记录、150ms 错误态、300ms 自动提交及失败后的可重试状态。 |
| [src/components/typing/WordSlot.tsx](../src/components/typing/WordSlot.tsx) | 单词槽的已输入、当前字符、拒绝字符、下划线和插入光标呈现。 |
| [src/components/typing/ImmersivePracticeContext.tsx](../src/components/typing/ImmersivePracticeContext.tsx) | 输入器与外层练习壳之间的焦点、提交、导航、音频和临时练习控制契约。 |
| [src/components/typing/ImmersivePracticeLayout.tsx](../src/components/typing/ImmersivePracticeLayout.tsx) | 顶栏、进度/指标、模式工具、固定快捷键栏、临时练习、面板调度和正式提交后的指标记录。 |
| [src/components/typing/ImmersivePracticePanels.tsx](../src/components/typing/ImmersivePracticePanels.tsx) | 课程、设置、标记书、队列、结构品读、对照、帮助和窄屏“更多操作”面板，含焦点圈闭。 |
| [src/components/typing/useImmersivePractice.ts](../src/components/typing/useImmersivePractice.ts) | 本地练习标记/指标的形状校验、80 条上限、去重和容错读取。 |
| [src/styles/immersive.css](../src/styles/immersive.css) | 局部沉浸式画布、字槽、面板和桌面/移动断点样式。 |
| [src/styles/index.css](../src/styles/index.css) | 引入局部沉浸式样式。 |
| [src/App.tsx](../src/App.tsx) | 活动会话快照保存先恢复和校验；保存失败返回 `false`，不推进或覆盖旧快照。 |
| [src/components/exercise/TypingExercise.tsx](../src/components/exercise/TypingExercise.tsx) | 将既有单词拼写题接到沉浸式输入和布局。 |
| [src/components/typing/WordTypingInput.tsx](../src/components/typing/WordTypingInput.tsx) | 保留原输入路径，并为 opt-in 沉浸式模式适配 `SentenceTyper` 与上下文回调。 |
| [src/components/typing/TypingSurface.tsx](../src/components/typing/TypingSurface.tsx) | 句子/单词表面的沉浸式包装、显示答案提交和本地练习传递。 |
| [src/components/typing/WordSpellingFollowup.tsx](../src/components/typing/WordSpellingFollowup.tsx) | 后续拼写与品读阶段接入沉浸式表面和 Enter/重练行为。 |
| [src/components/study/StudyReading.tsx](../src/components/study/StudyReading.tsx) | 学习列表品读中的沉浸式重拼和显示答案处理。 |
| [src/pages/LearnSession.tsx](../src/pages/LearnSession.tsx) | 正式学习会话接收逐词作答元数据，维护手动练习证据、快照和进度边界。 |
| [src/pages/TypingSentences.tsx](../src/pages/TypingSentences.tsx) | 句子课程接入沉浸式壳、阅读阶段和键盘前进。 |
| [src/pages/Study.tsx](../src/pages/Study.tsx) | 学习列表测试接入沉浸式表面与品读。 |
| [src/learning/sessionResults.ts](../src/learning/sessionResults.ts) | 修正 retry-only 首次成功的旧计数：仅第一次已评分的核心正确才增加 `corePasses`，并用 `firstGradedCorrect` 汇总首答。 |
| [src/learning/sessionQueue.ts](../src/learning/sessionQueue.ts) | 第二次重试升级为 choice 后将 skill 重新导出为 `meaning`，避免遗留 `recall`。 |

## 数据与提交边界

- 手动练习不修改 SRS；非手动来源沿用原有 SRS 进度语义。
- `Ctrl + M` / `Ctrl + N` 写入新增的本地 practice marks。原练习没有这两个回调，因此标记本身不提交掌握度。
- 未提交时，上一题/下一题、乱序、队列选择和重练进入临时练习；临时练习不会改写正式 metric、正式结果或正式测试顺序。已经合法提交的正式题可走正式下一题。
- 只有正式作答成功提交后才记录本地练习 metric；正式快照/测试数据保存失败时不评分、不前进、不删除旧 snapshot。可选的 UI marks/metrics 写入失败不会改写当窗口内可用的数据。
- 面板浏览不会隐式显示答案。`Ctrl + ;` 仅显示临时答案；只有之后按 Enter 确认，才以一次 `revealed: true`、`correct: false` 的辅助作答进入既有流程。

## 可调视觉与交互位置

局部主题与版式 token 位于 [src/styles/immersive.css:2](../src/styles/immersive.css#L2)：主题色 `--accent: #3b82f6`；中文/英文槽字号 `--practice-chinese-size: clamp(40px, 4vw, 48px)`、`--practice-word-size: clamp(64px, 6vw, 72px)`（[12–13 行](../src/styles/immersive.css#L12)）；提示 gap `80px`、词行/词间距 `16px`/`24px`（[14–16 行](../src/styles/immersive.css#L14)）；居中舞台偏移 `--practice-stage-offset: 5vh`（[18 行](../src/styles/immersive.css#L18)）。移动端在 [121 行](../src/styles/immersive.css#L121) 覆盖字号、gap 和舞台偏移；字槽行在 [73 行](../src/styles/immersive.css#L73)，光标在 [80 行](../src/styles/immersive.css#L80)，错误横移采用 `transform` 动画（[84 行](../src/styles/immersive.css#L84)）。

模式循环的 `setMode` 位于 [ImmersivePracticeLayout.tsx:187](../src/components/typing/ImmersivePracticeLayout.tsx#L187)，模式对应的辅助集合位于 [SentenceTyper.tsx:242](../src/components/typing/SentenceTyper.tsx#L242)。偏好存于 `localStorage` 的 `lexora.practice.immersive.v1`；本地 marks/metrics 存于 `lexora.practice.immersive.meta.v1`，实现见 [immersivePreferences.ts:6](../src/features/typing/immersivePreferences.ts#L6) 与 [useImmersivePractice.ts:8](../src/components/typing/useImmersivePractice.ts#L8)。

关键快捷键：`Ctrl + '` 发音，`Ctrl + M` 练习掌握，`Ctrl + N` 本地生词，`Enter` 检查/确认，`Ctrl + ;` 显示答案，`←/→` 临时浏览或确认前进，`Backspace` 删除并可退回上一词。

## 建议人工验收（不要求立即复验）

1. 进入单词或句子拼写：连续键入正确字符，确认槽逐词推进、完成时仅朗读一次；打开自动下一题时观察约 300ms 后提交并前进。
2. 在当前词键入错误字符：确认字符不推进、出现短暂红色拒绝态后可继续输入正确字符。
3. 完成一个词并进入新词、但新词为空时按 Backspace：确认光标回到前一完整词；再按一次 Backspace 删除前一词末字母，补打正确字符后可继续。
4. 关闭“自动下一题”，完成整句后确认停留；按 Enter 正式提交。另用 `Ctrl + ;` 后按 Enter，确认只形成一次显示答案的失败/辅助记录。
5. 未提交时通过左右箭头、队列或乱序进入临时练习，确认“返回当前正式题”后正式题、正式结果和进度保持；分别试 `Ctrl + M` / `Ctrl + N`，在标记书中确认本地标记出现。

## 已有验证证据

主线程的最终一次 `npm.cmd run verify` 日志位于 `<TEMP>/Lexora_immersive_qa_20261015/verify-final.log`：lint 通过；domain 159、server 9、modules 12、frontend 63 files / 384 tests，全计 564 个自动测试通过；build 通过。额外 focused 14 files / 135 tests 与 domain 159 已在同一验收周期完成。

构建仍报告压缩后 JS chunk 大于 500KB 的既有警告；测试运行中 jsdom 的 navigation 提醒不构成失败。验收服务 `http://127.0.0.1:4173/` 在该轮返回 HTTP 200（PID 18780）。静态逻辑 closure 与 UI 修复 A–H 已源码审查；D（caret/focus）的结论仅为该 source 范围可交付，不能外推为所有像素均已验证。

基线备份 manifest 位于 `<TEMP>/Lexora_immersive_baseline_20261014_13ba4c9f4c3446398478a0b4aabddacc`，最终记录为 missing 0；这只证明该 manifest 的缺失检查，并不表示工作区全部既有脏文件都未改。最终 HEAD 为 `6c257d9b2864dcbe440e4e4c5dbbe372c2ffb17b`，未上传 GitHub。

## 已知未验证项

浏览器视觉自动化曾被策略阻止，未绕过。因此当前渲染截图、真实 Chrome/Edge 100% 缩放、实体 IME、真实音频、全屏与手机 viewport 均未实机验证。Impeccable detect 唯一一次在 10/14 执行，报告的 width 动画已在源码中改为 transform；按技能流程未重跑。此任务未新增位图 asset。这些是验证空白，不是已确认的缺陷。

## 协作记录

本交付综合上阶段的只读定位（`immersive_flow_map`、`immersive_controls_map`）、`immersive_ui`（Terra/medium）初稿、`immersive_core_fix`（worker Sol/high；主线程发现 P1 后授权 retry）核心/集成与窄修、`immersive_final_controls_fix`（frontend Terra/medium）临时隔离/光标/菜单/文案、`immersive_acceptance`（test Luna/high）回归验收，以及 `immersive_logic_closure`、`immersive_ui_verdict`（review Luna/high）源码审查。本文档由 generic 文档交付角色基于这些已给出的验收事实和列出的源码编写；未重新运行验证命令。
