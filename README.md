# GitCraft — Git & GitHub 交互式学习小游戏

一款纯前端、零后端依赖、全端自适应（桌面 / iPad / iPhone）的交互式 Git 与 GitHub 网页学习小游戏。内置纯 TypeScript 内存 Git 引擎，无需调用本机真实 `git` 命令，实时通过 SVG 渲染本地与远程 GitHub 提交树（DAG）及工作区/暂存区/HEAD/储藏栈状态。

## 核心特性

- **纯内存迷你 Git 引擎**（`src/engine/`）：
  - 基础与分支：`init`、`status`、`add`、`commit`、`log`、`diff`、`branch`、`switch`、`checkout`、`merge`（含三方冲突标记与 `--abort`）、`rebase`、`remote`、`fetch`、`pull`、`push`（含 non-fast-forward 拒绝）。
  - 进阶历史操控与协作：`cherry-pick`、`reset`（`--soft` / `--mixed` / `--hard`）、`revert`、`stash`（`push` / `pop` / `apply` / `list` / `drop`）、`reflog`（支持 `HEAD@{n}` 复活游离提交）、交互式 `rebase -i` / `--squash` 压缩、模拟 GitHub Pull Request（支持 **Merge Commit** / **Squash and Merge** / **Rebase and Merge** 三大策略，支持 UI 弹窗与 `gh pr` 命令双模式）。
- **实时双提交树 SVG 可视化**：横向时间轴对齐本地与远程 GitHub 仓库，支持合并双父节点、Rebase / Squash 虚线溯源、游离旧提交、`HEAD → branch` 指针关系，点击节点可查看文件快照。
- **全端自适应窗口布局**：
  - **桌面与 iPad 横屏（≥ 1024px）**：经典左右分栏 IDE 布局。
  - **iPad 竖屏（768px–1023px）**：上方全宽提交树/三区切换 + 下方任务卡片与终端左右并排，一屏同览。
  - **iPhone 移动端（< 768px）**：底部三标签页（`终端 & 任务` / `提交树 DAG` / `三区 & 储藏`）+ 触控键盘快捷栏（`↑` / `↓` / `Tab` / 推荐命令）+ 防 iOS 自动缩放优化与安全区适配。
- **12 关递进课程 + 自由沙盒（`localStorage` 自动保存进度）**：
  - **第一阶段（第 1–5 关）**：`init/add/commit` → `branch/switch` → `merge` 与冲突解决 → `rebase` → `remote/pull/push`
  - **第二阶段（第 6–12 关）**：`cherry-pick` → `reset --soft/--hard` → `revert` → `stash` → `reflog` 救回提交 → `rebase -i` 压缩 → GitHub Pull Request 三策略合并

## 快速开始

需要 Node.js 20+：

```bash
npm install
npm run dev
```

开发服务器默认运行在 `http://localhost:5173/git-learning-game/`。

## 测试与部署

```bash
# 运行全部 22 项 Git 引擎与 12 关端到端单元测试
npm test

# 构建生产静态产物（已配置 base: '/git-learning-game/'）
npm run build
```

仓库内置 [.github/workflows/deploy.yml](.github/workflows/deploy.yml)：每次推送至 `main` 分支后，GitHub Actions 会自动执行测试、构建并部署至 GitHub Pages（在仓库 **Settings → Pages → Source** 中选择 **GitHub Actions** 即可启用）。
