import { computeWorkspaceDiff } from '../engine/diff';
import { createCommitNode } from '../engine/hash';
import type { GitRepoState } from '../engine/types';
import type { LevelDefinition } from './types';

function createInitialState(): GitRepoState {
  const c1 = createCommitNode({
    id: 'c1',
    message: 'init: project',
    parentIds: [],
    tree: { 'app.ts': 'export const v = 1;' },
    timestamp: 1,
  });
  const c2 = createCommitNode({
    id: 'c2',
    message: 'feat: stable v1 release',
    parentIds: ['c1'],
    tree: { 'app.ts': 'export const v = 1;\nexport const stable = true;' },
    timestamp: 2,
  });
  const c3 = createCommitNode({
    id: 'c3',
    message: 'wip: accidental debug logs',
    parentIds: ['c2'],
    tree: {
      'app.ts': 'export const v = 1;\nexport const stable = true;\nconsole.log("DEBUG");',
      'debug.tmp': 'noisy temporary log',
    },
    timestamp: 3,
  });

  return {
    initialized: true,
    workingDir: { ...c3.tree },
    stagingArea: { ...c3.tree },
    commits: { c1, c2, c3 },
    branches: { main: 'c3' },
    head: { type: 'branch', ref: 'main' },
    remotes: {},
    remoteTrackingBranches: {},
    remoteRepo: null,
    mergeState: null,
    rebaseState: null,
    stashes: [],
    reflog: [
      { commitId: 'c3', action: 'commit', message: 'wip: accidental debug logs', branchRef: 'main', timestamp: 3 },
      { commitId: 'c2', action: 'commit', message: 'feat: stable v1 release', branchRef: 'main', timestamp: 2 },
      { commitId: 'c1', action: 'commit (initial)', message: 'init: project', branchRef: 'main', timestamp: 1 },
    ],
    nextCommitSeq: 4,
  };
}

export const level7Reset: LevelDefinition = {
  id: 7,
  slug: 'reset-modes',
  title: '时空回退：soft 与 hard',
  subtitle: '对比 git reset --soft 与 --hard 对三区（指针 / 暂存区 / 工作区）的不同影响',
  concepts: ['git reset --soft', 'git reset --hard', '三区回退边界'],
  story:
    '你不小心提交了包含调试日志 debug.tmp 的 c3。请先用 `git reset --soft HEAD~1` 观察“只移指针、保留暂存区改动”的效果，再用 `git reset --hard c2` 彻底清空脏改动回到干净的 c2！',
  conceptExplanation:
    'git reset 的三种模式逐层深入：--soft 仅移动 HEAD/分支指针（原改动留在暂存区，适合重新组织提交）；--mixed（默认）同时重置暂存区（改动退回工作区）；--hard 连工作区文件也强制覆盖对齐目标提交。',
  hints: [
    '第 1 步：运行 `git reset --soft HEAD~1`（或 `git reset --soft c2`），观察右侧三区面板中 `debug.tmp` 仍处于「暂存区 待提交」状态！',
    '第 2 步：运行 `git reset --hard c2`（或 `git reset --hard HEAD`），观察暂存区与工作区被彻底重置为 c2 快照，`debug.tmp` 消失！',
  ],
  recommendedCommands: ['git reset --soft HEAD~1', 'git status', 'git reset --hard c2'],
  showRemoteGraph: false,
  initialState: createInitialState,
  goals: [
    {
      id: 'soft-reset',
      description: '执行 `git reset --soft HEAD~1`（或 `c2`）软回退，观察改动停留在暂存区',
      check: (state) =>
        (state.reflog ?? []).some((r) => r.action === 'reset --soft' && r.commitId === 'c2'),
    },
    {
      id: 'hard-reset',
      description: '执行 `git reset --hard c2`（或 `HEAD`）硬回退彻底丢弃调试脏改动',
      check: (state) =>
        (state.reflog ?? []).some((r) => r.action === 'reset --hard' && r.commitId === 'c2'),
    },
    {
      id: 'clean-at-c2',
      description: '确认 `main` 停在 `c2` 且工作区/暂存区完全干净（不含 `debug.tmp`）',
      check: (state) =>
        state.branches.main === 'c2' &&
        computeWorkspaceDiff(state).isClean &&
        !('debug.tmp' in state.workingDir),
    },
  ],
};
