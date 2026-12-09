import { isAncestor } from '../engine/dag';
import { createCommitNode } from '../engine/hash';
import type { GitRepoState } from '../engine/types';
import type { LevelDefinition } from './types';

export const LEVEL5_REMOTE_URL = 'https://github.com/demo/git-game.git';

function createInitialState(): GitRepoState {
  const c1 = createCommitNode({
    id: 'c1',
    message: 'init: bootstrap project',
    parentIds: [],
    tree: {
      'README.md': '# GitCraft',
      'ui.tsx': '// initial ui',
    },
    timestamp: 1,
    author: 'You',
  });
  const c2 = createCommitNode({
    id: 'c2',
    message: 'feat: build SVG DAG canvas',
    parentIds: ['c1'],
    tree: {
      'README.md': '# GitCraft',
      'ui.tsx': 'export const Graph = () => "<svg/>";',
    },
    timestamp: 2,
    author: 'You',
  });
  const c3 = createCommitNode({
    id: 'c3',
    message: 'docs: teammate updates README',
    parentIds: ['c1'],
    tree: {
      'README.md': '# GitCraft\n交互式 Git & GitHub 学习小游戏',
      'ui.tsx': '// initial ui',
    },
    timestamp: 3,
    author: 'Teammate',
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
    remoteRepo: {
      name: 'origin',
      url: LEVEL5_REMOTE_URL,
      commits: { c1, c3 },
      branches: { main: 'c3' },
      defaultBranch: 'main',
    },
    mergeState: null,
    rebaseState: null,
    nextCommitSeq: 4,
  };
}

export const level5Remote: LevelDefinition = {
  id: 5,
  slug: 'remote-sync',
  title: '关联远程与推送拉取',
  subtitle: '打通本地仓库、origin/main 跟踪分支与远程 GitHub 同步全链路',
  concepts: ['git remote add', 'origin/main', 'non-fast-forward 拒绝', 'git pull / push'],
  story:
    `你在本地提交了 c2，而队友已经向 GitHub 仓库（${LEVEL5_REMOTE_URL}）推送了 c3！请先关联远程 origin，感受远程领先时 push 被拒绝，再通过 pull 同步队友提交并最终 push 上去。`,
  conceptExplanation:
    '本地仓库通过远程跟踪分支（如 origin/main）记录“上次联网时看到的远程状态”。若远程已有本地不包含的新提交，直接 git push 会被拒绝（保护远程历史）；需要先 git pull（等价于 fetch + merge/rebase）整合后再推送。',
  hints: [
    `第 1 步：运行 \`git remote add origin ${LEVEL5_REMOTE_URL}\` 关联远程 GitHub 仓库。`,
    '第 2 步：（可选体验）试一下直接 `git push origin main` 会看到真实的 non-fast-forward 拒绝提示！接着运行 `git pull origin main`（或 `git pull --rebase origin main`）拉取并整合队友的 c3。',
    '第 3 步：运行 `git push -u origin main` 将整合后的提交推送至 GitHub，观察上下两棵提交树完全同步！',
  ],
  recommendedCommands: [
    `git remote add origin ${LEVEL5_REMOTE_URL}`,
    'git push origin main',
    'git pull origin main',
    'git push -u origin main',
  ],
  showRemoteGraph: true,
  initialState: createInitialState,
  goals: [
    {
      id: 'add-origin',
      description: '使用 `git remote add origin <url>` 关联远程仓库',
      check: (state) => Boolean(state.remotes.origin),
    },
    {
      id: 'pull-remote',
      description: '使用 `git pull origin main` 拉取并整合队友提交 `c3`',
      check: (state) => {
        const mainTip = state.branches.main;
        if (!mainTip || !state.commits.c3) return false;
        const node = state.commits[mainTip];
        return (
          isAncestor(state.commits, 'c3', mainTip) &&
          Boolean(node?.tree['ui.tsx']?.includes('Graph'))
        );
      },
    },
    {
      id: 'push-synced',
      description: '使用 `git push` 将完整历史推送到 GitHub，实现本地与远端完全对齐',
      check: (state) => {
        const localMain = state.branches.main;
        const remoteMain = state.remoteRepo?.branches.main;
        const trackingMain = state.remoteTrackingBranches['origin/main'];
        if (!localMain || !remoteMain || !state.remoteRepo) return false;
        return (
          localMain === remoteMain &&
          trackingMain === localMain &&
          isAncestor(state.remoteRepo.commits, 'c3', remoteMain) &&
          Boolean(state.remoteRepo.commits[remoteMain]?.tree['ui.tsx']?.includes('Graph'))
        );
      },
    },
  ],
};
