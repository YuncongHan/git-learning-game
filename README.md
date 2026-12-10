# GitCraft — Git & GitHub 交互式学习小游戏

<p align="left">
  <strong>简体中文</strong> | <a href="./README.en.md">English</a>
</p>

一款纯前端、零后端依赖、全端自适应（桌面 / iPad / iPhone）的交互式 Git 与 GitHub 网页学习小游戏。内置纯 TypeScript 内存 Git 引擎，无需调用本机真实 `git` 命令，实时通过 SVG 渲染本地与远程 GitHub 提交树（DAG）以及工作区 / 暂存区 / HEAD / 储藏栈状态。

---

## 核心特性

### 1. 纯内存迷你 Git 引擎（`src/engine/`）
- **基础与分支流（第 1–5 关）**：`git init`、`status`、`add`、`commit`（支持 `-am`）、`log`、`diff`、`branch`、`switch`、`checkout`（支持分离 HEAD）、`merge`（Fast-Forward、三方合并、冲突标记与 `--abort`）、`rebase`、`remote`、`fetch`、`pull`（含 `--rebase`）、`push`（含 non-fast-forward 推送拒绝）。
- **进阶历史操控与协作（第 6–12 关）**：
  - `git cherry-pick`：精准摘取单个提交补丁复制到当前分支。
  - `git reset --soft | --mixed | --hard`：直观对比指针、暂存区与工作区的三层回退边界。
  - `git revert`：生成反向提交安全撤销已推送的公共历史。
  - `git stash [push | pop | apply | list | drop]`：储藏与恢复未提交的工作区现场。
  - `git reflog`：记录 HEAD 历次移动，支持 `HEAD@{n}` 复活误 `reset --hard` 的孤立提交。
  - **交互式 Rebase 压缩**：`git rebase -i <base>` 打开可视化编排弹窗（`pick` / `squash` / `fixup` / `drop`），也支持终端快捷命令 `git rebase --squash`。
  - **模拟 GitHub Pull Request**：支持可视化 PR 面板与 `gh pr create / list / merge` 命令，提供 **Merge Commit**、**Squash and Merge**、**Rebase and Merge** 三种云端合并策略对比。
- **虚拟工作区辅助指令**：`ls`、`cat`、`touch`、`echo "..." > file`、`edit`、`rm`、`resolve <file> --ours|--theirs|--both`、`help`、`hint`、`undo`、`reset`、`clear`。

### 2. 双提交树 SVG 可视化与三区面板
- 横向对齐展示**本地版本库 DAG**与**远程 GitHub DAG**，支持普通提交、双父节点合并提交、Rebase / Squash 紫色虚线溯源、半透明游离旧提交、`HEAD → branch` 指针与分离 HEAD 警示；点击任意节点即可查看完整提交快照。
- 实时联动展示 **Working Dir（工作区）→ Staging Area（暂存区）→ HEAD 快照** 与 **储藏栈（Stash Stack）**，内置可视化文件编辑器与三方冲突解决弹窗。

### 3. 中英双语无损切换 + 离线存档导出/读取
- **中 / EN 实时切换**：顶栏一键切换中文与英文（含全部 12 关课程、界面、弹窗与终端提示），**完整保留当前仓库状态、终端输出、撤销历史与关卡进度，绝不丢失数据**。
- **无服务器离线进度保存**：
  - 自动持久化至浏览器 `localStorage`。
  - 支持通过顶栏 **存档** 按钮或关卡路线图导出标准 `.json` 备份文件 / 一键复制存档 JSON（可选打包当前所在关卡的实时仓库快照）。
  - 支持选择 `.json` 文件或直接粘贴 JSON 文本读取，提供 **合并记录（安全，不覆盖已有通关）** 与 **覆盖当前记录** 两种导入模式，轻松在电脑、iPad、iPhone 间同步进度。

### 4. 桌面 / iPad / iPhone 全端自适应布局
- **桌面与 iPad 横屏（≥ 1024px）**：12 栅格左右分栏 IDE 布局。
- **iPad 竖屏（768px–1023px）**：上方全宽提交树（支持一键切换三区面板），下方任务卡片与模拟终端左右并排，一屏同览。
- **iPhone 移动端（< 768px）**：底部三标签页（`终端 & 任务` / `提交树 DAG` / `三区 & 储藏`）+ 触控键盘辅助栏（`↑` / `↓` / `Tab` / 当前关卡推荐命令）+ 防 iOS Safari 自动缩放与刘海安全区适配。

---

## 12 关递进课程路线

| 阶段 | 关卡 | 主题 | 核心命令 / 原理 |
| :--- | :---: | :--- | :--- |
| **第一阶段：核心基石** | L1 | 初始化与首次提交 | `git init` / `add` / `commit` / 三区流转 |
| | L2 | 分支创建与切换 | `git branch` / `switch` / `checkout` / `HEAD` 指针 |
| | L3 | 分支合并与冲突感知 | `git merge` / 三方合并 / 冲突解决 / Merge Commit |
| | L4 | 变基整理提交历史 | `git rebase` / 历史重写 / Fast-Forward |
| | L5 | 关联远程与推送拉取 | `git remote add` / `origin/main` / `pull` / `push` |
| **第二阶段：进阶实战** | L6 | 精准摘取单个提交 | `git cherry-pick` |
| | L7 | 时空回退：soft 与 hard | `git reset --soft` / `--hard` |
| | L8 | 安全撤销公共提交 | `git revert` / 公共分支安全推送 |
| | L9 | 临时储藏工作现场 | `git stash push` / `pop` / 储藏栈 |
| | L10 | Reflog 拯救“丢失”提交 | `git reflog` / `HEAD@{1}` 复活孤立提交 |
| | L11 | 交互式变基压缩提交 | `git rebase -i` / `squash` / `fixup` |
| | L12 | GitHub PR 与三大合并策略 | `Pull Request` / Merge Commit / Squash / Rebase |
| **自由实验** | 沙盒 | 自由沙盒实验室 | 零目标限制，全量命令与双树自由演练 |

---

## 快速开始

环境要求：**Node.js 20+**（跨平台支持 Windows / macOS / Linux）。

```bash
# 安装依赖
npm install

# 启动本地开发服务器
npm run dev
```

启动后访问终端输出的地址（默认 `http://localhost:5173/git-learning-game/`）。

## 测试与生产构建

```bash
# 运行全部单元测试（引擎核心、12 关通关路径、双语翻译与存档校验）
npm test

# TypeScript 类型检查 + Vite 生产构建（输出至 dist/）
npm run build
```

## GitHub Pages 自动部署

项目已配置好 [vite.config.ts](./vite.config.ts)（`base: '/git-learning-game/'`）以及 GitHub Actions 工作流 [.github/workflows/deploy.yml](./.github/workflows/deploy.yml)：

1. 将代码推送至 GitHub 仓库的 `main` 分支。
2. 在 GitHub 仓库页面打开 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**。
3. 之后每次向 `main` 推送代码都会自动执行 `npm ci` → `npm test` → `npm run build` 并部署到 GitHub Pages。
