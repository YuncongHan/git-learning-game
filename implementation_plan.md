# Git & GitHub 交互式学习小游戏 — 架构与实施计划

## 1. 项目概览与技术选型

本项目旨在打造一款零后端依赖、纯浏览器内存运行的交互式 Git 与 GitHub 学习小游戏，通过**左侧终端实操 + 右侧实时 SVG DAG 提交树与三区文件状态可视化**，帮助学习者直观建立工作区、暂存区、版本库、DAG、指针与远程同步的心智模型。

- **技术栈**：Vite 6 + React 19 + TypeScript 5 + Tailwind CSS v4 (`@tailwindcss/vite`)
- **测试框架**：Vitest（针对纯内存 Git 引擎做单元测试，保证所有 Git 语义边界准确无误）
- **部署方案**：在 `vite.config.ts` 中配置 `base: './'`（零阻力适配任意 GitHub Pages 仓库子路径与本地预览），并提供 `.github/workflows/deploy.yml` 实现推送后自动部署至 GitHub Pages。

> [!WARNING]
> **环境预检发现**：当前工作区已初始化 Git 仓库（远程为 `YuncongHan/git-learning-game`），但系统 `PATH` 中暂未检测到 `node` / `npm`（已确认系统内置 `winget`）。确认计划后，需先安装 Node.js LTS（可通过 `winget install OpenJS.NodeJS.LTS` 自动安装，或由您指定已有路径）再初始化项目。

---

## 2. 系统架构与数据流

采用**不可变状态机（Pure Functional State Machine）**设计：整个 Git 引擎与 React UI 完全解耦，每条命令都是 `(prevState, rawInput) => CommandResult` 的纯函数转换，天然支持**无限步撤销（Undo）**、**一键重置关卡（Reset）**和**确定性单元测试**。

```mermaid
flowchart LR
    User["用户输入终端命令 / 解决冲突"] --> Parser["命令解析器\n(commandParser.ts)"]
    Parser --> Engine["纯内存 Git 引擎\n(gitEngine.ts)"]
    Engine -->|"输出新不可变状态 GitRepoState"| Store["游戏状态管理\n(useGameStore.ts)"]
    Store --> Mission["关卡目标校验器\n(levelEvaluator.ts)"]
    Store --> Layout["DAG 布局计算器\n(dagLayout.ts)"]
    Layout --> SVG["右侧 SVG 双提交树\n(Local + Remote GitHub)"]
    Store --> Inspector["三区状态面板\n(工作区 / 暂存区 / HEAD)"]
    Store --> Terminal["左侧终端输出\n(命令历史 / 报错提示)"]
```

---

## 3. 项目目录结构

```text
git-learning-game/
├── .github/
│   └── workflows/
│       └── deploy.yml                # GitHub Pages 自动构建与部署配置
├── public/
│   └── favicon.svg                   # Git 分支图标
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts                    # Vite + Tailwind v4 + base: './' 配置
└── src/
    ├── main.tsx
    ├── App.tsx                       # 顶栏 + 左右分栏主布局
    ├── index.css                     # Tailwind 入口 + 自定义终端/SVG 动画样式
    │
    ├── engine/                       # 【核心】纯内存迷你 Git 引擎（零 React 依赖）
    │   ├── types.ts                  # CommitNode, GitRepoState, MergeState 等核心类型
    │   ├── hash.ts                   # 确定性短哈希与可读 Commit ID 生成器 (c1, c3')
    │   ├── dag.ts                    # DAG 图算法：祖先遍历、LCA 最近公共祖先、拓扑排序、可达性
    │   ├── diff.ts                   # 三方合并 (3-way merge)、冲突标记生成与文件状态 diff
    │   ├── commandParser.ts          # 命令行词法解析（支持引号、重定向 >、标志位解析）
    │   ├── gitEngine.ts              # 命令分发与纯函数执行器 (init/add/commit/merge/rebase/push/pull 等)
    │   ├── remoteSync.ts             # 本地与模拟 GitHub 远程的 fetch / push / pull 同步逻辑
    │   ├── autocomplete.ts           # 终端 Tab 自动补全与拼写纠错建议
    │   └── __tests__/                # Vitest 单元测试套件
    │       ├── basicFlow.test.ts     # init / add / commit / status / branch / switch
    │       ├── mergeRebase.test.ts   # FF 合并 / 三方合并 / 冲突解决 / rebase 重写历史
    │       └── remoteSync.test.ts    # remote add / fetch / non-FF 拒绝 / pull / push
    │
    ├── levels/                       # 关卡系统与 MVP 前 5 关定义
    │   ├── types.ts                  # LevelDefinition, LevelGoal
    │   ├── level1Init.ts             # 第 1 关：初始化与首次提交
    │   ├── level2Branch.ts           # 第 2 关：分支创建与切换
    │   ├── level3Merge.ts            # 第 3 关：分支合并与冲突感知
    │   ├── level4Rebase.ts           # 第 4 关：变基整理提交历史
    │   ├── level5Remote.ts           # 第 5 关：关联远程与推送拉取
    │   ├── sandboxLevel.ts           # 附赠：自由沙盒模式（方便课后自由实验）
    │   └── index.ts                  # 关卡注册表与实时目标检测
    │
    ├── visualization/                # SVG DAG 图形布局算法（纯 TypeScript）
    │   ├── dagLayout.ts              # Commit 节点坐标(x,y)、分支泳道分配、贝塞尔曲线与标签避让
    │   └── workspaceDiff.ts          # 计算工作区 vs 暂存区 vs HEAD 的三区文件状态
    │
    ├── hooks/
    │   └── useGameState.ts           # 关卡切换、命令执行、Undo 历史栈、localStorage 通关进度持久化
    │
    └── components/
        ├── TopBar.tsx                # 关卡导航条、通关状态、撤销/重置、命令速查弹窗触发
        ├── MissionCard.tsx           # 左侧上方：任务目标实时清单、提示折叠、原理解析、通关庆祝
        ├── TerminalPanel.tsx         # 左侧下方：模拟终端（↑↓历史、Tab 补全、高亮输出、当前分支提示符）
        ├── GitGraphCanvas.tsx        # 右侧上方：本地仓库 + 远程 GitHub 双 SVG 提交树渲染器
        ├── CommitDetailPopover.tsx   # 点击 SVG Commit 节点后查看提交信息与文件快照
        ├── WorkspaceInspector.tsx    # 右侧下方：工作区 / 暂存区 / HEAD 三区文件状态卡片
        ├── ConflictResolverModal.tsx # 第 3 关冲突可视化对比与一键/手动解决面板
        └── CheatsheetModal.tsx       # 常用 Git 命令与沙盒文件命令速查表
```

---

## 4. 核心数据结构设计 (`src/engine/types.ts`)

设计上忠实还原 Git 底层模型（例如：**暂存区 Index 是完整的目标树快照**、`HEAD` 是指向分支或 Commit 的联合类型、本地独立维护 `remoteTrackingBranches` 如 `origin/main` 与远端服务器 `remoteRepo` 分离），避免教学概念失真。

```ts
export type CommitId = string; // 如 'c1', 'c2'，rebase 产生的新提交为 'c3\''，直观体现历史改写
export type FileMap = Record<string, string>; // 文件路径 -> 文本内容

/** DAG 中的单个提交节点 */
export interface CommitNode {
  id: CommitId;
  hash: string;           // 7 位确定性短哈希（如 'a3f9c12'），贴近真实体验
  message: string;
  parentIds: CommitId[];  // [] 根提交 | [p] 普通提交 | [ours, theirs] 合并提交
  tree: FileMap;          // 该次提交的完整文件快照
  timestamp: number;      // 单调递增逻辑时间戳，确保布局稳定
  author: 'You' | 'Teammate';
  rebasedFrom?: CommitId; // 若由 rebase 生成，记录原提交 ID 以便渲染虚线溯源
}

/** HEAD 指针：严格区分“附着分支”与“分离头指针” */
export type HeadRef =
  | { type: 'branch'; ref: string }
  | { type: 'detached'; commitId: CommitId };

/** 单个冲突文件的三方内容 */
export interface ConflictEntry {
  path: string;
  baseContent: string;
  oursContent: string;
  theirsContent: string;
  oursLabel: string;      // 如 'HEAD (main)'
  theirsLabel: string;    // 如 'feature'
  resolved: boolean;
}

/** 进行中的 Merge 冲突上下文 */
export interface MergeState {
  sourceBranch: string;
  sourceCommitId: CommitId;
  baseCommitId: CommitId | null;
  conflicts: Record<string, ConflictEntry>;
}

/** 进行中的 Rebase 上下文（支持 --continue / --abort） */
export interface RebaseState {
  ontoBranch: string;
  ontoCommitId: CommitId;
  originalBranch: string;
  originalHeadId: CommitId;
  remainingCommitIds: CommitId[];
  currentCommitId: CommitId | null;
  conflicts: Record<string, ConflictEntry>;
}

/** 模拟的远程 GitHub 仓库实体 */
export interface RemoteRepoState {
  name: string;                        // 默认 'origin'
  url: string;                         // 如 'https://github.com/demo/git-game.git'
  commits: Record<CommitId, CommitNode>;
  branches: Record<string, CommitId>;  // 远程真实分支，如 { main: 'c3' }
  defaultBranch: string;
}

/** 完整且不可变的 Git 仓库内存状态 */
export interface GitRepoState {
  initialized: boolean;
  workingDir: FileMap;                             // 工作区文件
  stagingArea: FileMap;                            // 暂存区 Index（完整快照模型）
  commits: Record<CommitId, CommitNode>;           // 本地对象库 DAG
  branches: Record<string, CommitId | null>;       // null 表示 git init 后尚未提交的 unborn 分支
  head: HeadRef;
  remotes: Record<string, string>;                 // 本地已配置的远程地址 { origin: url }
  remoteTrackingBranches: Record<string, CommitId>;// 本地远程跟踪分支，如 { 'origin/main': 'c3' }
  remoteRepo: RemoteRepoState | null;              // 模拟的 GitHub 远端仓库状态
  mergeState: MergeState | null;
  rebaseState: RebaseState | null;
  nextCommitSeq: number;
}
```

### 4.1 命令支持范围（MVP）

- **Git 核心命令**：
  - 基础流：`git init`、`git status`、`git add <file|.|-A>`、`git commit -m "<msg>"`（支持 `-am`）、`git log [--oneline]`、`git diff [--staged]`
  - 分支流：`git branch [name | -d/-D name]`、`git switch [-c] <branch>`、`git checkout [-b] <branch|commitId>`
  - 合并与变基：`git merge <branch>`、`git merge --abort`、`git rebase <branch>`、`git rebase --continue|--abort`
  - 远程同步：`git remote -v`、`git remote add <name> <url>`、`git fetch [origin]`、`git pull [--rebase] [origin] [branch]`、`git push [-u] [origin] [branch]`
- **虚拟工作区辅助命令**（让玩家可直接在终端改文件，也同时在右侧工作区提供可视化编辑/冲突解决按钮）：
  - `ls`、`cat <file>`、`touch <file>`、`echo "<content>" > <file>`、`edit <file> "<content>"`、`rm <file>`、`resolve <file> --ours|--theirs|--both`
  - 终端实用指令：`help`、`clear`、`hint`、`undo`、`reset`

---

## 5. 可视化渲染设计（右侧 SVG + 三区状态）

### 5.1 双层横向 SVG DAG 画布 (`GitGraphCanvas`)
- **布局方向**：**从左到右（时间轴顺序）**，上方为 **本地版本库（Local Repo）**，下方为 **远程 GitHub（Remote `origin`）**（第 1–4 关可优雅折叠/置灰展示“未关联远程”，第 5 关高亮展开），让共享 Commit 在水平方向天然对齐，推送/拉取/分叉一目了然。
- **节点与指针视觉语义**：
  - **普通提交**：实心圆 + 内部显示 `c1` / `c2`，悬停显示提交信息，点击弹出快照详情。
  - **合并提交**：双入边贝塞尔曲线 + 特殊外环高亮，清晰表达 `parentIds.length === 2`。
  - **Rebase 新提交与游离旧提交**：新提交标记 `c3'` 并带虚线箭头溯源；被替换的旧提交保留在画布中但变为半透明虚线圆（Orphaned），让学习者亲眼看到“变基是复制新提交而非移动旧提交”。
  - **分支与 HEAD 指针**：分支渲染为彩色药丸标签（本地分支如 `main`、`feature`，远程跟踪分支用虚线边框如 `origin/main`）；`HEAD` 渲染为醒目动态指针徽章——附着时指向分支标签（`HEAD → main`），分离时直接指向 Commit 节点（`HEAD ⚠`）。

### 5.2 三区文件状态面板 (`WorkspaceInspector`)
并排展示 **工作区 (Working Dir)** → **暂存区 (Staging Area)** → **当前 HEAD 快照**，文件带有直观状态徽章（`未跟踪 Untracked`、`已修改 Modified`、`已暂存 Staged`、`冲突 Conflict!`、`已提交 Clean`）。合并发生冲突时，点击冲突文件即可打开 `ConflictResolverModal`，查看 `<<<<<<< HEAD / ======= / >>>>>>>` 标记并一键选择保留版本或手动编辑。

---

## 6. MVP 前 5 关递进教学设计

| 关卡 | 标题与核心指令 | 初始状态 | 通关目标与视觉反馈亮点 |
| :--- | :--- | :--- | :--- |
| **第 1 关** | **初始化与首次提交**<br>`git init` / `add` / `commit` | 未初始化目录，工作区已有 `README.md` 与 `index.html` | 1. 执行 `git init` 建立版本库与 unborn `main`<br>2. 用 `git add` 将文件放入暂存区（观察文件跨区移动）<br>3. 执行 `git commit -m "..."` 生成 `c1` 节点 |
| **第 2 关** | **分支创建与切换**<br>`git branch` / `switch` / `checkout` | 本地已有 `c1 → c2` (`main`) | 1. 创建新分支 `feature` 并切换 `HEAD` 至 `feature`<br>2. 在工作区修改或新建文件（终端或按钮均可）<br>3. 在 `feature` 提交新节点 `c3`，直观看到 `main` 停在 `c2` 而 `feature` 向前推进 |
| **第 3 关** | **分支合并与冲突感知**<br>`git merge` | `c1` 分叉：`main` 有 `c2`（改 `config.json` 主题为 `light`），`feature` 有 `c3`（改为 `dark`），`HEAD` 在 `main` | 1. 执行 `git merge feature` 触发真实冲突与冲突标记<br>2. 通过冲突解决面板或终端解决 `config.json` 冲突<br>3. `git add config.json` + `git commit` 生成双父节点合并提交 `c4` |
| **第 4 关** | **变基整理提交历史**<br>`git rebase` | `c1` 分叉：`main` 推进到 `c2`（文档更新），`feature` 有 `c3 → c4`（登录/登出功能，无冲突），`HEAD` 在 `feature` | 1. 在 `feature` 上执行 `git rebase main`，见证生成 `c3' → c4'` 且旧 `c3/c4` 变为虚线孤立节点<br>2. 切回 `main` 并执行 `git merge feature` 完成零合并节点的 Fast-Forward 整合 |
| **第 5 关** | **关联远程与推送拉取**<br>`git remote` / `pull` / `push` | 本地有 `c1 → c2`（尚未关联远程）；远端 GitHub 已有队友提交的 `c1 → c3`（互不冲突文件） | 1. 执行 `git remote add origin <url>` 激活下方 GitHub 提交树<br>2. 体验直接 `push` 被远端拒绝（non-fast-forward），执行 `git pull origin main` 同步并整合远端 `c3`<br>3. 执行 `git push -u origin main`，本地 `main`、`origin/main` 与远端 `main` 完全对齐 |

---

## 7. 分阶段实施计划

### 阶段 1：环境准备与项目脚手架搭建
1. 确认/安装 Node.js LTS 环境。
2. 在工作区初始化 Vite + React + TypeScript + Tailwind CSS v4 + Vitest 项目骨架。
3. 配置 `vite.config.ts`（相对路径 `base: './'`）、基础主题样式与 `.github/workflows/deploy.yml`。

### 阶段 2：纯内存 Git 引擎开发与单元测试
1. 实现 `types.ts`、`hash.ts`、`dag.ts`（祖先查找、LCA 算法、可达性判定）和 `diff.ts`（三方合并与冲突标记）。
2. 实现 `commandParser.ts`、`gitEngine.ts` 与 `remoteSync.ts`，覆盖全部 MVP Git 指令与虚拟文件操作指令，并加入友好的中文/仿真报错引导与拼写建议。
3. 编写 Vitest 单元测试，完整验证 5 个关卡的核心路径与边界异常（空提交、未 init、分离 HEAD、冲突中断与解决、non-FF 推送拒绝等）。

### 阶段 3：5 大递进关卡与 SVG DAG 布局引擎
1. 编写 5 个关卡配置与实时目标校验器（外加 1 个自由沙盒模式）。
2. 实现 `dagLayout.ts` 拓扑泳道布局算法（含合并双边、Rebase 虚线溯源、孤立节点样式与标签防重叠）。
3. 实现 `workspaceDiff.ts` 三区状态计算器。

### 阶段 4：交互式 UI 装配与体验打磨
1. 构建整体分栏布局：`TopBar`、`MissionCard`、`TerminalPanel`（支持 `↑↓` 历史、`Tab` 自动补全、分支提示符）。
2. 构建右侧可视化区：`GitGraphCanvas`（Local + Remote 双 SVG 画布、平滑过渡动画、Commit 快照点击弹窗）、`WorkspaceInspector`、`ConflictResolverModal` 与 `CheatsheetModal`。
3. 接入 `useGameState`（支持无限撤销、关卡重置与 `localStorage` 通关记录保存）。

### 阶段 5：端到端验证与构建检查
1. 运行 `npm test` 确保所有引擎单元测试通过。
2. 运行 `npm run build` 确保 TypeScript 零报错且产物可离线/子路径运行。
3. 启动本地开发服务器并在浏览器中逐关走通第 1–5 关交互流程，检查 SVG 渲染、冲突弹窗、终端反馈与响应式布局。
