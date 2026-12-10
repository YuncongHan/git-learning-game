import { isAncestor } from '../engine/dag';
import { createCommitNode } from '../engine/hash';
import type { GitRepoState } from '../engine/types';
import type { LevelDefinition } from './types';

function createInitialState(): GitRepoState {
  const c1 = createCommitNode({
    id: 'c1',
    message: 'init: core app',
    parentIds: [],
    tree: {
      'app.ts': 'export const version = "1.0";',
      'security.ts': 'export const safe = false;',
    },
    timestamp: 1,
  });
  const c2 = createCommitNode({
    id: 'c2',
    message: 'feat: homepage ui',
    parentIds: ['c1'],
    tree: {
      'app.ts': 'export const version = "1.1";',
      'security.ts': 'export const safe = false;',
    },
    timestamp: 2,
  });
  const c3 = createCommitNode({
    id: 'c3',
    message: 'wip: experimental plugin',
    parentIds: ['c1'],
    tree: {
      'app.ts': 'export const version = "1.0";',
      'security.ts': 'export const safe = false;',
      'experiment.ts': '// unstable experimental feature',
    },
    timestamp: 3,
  });
  const c4 = createCommitNode({
    id: 'c4',
    message: 'fix: urgent security patch',
    parentIds: ['c3'],
    tree: {
      'app.ts': 'export const version = "1.0";',
      'security.ts': 'export const safe = true;',
      'experiment.ts': '// unstable experimental feature',
    },
    timestamp: 4,
  });

  return {
    initialized: true,
    workingDir: { ...c2.tree },
    stagingArea: { ...c2.tree },
    commits: { c1, c2, c3, c4 },
    branches: { main: 'c2', hotfix: 'c4' },
    head: { type: 'branch', ref: 'main' },
    remotes: {},
    remoteTrackingBranches: {},
    remoteRepo: null,
    mergeState: null,
    rebaseState: null,
    stashes: [],
    reflog: [
      { commitId: 'c2', action: 'commit', message: 'feat: homepage ui', branchRef: 'main', timestamp: 2 },
      { commitId: 'c1', action: 'commit (initial)', message: 'init: core app', branchRef: 'main', timestamp: 1 },
    ],
    nextCommitSeq: 5,
  };
}

export const level6CherryPick: LevelDefinition = {
  id: 6,
  slug: 'cherry-pick',
  title: '精准摘取单个提交',
  subtitle: '使用 git cherry-pick 只搬运所需补丁，避免带入未完成代码',
  concepts: ['git cherry-pick', '差异补丁重放', '新 Commit 哈希'],
  story:
    'hotfix 分支上包含未完成的实验代码 c3（experiment.ts）和紧急安全补丁 c4（security.ts）。请留在 main 分支，用 git cherry-pick 仅把 c4 的安全修复精准摘取到 main 上！',
  conceptExplanation:
    'git cherry-pick <commit> 会提取目标提交相对于其父提交的改动补丁，在当前分支顶端重放并生成一个全新的提交（c4\'），既不合并整个分支，也不会携带该分支上游的其他提交。',
  hints: [
    '当前已在 main 分支，不要使用 `git merge hotfix`（那会把未完成的 experiment.ts 也合并进来）。',
    '直接执行 `git cherry-pick c4`，观察右侧画布出现虚线溯源箭头与新节点 `c4\'`！',
  ],
  recommendedCommands: ['git cherry-pick c4', 'git log --oneline', 'cat security.ts'],
  showRemoteGraph: false,
  initialState: createInitialState,
  goals: [
    {
      id: 'cherry-pick-c4',
      description: '在 `main` 分支执行 `git cherry-pick c4` 摘取安全补丁到 `main`',
      check: (state) => {
        const mainTip = state.branches.main;
        if (!mainTip || mainTip === 'c2') return false;
        const node = state.commits[mainTip];
        return Boolean(
          node &&
            isAncestor(state.commits, 'c2', mainTip) &&
            node.tree['security.ts']?.includes('safe = true'),
        );
      },
    },
    {
      id: 'exclude-experiment',
      description: '确认 `main` 分支保持纯净（不含 `experiment.ts` 且非整分支合并）',
      check: (state) => {
        const mainTip = state.branches.main;
        if (!mainTip || mainTip === 'c2') return false;
        const node = state.commits[mainTip];
        return Boolean(
          node &&
            node.parentIds.length === 1 &&
            !('experiment.ts' in node.tree) &&
            node.tree['security.ts']?.includes('safe = true'),
        );
      },
    },
  ],
};
