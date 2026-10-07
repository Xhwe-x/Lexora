# Lexora V1 — Apple Glass 实施与验收

日期：2026-10-07（Asia/Shanghai）。本地分支：`codex/apple-liquid-glass`。公开基线：`c52144c`。最终代码检查点：`4815c70`。本轮未 push、未创建 PR。

## STATUS

**PARTIAL — 代码、现有验证与实际浏览器主流程通过；真机键盘、主观音色及四类系统偏好截图未全部验证。** 不以 build 或截图关闭状态代替展开菜单验收，不宣称完整 WCAG 认证。

## CONFIRMED FACTS

- React 19、TypeScript 5.7、Vite 6、Tailwind CSS 4；未启用 Preflight，沿用手写 CSS、Lucide 与现有 Button/Modal/GlassSelect/SegmentedControl。
- 打字前没有 Web Audio 键击音；原有发音来自浏览器 SpeechSynthesis。参考视频显示逐词输入、提交后的词级差异、句子结构与发音，但没有提供可验证的评分算法、SRS、产品品牌或口语评估引擎。
- Vocabulary/Reader 已有自定义 GlassSelect，本轮复用并硬化，最终展开 DOM 使用 listbox/option，未使用原生 select/option。
- 判分规范化、Session Queue、延迟重试、长期 SRS、同步 schema、筛选值和路由保持原实现。手动单词练习与 Daily/SRS 的行为区别仍有效。

合理推测：用户要的是键盘优先、专注的输入与学习反馈，而非复制参考产品所有按钮。未验证假设：录屏里的键击音来源和最终主观音色偏好。无法确认：参考产品隐藏算法、音标数据来源、麦克风评分与目标设备性能。

## IMPLEMENTATION

- 首页只有一个主要练习入口，配置、继续上次会话与附属学习入口保留；Home/My 标题离开视口后出现不重复语义 heading 的小玻璃标题。
- 单一蓝色控制系统，统一按钮、44px 控件、自定义下拉、键盘分段选择；去掉内容 blur、跨页样式覆盖、旧按钮调用及多层测评样式。
- 玻璃只用于导航、工具条、弹层、下拉与输入外壳。原生输入、题面、答案、词卡、文章实色；弹层出现时下层玻璃停止 blur。
- 输入可选择整句/逐词。逐词保持空槽、已有额外词与粘贴内容；空格/Tab 换词、空 Backspace 返回、Enter 有意提交。IME 确认不评分、不跳词。整句默认无单词数/字母数提示。
- Web Audio 只在用户键击/提交/点击后启动。音效可关闭、音量可调；静音取消异步待播与活动声音。没有外部音频资源或自动播音导航。
- 固定六句提供人工结构解释；不生成未知句子的假分析、音标或口语分。不同译法称“与参考表达不同”，不声称自由翻译判分。
- Reader 正文保留字号、行距、宽度、serif/sans 设置及原词焦点；桌面只有侧栏查词，窄屏使用单一 sheet。

## DESIGN TOKENS

| 角色 | 浅色 | 深色 |
| --- | --- | --- |
| 实心 CTA | `#0071E3` + 白字 | `#0071E3` + 白字 |
| 链接文字 | `#0066CC` | `#64B5FF` |
| 聚焦 | `#0071E3` | `#0A84FF` |
| 背景 | `#F5F5F7` | `#000000` |
| 内容 / 二级面 | `#FFFFFF` / `#F2F2F7` | `#1C1C1E` / `#2C2C2E` |
| 主 / 次文字 | `#1D1D1F` / `#6E6E73` | `#F5F5F7` / `#98989D` |

链接同属蓝色系，按 AA 调深/调亮；不是第二品牌色。暗色玻璃透明度提高为 `.74`，避免浅背景叠加后的低对比。字号阶梯 34/40、22/28、17/26、15/22、13/18；圆角 28/20/14/999；press 100ms、状态 200ms、面板 320ms、下拉 160ms。未提供 SF 字体文件。`DESIGN.md` 保留批准方案稿，本报告记录实际值与例外，未静默覆盖方案。

## VISUAL VERIFICATION

实际浏览器检查：五页浅色/深色桌面与移动布局，展开菜单四项、selected 与实际 pointer hover、键盘分段切换、打字与句子拆解。320/390/768/1024/1280/1440 宽度的主页面检查未发现整页横向溢出；Windows 滚动条占用的 15px 从 clientWidth 中扣除，不将它误报为溢出。

| 页面 | 桌面浅色 | 桌面深色 | 手机浅色 |
| --- | --- | --- | --- |
| 今日 | [截图](screenshots/apple-glass/home-desktop-light.jpg) | [截图](screenshots/apple-glass/home-desktop-dark.jpg) | [截图](screenshots/apple-glass/home-mobile-light.jpg) |
| 单词 | [截图](screenshots/apple-glass/words-desktop-light.jpg) | [截图](screenshots/apple-glass/words-desktop-dark.jpg) | [截图](screenshots/apple-glass/words-mobile-light.jpg) |
| 阅读 | [截图](screenshots/apple-glass/reader-desktop-light.jpg) | [截图](screenshots/apple-glass/reader-desktop-dark.jpg) | [截图](screenshots/apple-glass/reader-mobile-light.jpg) |
| 复习 | [截图](screenshots/apple-glass/review-desktop-light.jpg) | [截图](screenshots/apple-glass/review-desktop-dark.jpg) | [截图](screenshots/apple-glass/review-mobile-light.jpg) |
| 我的 | [截图](screenshots/apple-glass/my-desktop-light.jpg) | [截图](screenshots/apple-glass/my-desktop-dark.jpg) | [截图](screenshots/apple-glass/my-mobile-light.jpg) |

展开证据：[单词状态](screenshots/apple-glass/words-status-open-light.jpg)、[单词路径](screenshots/apple-glass/words-track-open-light.jpg)、[阅读类型](screenshots/apple-glass/reader-type-open-light.jpg)、[阅读难度](screenshots/apple-glass/reader-level-open-light.jpg)、[短视口阅读难度](screenshots/apple-glass/reader-level-short-viewport.jpg)、[pointer hover](screenshots/apple-glass/reader-level-pointer-hover.jpg)、[分段切换](screenshots/apple-glass/reader-segment-daily-light.jpg)。短视口证据为 1280×450：菜单底部 438px（不超过视口），内部最大高度 188px、四个选项、原生 select 为 0。未出现 Windows/Chrome 原生深蓝色选择条。

打字证据：[逐词输入](screenshots/apple-glass/sentence-guided-filled-light.jpg)、[桌面拆解](screenshots/apple-glass/sentence-analysis-desktop-light.jpg)、[手机拆解](screenshots/apple-glass/sentence-analysis-mobile-light.jpg)、[练习偏好弹窗](screenshots/apple-glass/practice-preferences-light.jpg)。练习偏好弹窗为普通状态截图（唯一 blur，辅助文字实测 `rgb(29, 29, 31)`），不是系统 reduced-transparency 偏好截图。截图采用独立本地 origin 的 QA 状态，不是伪造用户完成记录。

## ACCESSIBILITY

- 通过测试与浏览器键盘确认 Enter/Space/方向键、listbox、分段选择、Escape、焦点返回、Modal 焦点边界；补齐 Cloze/Placement/Reader Review/逐词输入的组合输入提交保护。
- 普通控件、关闭按钮与日期目标至少 44px；Reader 行内单词保持正文行距和 roving keyboard。行内命中区不逐个扩为 44px，以免拆散正文；这是用户 44px 要求的明确例外，符合 [WCAG 行内目标例外](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)，不据此宣称全站所有目标都为 44px。
- 基于实际读取的颜色值与 sRGB 公式的抽样低值：句子拆解灰字/绿色反馈面 **4.53:1**，灰字/浅色二级面 **4.54:1**，灰字/页面背景 **4.66:1**，CTA 白字/蓝底 **4.70:1**；暗色灰字/二级面 **4.85:1**。玻璃弹窗辅助字使用主墨色；主玻璃文字黑/白极端底层理论值 **5.91 / 6.62:1**。这些是抽样与材料边界计算，不是遍历所有组合的 WCAG 认证。
- 减少动态、减少透明度、高对比、强制系统色与不支持 blur 的 CSS 分支已实现。没有将普通尺寸截图标为这些系统偏好的真实截图。

## TESTS

实际执行 `npm run verify`：lint、145/145 domain、9/9 server、12/12 modules、113/113 Vitest（28 files）、`tsc -b` 与 Vite build 通过。项目没有独立 typecheck/UI-test 脚本；UI 测试是 Vitest 的组件/页面测试。GlassSelect/Modal/ReaderLibrary 连续三轮 11/11 的时序回归通过，随后整套验证通过。

发现过的真实失败均保留为回归：长按后键盘点击被吞、逐词空槽移位/粘贴丢词/IME 提交、单词按键音漏接、异步静音资源、ArticleReview 点击绕过 IME、Tab 先于 rAF 的关闭焦点竞态。未使用删断言或重复复跑掩盖失败。

Impeccable detector 仅运行一次，初次返回 4 warning（3 个 side-tab、1 个 width transition）。宽度动画与旧测评样式已清理；侧边提示按实际语义检查，而非以营销模板规则覆盖 Apple 工具型规范。独立审查的输入与触控问题已修复，最终窄审查未发现新增 P0–P2 阻断。

## PERFORMANCE

实测主页面闭合状态通常 1 个可见 blur；打字输入 + 工具条 2 个；打开 Modal/Dropdown 时底层关闭 blur，通常仅 1 个。Reader token、文章、词卡与长列表没有重复 backdrop-filter；动画只用短 transform/opacity，不引入新 UI、音频或动画库。未进行低端 GPU、FPS、CPU 或长时滚动专项基准。

## CHANGED FILES

- 设计与文档：`PRODUCT.md`、`DESIGN.md`（批准方案稿）、README、MANIFEST、本报告与实际截图。
- Shared：`styles/tokens/base/tailwind/glass/glass-select/shell/index.css`；`Sidebar`、`ui/Button`、`common/Modal/GlassSelect/SegmentedControl/CountStepper/CollapsedPageTitle/glassOverlay`。
- 主流程：`Home/LearnSession/TypingSentences`；`components/typing/*`；`TypingExercise/Cloze/Choice/ContextChoice/Intro/ExerciseShell`、`feedback/ExerciseFeedback`；`styles/home/typing/session.css`。
- 附属页面：`My/Vocabulary`、`Settings/WordCard/Review/PlacementOnboarding/Sentences/Reader` 与 reader 组件；`styles/my/vocabulary/review/placement/reader.css`；`App` 只涉及重置确认 UI 边界。
- 对应组件、页面、IME、音效、偏好、差异和视口测试。未修改 `src/learning/`、`src/features/`、server、路由类型、package 或 lockfile。

## BEFORE / AFTER

旧实现存在两套按钮/强调色、Reader 私有材质与跨页 CSS 覆盖，没有键击音效或句子结构解释。现在焦点集中在输入与答后反馈，辅助入口降权，内容实色；已知状态标签不被旧绿色 `!important` 强制覆盖。原有 GlassSelect 不是推倒重做，而是统一材质与稳定焦点、定位。

## UNVERIFIED

1. 视频录音中键击声的实际来源、与参考的主观音色一致性；Web Audio 在具体扬声器/系统静音条件下的试听。
2. 真机 iOS/Android 软键盘与真实 IME；组合事件测试和视口缩小模拟不等同真机。
3. 不支持 blur、reduced-transparency、prefers-contrast、forced-colors 的真实浏览器偏好截图；当前自动化未暴露媒体偏好仿真。
4. 完整 NVDA/VoiceOver、200% 用户字体放大、跨浏览器与低端设备性能认证。
5. 不实现参考里缺乏数据基础的音标/NLP/口语评分；句子课程仍为固定六条。

## AGENTS / REVERSIBILITY

主线程负责范围、整合与真实浏览器验收；`typing_reference_scope` 核查学习/音频边界，`typing_control_fix` 实现感官与 UI，`apple_css_ownership_finish` 整理样式归属，`apple_controls_verify_final` 固化并运行测试，`apple_final_review` 独立审查，`apple_design_scan` 运行一次 detector，`apple_handoff_docs` 负责文档与 26 张截图归档。早期 Home/My/Reader/基础代理结果按已验证部分复用，未伪造中断期间完成。

本地检查点：`15ee298` 基础、`4676277` 首页、`86316a0` 打字、`0c5a4d6` 设置、`15e35c1` Reader、`eeea3e3` Words/共享控件、`b30490a` 音效与逐词、`838e45e` 全站 UI 与输入硬化、`158b9e3` 下拉定位与玻璃文字对比、`4815c70` 自定义下拉约束在可用视口。回退由用户选择目标阶段再执行；未运行 reset/clean 或覆盖用户成果。

研究参考：[Qwerty Learner](https://github.com/RealKai42/qwerty-learner) 的键盘优先思路、[Web Audio 手势与用户控制](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices)。独立实现，不复制上游代码、品牌、题库或音频。
