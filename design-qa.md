# Design QA

## 2026-12-13 第三批终审与基线

[第三批终审](docs/LEXORA_BATCH3_FINAL_REVIEW_2026-12-13.md)通过 1,042/1,042 项自动化。另有 Chrome 浅、深色定向复测 12/12：沉浸式菜单当前项边框可见，390×480 下 Choice/Cloze 菜单与退出键净距 12 px，Reader 音频条上下内边距为桌面 6 px、窄屏 8 px。仅复测上述场景，未重跑完整四视口矩阵。超矮屏 Cloze 聚焦后例句仍可能被吸顶标题部分遮挡；Firefox 得分条仅核对了 CSS。

[第三批改前基线](docs/LEXORA_BATCH3_ACCEPTANCE_2026-12-13.md)：自动化 1,032/1,032，主入口 265.26 kB。对照[第二批](docs/LEXORA_BATCH2_ACCEPTANCE_2026-12-13.md)的 212 张基线截图，在 1440×900、1100×760、900×600、390×844 浅、深色下通过 154/154 个矩阵场景和 260 次宽度观察。非全屏浮层顺序、Choice/Cloze/Summary 针对性复验及减弱动效事件通过，暗色 471 帧未见闪白。

无头环境未使原页进入 hidden 状态。[人工签收 11 项](docs/LEXORA_BATCH2_WINDOWS_MANUAL_2026-12-13.md)均待实测：真实切后台 1 项、微软拼音 5 项、重打包后的 Windows Tauri 5 项，不计入自动化或浏览器通过数。

## 2026-12-13 双草稿与交互回归（第二批之前）

[2026-12-13 交互验收](docs/LEXORA_UI_ACCEPTANCE_2026-12-13.md)：Web 自动化 824/824（领域 164、服务端 10、模块 12、Vitest 638，95 个前端测试文件），ESLint、TypeScript、Vite 生产构建通过。真实视口和 Tauri 待验收。设置页和同步客户端的 24 项测试已计入，不重复相加。

本轮仅有自动化证据；下方截图和视觉评价属于此前版本。仍需在 1440×900、1100×760、900×600、390×844 下核对深浅主题、底栏、全屏弹层和焦点，并用真实输入法、朗读与存储配额复测。

## 2026-10-12 typing UI refinement

主对比图：[docs/screenshots/typing-ui-refinement/comparison-reference-current.png](docs/screenshots/typing-ui-refinement/comparison-reference-current.png)。它使用用户参考 PNG 与当前真实浏览器截图，分别覆盖字母格、课堂、答案和首页，并同时展示全幅和重点局部。

**Verdict: BLOCKED for complete reference and device acceptance.** Local UI tested scope passed: layout, typography hierarchy, spacing, controls and icons passed visual review; fixed letter-cell overflow is intentional, home alignment/button proportion are corrected, and mobile sentence cards/context are visible. The recorded automated result is 451 tests passed, with independent review ACCEPT.

The passed local visual scope covers five areas: fixed-cell input including 8-letter and 33-character evidence; correct/wrong sentence-answer states and focus progression; 390-wide responsive cards and no horizontal page overflow; the 1120 px home axis with its 136 px primary button; and controls, focus return, input focus framing, spacing, hierarchy and icons. P2 corrected the header/main axis, full-width home button, clipped scrolled-input focus outline, reading padding/repeated components, and focus loss after closing preferences.

The blocked scope is specific: the reference grammar-role cards and phonetics are not displayable production content because genuine reviewed analysis data and phonetics are absent; real Chrome/Edge refresh acceptance and device input/audio checks also remain open. This is not a full-product pass. Sentence screenshots are all actually 390 × 844, even when an original source filename contains `1280` or `desktop`. Details, dimensions and evidence limits are in [docs/TYPING_UI_REFINEMENT_2026-10-12.md](docs/TYPING_UI_REFINEMENT_2026-10-12.md).

## 2026-10-15 single-screen correction

**final result: blocked**

本节只记录用户选定 image3 的单屏、纯白、无卡片、居中练习修正。源码和自动化已覆盖四行 `100dvh` 网格、词行缩放、最近手动作答抽屉、上一答案保留行和既有键盘/IME 防护；这不等同于当前渲染的图像相似度验收。

用户提供的参考图像可用：先前问题截图 1/2 及选定 target image3 均在本轮开始前已知。阻断原因是浏览器预览先前被策略阻止，且不得重试或绕过浏览器、origin、CDP、Playwright 或 shell 截图。因此缺少的是本次变更后的新 prototype capture，以及与参考图同视口的视觉比较；没有新 Chrome/Edge、1920×1080、1440×900、1366×768、窄屏、真实 IME/音频/全屏证据。依据 Product Design image-to-code SKILL.md（本机文件：`%USERPROFILE%/.codex/plugins/cache/openai-curated-remote/product-design/0.1.56/skills/image-to-code/SKILL.md`） 的原文："If source capture, prototype capture, or visual comparison is blocked, stop. `design-qa.md` must say `final result: blocked`."

最终自动化和源码证据、限制及日志索引见 [SINGLE_SCREEN_LAYOUT_ACCEPTANCE_2026-10-15.md](docs/SINGLE_SCREEN_LAYOUT_ACCEPTANCE_2026-10-15.md)。

## 2026-10-19 word slots and completion cards

**final result: blocked**

本节记录词槽、完成复习行和嵌套 follow-up 的当前源码及自动化结果；它不是当前渲染的视觉验收。最终 `npm.cmd run verify` 于 2026-10-19T15:08:50+08:00 退出码 0：领域 159、服务 9、模块 12、前端 67 文件/416 项，合计 596 项；TypeScript/Vite 构建成功（1702 modules，只有既有 >500KB chunk 警告）。独立源码审查关闭了活动 follow-up 错用正式词中文/音频的问题；详细证据见 `docs/SLOT_REVIEW_ACCEPTANCE_2026-10-19.md`。

当前浏览器捕获此前被策略拒绝，未重试或绕过 CUA、Playwright、CDP、origin 或 shell capture。依据 Product Design image-to-code SKILL.md（本机文件：`%USERPROFILE%/.codex/plugins/cache/openai-curated-remote/product-design/0.1.56/skills/image-to-code/SKILL.md`） 的原文："If source capture, prototype capture, or visual comparison is blocked, stop. `design-qa.md` must say `final result: blocked`." 因此没有 Chrome/Edge 100%、1920×1080/1440×900/1366×768 三个物理视口、真实 IME、可听 TTS、全屏或实际 DevTools Profiler 验收。既有参考视频帧只是参考材料，并非当前应用捕获；自动化和 jsdom 渲染计数不替代上述视觉/设备证据。
