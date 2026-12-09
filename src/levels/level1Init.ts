import type { GitRepoState } from '../engine/types';
import type { LevelDefinition } from './types';

function createInitialState(): GitRepoState {
  return {
    initialized: false,
    workingDir: {
      'README.md': '# GitCraft\n欢迎开启你的第一段 Git 旅程！',
      'index.html': '<!doctype html>\n<h1>Hello Git</h1>',
    },
    stagingArea: {},
    commits: {},
    branches: {},
    head: { type: 'branch', ref: 'main' },
    remotes: {},
    remoteTrackingBranches: {},
    remoteRepo: null,
    mergeState: null,
    rebaseState: null,
    nextCommitSeq: 1,
  };
}

export const level1Init: LevelDefinition = {
  id: 1,
  slug: 'init-commit',
  title: '初始化与首次提交',
  subtitle: '认识工作区、暂存区与版本库的三区流转',
  concepts: ['git init', '工作区 Working Dir', '暂存区 Staging Area', 'git commit'],
  story:
    '当前文件夹里已经有 README.md 和 index.html 两个文件，但还不是 Git 仓库。请初始化仓库，将它们加入暂存区，并创建你的第一个 Commit 快照！',
  conceptExplanation:
    'Git 通过“三棵树”管理文件：工作区（你直接编辑的文件）→ 暂存区/Index（准备打包进下次提交的草稿箱，由 git add 更新）→ 版本库（由 git commit 永久定格的历史快照 DAG）。',
  hints: [
    '第 1 步：输入 `git init` 初始化本地仓库（观察右侧画布出现 unborn 分支 main 与 HEAD 指针）。',
    '第 2 步：输入 `git add .` 将全部文件加入暂存区（观察右下角文件进入 Staging Area）。',
    '第 3 步：输入 `git commit -m "first commit"` 生成首个提交节点 c1！',
  ],
  recommendedCommands: ['git init', 'git status', 'git add .', 'git commit -m "init project"'],
  showRemoteGraph: false,
  initialState: createInitialState,
  goals: [
    {
      id: 'init-repo',
      description: '使用 `git init` 初始化本地 Git 仓库',
      check: (state) => state.initialized,
    },
    {
      id: 'stage-files',
      description: '使用 `git add` 将工作区的 2 个文件加入暂存区',
      check: (state) =>
        state.initialized &&
        'README.md' in state.stagingArea &&
        'index.html' in state.stagingArea,
    },
    {
      id: 'first-commit',
      description: '使用 `git commit -m "..."` 创建首次提交（c1）',
      check: (state) => {
        const mainTip = state.branches.main;
        if (!mainTip || !state.commits[mainTip]) return false;
        const tree = state.commits[mainTip].tree;
        return 'README.md' in tree && 'index.html' in tree;
      },
    },
  ],
};
