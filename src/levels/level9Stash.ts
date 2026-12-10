import { isAncestor } from '../engine/dag';
import { createCommitNode } from '../engine/hash';
import type { GitRepoState } from '../engine/types';
import type { LevelDefinition } from './types';

function createInitialState(): GitRepoState {
  const c1 = createCommitNode({
    id: 'c1',
    message: 'init: production v1',
    parentIds: [],
    tree: {
      'bug.ts': 'export const fixed = false;',
      'feature.ts': '// base feature',
    },
    timestamp: 1,
  });
  const c2 = createCommitNode({
    id: 'c2',
    message: 'feat: start dashboard',
    parentIds: ['c1'],
    tree: {
      'bug.ts': 'export const fixed = false;',
      'feature.ts': 'export const dash = "v1";',
    },
    timestamp: 2,
  });

  return {
    initialized: true,
    // Uncommitted half-finished work on feature.ts!
    workingDir: {
      'bug.ts': 'export const fixed = false;',
      'feature.ts': 'export const dash = "v1";\nexport const chart = "WIP_UNFINISHED";',
    },
    stagingArea: { ...c2.tree },
    commits: { c1, c2 },
    branches: { main: 'c1', feature: 'c2' },
    head: { type: 'branch', ref: 'feature' },
    remotes: {},
    remoteTrackingBranches: {},
    remoteRepo: null,
    mergeState: null,
    rebaseState: null,
    stashes: [],
    reflog: [
      { commitId: 'c2', action: 'commit', message: 'feat: start dashboard', branchRef: 'feature', timestamp: 2 },
      { commitId: 'c1', action: 'commit (initial)', message: 'init: production v1', branchRef: 'main', timestamp: 1 },
    ],
    nextCommitSeq: 3,
  };
}

export const level9Stash: LevelDefinition = {
  id: 9,
  slug: 'stash-workflow',
  title: '临时储藏工作现场',
  subtitle: '使用 git stash push / pop 优雅切换任务，不再制造半成品提交',
  concepts: ['git stash push', 'git stash pop', '储藏栈 Stash Stack'],
  story:
    '你在 feature 分支刚写了一半 feature.ts（尚未提交），突然接到紧急通知要切回 main 修复 bug.ts！请先用 git stash 暂存现场，切到 main 提交修复，再切回 feature 弹出储藏继续开发。',
  conceptExplanation:
    '当你手头有未完成的修改又需要切分支处理急活时，git stash 会把当前工作区和暂存区的脏改动压入一个栈（stash@{0}）并把目录恢复干净；办完事切回原分支后运行 git stash pop 即可原样恢复现场。',
  hints: [
    '第 1 步：运行 `git stash push -m "wip chart"`（或简写 `git stash`）把未完成的 `feature.ts` 存入储藏栈。',
    '第 2 步：运行 `git switch main`，修改并提交 `bug.ts`：`edit bug.ts "export const fixed = true;"` → `git commit -am "fix: hotfix"`。',
    '第 3 步：运行 `git switch feature` 切回特性分支，再执行 `git stash pop` 找回你的 `WIP_UNFINISHED` 代码！',
  ],
  recommendedCommands: [
    'git stash push -m "wip chart"',
    'git switch main',
    'edit bug.ts "export const fixed = true;"',
    'git commit -am "fix: urgent bug"',
    'git switch feature',
    'git stash pop',
  ],
  showRemoteGraph: false,
  initialState: createInitialState,
  goals: [
    {
      id: 'stash-work',
      description: '使用 `git stash` 将未完成的 `feature.ts` 改动暂存到储藏栈',
      check: (state, history) =>
        (state.stashes?.length ?? 0) > 0 ||
        history.some((c) => /^git\s+stash(\s|$)/.test(c.trim())),
    },
    {
      id: 'hotfix-main',
      description: '切换到 `main` 分支修改 `bug.ts` 并提交紧急修复',
      check: (state) => {
        const mainTip = state.branches.main;
        if (!mainTip || mainTip === 'c1') return false;
        const node = state.commits[mainTip];
        return Boolean(
          node &&
            isAncestor(state.commits, 'c1', mainTip) &&
            node.tree['bug.ts'] !== state.commits.c1.tree['bug.ts'],
        );
      },
    },
    {
      id: 'restore-stash',
      description: '切回 `feature` 并运行 `git stash pop` 恢复未完成的 `feature.ts`',
      check: (state) =>
        state.head.type === 'branch' &&
        state.head.ref === 'feature' &&
        (state.stashes?.length ?? 0) === 0 &&
        Boolean(state.workingDir['feature.ts']?.includes('WIP_UNFINISHED')),
    },
  ],
};
