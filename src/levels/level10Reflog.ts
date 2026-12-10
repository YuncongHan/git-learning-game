import { createCommitNode } from '../engine/hash';
import type { GitRepoState } from '../engine/types';
import type { LevelDefinition } from './types';

function createInitialState(): GitRepoState {
  const c1 = createCommitNode({
    id: 'c1',
    message: 'init: finance app',
    parentIds: [],
    tree: { 'README.md': '# Finance App' },
    timestamp: 1,
  });
  const c2 = createCommitNode({
    id: 'c2',
    message: 'feat: payment gateway',
    parentIds: ['c1'],
    tree: {
      'README.md': '# Finance App',
      'payment.ts': 'export const pay = () => "charged";',
    },
    timestamp: 2,
  });
  const c3 = createCommitNode({
    id: 'c3',
    message: 'feat: invoice pdf exporter',
    parentIds: ['c2'],
    tree: {
      'README.md': '# Finance App',
      'payment.ts': 'export const pay = () => "charged";',
      'invoice.ts': 'export const exportPdf = () => "invoice.pdf";',
    },
    timestamp: 3,
  });

  return {
    initialized: true,
    workingDir: { ...c1.tree },
    stagingArea: { ...c1.tree },
    commits: { c1, c2, c3 },
    // Oops! Someone accidentally reset --hard to c1, stranding c2 and c3!
    branches: { main: 'c1' },
    head: { type: 'branch', ref: 'main' },
    remotes: {},
    remoteTrackingBranches: {},
    remoteRepo: null,
    mergeState: null,
    rebaseState: null,
    stashes: [],
    reflog: [
      {
        commitId: 'c1',
        action: 'reset --hard',
        message: 'moving to c1 (手滑误回退!)',
        branchRef: 'main',
        timestamp: 4,
      },
      {
        commitId: 'c3',
        action: 'commit',
        message: 'feat: invoice pdf exporter',
        branchRef: 'main',
        timestamp: 3,
      },
      {
        commitId: 'c2',
        action: 'commit',
        message: 'feat: payment gateway',
        branchRef: 'main',
        timestamp: 2,
      },
      {
        commitId: 'c1',
        action: 'commit (initial)',
        message: 'init: finance app',
        branchRef: 'main',
        timestamp: 1,
      },
    ],
    nextCommitSeq: 4,
  };
}

export const level10Reflog: LevelDefinition = {
  id: 10,
  slug: 'reflog-rescue',
  title: 'Reflog 拯救“丢失”提交',
  subtitle: '理解 Git 对象不可变性，用 git reflog 找回误 reset --hard 的提交',
  concepts: ['git reflog', 'HEAD@{1}', '孤立提交复活'],
  story:
    '大事不好！刚才有人手滑执行了 `git reset --hard c1`，把刚写好的支付模块 c2 和发票导出 c3 全部“清掉了”（右侧画布中已变成半透明游离节点）。请用 `git reflog` 找到历史指针并救回 c3！',
  conceptExplanation:
    '只要提交过，Commit 对象就会安静地留在 Git 对象库中直到垃圾回收。本地 `git reflog` 记录了 HEAD 每一次移动的轨迹（HEAD@{0}、HEAD@{1}...），哪怕分支指针回退了，仍可直接 `git reset --hard c3` 或 `HEAD@{1}` 瞬间满血复活！',
  hints: [
    '第 1 步：运行 `git reflog` 查看 HEAD 的历次移动记录，你会看到 `HEAD@{1}` 正是指向 `c3`！',
    '第 2 步：运行 `git reset --hard c3`（或 `git reset --hard HEAD@{1}`），看着 c2 与 c3 重新点亮、`payment.ts` 和 `invoice.ts` 全部回归！',
  ],
  recommendedCommands: ['git reflog', 'git reset --hard HEAD@{1}', 'ls'],
  showRemoteGraph: false,
  initialState: createInitialState,
  goals: [
    {
      id: 'inspect-reflog',
      description: '运行 `git reflog` 查看 HEAD 引用变更日志，定位 `c3`（`HEAD@{1}`）',
      check: (state, history) =>
        history.some((c) => /^git\s+reflog\b/.test(c.trim())) || state.branches.main === 'c3',
    },
    {
      id: 'recover-c3',
      description: '使用 `git reset --hard c3`（或 `HEAD@{1}`）成功复活 `c3` 与全部代码',
      check: (state) =>
        state.branches.main === 'c3' &&
        'payment.ts' in state.workingDir &&
        'invoice.ts' in state.workingDir,
    },
  ],
};
