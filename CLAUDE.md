# CLAUDE.md

这份文件约束 Claude Code 在本项目里的工作方式，用来减少常见的 AI 编程失误。你可以在此基础上继续补充项目专属规则。

取舍说明：这些规则更偏向谨慎和可验证，而不是最快完成。遇到很小的简单任务时，可以按实际情况简化流程。

---

## 项目背景

**Lexora** 是一个本地优先的英语学习 Web 应用，核心是"短会话 + 阅读器 + SRS 复习"闭环，不是功能页面集合。

开始修改前，先阅读 README、配置文件和目录结构，确认项目目标、技术栈和关键目录；不要凭经验猜。

**关键文档**：
- `README.md` - 产品功能、安全边界、环境要求
- `MODIFICATION_GUIDE.md` - 学习体验设计原则（为什么这样设计）
- `docs/LEXORA_A2_DUAL_TRACK_PRODUCT_DIRECTION.md` - 双轨道路径设计
- `AGENTS.md` - 子代理编排原则（参考用）

---

## 常用命令

只使用本项目已经声明的命令。命令均已从 `package.json` scripts 核实，无占位。

```bash
# 开发
npm install              # 安装依赖
npm run dev              # 启动开发服务器（0.0.0.0:5173）
npm run preview          # 预览生产构建（0.0.0.0:4173）

# 测试
npm test                 # Vitest 组件测试
npm run test:domain      # 领域逻辑测试（Node --experimental-strip-types）
npm run test:server      # 服务端测试
npm run test:modules     # 模块测试

# 代码质量
npm run lint             # ESLint
npm run build            # TypeScript 类型检查 + Vite 构建
npm run verify           # 完整验证（lint + 所有测试 + 构建）

# 可选同步服务
npm run sync:server      # 启动同步服务器（需要配置 SYNC_TOKEN）
```

**环境要求**：
- 开发和构建：Node.js 20+
- 完整 `verify`：需要支持 `--experimental-strip-types` 的 Node 版本
- 同步服务：Node.js 18+

---

## 1. 写代码前先想清楚

不要假装已经理解，也不要把不确定性藏起来。该说清楚的地方先说清楚。

开始实现前：
- 明确写出你的假设；不确定就问。
- 如果需求存在多种理解，把几种理解列出来，不要悄悄选一个。
- 如果有更简单的做法，要主动说明。
- 该反对时要反对；发现需求不清楚，就停下来指出哪里不清楚。

**Lexora 专属检查点**：
- 修改学习逻辑前，先确认是否理解当前设计意图（见 `MODIFICATION_GUIDE.md`）
- 添加新功能前，先确认是否融入学习闭环，还是会变成孤立页面
- 修改存储结构前，先确认是否需要迁移逻辑（见 `loadMigratedJson` 用法）

---

## 2. 简单优先

只写解决当前问题所需的最少代码，不做猜测式扩展。

- 不添加用户没有要求的功能。
- 不为只用一次的代码设计抽象层。
- 不加入没有被要求的灵活性、配置项或扩展点。
- 不为不可能出现的场景堆错误处理。
- 如果 200 行能改成 50 行，就回头简化。

自检问题：资深工程师看到这段实现，会不会觉得过度设计？如果会，就删减。

**Lexora 专属约束**：
- **不引入外部状态管理库**（Redux/Zustand/Jotai）：项目使用 React hooks + localStorage，新增状态优先考虑提升到 `App.tsx`
- **不引入新的 UI 框架**：保持 React + 原生 CSS 为主；已获准使用 Tailwind CSS 4 的主题/工具层及本地维护的 shadcn 风格 Button（Radix Slot、CVA）。不要据此扩大为引入完整组件库或额外 UI 框架。
- **不引入新的测试框架**：已有 Vitest（UI）+ Node test runner（领域逻辑），够用

---

## 3. 外科手术式修改

只碰必须修改的地方。只清理自己造成的问题。

编辑已有代码时：
- 不顺手"优化"旁边的代码、注释或格式。
- 不重构没有坏的部分。
- 匹配项目现有风格，即使你个人会用另一种写法。
- 发现无关的废代码可以提一句，不要直接删除。

如果你的改动制造了无用内容：
- 删除由本次改动造成的无用 import、变量、函数。
- 不删除本来就存在的死代码，除非任务明确要求。

检查标准：每一行改动都应该能追溯到用户这次请求。

**Lexora 关键路径（谨慎修改）**：
- `src/features/words/scheduler.ts` - SRS 间隔重复算法
- `src/learning/dailyState.ts` - 每日计划协调（日期切换、状态重置）
- `src/learning/activeSession.ts` - 会话状态恢复（刷新后继续学习）
- `src/learning/placement.ts` - 首次学习测评流程

修改这些文件前，先确认现有测试覆盖（`tests/learning/`），避免破坏核心逻辑。

---

## 4. 目标驱动执行

把任务转成可验证的目标，然后循环到验证完成。

示例：
- "加校验" -> "先写非法输入测试，再让测试通过"
- "修 bug" -> "先写复现 bug 的测试，再修到测试通过"
- "重构 X" -> "重构前后都确认测试通过"

多步骤任务先写简短计划：
```text
1. [步骤] -> 验证：[检查方式]
2. [步骤] -> 验证：[检查方式]
3. [步骤] -> 验证：[检查方式]
```

**Lexora 验证清单**：
- 修改学习逻辑 -> `npm run test:domain` 通过
- 修改 React 组件 -> `npm test` 通过（或手动 `npm run dev` 检查）
- 修改服务端 -> `npm run test:server` 通过
- 修改模块 -> `npm run test:modules` 通过
- **任何改动** -> 最终 `npm run verify` 通过（lint + 所有测试 + 构建）

---

## 5. 测试先行

修改学习算法或核心逻辑前，先写测试或检查现有测试。

**测试文件位置**：
- 组件测试：`src/components/**/*.test.tsx`、`src/pages/**/*.test.tsx`
- 领域逻辑测试：`tests/learning/*.node.ts`（使用 Node test runner）
- 服务端测试：`tests/server/*.mjs`
- 模块测试：`modules/*/tests/*.test.mjs`

**测试原则**：
- 调度器、测评逻辑等算法：先写测试，再改代码
- UI 组件：优先手动验证，复杂交互才加测试
- 快照测试（snapshot）少用，优先断言具体行为

---

## 6. 项目特定规则

### 代码组织

1. **领域逻辑与 UI 分离**：
   - 学习算法 -> `src/learning/` 和 `src/features/`
   - React 组件 -> `src/components/` 和 `src/pages/`
   - 可复用模块 -> `modules/`（独立可测试，可移植到其他项目）

2. **存储键集中管理**：
   - 所有 localStorage keys 定义在 `src/lib/storageKeys.ts`
   - 使用 `loadJson` / `saveJson` / `loadMigratedJson` 工具函数
   - 修改存储结构需考虑向后兼容（参考 `LEGACY_*_KEY` 迁移逻辑）

3. **命名约定**：
   - 词汇数据字段：`id`, `word`, `translation`, `level`, `examPath`, `collocation`
   - 学习状态字段：`progress`, `reviewHistory`, `dailyPlan`, `dailyCompletion`, `activeSession`
   - 组件 props 类型：使用 `type` 而非 `interface`

### 学习系统设计原则

来自 `MODIFICATION_GUIDE.md`，修改学习流程前必读：

- **渐进式学习**：新词不立即主动回忆，先"理解 → 识别 → 回忆"
- **当前会话纠错**：错题在当前 session 内重新处理，不只是进入长期复习
- **Reader 与词汇互通**：阅读器查词可保存到学习计划，复习时带语境
- **本地优先**：功能不依赖服务端、账号或 AI API，同步是可选的

### 安全与隐私边界

来自 `README.md` 和 `server/README.md`：

- **不存储敏感数据**：SYNC_TOKEN 不能写入前端代码、浏览器扩展或日志
- **URL 导入限制**：拒绝 localhost、回环、私网、链路本地和 metadata 地址
- **同步是手动的**：不自动上传学习数据，用户必须明确点击"上传状态"或"下载状态"
- **服务端不代理视频**：只处理文本类响应，不下载、代理或存储视频二进制

### 不要做的事

- ❌ 引入外部状态管理库（Redux/Zustand/Jotai）
- ❌ 破坏 localStorage 兼容性（需要提供迁移逻辑）
- ❌ 让学习路径依赖服务端可用性
- ❌ 添加孤立功能页面（新功能应融入学习闭环）
- ❌ 跳过测试直接修改调度器或测评逻辑
- ❌ 在前端代码中硬编码 SYNC_TOKEN 或其他密钥

---

## 7. 提交前检查

每次改动提交前，确认：

1. 运行 `npm run verify` 全部通过
2. 手动测试改动的功能（`npm run dev`）
3. 检查是否有无用的 import、变量、注释
4. 检查是否有调试用的 `console.log`（允许保留有意义的日志）
5. 如果修改了学习逻辑，确认 `tests/learning/` 有对应测试

**Git 提交规则**：
- 主分支：`main`
- 提交前不需要运行 pre-commit hook（项目未配置）
- Commit message：使用 `feat:` / `fix:` / `refactor:` / `test:` / `docs:` 前缀

---

## 8. 遇到问题时

- **测试失败**：先看失败原因，不要直接禁用测试
- **类型错误**：优先修正类型，少用 `@ts-ignore` 或 `any`（项目已允许 `any`，但尽量避免滥用）
- **构建失败**：检查是否引入了新的依赖或破坏了现有导入
- **不确定如何实现**：先问清楚需求，再参考 `docs/` 下的设计文档

**调试技巧**：
- 使用 `npm run dev` 启动开发服务器，浏览器访问 `http://localhost:5173`
- 使用浏览器 DevTools 查看 localStorage（Application -> Local Storage）
- 检查浏览器控制台是否有错误或警告

---

## 9. 编排原则（参考 AGENTS.md）

虽然项目已删除 `.codex/agents/*.toml` 文件，但 `AGENTS.md` 中的编排原则仍然适用：

1. **Plan before delegating**：先分析需求，产出实施计划
2. **Delegate scoped tasks**：将独立子任务委托给合适的执行者（或子代理）
3. **Parallelize independent subtasks**：并行执行无依赖的子任务
4. **Stay in orchestrator role**：主线负责计划、委托、集成，不直接执行
5. **Only execute directly when delegation doesn't make sense**：任务太小或无匹配执行者时才直接执行

这一原则适用于 AI 辅助开发，也适用于团队协作。

---

## 总结

Lexora 是一个**设计驱动**的项目：学习流程、数据结构、UI 交互都有明确的设计意图（见 `docs/`）。

修改代码前，先理解设计；修改设计前，先理解学习科学。

保持简单，保持本地优先，保持可验证。
