import { createCommitNode } from '../engine/hash';
import type { GitRepoState } from '../engine/types';
import type { LevelDefinition } from './types';

function createInitialState(): GitRepoState {
  const c1 = createCommitNode({
    id: 'c1',
    message: 'init: platform',
    parentIds: [],
    tree: {
      'README.md': '# GitCraft Platform',
      'search.ts': '// TODO: search',
    },
    timestamp: 1,
  });
  const c2 = createCommitNode({
    id: 'c2',
    message: 'feat: build search index',
    parentIds: ['c1'],
    tree: {
      'README.md': '# GitCraft Platform',
      'search.ts': 'export const index: string[] = [];',
    },
    timestamp: 2,
    author: 'You',
  });
  const c3 = createCommitNode({
    id: 'c3',
    message: 'feat: fuzzy search query',
    parentIds: ['c2'],
    tree: {
      'README.md': '# GitCraft Platform',
      'search.ts':
        'export const index: string[] = [];\nexport const search = (q: string) => q.trim();',
    },
    timestamp: 3,
    author: 'You',
  });
  const c4 = createCommitNode({
    id: 'c4',
    message: 'docs: teammate PR guide',
    parentIds: ['c1'],
    tree: {
      'README.md': '# GitCraft Platform\nTeam Pull Request Workflow',
      'search.ts': '// TODO: search',
    },
    timestamp: 4,
    author: 'Teammate',
  });

  const url = 'https://github.com/demo/gitcraft-pr.git';

  return {
    initialized: true,
    workingDir: { ...c3.tree },
    stagingArea: { ...c3.tree },
    commits: { c1, c2, c3 },
    branches: { main: 'c1', 'feature/search': 'c3' },
    head: { type: 'branch', ref: 'feature/search' },
    remotes: { origin: url },
    remoteTrackingBranches: { 'origin/main': 'c1' },
    remoteRepo: {
      name: 'origin',
      url,
      commits: { c1, c4 },
      branches: { main: 'c4' },
      defaultBranch: 'main',
      pullRequests: [],
      nextPrNumber: 1,
    },
    mergeState: null,
    rebaseState: null,
    stashes: [],
    reflog: [
      { commitId: 'c3', action: 'commit', message: 'feat: fuzzy search query', branchRef: 'feature/search', timestamp: 3 },
      { commitId: 'c2', action: 'commit', message: 'feat: build search index', branchRef: 'feature/search', timestamp: 2 },
      { commitId: 'c1', action: 'commit (initial)', message: 'init: platform', branchRef: 'main', timestamp: 1 },
    ],
    nextCommitSeq: 5,
  };
}

export const level12PullRequest: LevelDefinition = {
  id: 12,
  slug: 'github-pull-request',
  title: 'GitHub Pull Request 与三大合并策略',
  subtitle: '走完推送特性分支 → 创建 PR → 选择 Merge/Squash/Rebase 策略 → 拉取同步的团队协作闭环',
  concepts: ['Pull Request', 'Merge Commit', 'Squash and Merge', 'Rebase and Merge'],
  story:
    '你在 feature/search 分支完成了 c2 与 c3，远端 GitHub 的 main 已由队友推进至 c4。请推送特性分支、打开 GitHub PR 面板体验三种合并策略之一完成合并，再切回本地 main 拉取最终结果！',
  conceptExplanation:
    'GitHub PR 提供三种经典合并策略：① Merge Commit 保留分支分叉轨迹并产生双父节点；② Squash and Merge 将 PR 所有提交压缩成 1 个干净提交追加到 main；③ Rebase and Merge 将 PR 提交逐条线性重放到 main 顶端。',
  hints: [
    '第 1 步：输入 `git push -u origin feature/search` 将本地特性分支推送到 GitHub。',
    '第 2 步：点击右侧「远程 GitHub 仓库」标题栏上的 **Pull Requests** 按钮（或运行 `gh pr create --title "feat: search"`），在弹窗中对比并任选 Merge / Squash / Rebase 策略合并 PR！',
    '第 3 步：执行 `git switch main` 与 `git pull origin main`，让本地 main 与 GitHub 远端完全对齐！',
  ],
  recommendedCommands: [
    'git push -u origin feature/search',
    'gh pr create --title "feat: fuzzy search"',
    'gh pr merge 1 --squash',
    'git switch main',
    'git pull origin main',
  ],
  showRemoteGraph: true,
  initialState: createInitialState,
  goals: [
    {
      id: 'push-feature-branch',
      description: '执行 `git push -u origin feature/search` 推送特性分支至 GitHub',
      check: (state) => Boolean(state.remoteRepo?.branches['feature/search']),
    },
    {
      id: 'merge-github-pr',
      description: '在 GitHub PR 面板（或 `gh pr`）创建并合并 `feature/search → main`（三策略任选）',
      check: (state) =>
        Boolean(
          state.remoteRepo?.pullRequests?.some(
            (pr) =>
              pr.status === 'merged' &&
              pr.sourceBranch === 'feature/search' &&
              pr.targetBranch === 'main',
          ),
        ),
    },
    {
      id: 'sync-local-main',
      description: '切回本地 `main` 并运行 `git pull origin main` 同步合并结果',
      check: (state) => {
        const localMain = state.branches.main;
        const remoteMain = state.remoteRepo?.branches.main;
        if (!localMain || !remoteMain) return false;
        return (
          state.head.type === 'branch' &&
          state.head.ref === 'main' &&
          localMain === remoteMain &&
          Boolean(state.commits[localMain]?.tree['search.ts']?.includes('export const search'))
        );
      },
    },
  ],
};
