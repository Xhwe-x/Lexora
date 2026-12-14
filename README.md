<p align="center">
  <img src="public/favicon.svg" alt="" width="64" height="64">
</p>

<h1 align="center">Lexora</h1>

<p align="center">项目维护：<a href="https://github.com/Xhwe-x">Xhwe-x</a></p>

<p align="center"><strong>从中文提示出发，把想得起来的英文亲手打出来。</strong></p>

<p align="center">
  <a href="#开始使用">启动 Web 版</a> ·
  <a href="#功能">了解功能</a> ·
  <a href="docs/LEXORA_BATCH3_FINAL_REVIEW_2026-12-13.md">查看验收</a> ·
  <a href="LICENSE">开源许可</a>
</p>

Lexora 是一个本地优先的英语学习 Web 应用。用中文线索练习单词和句子，在阅读中查词收藏，再回到每日学习和间隔复习。开箱不需要注册账号或配置 AI 密钥，学习记录默认保存在当前浏览器。

<p align="center">
  <img src="docs/screenshots/batch3/freeze-c08eb72d/900x600-light-routes-home-screen.png" alt="Lexora 首页的沉浸式单词跟打界面" width="760">
</p>

| 想做什么 | 用 Lexora 怎么做 |
| --- | --- |
| 练习把英文想起来 | 看中文提示，选择跟打或自由输入。手动练习与间隔复习进度独立。 |
| 把阅读变成复习材料 | 导入文章、查词收藏，按需要生成文章复习包。 |
| 留住自己的学习数据 | 导出或导入本地备份；跨设备同步需自行配置，默认不开启。 |

> **当前状态**：Web 快照离线复核通过 1,042 项自动化测试；Chrome 第三批四视口 154/154，终审定向 12/12。真实切后台、微软拼音和 Tauri 安装包等 [11 项人工签收](docs/LEXORA_BATCH2_WINDOWS_MANUAL_2026-12-13.md)仍待完成。

## 目录

- [功能](#功能)
- [界面预览](#界面预览)
- [开始使用](#开始使用)
- [数据与学习行为](#数据与学习行为)
- [可选同步与安全边界](#可选同步与安全边界)
- [技术栈](#技术栈)
- [验证](#验证)
- [许可](#许可)

## 功能

### 打字优先的首页

首页手动练习和每日学习／SRS 复习分别保存草稿，互不占用进度。手动练习只记录作答历史和会话内错题，不改写 SRS。外观默认跟随系统，也可显式切换，重开后保留选择。

- 选择单词或句子练习；输入前英文答案保持隐藏，提交后获得即时反馈。
- 单词练习可按 All / A1 / A2 / B1 筛选，并以 5、10 或 20 个为一组浏览完整的 76 词目录。
- 首页只恢复手动草稿。未作答、未用辅助且未主动选组时，不创建默认草稿。每日学习或复习中的任务可从相应入口继续；切换不同的 SRS 任务前会要求确认。
- 句子练习使用 6 条固定目标句，以规范化匹配判定是否与目标一致。其他自然表达会作为与参考表达不同来呈现，而不会被诊断为“错误英语”。
- 打字支持可关闭的轻按键音效与音量调整；声音由 Web Audio 本地合成，不下载参考视频或第三方声音资源。
- 侧边栏和沉浸式菜单可直达句子打字（`#/sentences`），课程配置可直接打开 2／4／6 句分组。内置句子拆解标注是否经过人工审核，未审核示例不作为语法结论。
- 单词练习可切换跟打或自由输入。自由输入默认关闭长度提示，符合条件的独立拼写样本同时计入拼写和主动回忆。统计条显示可观察样本数（最近最多 5 次），不是正确率。自动跳题可选极速 300 ms、标准 1800 ms 或手动。

### 学习闭环

- Daily 与 Review 使用短会话；新词按“理解 → 识别 → 主动回忆”推进。
- Reader 支持本地内容、阅读偏好、查词保存、文章进度、可选音频和文章复习包。
- 单词库、复习中心、学习统计和设置保留为独立入口。
- 起点测评给出内容安排建议，不是 CEFR 认证或成绩预测。

## 界面预览

| 首页 | 深色单词库 | 移动端句子拆解 |
| --- | --- | --- |
| [![首页桌面浅色](docs/screenshots/apple-glass/home-desktop-light.jpg)](docs/screenshots/apple-glass/home-desktop-light.jpg) | [![深色单词库](docs/screenshots/apple-glass/words-desktop-dark.jpg)](docs/screenshots/apple-glass/words-desktop-dark.jpg) | [![移动端句子拆解](docs/screenshots/apple-glass/sentence-analysis-mobile-light.jpg)](docs/screenshots/apple-glass/sentence-analysis-mobile-light.jpg) |

上表是此前 Apple Glass 阶段的实际截图，非本轮新渲染。历史公开基线截图见[打字优先实施记录](docs/TYPING_PRIMARY_IMPLEMENTATION.md)；本轮五页、菜单展开与打字状态的完整证据及验收边界见[本轮实施与验收报告](docs/APPLE_LIQUID_GLASS_IMPLEMENTATION.md)。2026-10-10 的打字阶段当前实现、实际截图、自动化验证与尚未验证的设备行为见[打字阶段实施记录](docs/TYPING_STAGE_IMPLEMENTATION.md)。当前 Phase 1 的已确认边界、接受截图与设备未验证项见[Phase 1 验收记录](docs/TYPING_PHASE1_ACCEPTANCE.md)。Phase 2 的提示门禁、审核内容边界、首页证据和自动化验证见[Phase 2 实施记录](docs/TYPING_PHASE2_IMPLEMENTATION.md)。

## 开始使用

此前已验证的稳定环境为 Node.js 24.14.0 与 npm 11.9.0。其他 Node 版本必须满足依赖的 engines 要求，并支持完整验证所需的 `--experimental-strip-types`。

```bash
npm ci
npm run dev
```

开发服务器默认在 `http://localhost:5173`。构建后预览：

```bash
npm run build
npm run preview
```

预览服务器默认在 `http://localhost:4173`。

## 数据与学习行为

Lexora 将学习记录保存在当前浏览器 origin 的 `localStorage` 中；不同浏览器、浏览器配置文件或 origin 之间不会共享本地数据。本地存储不是加密存储，共享设备请自行保护浏览器配置文件。

- 手动单词练习（包括手动会话中的重试）答对或答错都不会修改 `WordProgress`、计数、状态、连续正确数或 SRS 到期时间；它仍会记录尝试历史并在当前会话中保留错题重试。Daily、定时 Review、Reader 复习及其他非手动路径的既有 SRS 行为不变。
- 句子练习不标记 Daily 完成，也不写入单词 SRS 事件；它仅在内存中保存，刷新页面会重新开始。
- 单词练习按题保存，可选保留进度退出或放弃。手动草稿使用 `lexora:manual-practice-session`，每日学习／复习使用 `lexora:active-session`。未提交的输入不会随会话恢复。
- 首访跟随系统；设置可切换自动、浅色、深色。显式选择保存在 `lexora:theme`，刷新或重置学习记录后仍保留。
- 音效、音量、朗读和辅助选项保存在 `lexora.practice.ui.v1`。沉浸式模式和跳题设置保存在 `lexora.practice.immersive.v1`。重置学习记录会一并清除自定义学习库、句子品读、沉浸式设置和练习标记；重置前请先保存本地备份。
- 在设置中下载或导入本地 JSON 全量备份。v2 除学习状态，也可包含自定义学习库、句子品读、沉浸式偏好及首页手动练习草稿；仍支持 v1 备份和恢复点。词单分享在学习库单独操作。
- 备份文件是明文，可能包含你粘贴的阅读内容，请妥善保存，不要公开上传。新设备恢复完整配置时可选择“覆盖”；“合并”会保留本地冲突记录与设置。过期活动会话和跨日日计划仍按原有规则处理。
- 本地备份与远端同步是两件事。远端只传既有的轻量学习状态，不上传自定义学习库、句子品读、沉浸式偏好或首页手动草稿。请勿把本地明文备份公开上传。

## 可选同步与安全边界

核心学习流程在应用加载后不依赖可选服务、账号或 AI API，也不会自动上传学习数据。可选 Node 服务仅在你显式启动并配置 token 后提供受限文本/字幕导入和手动跨设备同步；完整说明见 [server/README.md](server/README.md)。

- 仅 Web 端提供手动同步。测试连接只检查 `GET /health`，不发送 Token 或学习记录。下载前保存本地恢复点；清除云端状态需要 Token 和二次确认，只在收到 `204` 后提示清除成功。此操作不清除本地学习记录。不要把 Token 写入代码、扩展或日志。
- 第三批手动同步使用版本标记 `ETag`。首次上传使用创建前置条件；已知版本时，更新和删除使用 `If-Match`。旧版本发生冲突时，不会自动覆盖；确认覆盖也只对界面收到的那个冲突版本生效。请先保留本地备份，再决定下载或覆盖。版本标记不随本地备份导出，也不替代 Token；服务器同一进程内按用户串行处理，不用于多进程共享存储。
- URL 导入只接受受限的文本类响应，并拒绝 localhost、回环、私网、链路本地和 metadata 地址；服务不下载、代理或保存视频、音频等二进制内容。
- 若自行部署服务，请负责 HTTPS、强 token 保管、网络暴露范围、出站网络控制与备份。

## 技术栈

- React 19、TypeScript 5.7、Vite 6
- Tailwind CSS 4（未启用 Preflight，以兼容既有 CSS）
- 本地维护的 shadcn 风格 Button（Radix Slot、CVA、`clsx`、`tailwind-merge`）
- Vitest、Node test runner、ESLint

界面以 Apple-like Liquid Glass 为控制层材质：导航、工具条、弹窗、下拉面板与打字输入面板外壳使用玻璃；题面、原生输入主体、反馈、单词卡和阅读正文保持实色。未启用 Tailwind Preflight，也未增加 UI 或动画依赖。代码包含无 blur、减少透明度、高对比、强制系统色和减少动态效果的回退；真实设备与偏好模式的未验证项见验收报告。

## 验证

[第三批终审](docs/LEXORA_BATCH3_FINAL_REVIEW_2026-12-13.md)：自动化 **1,042/1,042** 通过，ESLint 0 错误、0 警告，TypeScript 与 Vite 构建通过。主入口 JS 265.26 kB（gzip 87.40 kB），主 CSS 186.14 kB，默认 500 kB 阈值下无分块体积告警。终审改动另经 Chrome 浅、深色定向复测，**12/12** 通过。

[第三批改前基线](docs/LEXORA_BATCH3_ACCEPTANCE_2026-12-13.md)为 1,032 项自动化、四视口 Chrome 154/154；[第二批验收](docs/LEXORA_BATCH2_ACCEPTANCE_2026-12-13.md)记录了 968 项自动化、122 个 Chrome 场景和 212 张基线截图。各批次不累加。**[人工签收 11 项](docs/LEXORA_BATCH2_WINDOWS_MANUAL_2026-12-13.md)均待实测**，不计入自动化，不阻断 Web 提交，Desktop 发布前须完成。

历史记录：[2026-12-13 交互验收](docs/LEXORA_UI_ACCEPTANCE_2026-12-13.md)：Web 自动化 824/824（领域 164、服务端 10、模块 12、Vitest 638，95 个前端测试文件），ESLint、TypeScript、Vite 生产构建通过。真实视口和 Tauri 待验收。设置页和同步客户端的 24 项测试已计入，不重复相加。

项目现有完整验证命令：

```bash
npm run lint
npm run test:domain
npm run test:server
npm run test:modules
npm test
npm run build
```

也可以用 `npm run verify` 顺序执行以上检查。历史 311 项基线为：ESLint、领域测试 145/145、服务端测试 9/9、模块测试 12/12，以及 30 个文件中的 145/145 Vitest 测试和 `tsc -b`/Vite 生产构建。2026-10-10 的打字阶段验证通过 ESLint、领域测试 154/154、服务端测试 9/9、模块测试 12/12、38 个文件中的 196/196 Vitest 测试，以及 `tsc -b`/Vite 生产构建；测试合计 371 项。这两项均为历史计数，不是当前计数。Phase 1 的最终已运行验证为 `npm run verify`（lint、领域 154、服务端 9、模块 12、40 个文件中的 248 个 Vitest 测试及生产构建，共 423 项测试）、`npx tsc -b --pretty false` 和 `git diff --check`；设备与截图未验证边界见 [Phase 1 验收记录](docs/TYPING_PHASE1_ACCEPTANCE.md)。Phase 2 的最终已运行验证为 `npm.cmd test -- src/pages/LearnSession.test.tsx`（14/14）、`npm.cmd run verify`（lint、领域 157、服务端 9、模块 12、44 个文件中的 266 个 Vitest 测试，以及 TypeScript/Vite 生产构建；共 444 项测试）和 `git diff --check`；其内容和设备边界见 [Phase 2 实施记录](docs/TYPING_PHASE2_IMPLEMENTATION.md)。这些是历史阶段的自动化证据，不代表本轮测试计数、人工语法审核或真实设备验收。没有单独的 `typecheck` 脚本，类型检查由 `build` 中的 `tsc -b` 执行。历史公开基线说明保留在 [打字优先实施记录](docs/TYPING_PRIMARY_IMPLEMENTATION.md)，本轮手动练习策略的范围、界面证据与限制见 [手动练习策略验收记录](docs/handoff/2026-10-08/MANUAL_PRACTICE_POLICY.md)，本轮界面证据与未验证边界在 [Apple Glass 验收报告](docs/APPLE_LIQUID_GLASS_IMPLEMENTATION.md)，本地备份的范围、截图与限制在 [Stage 0 本地备份实施记录](docs/STAGE0_BACKUP_IMPLEMENTATION.md)，当前打字阶段的完整边界见 [打字阶段实施记录](docs/TYPING_STAGE_IMPLEMENTATION.md)。

## 桌面端（Tauri 2，验收中）

已生成 Windows NSIS `embedBootstrapper` 安装器，并完成锁定构建；旧 offline 包已有有限原生运行、安装/卸载和业务会话重启持久化实证，新小包已验证既有 WebView2 环境的安装/卸载但未启动应用。窗口/全屏、TTS、原生视觉及干净 Windows 验收尚未完成，不能视为发布就绪。用户已确认名称 `Lexora` 和标识 `com.xhwe.lexora`；发布后不得随意改变该标识或 `http://tauri.localhost` origin。桌面端不启用 fs、shell、http 插件。开发与构建命令、产物哈希、当前工具链和验收清单见[桌面使用说明](docs/DESKTOP.md)。

桌面 Phase 2 的历史验证计数为 705 项，不能替代本轮 Web 验证或桌面实机验收。历史构建与安装证据见 [Phase 2 状态报告](docs/DESKTOP_PHASE2_STATUS.md)。

## 许可

本项目代码采用 [MIT License](LICENSE)。第三方来源与许可边界见 [SOURCES.md](SOURCES.md)、[LICENSES/UPSTREAM-NOTICE.md](LICENSES/UPSTREAM-NOTICE.md) 和 [docs/LICENSE-NOTES.md](docs/LICENSE-NOTES.md)。
