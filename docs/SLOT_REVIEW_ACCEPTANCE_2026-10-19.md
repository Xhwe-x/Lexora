# 词槽练习交付验收（2026-10-19）

本次只覆盖主练习区的词槽输入与完成复习行；既有路由、正式学习数据/评分边界和页面 chrome 均在原范围内。完整源码见 [SLOT_REVIEW_COMPLETE_CODE_2026-10-19.md](../docs/SLOT_REVIEW_COMPLETE_CODE_2026-10-19.md)，逐字节源码包及 SHA-256 清单见 [SLOT_REVIEW_MODIFIED_FILES_2026-10-19.zip](../docs/SLOT_REVIEW_MODIFIED_FILES_2026-10-19.zip)。

## 已验证结果

最终命令 `npm.cmd run verify` 于 2026-10-19T15:08:50+08:00 退出码为 0。通过 lint；领域测试 159、服务测试 9、模块测试 12、前端 67 文件共 416 项，合计 **596** 项；TypeScript 与 Vite 生产构建成功，构建处理 1702 个模块。构建仅保留既有的 >500KB chunk 警告。决定性日志为 `%TEMP%/Lexora_slot_review_audit_20261019_8ef103ddba714b8688f26927d31706bb\slot-review-full-verify-nested-final.log`。

源码审查已关闭：嵌套短语/句子 follow-up 曾错误继承正式单词的中文提示和完成音频；当前以稳定、lease-safe 的 `registerActiveInput` 追踪唯一活动输入，主提示和播放目标因此同步，正式词的 `onPlay` 保持同目标行为。该桥不改存储、评分、正式复习元数据、课程进度或页面 chrome。最终审查无遗留 Critical/Important。

## 变更清单

生产文件（13）：

| 文件 | 本次变更摘要 |
| --- | --- |
| [ImmersivePracticeContext.tsx](../src/components/typing/ImmersivePracticeContext.tsx) | 提供稳定、lease-safe 的唯一活动输入注册桥。 |
| [ImmersivePracticeLayout.tsx](../src/components/typing/ImmersivePracticeLayout.tsx) | 编排练习、当前 follow-up 的中文/音频目标和完成后流转。 |
| [ImmersivePracticePanels.tsx](../src/components/typing/ImmersivePracticePanels.tsx) | 接入 `showHints` 偏好与练习设置面板。 |
| [SentenceTyper.tsx](../src/components/typing/SentenceTyper.tsx) | 处理完成生命周期、原生 IME/最终值协调和连续输入快捷键。 |
| [TypingSurface.tsx](../src/components/typing/TypingSurface.tsx) | 将练习入口元数据桥接到共享词槽输入面。 |
| [WordSlot.tsx](../src/components/typing/WordSlot.tsx) | memo 化四个 props 的词槽，按 data-state 渲染比例显示。 |
| [WordTypingInput.tsx](../src/components/typing/WordTypingInput.tsx) | 保留 legacy 适配，同时接入 immersive 输入和活动目标注册。 |
| [ReviewRow.tsx](../src/components/typing/ReviewRow.tsx) | 500ms 后显示的紧凑复习行。 |
| [useTyper.ts](../src/components/typing/useTyper.ts) | 承载共享 reducer、三项权威输入状态及累计作答证据。 |
| [immersivePreferences.ts](../src/features/typing/immersivePreferences.ts) | 在原 key/version 上增加向后兼容的可选 `showHints`。 |
| [immersiveTyping.ts](../src/features/typing/immersiveTyping.ts) | 定义共享 reducer、跨词 Backspace 和输入状态规则。 |
| [reviewCards.ts](../src/features/typing/reviewCards.ts) | 用实际字段建立卡片/回退；英语副词在动词前匹配。 |
| [immersive.css](../src/styles/immersive.css) | 定义单屏词槽、状态、错误和复习行动画。 |

测试/支持文件（14）：

| 文件 | 本次变更摘要 |
| --- | --- |
| [App.manualPractice.test.tsx](../src/App.manualPractice.test.tsx) | 更新实际辅助默认值断言，保留手动练习 SRS/评分/冻结 run 边界。 |
| [ImmersivePracticeLayout.test.tsx](../src/components/typing/ImmersivePracticeLayout.test.tsx) | 覆盖布局完成流、活动 follow-up 提示/音频、活动注册和隔离。 |
| [ReviewRow.test.tsx](../src/components/typing/ReviewRow.test.tsx) | 覆盖复习行显示数据和交互。 |
| [SentenceTyper.test.tsx](../src/components/typing/SentenceTyper.test.tsx) | 保留原有 22 个用例，并覆盖词槽输入、IME、粘贴、完成、快捷键和 memo 渲染计数。 |
| [useTyper.test.tsx](../src/components/typing/useTyper.test.tsx) | 覆盖 reducer 状态和累计证据。 |
| [WordSlot.test.tsx](../src/components/typing/WordSlot.test.tsx) | 覆盖三项词槽显示、状态和 hint 用例。 |
| [WordSpellingFollowup.test.tsx](../src/components/typing/WordSpellingFollowup.test.tsx) | 覆盖 collocation→sentence→reading 的嵌套 follow-up。 |
| [WordTypingInput.test.tsx](../src/components/typing/WordTypingInput.test.tsx) | 覆盖 legacy/immersive 适配、revealed hint 断言和原生最终值。 |
| [immersivePreferences.test.ts](../src/features/typing/immersivePreferences.test.ts) | 覆盖 `showHints` 缺失时默认 false 的兼容读取。 |
| [immersiveTyping.test.ts](../src/features/typing/immersiveTyping.test.ts) | 覆盖纯状态函数的跨词退格和状态转换。 |
| [reviewCards.test.ts](../src/features/typing/reviewCards.test.ts) | 覆盖实际字段、未知词回退和副词分类。 |
| [LearnSession.test.tsx](../src/pages/LearnSession.test.tsx) | 更新实际辅助默认值断言，保留 LearnSession 的 SRS/评分/冻结 run 边界。 |
| [Study.test.tsx](../src/pages/Study.test.tsx) | 更新实际辅助默认值断言，保留 Study 拼写场景的 SRS/评分/冻结 run 边界。 |
| [testSetup.ts](../src/testSetup.ts) | 仅补充真实 DOM `AnimationEvent` harness，未使用私有 React 属性。 |

删除文件（2）：`src/components/typing/useFittedWordRow.ts` 与 `src/components/typing/useFittedWordRow.test.tsx`；它们只在删除清单中记录，未把过期源码打包。

## 行为与可调字段

| 项目 | 当前约定 |
| --- | --- |
| 字段映射 | local/preset `sentenceParts` 使用 `{ role, words: [{ text, ipa, zh, pos }] }`；Word 使用 `en`、`zh`、`meanings[0].partOfSpeech`（无 IPA）。未知单 token 且有中文可成卡；未知多词且无单词元数据走灰色英文+中文+扬声器回退。 |
| 存储/学习边界 | `immersivePreferences` 在同一 localStorage key/version 增加向后兼容的可选 `showHints`（缺失即 `false`）。没有正式学习 schema 迁移；正式 StudyEntry、冻结 run、SRS、路由和存储 key 未改；活动输入/复习配色为瞬态。辅助证据记录真实可见 helper/live feedback，评分与 SRS 边界保留。 |
| 颜色/状态 | 正确 `#3b82f6` 蓝；完成灰；错误拒绝推进、150ms shake、200ms 红色清理。 |
| 词槽 | 默认无首字母、无 caret；保留既有 hint 作为可选偏好。比例宽度采用 `0.55em * 字符数 + 0.5em`，词间 12px，以 CSS/count 数学适配。 |
| 节奏 | 完成 TTS 只触发一次；500ms 后出现 `ReviewRow`，随后由既有相对 CSS `animationend` 触发 300ms auto-next。 |
| 模式 | 词与句共享 `useTyper`/reducer；辅助模式与既有学习证据语义保留。 |
| 布局 | 白色单屏，网格 `56px 48px minmax(0, 1fr) 56px`；状态仅为居中内容上方的一条绝对定位提示，无大白卡。 |

| 可调位置 | 值与同步约束 |
| --- | --- |
| `immersive.css` 颜色 token | `--accent`、`--done`、`--line`、`--error`、`--text`。 |
| `immersive.css` 尺寸 token | `--practice-chinese-size: clamp(20px, 2vw, 30px)`；`--practice-word-size: clamp(32px, 3.6vw, 56px)`，最小 28px；`--practice-prompt-gap: clamp(28px, 4vh, 48px)`。 |
| 词槽数学 | `0.55em`、`0.5em` 和 12px gap；`SentenceTyper` 的 `rowStyle` count/gap 12 必须与 CSS 同步。 |
| caret/偏好 | `--slot-caret-visible` 默认 `none`；`immersivePreferences` 的 `showHints`、mode 与设置面板共同控制显式辅助。 |
| 时间 | JS 完成延迟 500ms；CSS auto-next 300ms；错误 shake 150ms、错误清理 200ms（均有代码/样式注释）。 |

## 用户验收步骤

1. 进入有句子练习的主练习界面，确认首屏是中文提示和空白比例下划线；默认不显示预填字母或 caret。
2. 连续输入正确字符，确认当前词转蓝并自动跨词；输入错误字符，确认不推进、短暂 shake 后错误色清理。
3. 在词首按 Backspace，确认删除上一词的最后一个字符；在普通位置按 Backspace，确认删除当前字符。
4. 完成一句，确认只播放一次完成音频、约 500ms 后出现复习行；保持 auto-next 时确认完成动画后约 300ms 转下一项；关闭时停留，并确认 Enter 到下一题、Ctrl+; 再来一次。
5. 分别进入已知单词、未知单 token（有中文）和未知多词（无单词元数据）场景，确认复习卡字段/灰色回退/扬声器符合上表。
6. 用中文输入法候选提交、粘贴和原生最终值替换各输入一次，确认只接受正确增量；进入嵌套 follow-up，确认中文提示和音频属于当前 follow-up，而非正式词。
7. 分别在 1920×1080、1440×900、1366×768 实机浏览器观察单屏、换行和状态提示，并用 React DevTools Profiler 检查普通按键和词界退格的 memo 渲染计数。

第 1–6 步的逻辑由最终自动化覆盖；音频断言是 mock 的 speech request target，不是可听播放验证。第 7 步为待人工验收，未执行。

## 证据边界与限制

视觉结论为 **final result: blocked**。先前当前浏览器捕获被策略拒绝，未重试或绕过 CUA、Playwright、CDP、origin 或 shell capture。参考视频抽帧是参考证据，不是当前应用渲染。因此未验证真实 Chrome/Edge、上述三个物理视口、真实 IME、可听 TTS、全屏、或实际 DevTools Profiler；jsdom 的渲染计数和自动化测试不能替代这些验收。未作完整 UI 视觉通过结论，也未新增网络、依赖、资产、正式学习 schema 迁移或全局设计改动。

## 参与者与交付责任

| 参与者 | 贡献 |
| --- | --- |
| `slot_review_data_map`（explorer） | 数据字段与回退映射。 |
| `slot_review_flow_map`（explorer） | 输入/完成状态流。 |
| `slot_review_video_evidence`（generic） | 参考视频帧证据。 |
| `slot_review_frontend`（frontend Terra） | 练习区实现。 |
| `slot_review_tests`（test Luna） | 回归和集成测试。 |
| `slot_review_superpowers`（review Luna） | 新上下文源码审查；使用官方 Superpowers 只读工作流，未安装插件。 |
| `slot_review_finish_fix`（Sol/high） | 写入前配额失败，未作改动。 |
| `slot_review_delivery`（generic Terra） | 本交付文档与包；Impeccable finish/documenter 不可用时的替代。 |
| primary | 集成、冻结、哈希审计与最终验证。 |

Impeccable detect 仅运行一次；其 height-transition 发现已改为 `scaleY`，未重跑。根 `DESIGN.md` 与 `.impeccable/design.json` 未改。
