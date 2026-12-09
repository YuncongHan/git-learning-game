import { createCommitNode } from '../engine/hash';
import type { GitRepoState } from '../engine/types';
import type { LevelDefinition } from './types';

function createSandboxState(): GitRepoState {
  const c1 = createCommitNode({
    id: 'c1',
    message: 'init: sandbox repository',
    parentIds: [],
    tree: {
      'README.md': '# GitCraft Sandbox\n自由实验所有 Git 指令！',
      'main.ts': 'export const version = "1.0.0";',
    },
    timestamp: 1,
  });

  return {
    initialized: true,
    workingDir: { ...c1.tree },
    stagingArea: { ...c1.tree },
    commits: { c1 },
    branches: { main: 'c1' },
    head: { type: 'branch', ref: 'main' },
    remotes: { origin: 'https://github.com/demo/sandbox.git' },
    remoteTrackingBranches: { 'origin/main': 'c1' },
    remoteRepo: {
      name: 'origin',
      url: 'https://github.com/demo/sandbox.git',
      commits: { c1 },
      branches: { main: 'c1' },
      defaultBranch: 'main',
    },
    mergeState: null,
    rebaseState: null,
    nextCommitSeq: 2,
  };
}

export const sandboxLevel: LevelDefinition = {
  id: 0,
  slug: 'sandbox',
  isSandbox: true,
  title: '自由沙盒实验室',
  subtitle: '无拘无束地演练分支、合并、冲突、Rebase、分离 HEAD 与远程推送',
  concepts: ['自由探索', '全量 Git 引擎', '本地 + 远端双树'],
  story:
    '在这里没有任何通关限制。你可以任意创建多条分支、模拟合并冲突、尝试分离 HEAD（git checkout c1）、练习 rebase 或把本地分支推送到模拟 GitHub 远端！',
  conceptExplanation:
    '沙盒模式已预初始化仓库并关联了模拟远端 origin。任何操作都可以随时使用顶部「撤销」或「重置」按钮回退。',
  hints: [
    '试试：`git switch -c dev` → `echo "v2" > main.ts` → `git commit -am "feat: v2"` → `git push origin dev`',
    '也可以在终端输入 `help` 查看所有支持的 Git 命令与虚拟文件指令。',
  ],
  recommendedCommands: [
    'git switch -c dev',
    'edit main.ts "export const version = 2;"',
    'git commit -am "feat: bump version"',
    'git push origin dev',
  ],
  showRemoteGraph: true,
  initialState: createSandboxState,
  goals: [],
};
