# GitCraft — Git & GitHub 交互式学习小游戏

一款纯前端、零后端依赖、跨平台零阻力运行的交互式 Git 与 GitHub 网页学习小游戏。内置纯 TypeScript 内存 Git 引擎，无需调用本机真实 `git` 命令，实时通过 SVG 渲染本地与远程 GitHub 提交树（DAG）及工作区/暂存区/HEAD 三区文件状态。

## 核心特性

- **纯内存迷你 Git 引擎**（`src/engine/`）：完整模拟工作区（Working Dir）、暂存区（Index 快照模型）、DAG 对象库、分支指针、附着/分离 `HEAD`、三方合并冲突标记、Rebase 历史重放与远程 `origin` 同步（含 non-fast-forward 推送拒绝）。
- **实时双提交树 SVG 可视化**（`src/components/GitGraphCanvas.tsx`）：横向时间轴对齐展示本地仓库与远程 GitHub 仓库，清晰呈现普通提交、双父节点合并提交、Rebase 虚线溯源与游离旧提交、`HEAD → branch` 指针关系，支持点击节点查看完整快照。
- **模拟终端与三区状态面板**：支持 `↑↓` 命令历史、`Tab` 自动补全、拼写纠错提示、无限步撤销（`undo`）与一键重置；支持双模式解决合并冲突（可视化冲突解决弹窗或终端 `resolve` 命令）。
- **5 大递进教学关卡 + 自由沙盒**：
  1. 初始化与首次提交（`git init` / `add` / `commit`）
  2. 分支创建与切换（`git branch` / `switch` / `checkout`）
  3. 分支合并与冲突感知（`git merge` + 冲突解决）
  4. 变基整理提交历史（`git rebase` + Fast-Forward）
  5. 关联远程与推送拉取（`git remote` / `pull` / `push`）
  - 自由沙盒模式（Sandbox）

## 快速开始（Windows / macOS / Linux）

需要 Node.js 20+：

```bash
npm install
npm run dev
```

打开终端输出的地址（默认 `http://localhost:5173`）即可开始游玩。

## 测试与构建

```bash
# 运行纯内存 Git 引擎与全部 5 关端到端单元测试
npm test

# 构建生产静态产物（配置了相对路径 base: './'，可直接部署至 GitHub Pages）
npm run build
```

## GitHub Pages 自动部署

仓库已包含 `.github/workflows/deploy.yml`：将代码推送至 `main` 分支后，在 GitHub 仓库的 **Settings → Pages → Source** 中选择 **GitHub Actions** 即可自动完成测试、构建并上线。
