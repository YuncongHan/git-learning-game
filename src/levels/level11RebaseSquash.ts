import { createCommitNode } from '../engine/hash';
import type { GitRepoState } from '../engine/types';
import type { LevelDefinition } from './types';

function createInitialState(): GitRepoState {
  const c1 = createCommitNode({
    id: 'c1',
    message: 'init: design system',
    parentIds: [],
    tree: { 'modal.tsx': '// placeholder' },
    timestamp: 1,
  });
  const c2 = createCommitNode({
    id: 'c2',
    message: 'wip: draft modal layout',
    parentIds: ['c1'],
    tree: { 'modal.tsx': 'export const Modal = () => "draft";' },
    timestamp: 2,
  });
  const c3 = createCommitNode({
    id: 'c3',
    message: 'fix: typo in modal',
    parentIds: ['c2'],
    tree: { 'modal.tsx': 'export const Modal = () => "modal";' },
    timestamp: 3,
  });
  const c4 = createCommitNode({
    id: 'c4',
    message: 'style: format modal code',
    parentIds: ['c3'],
    tree: { 'modal.tsx': 'export const Modal = () => "<div className=modal/>";' },
    timestamp: 4,
  });

  return {
    initialized: true,
    workingDir: { ...c4.tree },
    stagingArea: { ...c4.tree },
    commits: { c1, c2, c3, c4 },
    branches: { main: 'c1', feature: 'c4' },
    head: { type: 'branch', ref: 'feature' },
    remotes: {},
    remoteTrackingBranches: {},
    remoteRepo: null,
    mergeState: null,
    rebaseState: null,
    stashes: [],
    reflog: [
      { commitId: 'c4', action: 'commit', message: 'style: format modal code', branchRef: 'feature', timestamp: 4 },
      { commitId: 'c3', action: 'commit', message: 'fix: typo in modal', branchRef: 'feature', timestamp: 3 },
      { commitId: 'c2', action: 'commit', message: 'wip: draft modal layout', branchRef: 'feature', timestamp: 2 },
      { commitId: 'c1', action: 'commit (initial)', message: 'init: design system', branchRef: 'main', timestamp: 1 },
    ],
    nextCommitSeq: 5,
  };
}

export const level11RebaseSquash: LevelDefinition = {
  id: 11,
  slug: 'rebase-squash',
  title: '交互式变基压缩提交',
  subtitle: '使用 git rebase -i 将零碎 WIP 提交压缩（Squash）为整洁的单个提交',
  concepts: ['git rebase -i', 'pick / squash / fixup', '整理干净提交史'],
  story:
    '你在 feature 分支上产生了 3 个零碎提交（c2 wip、c3 fix typo、c4 style）。在提 PR 之前，请使用交互式变基 `git rebase -i main` 把这 3 个提交压缩合并成 1 个语义清晰的完整提交！',
  conceptExplanation:
    '交互式变基（git rebase -i <base>）允许你逐条编排提交：pick 保留、squash 合并到上一条并整合消息、fixup 静默吸收改动、drop 丢弃。压缩后旧提交成为游离节点，新提交浓缩了全部最终代码改动。',
  hints: [
    '方式 A（可视化交互推荐）：输入 `git rebase -i main` 打开交互式变基弹窗 → 将 c3 与 c4 切换为 `squash`（或点击「一键全部压缩为 1 个提交」）→ 点击「执行变基压缩」！',
    '方式 B（终端快捷命令）：直接运行 `git rebase --squash main -m "feat: add Modal component"` 一步完成压缩！',
  ],
  recommendedCommands: [
    'git rebase -i main',
    'git rebase --squash main -m "feat: add Modal component"',
    'git log --oneline',
  ],
  showRemoteGraph: false,
  initialState: createInitialState,
  goals: [
    {
      id: 'squash-into-one',
      description: '将 `feature` 上的 3 个提交（c2/c3/c4）压缩为直接基于 `c1` 的 1 个干净提交',
      check: (state) => {
        const tip = state.branches.feature;
        if (!tip || tip === 'c1' || tip === 'c4') return false;
        const node = state.commits[tip];
        return Boolean(
          node &&
            node.parentIds.length === 1 &&
            node.parentIds[0] === 'c1' &&
            (node.squashedFrom?.length ?? 0) >= 2,
        );
      },
    },
    {
      id: 'preserve-final-code',
      description: '确认压缩后的新提交完整保留了最终 `modal.tsx` 代码改动',
      check: (state) => {
        const tip = state.branches.feature;
        if (!tip) return false;
        const node = state.commits[tip];
        return Boolean(
          node &&
            node.parentIds[0] === 'c1' &&
            node.tree['modal.tsx']?.includes('className=modal'),
        );
      },
    },
  ],
};
