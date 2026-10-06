# Lexora

> 把英语，打进脑海里。

Lexora 是一个本地优先的英语学习 Web 应用。首页将打字练习放在第一位：从中文线索出发，主动输入英文；单词、阅读、复习、每日学习与学习统计仍是完整学习闭环中的辅助入口。默认不需要账号、数据库或 AI API。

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

- 选择单词或句子练习；输入前英文答案保持隐藏，提交后获得即时反馈。
- 单词练习可按 All / A1 / A2 / B1 筛选，并以 5、10 或 20 个为一组浏览完整的 76 词目录。
- 手动单词练习沿用现有会话、错题回队和可恢复的活动会话；如果已有未完成会话，会先恢复该会话。
- 句子练习使用 6 条固定目标句，以规范化匹配判定是否与目标一致。其他自然表达会作为与参考表达不同来呈现，而不会被诊断为“错误英语”。

### 学习闭环

- Daily 与 Review 使用短会话；新词按“理解 → 识别 → 主动回忆”推进。
- Reader 支持本地内容、阅读偏好、查词保存、文章进度、可选音频和文章复习包。
- 单词库、复习中心、学习统计和设置保留为独立入口。
- 起点测评给出内容安排建议，不是 CEFR 认证或成绩预测。

## 界面预览

| 首页 | 深色单词练习 | 移动端句子练习 |
| --- | --- | --- |
| [![首页桌面版](docs/screenshots/typing-primary/final/desktop.jpg)](docs/screenshots/typing-primary/final/desktop.jpg) | [![深色单词练习](docs/screenshots/typing-primary/final/word-dark.jpg)](docs/screenshots/typing-primary/final/word-dark.jpg) | [![移动端句子练习](docs/screenshots/typing-primary/final/sentence-mobile.jpg)](docs/screenshots/typing-primary/final/sentence-mobile.jpg) |

## 开始使用

已验证环境为 Node.js 24.14.0 与 npm 11.9.0。其他 Node 版本必须满足依赖的 engines 要求，并支持完整验证所需的 `--experimental-strip-types`。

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

- 手动单词练习答对不会推进长期 SRS 间隔；失败项仍保留既有短期复习行为。Daily 和定时 Review 才负责间隔重复学习。
- 句子练习不标记 Daily 完成，也不写入单词 SRS 事件；它仅在内存中保存，刷新页面会重新开始。
- 单词会话快照可恢复，保证刷新或返回后不会静默丢失当前会话。
- 外观切换仅作用于当前页面会话；刷新后回到系统外观偏好。

## 可选同步与安全边界

核心学习流程在应用加载后不依赖可选服务、账号或 AI API，也不会自动上传学习数据。可选 Node 服务仅在你显式启动并配置 token 后提供受限文本/字幕导入和手动跨设备同步；完整说明见 [server/README.md](server/README.md)。

- 同步必须由用户明确点击上传或下载；不要把 `SYNC_TOKEN` 放入前端代码、浏览器扩展或日志。
- URL 导入只接受受限的文本类响应，并拒绝 localhost、回环、私网、链路本地和 metadata 地址；服务不下载、代理或保存视频、音频等二进制内容。
- 若自行部署服务，请负责 HTTPS、强 token 保管、网络暴露范围、出站网络控制与备份。

## 技术栈

- React 19、TypeScript 5.7、Vite 6
- Tailwind CSS 4（未启用 Preflight，以兼容既有 CSS）
- 本地维护的 shadcn 风格 Button（Radix Slot、CVA、`clsx`、`tailwind-merge`）
- Vitest、Node test runner、ESLint

界面以 Apple-like Liquid Glass 为导航和设置控制的材质边界，题面与输入框保持实色以保证专注和可读性；深色模式、响应式布局与 reduced-motion 回退均在当前实现范围内。

## 验证

当前上传前的完整验证运行：

```bash
npm run lint
npm run test:domain
npm run test:server
npm run test:modules
npm test
npm run build
```

也可以用 `npm run verify` 顺序执行以上检查。最后一次完整验证通过：145 个领域测试、9 个服务端测试、12 个模块测试、15 个文件中的 53 个 Vitest 测试，以及 TypeScript/Vite 生产构建。详细范围、已验证内容和未验证边界见 [docs/TYPING_PRIMARY_IMPLEMENTATION.md](docs/TYPING_PRIMARY_IMPLEMENTATION.md)。

## 许可

本项目代码采用 [MIT License](LICENSE)。第三方来源与许可边界见 [SOURCES.md](SOURCES.md)、[LICENSES/UPSTREAM-NOTICE.md](LICENSES/UPSTREAM-NOTICE.md) 和 [docs/LICENSE-NOTES.md](docs/LICENSE-NOTES.md)。
