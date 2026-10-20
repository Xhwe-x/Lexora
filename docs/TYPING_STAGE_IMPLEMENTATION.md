# 打字阶段实施记录（2026-10-10）

## 状态与范围

状态：**当前打字阶段通过；整体交接仍为部分完成**。当前实现已通过自动化验证和独立视觉审阅；本记录不表示物理设备检查、后续练习包、AI 功能或全部七个未来阶段已经完成。

当前阶段覆盖单词与六条固定目标句的输入、反馈、辅助与本地界面偏好。句子拆解是固定的格式示例，六条内容均**尚未人工校对**；应用不会对其他表达进行 AI 语法猜测或诊断。

## 已实现的交互边界

- 输入使用可见、不透明的原生 input；辅助下划线与输入在同一平面，没有透明文字镜像。原生光标、选择与 IME 回退保持可用。
- 反馈区分正确、获得辅助后的正确、与参考不同及揭示答案；辅助一旦使用，即使随后关闭，结果仍保留该事实。
- 实时与字符差异提示均有长度边界。空的手动提交不产生事件；`Ctrl+;`、大小写和标点的规范化评分与展示差异分开处理。
- 单词和句子均支持显式发音；正确或揭示后才触发自动朗读。显式发音会取消等待中的自动朗读并以令牌丢弃过期朗读，不会朗读旧题。
- 本地 Web Audio 按键音、音量及合成键盘声音用于练习反馈；它们不下载外部音频。
- 练习偏好跨“下一题”保留，但不是全局学习记录；已使用辅助的元数据可以选择性持久化，并由严格校验、备份和同步的旧版本兼容路径处理。旧数据无法提供细节时保留通用反馈，不把缺失的旧元数据解释为新的练习结论。
- 手动练习的正确、错误与会话内重试都不写入 `WordProgress` 或 SRS；错题仍会在当前队列中重试。Daily、Review、Reader 等既有路径仍使用其原有行为。

## 视觉与可访问性证据

已在 1280×800、390×844、320×844、768×1024 的真实视口检查，无水平溢出。原生输入**字号**为桌面 40 px、移动端 36 px（本次实测的输入高度为桌面 86 px、移动端 81 px）；辅助标签、扬声器和 disclosure 的触控目标为 44 px，角色标签为 55.8 px。桌面练习在 640 px 轴线上布局；1120 px 的首页内容居中。

抽样静态对比度结果（不是整个应用的 AA 认证）：

- `#6E6E73` / 浅色成功底：4.53:1；`#6E6E73` / 浅色橙色底：4.53:1。
- `#98989D` / 深色成功底：4.57:1。
- 白色 / `#0071E3` 按钮：4.70:1。
- 角色标签主文字：浅色 Subject 13.59:1、Predicate 13.92:1；深色 Subject 12.01:1、Predicate 10.41:1。

检查到 1280 宽度下两个原生 backdrop filter（工具条和输入面板外壳）；反馈区是不透明且不使用 blur。弹层由既有协调器在打开时禁用底层 blur；该状态测得为 0。代码包含无 blur、减少透明度、高对比、强制系统色和减少动态效果五类回退。

## 截图

以下均为本地已探测的实际 JPG 捕获；未使用宽屏裁切失败图、旧补丁前截图或重复扩展名文件。

| 场景 | 证据 |
| --- | --- |
| 首页浅色 / 深色桌面 | [浅色 1280×800](screenshots/typing-stage/home-light-desktop.jpg) · [深色 1280×800](screenshots/typing-stage/home-dark-desktop.jpg) |
| 手动单词题面与已输入 | [题面 1280×800](screenshots/typing-stage/manual-question-desktop.jpg) · [已输入 1280×800](screenshots/typing-stage/manual-typed-desktop.jpg) |
| 小屏已输入 | [390×844](screenshots/typing-stage/manual-typed-mobile-390.jpg) · [320×844](screenshots/typing-stage/manual-typed-mobile-320.jpg) |
| 独立反馈与差异 | [反馈 1280×800](screenshots/typing-stage/independent-feedback-desktop.jpg) · [桌面差异 1265×791](screenshots/typing-stage/difference-desktop.jpg) · [移动差异 375×812](screenshots/typing-stage/difference-mobile-390.jpg) |
| 固定句子拆解与揭示 | [拆解 1280×800](screenshots/typing-stage/analysis-desktop.jpg) · [平板揭示 768×1024](screenshots/typing-stage/revealed-tablet-768.jpg) · [深色移动拆解 390×844](screenshots/typing-stage/analysis-dark-mobile-390.jpg) |

2560×1440 只进行了 DOM 测量：主内容 `x=272`、宽 `2274`；首页 `x=849`、宽 `1120` 并居中，无 2560 宽度溢出。浏览器截图被裁为 2246 宽，因而不把它作为 2560 视觉截图证据。

## 自动化验证

本阶段最后一次验证均通过：

```text
npm run lint
npm run test:domain   # 154
npm run test:server   # 9
npm run test:modules  # 12
npm test              # 196 tests / 38 files
npm run build         # tsc -b + Vite
npx tsc -b --pretty false
```

`npm run verify` 已通过，合计 371 项测试（154 + 9 + 12 + 196）；`npx tsc -b --pretty false` 也单独通过（`build` 本身同样包含 `tsc -b`）。测试期间既有的 jsdom 导航 stderr 是非致命输出。Git diff 检查通过，但工作树在 CRLF 转换提示下检查；该提示不等于验证失败。

练习队列回归检查了手动路径与选择题的第二次重试/错误轮次：字节级进度保持不变。因此文档只陈述“手动练习不写入进度/SRS”，不宣称改写了 SRS 算法。

## 尚未验证 / 不作声明

- 未在物理 iOS 键盘、中文 IME、屏幕阅读器或真实听音中验证；浏览器中的单词与句子朗读已观察到“正在播放”按钮状态和开始回调，但没有以听音作为通过证据。
- 未取得真实操作系统的减少透明度、强制色或高对比截图；回退为代码级检查。
- 2560×1440 没有可接受的浏览器截图证据。
- 上述对比度仅为抽样静态组合，不是全站 AA 认证；没有 FPS 或性能声明。
- 没有新增依赖、框架切换、数据迁移、词典服务或 API key。

## 变更归属与审阅状态

本记录及 `docs/screenshots/typing-stage/` 是本阶段新增的文档证据；`README.md` 和 `MANIFEST.md` 仅增加本记录的入口与范围说明。工作树中同时存在实现、测试及历史文档的未提交变更，它们不能全部归因于本次文档交接。

当前工作树可见的打字阶段相关变更按职责可归组为：

- **应用与组件**：`src/App.tsx`、`src/pages/LearnSession.tsx`、`src/pages/TypingSentences.tsx`、`src/components/exercise/TypingExercise.tsx`、`src/components/feedback/ExerciseFeedback.tsx`、`src/components/typing/`、`src/components/audio/SpeechButton.tsx`、`src/lib/speech.ts` 与相关样式。
- **领域与兼容性**：`src/features/typing/`、`src/features/sentences/`、`src/learning/practiceEvidence.ts`、活动会话/复习历史/学习洞察类型与 `src/features/sync/schema.ts`。
- **回归测试**：相应的 `src/**/*.test.ts?(x)`、`tests/learning/*.node.ts`、`tests/server/sync.node.mjs` 与语音/输入/反馈测试。

这是基于当前 `git status` 的职责分组，不是对工作树所有脏文件的作者归因，也不表示这些路径均由本次文档交接修改。独立审阅已批准当前阶段：此前手动选择题第二次重试的 SRS gate 已修复，并有两条真实队列通过/失败回归覆盖；审阅者直接检查了最终原生输入、拆解、浅/深移动端、320/390 宽度和差异截图，未发现剩余实质问题。审阅者没有重跑测试，自动化结果以上述测试工作流为准。

现有 `DESIGN.md` 的较早紧凑首页/手动辅助提示没有在本轮重写；当前用户原型要求覆盖这些较早的记录，本报告也不声称刷新了设计文档。界面细节曾受 Impeccable 审核与打磨影响（触控目标、角色文字对比度与控制样式）；没有在本阶段执行或声明其他技能。协作分工为：`typing_resume_baseline` 提供测试基线，`typing_ui_finish` 完成界面，`typing_stage_tests` 完成测试，`typing_resume_review` 与 `typing_stage_final_review` 完成审阅，`typing_handoff_outline` 提供只读文档提纲；本文件负责最终文档与截图交接。

已完成的证据来自自动化验证、已接受的视觉捕获和独立视觉审阅。它们使当前打字阶段可以交付，但不会消除本记录列出的物理设备检查和后续路线图限制。文档写入所有权在此交接后释放。
