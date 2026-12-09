import { isAncestor } from '../engine/dag';
import { createCommitNode } from '../engine/hash';
import type { GitRepoState } from '../engine/types';
import type { LevelDefinition } from './types';

function createInitialState(): GitRepoState {
  const c1 = createCommitNode({
    id: 'c1',
    message: 'init: add default config',
    parentIds: [],
    tree: {
      'config.json': '{\n  "app": "GitCraft",\n  "theme": "system"\n}',
      'README.md': '# GitCraft',
    },
    timestamp: 1,
  });
  const c2 = createCommitNode({
    id: 'c2',
    message: 'chore: use light theme on main',
    parentIds: ['c1'],
    tree: {
      'config.json': '{\n  "app": "GitCraft",\n  "theme": "light"\n}',
      'README.md': '# GitCraft',
    },
    timestamp: 2,
  });
  const c3 = createCommitNode({
    id: 'c3',
    message: 'feat: use dark theme on feature',
    parentIds: ['c1'],
    tree: {
      'config.json': '{\n  "app": "GitCraft",\n  "theme": "dark"\n}',
      'README.md': '# GitCraft',
    },
    timestamp: 3,
  });

  return {
    initialized: true,
    workingDir: { ...c2.tree },
    stagingArea: { ...c2.tree },
    commits: { c1, c2, c3 },
    branches: { main: 'c2', feature: 'c3' },
    head: { type: 'branch', ref: 'main' },
    remotes: {},
    remoteTrackingBranches: {},
    remoteRepo: null,
    mergeState: null,
    rebaseState: null,
    nextCommitSeq: 4,
  };
}

function hasCompletedMerge(state: GitRepoState): boolean {
  const mainTip = state.branches.main;
  if (!mainTip || state.mergeState !== null) return false;
  const node = state.commits[mainTip];
  if (!node || node.parentIds.length < 2) return false;
  return (
    isAncestor(state.commits, 'c2', mainTip) &&
    isAncestor(state.commits, 'c3', mainTip)
  );
}

export const level3Merge: LevelDefinition = {
  id: 3,
  slug: 'merge-conflict',
  title: '分支合并与冲突感知',
  subtitle: '体验三方合并（3-way merge）、冲突标记与双父节点合并提交',
  concepts: ['git merge', 'LCA 公共祖先', '冲突标记 <<<<<<<', 'Merge Commit'],
  story:
    'main（c2）和 feature（c3）从共同祖先 c1 分叉后，同时修改了 config.json 中的 theme 字段！请在 main 分支合并 feature，直面并解决合并冲突，最终生成双父节点合并提交。',
  conceptExplanation:
    '三方合并会对比「共同祖先 Base (c1)」「当前分支 Ours (c2)」「目标分支 Theirs (c3)」。若双方对同一文件做出了不同修改，Git 会暂停合并并在文件中写入冲突标记，交由人类裁决后再通过 git add + git commit 收尾。',
  hints: [
    '第 1 步：当前已在 main 分支，直接执行 `git merge feature` 触发冲突。',
    '第 2 步：点击右侧工作区标红的 `config.json` 打开「冲突解决面板」任选方案（或在终端输入 `resolve config.json --theirs`）。',
    '第 3 步：依次执行 `git add config.json` 与 `git commit -m "merge feature"` 生成合并节点 c4！',
  ],
  recommendedCommands: [
    'git merge feature',
    'cat config.json',
    'resolve config.json --theirs',
    'git add config.json',
    'git commit -m "merge: resolve theme conflict"',
  ],
  showRemoteGraph: false,
  initialState: createInitialState,
  goals: [
    {
      id: 'trigger-merge',
      description: '在 `main` 分支运行 `git merge feature` 触发冲突检测',
      check: (state) => state.mergeState !== null || hasCompletedMerge(state),
    },
    {
      id: 'resolve-and-stage',
      description: '解决 `config.json` 冲突并运行 `git add config.json` 暂存',
      check: (state) =>
        hasCompletedMerge(state) ||
        Boolean(state.mergeState?.conflicts['config.json']?.resolved),
    },
    {
      id: 'complete-merge-commit',
      description: '运行 `git commit` 完成合并，在 DAG 中生成双父节点合并提交',
      check: (state) => hasCompletedMerge(state),
    },
  ],
};
