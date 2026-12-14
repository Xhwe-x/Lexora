# Lexora 第三批终审微修｜2026-12-13

[第三批原始验收](LEXORA_BATCH3_ACCEPTANCE_2026-12-13.md) 的 1,032 项自动化、265.26 kB 主入口和 154 个 Chrome 场景是**改前基线**，不是本次复测结果。以下仅记录 OPT-1 至 OPT-5。使用模拟数据，不接真实云端；不新增依赖，不改变手动练习与 SRS 的隔离、网页 Alt+N / 桌面 Ctrl+N 或 `animationend` 自动跳题约定。

## 本次验证

- 全量 `npm.cmd run verify` 退出码 0，**1,042/1,042** 通过，较基线增加 10 项。领域 173、服务端 34、模块 12、Vitest 823（99/99 个文件）。ESLint 0 错误、0 警告；`tsc -b` 通过。定向用例不重复计入总数，浏览器与人工签收分列。
- Vite 生产构建耗时 4.66 秒，最终 `dist` 与 Chrome 复测矩阵记录的 **23/23 个文件** SHA-256 一致。主入口 **265.26 kB**（gzip 87.40 kB），低于 400 kB；主 CSS 186.14 kB。沿用 Vite 默认 500 kB 阈值，未出现分块体积告警。`dist/index.html` SHA-256：`96949b04b2cbdfc90e15374449b8edc54b7b6a9d4f902c77d3bb47f965d4bfc0`。
- Chrome 158.0.8127.108 / Playwright 1.62.1：浅色、深色共 **12/12** 个定向场景通过。改前与修后矩阵仅保留在验收机的 `docs/screenshots/batch3-final/` 下，分别位于 `red-c08eb72d/` 和 `green-96949b04/`。修后 16 张 PNG 均已核对路径；下表链接指向代表截图。

| Chrome 复测 | 改前 | 修后实测 |
| --- | --- | --- |
| [菜单](screenshots/batch3-final/green-96949b04/1440x900-light-opt2-border-normal.png)及[强制颜色模拟](screenshots/batch3-final/green-96949b04/390x844-dark-opt2-border-forced.png) · 4/4 | 当前项边框为 0 px、无线型 | 1440×900 和 390×844 均为 1 px 实线、字重 600；模拟强制颜色时为 3 px 双线。 |
| [Choice](screenshots/batch3-final/green-96949b04/390x480-light-opt3-choice-initial.png) / [Cloze](screenshots/batch3-final/green-96949b04/390x480-dark-opt3-cloze-initial.png) · 4/4 | 390×480 紧凑模式顶部内边距误为 8 px；吸顶栏已使按钮避开，未复现真实重叠 | 顶部内边距恢复 64 px；滚动前后，菜单下沿 52 px、退出键上沿 64 px，净距 12 px，交叠面积为 0，均可命中。 |
| Reader · [桌面](screenshots/batch3-final/green-96949b04/1440x900-dark-opt4-reader-controls.png) / [手机宽度](screenshots/batch3-final/green-96949b04/390x844-light-opt4-reader-controls.png) · 4/4 | 双行控件外层桌面上下 0 px、左右 10 px；窄屏四边 0 px | 1440×900 上下 6 px、左右 10 px；390×844 上下 8 px、左右 10 px。 |

**未处理的既有现象**：390×480 下，Cloze 自动聚焦后，吸顶标题可能遮住部分例句。改前、改后均存在；本轮仅验收菜单与退出键的间距及可点击性，不把例句遮挡记为已修复。

## 先复现，再修复

| 负责范围 | 定向回归与判定 |
| --- | --- |
| OPT-1 · 服务端 | 先复现载荷类型、IPv6 解析两项失败，补齐对照断言；新增 3 项计数用例，服务端 **34/34**。[同步](../tests/server/sync.node.mjs)：`data` / `state` 为字符串、数字或布尔值时须返回 400，原记录与 ETag 不变；另核对 4173、5173 各两种本地来源的 412 响应暴露并返回最新 ETag。[导入](../tests/server/import.node.mjs)：拒绝 `1.2.3.4::1`，仅末段可嵌入点分 IPv4；方括号形式的回环及文档地址不进入 DNS 或 fetch。 |
| OPT-2～4 · 菜单、练习与 Reader | 新增 3 项先失败，修改后[样式回归](../tests/learning/shell-styles.node.ts) **6/6**。为当前菜单项预留 1 px 边框，强制颜色下用 Highlight 双线。仅无固定菜单时将紧凑会话的顶部留白压至 8 px。Reader 外层内边距为桌面 6 px / 10 px、窄屏 8 px / 10 px，内层不重复叠加。 |
| OPT-5.1 · 设置 | 先复现旧 ETag 残留，修后 Settings **22/22**。[删除冲突](../src/components/Settings.test.tsx)：模拟带旧 `If-Match` 的 DELETE 收到 412 且无当前 ETag。只清除与请求匹配的过期版本，提示“云端状态已被其他设备清除”，不打开冲突框，不引导下载，不重试删除。 |
| OPT-5.2～3 · 测评与词汇 | [回显](../src/components/exercise/ExerciseAndPlacement.test.tsx)与[轨道样式](../tests/learning/assessment-tracks.node.ts)的 3 个新增用例先失败，修后连同既有回显用例共 **4/4** 通过。纯空格仍显示可朗读的“待填单词”，输入有效内容后按原样回显。Firefox 得分条补轨道底色及边框；词汇增长条在强制颜色下以 ButtonText 描边、Highlight 填充。Firefox 仅核对 CSS 声明，未进行 Firefox 实机验收。 |

## 截图归档｜2026-12-14 Web 提交范围

仓库只收录 10 张模拟数据代表图（第二批 2 张、第三批 2 张、终审 6 张）和一份 [Web 验收索引](screenshots/batch3-final/web-evidence.json)，合计 455,754 字节。索引中的路径相对仓库根目录，`screenshots` 列出随仓库分发的图片与 SHA-256；`localOnlyReport` 列出仅在验收机留存的原始报告路径与 SHA-256。

以下是本地完整归档，不含新增的索引。其余 846 份文件由 `.gitignore` 排除，均保留原位。

| 目录 | PNG | JSON | 文件数 | 字节 |
| --- | ---: | ---: | ---: | ---: |
| `batch2` | 216 | 3 | 219 | 11,505,443 |
| `batch3` | 582 | 9 | 591 | 29,623,759 |
| `batch3-final` | 44 | 2 | 46 | 2,168,111 |
| 合计 | 842 | 14 | 856 | 43,297,313 |

## 待人工签收：11 项，均不计入自动化

沿用 [Windows 实机签收表](LEXORA_BATCH2_WINDOWS_MANUAL_2026-12-13.md)。Tauri 项需具备 Rust、MSVC 与 Windows SDK 后，以 `npm run desktop:build -- -- --locked` 重打本次安装包，不用历史包代签。

- [ ] 真实系统或浏览器切后台，观察 `document.hidden` 与减弱动效下的暂停、恢复。
- [ ] IME-1 首页跟打及自由输入。
- [ ] IME-2 句子练习。
- [ ] IME-3 学习集英文拼写。
- [ ] IME-4 Cloze 补全单词。
- [ ] IME-5 测评拼写及长按保护。
- [ ] WIN-1 生产来源及重启后进度、设置保持。
- [ ] WIN-2 900×600、1100×760 两档窗口。
- [ ] WIN-3 Ctrl+N 仅标记一次且不影响复习。
- [ ] WIN-4 原生全屏弹层及 Esc 焦点回退。
- [ ] WIN-5 隔离环境冷启后首次本地英文发音听验。
