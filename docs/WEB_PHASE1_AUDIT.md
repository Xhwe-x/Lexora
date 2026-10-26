# 网页优化 Phase 1：实施前审计（2026-10-26）

本文件记录本轮动手前已在对话中输出的审计及处理决定。它与历史 `TYPING_PHASE1/PHASE2` 的内容阶段编号不同；本轮只处理网页，桌面与 AI 尚未开始。

基线为 `d8c42b183987662c9eea7a92fdad5899968d5b1a`。原工作分支 `codex/apple-liquid-glass` 比用户指定的 `feat/vocabulary-core` 多 16 个提交，后者无独有提交；已在本地快进到同一基线再切换。未丢弃现有修改，未上传远端。

## 已确认事实与处理清单

| 项目 | 基线事实 | 决定 | 风险控制 |
| --- | --- | --- | --- |
| 逐词输入 | 已有共享 SentenceTyper、自动跳词、500ms 词卡、IME 桥接和 memo 槽 | 合并规则到纯 reducer，保留桥接 | 不重做已有能力；保留原规范化规则 |
| 单词/句子 | 跟打已经共享入口；自由输入有原生编辑与结果比较的必要逻辑 | 通过同一个 Item 边界使用跟打；设置中显式切换自由输入 | 自由输入不强行接受跟打的限制 |
| 首页 | 仍是继续会话、课程配置和分组入口的组合 | 首页直接显示真实 LearnSession；配置折入抽屉 | 不用临时预览代替正式进度 |
| 顶栏 | 九项工具常驻，另有更多菜单 | 常驻菜单、标题进度、设置、更多；工具折入带图标文字的菜单 | 保留全部原操作、焦点恢复和键盘可达性 |
| 统计/提示 | CPM 在右侧；旧桌面快捷键 Ctrl+N 易被浏览器占用 | CPM 移到左侧；网页 Alt+N，桌面保留独立映射 | 不创建桌面平台代码 |
| 深色模式 | ThemeToggle 原在首页 | 移至导航和练习设置浮层 | 保留本地偏好、系统深色回退 |
| 最近手动作答 | 数据已存在，主页面仍有旧展示入口 | 使用抽屉；学习结束摘要仍可读历史 | 只改展示位置，不改历史数据 |
| 输入状态 | 原 hook 主要替换状态，规则集中在 UI 相关模块 | 新建 Item/Chunk 和纯 typerReducer；hook 发真实 action | 主状态仅 wi/typed/errors，统计累计单独作为历史计数 |
| 大 CSS | shell.css 有历史叠加规则，存在未进入构建的 home-glass 文件 | 只调整本轮命中的导航和输入样式；不整体清洗 | 避免破坏 Reader/统计/设置的既有外观 |
| 依赖 | 9 个运行时、13 个开发直接依赖均有使用 | 不删除、不新增 | package.json 与锁文件 hash 不变 |

## 删除、合并、折叠的边界

- 删除的是被纯 reducer 替换的重复规则和被折叠的顶栏 JSX，不删除产品功能、学习记录或自由输入实现。
- `immersiveTyping` 的旧导出仍被原生输入/IME 桥及现有测试实际使用，现作为纯 reducer 的派生适配层保留；不是空壳或第二套规则。
- Home 的旧公开参数与日期工具没有顺手清理，避免本轮以外的调用契约改动；页面实际只渲染课程配置。
- 不变更 `src/learning/` 的 SRS 与 Daily 规则，也不启用网络、账号、AI、自动同步或桌面打包。

## 数据映射

新增 `src/features/typing/types.ts`：`Item { id, cue, target, chunks? }` 与 `Chunk { text, kind, pos?, phonetic?, meaning? }`。

- `target` 保留原始英文；`cue` 来自当前中文或已保存的本地译文。
- 词条：`en → target/text`，`zh → cue/meaning`，已有 `meanings[0].partOfSpeech → pos`。未有音标时省略，不补造。
- 句子：已有 `sentenceParts[].words[].text/ipa/zh/pos → text/phonetic/meaning/pos`；现有分组形成 phrase 卡。
- 多词分组的元数据只按原值用 ` · ` 分隔呈现，表示组成词的数据；该行任一词缺字段则整行省略，不推断短语连读音标。
- 完全无词级数据时使用英文整句、中文及发音按钮回退；没有新增任何分析请求。

实现、最终数字和验收证据见 [WEB_PHASE1_ACCEPTANCE.md](WEB_PHASE1_ACCEPTANCE.md)。
