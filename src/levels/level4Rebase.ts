import { getCommitRange, isAncestor } from '../engine/dag';
import { createCommitNode } from '../engine/hash';
import type { GitRepoState } from '../engine/types';
import type { LevelDefinition } from './types';

function createInitialState(): GitRepoState {
  const c1 = createCommitNode({
    id: 'c1',
    message: 'init: base repo',
    parentIds: [],
    tree: {
      'docs.md': '# API Guide v1',
      'auth.ts': '// auth module',
    },
    timestamp: 1,
  });
  const c2 = createCommitNode({
    id: 'c2',
    message: 'docs: update API guide',
    parentIds: ['c1'],
    tree: {
      'docs.md': '# API Guide v2\nAdded authentication docs.',
      'auth.ts': '// auth module',
    },
    timestamp: 2,
  });
  const c3 = createCommitNode({
    id: 'c3',
    message: 'feat: implement login',
    parentIds: ['c1'],
    tree: {
      'docs.md': '# API Guide v1',
      'auth.ts': 'export function login() { return "ok"; }',
    },
    timestamp: 3,
  });
  const c4 = createCommitNode({
    id: 'c4',
    message: 'feat: implement logout',
    parentIds: ['c3'],
    tree: {
      'docs.md': '# API Guide v1',
      'auth.ts':
        'export function login() { return "ok"; }\nexport function logout() { return "bye"; }',
    },
    timestamp: 4,
  });

  return {
    initialized: true,
    workingDir: { ...c4.tree },
    stagingArea: { ...c4.tree },
    commits: { c1, c2, c3, c4 },
    branches: { main: 'c2', feature: 'c4' },
    head: { type: 'branch', ref: 'feature' },
    remotes: {},
    remoteTrackingBranches: {},
    remoteRepo: null,
    mergeState: null,
    rebaseState: null,
    nextCommitSeq: 5,
  };
}

function isRebasedLinearlyOntoC2(state: GitRepoState, tipId: string | null): boolean {
  if (!tipId || tipId === 'c2') return false;
  if (!isAncestor(state.commits, 'c2', tipId)) return false;
  const range = getCommitRange(state.commits, 'c2', tipId);
  if (range.length < 2) return false;
  if (range.some((n) => n.parentIds.length > 1)) return false;
  const tipNode = state.commits[tipId];
  return Boolean(tipNode?.tree['auth.ts']?.includes('logout'));
}

export const level4Rebase: LevelDefinition = {
  id: 4,
  slug: 'rebase-history',
  title: '变基整理提交历史',
  subtitle: '掌握 git rebase 重放提交，打造清爽的线性历史',
  concepts: ['git rebase', '历史重写 (c3\' / c4\')', '游离旧提交', 'Fast-Forward'],
  story:
    '你在 feature 分支上完成了 c3 和 c4，期间 main 推进到了 c2。请用 git rebase 将 feature 的提交重新“嫁接”到 main 最新提交 c2 之上，再切回 main 做一次优雅的快进合并！',
  conceptExplanation:
    'git rebase 并不是移动旧提交，而是按顺序把分支上的改动“重新播放”到目标基底之上，生成哈希与父指针全新的提交（c3\'、c4\'）；原来的 c3、c4 会变成不可达的游离节点（画布中以半透明虚线展示）。',
  hints: [
    '第 1 步：当前已在 feature 分支，直接执行 `git rebase main`（留意旧 c3/c4 变虚线，c2 后长出 c3\' → c4\'）。',
    '第 2 步：执行 `git switch main` 切回主分支。',
    '第 3 步：执行 `git merge feature`，此时 main 会触发 Fast-Forward 快进合并，零合并节点！',
  ],
  recommendedCommands: ['git rebase main', 'git switch main', 'git merge feature'],
  showRemoteGraph: false,
  initialState: createInitialState,
  goals: [
    {
      id: 'rebase-feature',
      description: '在 `feature` 上执行 `git rebase main`，线性重放 c3 与 c4 至 c2 之上',
      check: (state) => isRebasedLinearlyOntoC2(state, state.branches.feature),
    },
    {
      id: 'switch-to-main',
      description: '切回 `main` 分支（`git switch main`）',
      check: (state) => state.head.type === 'branch' && state.head.ref === 'main',
    },
    {
      id: 'ff-merge-main',
      description: '在 `main` 上执行 `git merge feature` 完成快进合并，保持纯线性历史',
      check: (state) =>
        state.branches.main !== null &&
        state.branches.main === state.branches.feature &&
        isRebasedLinearlyOntoC2(state, state.branches.main),
    },
  ],
};
