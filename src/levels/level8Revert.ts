import { isAncestor } from '../engine/dag';
import { createCommitNode } from '../engine/hash';
import type { GitRepoState } from '../engine/types';
import type { LevelDefinition } from './types';

function createInitialState(): GitRepoState {
  const c1 = createCommitNode({
    id: 'c1',
    message: 'init: api server',
    parentIds: [],
    tree: {
      'service.ts': 'export const status = "ok";',
      'README.md': '# API Server v1',
    },
    timestamp: 1,
  });
  const c2 = createCommitNode({
    id: 'c2',
    message: 'feat: broken cache layer',
    parentIds: ['c1'],
    tree: {
      'service.ts': 'export const status = "BROKEN_CACHE_BUG";',
      'README.md': '# API Server v1',
    },
    timestamp: 2,
  });
  const c3 = createCommitNode({
    id: 'c3',
    message: 'docs: update API guide',
    parentIds: ['c2'],
    tree: {
      'service.ts': 'export const status = "BROKEN_CACHE_BUG";',
      'README.md': '# API Server v1\nUpdated API guide.',
    },
    timestamp: 3,
  });

  const url = 'https://github.com/demo/api-server.git';

  return {
    initialized: true,
    workingDir: { ...c3.tree },
    stagingArea: { ...c3.tree },
    commits: { c1, c2, c3 },
    branches: { main: 'c3' },
    head: { type: 'branch', ref: 'main' },
    remotes: { origin: url },
    remoteTrackingBranches: { 'origin/main': 'c3' },
    remoteRepo: {
      name: 'origin',
      url,
      commits: { c1, c2, c3 },
      branches: { main: 'c3' },
      defaultBranch: 'main',
    },
    mergeState: null,
    rebaseState: null,
    stashes: [],
    reflog: [
      { commitId: 'c3', action: 'commit', message: 'docs: update API guide', branchRef: 'main', timestamp: 3 },
      { commitId: 'c2', action: 'commit', message: 'feat: broken cache layer', branchRef: 'main', timestamp: 2 },
      { commitId: 'c1', action: 'commit (initial)', message: 'init: api server', branchRef: 'main', timestamp: 1 },
    ],
    nextCommitSeq: 4,
  };
}

export const level8Revert: LevelDefinition = {
  id: 8,
  slug: 'revert-commit',
  title: '安全撤销公共提交',
  subtitle: '使用 git revert 新增反向提交，在不改写公共历史的前提下回滚 Bug',
  concepts: ['git revert', '反向补丁', '公共分支安全推送'],
  story:
    'main（c1 → c2 → c3）已经推送到远端 GitHub！线上发现 c2 引入了缓存 Bug，但 c3 是正常的文档更新。请使用 git revert 精准抵消 c2 的改动，并将新提交安全推送到远端！',
  conceptExplanation:
    '对已经推送到共享远程分支的提交，严禁使用 reset 改写历史（否则会导致团队历史分叉、push 被拒）。git revert 会计算目标提交的“逆向补丁”并生成全新提交向前推进，既保留历史完整又可直接 fast-forward 推送。',
  hints: [
    '第 1 步：运行 `git revert c2`，观察 Git 自动生成反向提交 `c4`，`service.ts` 恢复为 `"ok"` 而 `c3` 的文档修改完好保留！',
    '第 2 步：运行 `git push origin main`，体验无需强制推送就能顺利同步到 GitHub 远端！',
  ],
  recommendedCommands: ['git revert c2', 'cat service.ts', 'git push origin main'],
  showRemoteGraph: true,
  initialState: createInitialState,
  goals: [
    {
      id: 'revert-c2',
      description: '使用 `git revert c2` 创建反向提交修复 `service.ts` 且保留 `c3` 文档',
      check: (state) => {
        const mainTip = state.branches.main;
        if (!mainTip || mainTip === 'c3') return false;
        const node = state.commits[mainTip];
        return Boolean(
          node &&
            isAncestor(state.commits, 'c3', mainTip) &&
            node.tree['service.ts']?.includes('"ok"') &&
            node.tree['README.md']?.includes('Updated API guide'),
        );
      },
    },
    {
      id: 'push-revert',
      description: '执行 `git push origin main` 将撤销提交安全同步至 GitHub 远端',
      check: (state) => {
        const localMain = state.branches.main;
        const remoteMain = state.remoteRepo?.branches.main;
        if (!localMain || !remoteMain || localMain === 'c3') return false;
        return (
          localMain === remoteMain &&
          Boolean(state.remoteRepo?.commits[remoteMain]?.tree['service.ts']?.includes('"ok"'))
        );
      },
    },
  ],
};
