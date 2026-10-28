# 2026-10-15 单屏打字练习交付记录

## 结论与边界

用户已选参考图 image3：纯白、无卡片、居中练习的单屏 `100dvh` 体验。此前两张用户图仅是问题对照证据，并非本次当前渲染。旧问题的确认根因是既有选择器的 `0,4` 特异性组合、`640×600` 固定约束、外层 `830` 包装及外置手动作答历史共同保留了卡片式/多层高度结构。本次以现有练习外壳的局部样式重置和布局属性解决，没有改动学习逻辑、打字引擎、领域数据、schema、后端或存储语义。

范围是现有实践规范的扩展：根级 `DESIGN.md` 与 `.impeccable/design.json` 未变，也没有新资源。下列记录是源码和自动化证据；没有新捕获的桌面/移动截图，不能把健康检查、构建或测试当成视觉比对。

## 实际源码变更（7 个）

| 文件 | 实际交付内容 |
| --- | --- |
| [immersive.css](../src/styles/immersive.css#L1) | 四行 `56px / 48px / fluid / 56px` 网格、白色调色板、居中主区；中文/词行尺寸、间距、页脚和响应式 More；进度绿色、下划线/光标动画、内部面板滚动，并以等高或更高特异性重置遗留的 640×600/830 包装约束。 |
| [ImmersivePracticeLayout.tsx](../src/components/typing/ImmersivePracticeLayout.tsx#L181) | 把进度置入顶栏，组合四个布局子区；加入最近手动作答抽屉入口、保留词行下方上一答案行、临时练习隐藏该行；保留已有 timer、状态、存储回调和 body scroll lock。 |
| [ImmersivePracticePanels.tsx](../src/components/typing/ImmersivePracticePanels.tsx#L16) | 最近记录面板沿用焦点、Esc、Tab、`inert` 与输入法 composition 防护；空记录提示；队列和 More 的临时练习语义未改。 |
| [SentenceTyper.tsx](../src/components/typing/SentenceTyper.tsx#L316) | 仅接入呈现用 fitted-row hook/ref/style；原输入引擎未改。 |
| [useFittedWordRow.ts](../src/components/typing/useFittedWordRow.ts#L4) | 新增不可变 expected 文本的测量与缩放：canvas/字形下限测宽、RAF + ResizeObserver（及 resize fallback）和清理；长词仍由 CSS 安全换行。 |
| [LearnSession.tsx](../src/pages/LearnSession.tsx#L107) | 共享手动历史严格为 `manual.slice(-8).reverse()`，沿用 assist 文案格式并传给抽屉；移除活动区旧日志，保留 SUMMARY details，正式传递 previous answer。 |
| [TypingSentences.tsx](../src/pages/TypingSentences.tsx#L105) | 只正式传递 previous answer 的呈现属性；既有 typing 与 phase 流程未改。 |

未把 `WordSpellingFollowup`、`TypingSurface` 或 `ExerciseFeedback` 记为本轮源码变更：最小 CSS/props 方案已满足范围。也没有本轮引擎、领域、schema 或后端修改。

本轮实际变更的测试文件为：[App.manualPractice.test.tsx](../src/App.manualPractice.test.tsx)、[ExerciseFeedback.test.tsx](../src/components/feedback/ExerciseFeedback.test.tsx)、[ImmersivePracticeLayout.test.tsx](../src/components/typing/ImmersivePracticeLayout.test.tsx)、[LearnSession.test.tsx](../src/pages/LearnSession.test.tsx)、[TypingSentences.test.tsx](../src/pages/TypingSentences.test.tsx)，以及新增的 [useFittedWordRow.test.tsx](../src/components/typing/useFittedWordRow.test.tsx)。[WordSpellingFollowup.test.tsx](../src/components/typing/WordSpellingFollowup.test.tsx) 仅被覆盖、基线 hash 已确认，未在本轮变更中列入。

## 可调参数与联动

[immersive.css](../src/styles/immersive.css#L19) 集中定义中文 `clamp(22px, 2.2vw, 32px)`、词行 `clamp(32px, 3.4vw, 52px)`、提示间距 `clamp(32px, 5vh, 56px)`，并在 [第 42 行](../src/styles/immersive.css#L42) 固定四行高度 `56/48/fluid/56`；字体/白色主题在 [第 2 行](../src/styles/immersive.css#L2)，模式切换仍由 [ImmersivePracticeLayout.tsx 第 186 行](../src/components/typing/ImmersivePracticeLayout.tsx#L186) 的既有 `easy → normal → hard` 控制。词槽的 `12px` 横向 padding 和 `24px/12px` 行/列 gap 位于 [第 68–69 行](../src/styles/immersive.css#L68)。

JS 最小字号是 [useFittedWordRow.ts 第 35 行](../src/components/typing/useFittedWordRow.ts#L35) 的 `28 / base`；固定占位是 [第 34 行](../src/components/typing/useFittedWordRow.ts#L34) 的 `words * 24 + (words - 1) * 12`。调整 CSS padding 或 gap 时必须同步这两个 JS 常量，否则缩放预估会偏离实际行宽。

## 检查与证据

最终 `npm.cmd run verify` 退出码 0：lint 为 0 error / 0 warning；domain 159、server 9、modules 12、frontend 64 files / 394 tests；总计 574 tests；生产构建转换 1700 modules。产物为 JS 604.15 kB（gzip 189.21 kB）和 CSS 181.97 kB；既有 >500 kB chunk warning 仍在本轮范围外。

扩展聚焦集最终为 9 files / 89 tests；此前聚焦集为 8 files / 72 tests。完整 verify 共经历 3 次：前两次诊断失败定位了测试 harness 修正，最终通过；初始聚焦 69/72 暴露了真实的 fitted 数学与 active-history 问题，随后修正实现而非弱化断言。几何测试使用 mock measure 覆盖 1920、1440、1366 的**可用宽度**及 1000 收缩/700 最小值、repeat callback、resize、cleanup/fallback；它们是模拟，并非三个物理视口验收。长句队列上限测试以 `user.paste` 连续提交 5 个正确句，去除整套超时，同时保留 retry/progress 断言；逐键测试仍在其他用例运行。

可复核日志：

- verify-final.log（本机文件：`<TEMP>/Lexora_single_screen_qa_20261015/verify-final.log`）
- focused-postfix.log（本机文件：`<TEMP>/Lexora_single_screen_qa_20261015/focused-postfix.log`） 与 focused-final.log（本机文件：`<TEMP>/Lexora_single_screen_qa_20261015/focused-final.log`）
- verify-initial-failure.log（本机文件：`<TEMP>/Lexora_single_screen_qa_20261015/verify-initial-failure.log`） 与 verify-second-failure.log（本机文件：`<TEMP>/Lexora_single_screen_qa_20261015/verify-second-failure.log`）
- git-diff-check-final.log（本机文件：`<TEMP>/Lexora_single_screen_qa_20261015/git-diff-check-final.log`） 与 detect-once.log（本机文件：`<TEMP>/Lexora_single_screen_qa_20261015/detect-once.log`）

detect 本轮仅运行一次，范围为 7 个源码路径，未用 URL 或浏览器；其 height-animation 问题已改为 transform，caret 的 border 命中为保留的用户输入光标假阳性，未按流程重跑。最终 manifest 确认 16 个触及路径均属授权范围（7 source、6 test、3 doc）；基线 manifest.json（本机文件：`<TEMP>/Lexora_single_screen_baseline_20261015_c7390d963fdd46b8bf8183969b4d1062/manifest.json`） 的 213 个原有文件缺失数为 0；HEAD `6c257d9b2864dcbe440e4e4c5dbbe372c2ffb17b` 未变，无 GitHub 操作或提交。`http://127.0.0.1:4173/` 最后一次 HTTP GET 200 且 `devmain.tsx` 存在仅表示服务健康，不能证明视觉结果。

## 用户验收映射

| 用户验收项 | 状态 |
| --- | --- |
| 1920×1080 / 1440×900 / 1366×768 页面无纵向滚动且 footer 在底部 | CSS source implemented only; physical render UNVERIFIED |
| 无白卡 | source specificity review closed; render UNVERIFIED |
| 尽量单行居中；当前输入蓝色、完成灰色 | fit math mock passed; color CSS source only; render UNVERIFIED |
| 中文 22–32px、regular、居中 | CSS source only; render UNVERIFIED |
| 上一答案为 14px 灰色、位于下方并预留 32px | DOM placement/source covered; actual spacing UNVERIFIED |
| List 最近手动作答 Drawer | open/Esc/Tab/composition unit passed; slide pixels UNVERIFIED |
| 小窗口缩字号、居中换行且不溢出 | mock resize/min math passed; CSS wrap source only; real render UNVERIFIED |

`<768px` 的 More 与 `height < 600px` 的低窗口高度规则存在，当前仅做源码检查；它们不是自动化视口或窄宽度渲染结论。真实浏览器渲染、三种分辨率的无滚动确认、真实 IME、音频、全屏和 Chrome/Edge 100% 均没有新证据。

浏览器能力恢复后，可按以下五步作未来物理核验（这些步骤尚未执行）：

1. 输入完整正确目标词/句，预期进度推进；分别在 auto-off 与 auto-on 下完成，预期前者停留、后者按既有自动前进设置推进。
2. 输入错误字符，预期显示红色错误且不推进；按 Backspace 删除当前词的字母，当前词为空时再按一次，预期回到前一个词的可编辑状态。
3. 提交后检查上一答案，预期保留在词行下方；在临时练习时，预期该保留行隐藏。
4. 切换普通/简单/困难模式并打开 List 最近手动作答，预期不破坏当前练习；关闭 Drawer 后，预期焦点回到操作区。
5. 在三种目标分辨率及低高度/小宽窗口重复上述流程，检查 footer、居中、换行、无溢出，并以真实 IME 与音频确认物理输入/播放。

## 源码复核与协作记录

只读 source review A–E 的修正均已关闭；该复核为源码级，不是全像素 UI 验收，也没有新捕获渲染。实际本轮角色为：`single_screen_layout_map`（explorer，选择器映射）、`single_screen_history_map`（explorer，历史/焦点映射）、`single_screen_layout_impl`（frontend，实现及修正）、`single_screen_acceptance`（tests）、`single_screen_finish_review`（只读源码闭环的 reviewer substitute），根线程负责架构、集成和最终验证；`single_screen_delivery_notes` 由 generic_worker 代替不可用的 `impeccable_documenter`，仅编写本交付文档。

风险仅是浏览器能力阻断导致的物理 QA 未完成，不需要新的代码授权或用户确认。
