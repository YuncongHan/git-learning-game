import { isAncestor } from '../engine/dag';
import { createCommitNode } from '../engine/hash';
import type { GitRepoState } from '../engine/types';
import type { LevelDefinition } from './types';

function createInitialState(): GitRepoState {
  const c1 = createCommitNode({
    id: 'c1',
    message: 'init: project scaffold',
    parentIds: [],
    tree: { 'README.md': '# GitCraft App' },
    timestamp: 1,
  });
  const c2 = createCommitNode({
    id: 'c2',
    message: 'feat: add landing page',
    parentIds: ['c1'],
    tree: {
      'README.md': '# GitCraft App',
      'index.html': '<h1>Landing Page</h1>',
    },
    timestamp: 2,
  });

  return {
    initialized: true,
    workingDir: { ...c2.tree },
    stagingArea: { ...c2.tree },
    commits: { c1, c2 },
    branches: { main: 'c2' },
    head: { type: 'branch', ref: 'main' },
    remotes: {},
    remoteTrackingBranches: {},
    remoteRepo: null,
    mergeState: null,
    rebaseState: null,
    nextCommitSeq: 3,
  };
}

export const level2Branch: LevelDefinition = {
  id: 2,
  slug: 'branch-switch',
  title: '分支创建与切换',
  subtitle: '理解分支只是轻量指针，HEAD 决定当前工作上下文',
  concepts: ['git branch', 'git switch', 'git checkout', 'HEAD 指针'],
  story:
    '为了不影响稳定的 main 分支，请创建一个名为 feature 的新分支，将 HEAD 切换过去，修改或新建一个文件并提交，观察两条分支指针如何分道扬镳！',
  conceptExplanation:
    '在 Git 中，分支并不是代码目录的完整拷贝，而仅仅是一个指向某个 Commit 节点的轻量级可移动指针；HEAD 则是指向“当前所在分支”的指针（HEAD → feature → c3）。',
  hints: [
    '第 1 步：输入 `git switch -c feature`（或分两步 `git branch feature` + `git switch feature`）。',
    '第 2 步：在工作区改动文件——比如输入 `echo "console.log(1)" > app.js`（或直接点右侧工作区的「新建/编辑文件」按钮）。',
    '第 3 步：执行 `git add .` 和 `git commit -m "feat: add app"` 完成新分支上的首次提交！',
  ],
  recommendedCommands: [
    'git switch -c feature',
    'echo "console.log(\'hi\')" > app.js',
    'git add .',
    'git commit -m "feat: add app.js"',
  ],
  showRemoteGraph: false,
  initialState: createInitialState,
  goals: [
    {
      id: 'create-feature',
      description: '创建名为 `feature` 的新分支',
      check: (state) => 'feature' in state.branches,
    },
    {
      id: 'switch-feature',
      description: '将 `HEAD` 指针切换到 `feature` 分支',
      check: (state) => state.head.type === 'branch' && state.head.ref === 'feature',
    },
    {
      id: 'commit-on-feature',
      description: '在 `feature` 分支上产生至少 1 个新提交（领先于 `main`）',
      check: (state) => {
        const mainTip = state.branches.main;
        const featTip = state.branches.feature;
        if (!mainTip || !featTip || mainTip === featTip) return false;
        return isAncestor(state.commits, mainTip, featTip);
      },
    },
  ],
};
