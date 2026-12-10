import {
  getCommitRange,
  getCurrentBranchName,
  getReachableCommitIds,
  isAncestor,
  resolveHeadCommitId,
} from './dag';
import type {
  CommandResult,
  CommitId,
  CommitNode,
  EngineEvent,
  GitRepoState,
  RemoteRepoState,
  TerminalOutputLine,
} from './types';

function makeDefaultRemoteRepo(name: string, url: string): RemoteRepoState {
  return {
    name,
    url,
    commits: {},
    branches: {},
    defaultBranch: 'main',
  };
}

export function handleRemoteCommand(state: GitRepoState, args: string[]): CommandResult {
  if (!state.initialized) {
    return {
      nextState: state,
      success: false,
      events: [],
      output: [
        { type: 'error', text: 'fatal: not a git repository (or any of the parent directories): .git' },
        { type: 'hint', text: '提示：请先执行 `git init` 初始化本地仓库。' },
      ],
    };
  }

  // `git remote` or `git remote -v`
  if (args.length === 0 || (args.length === 1 && (args[0] === '-v' || args[0] === '--verbose'))) {
    const verbose = args[0] === '-v' || args[0] === '--verbose';
    const entries = Object.entries(state.remotes);
    if (entries.length === 0) {
      return {
        nextState: state,
        success: true,
        events: [],
        output: [{ type: 'muted', text: '(尚未配置任何远程仓库，可使用 `git remote add origin <url>` 添加)' }],
      };
    }

    const output: TerminalOutputLine[] = [];
    for (const [name, url] of entries) {
      if (verbose) {
        output.push({ type: 'info', text: `${name}\t${url} (fetch)` });
        output.push({ type: 'info', text: `${name}\t${url} (push)` });
      } else {
        output.push({ type: 'info', text: name });
      }
    }
    return { nextState: state, success: true, events: [], output };
  }

  if (args[0] === 'add') {
    const name = args[1];
    const url = args[2];
    if (!name || !url) {
      return {
        nextState: state,
        success: false,
        events: [],
        output: [
          { type: 'error', text: 'usage: git remote add <name> <url>' },
          { type: 'hint', text: '示例：git remote add origin https://github.com/demo/git-game.git' },
        ],
      };
    }

    if (name in state.remotes) {
      return {
        nextState: state,
        success: false,
        events: [],
        output: [{ type: 'error', text: `error: remote ${name} already exists.` }],
      };
    }

    const remoteRepo: RemoteRepoState = state.remoteRepo
      ? { ...state.remoteRepo, name, url }
      : makeDefaultRemoteRepo(name, url);

    const nextState: GitRepoState = {
      ...state,
      remotes: { ...state.remotes, [name]: url },
      remoteRepo,
    };

    return {
      nextState,
      success: true,
      events: [{ type: 'REMOTE_ADD', summary: `已关联远程仓库 ${name} (${url})` }],
      output: [
        { type: 'success', text: `已成功关联远程仓库 "${name}" -> ${url}` },
        { type: 'muted', text: '提示：远程提交树已显示在右侧下方，可使用 `git fetch` / `git pull` / `git push` 进行同步。' },
      ],
    };
  }

  if (args[0] === 'remove' || args[0] === 'rm') {
    const name = args[1];
    if (!name || !(name in state.remotes)) {
      return {
        nextState: state,
        success: false,
        events: [],
        output: [{ type: 'error', text: `error: No such remote: '${name ?? ''}'` }],
      };
    }
    const nextRemotes = { ...state.remotes };
    delete nextRemotes[name];
    return {
      nextState: { ...state, remotes: nextRemotes },
      success: true,
      events: [],
      output: [{ type: 'info', text: `已移除远程仓库 "${name}"。` }],
    };
  }

  return {
    nextState: state,
    success: false,
    events: [],
    output: [
      { type: 'error', text: `error: unknown subcommand: ${args[0]}` },
      { type: 'hint', text: '支持用法：git remote -v | git remote add <name> <url>' },
    ],
  };
}

export function performFetch(
  state: GitRepoState,
  remoteNameArg?: string,
): {
  nextState: GitRepoState;
  output: TerminalOutputLine[];
  success: boolean;
  events: EngineEvent[];
  remoteName: string;
} {
  if (!state.initialized) {
    return {
      nextState: state,
      success: false,
      events: [],
      remoteName: remoteNameArg ?? 'origin',
      output: [{ type: 'error', text: 'fatal: not a git repository: .git' }],
    };
  }

  const remoteName = remoteNameArg ?? (Object.keys(state.remotes)[0] || 'origin');
  const remoteUrl = state.remotes[remoteName];
  if (!remoteUrl) {
    return {
      nextState: state,
      success: false,
      events: [],
      remoteName,
      output: [
        { type: 'error', text: `fatal: '${remoteName}' does not appear to be a git repository` },
        { type: 'hint', text: '提示：尚未配置远程仓库，请先运行 `git remote add origin <url>`。' },
      ],
    };
  }

  const remoteRepo = state.remoteRepo;
  if (!remoteRepo) {
    return {
      nextState: state,
      success: true,
      events: [{ type: 'FETCH', summary: `从 ${remoteName} 拉取更新（空仓库）` }],
      remoteName,
      output: [{ type: 'info', text: `From ${remoteUrl} (remote repository is empty)` }],
    };
  }

  const nextCommits: Record<CommitId, CommitNode> = { ...state.commits };
  const addedCommitIds: CommitId[] = [];
  for (const [id, node] of Object.entries(remoteRepo.commits)) {
    if (!nextCommits[id]) {
      nextCommits[id] = {
        ...node,
        tree: { ...node.tree },
        parentIds: [...node.parentIds],
        ...(node.squashedFrom ? { squashedFrom: [...node.squashedFrom] } : {}),
      };
      addedCommitIds.push(id);
    }
  }

  const nextTracking = { ...state.remoteTrackingBranches };
  const refUpdates: TerminalOutputLine[] = [];

  for (const [branch, tipId] of Object.entries(remoteRepo.branches)) {
    const trackingKey = `${remoteName}/${branch}`;
    const prevId = state.remoteTrackingBranches[trackingKey];
    nextTracking[trackingKey] = tipId;
    if (!prevId) {
      refUpdates.push({
        type: 'info',
        text: ` * [new branch]      ${branch.padEnd(10)} -> ${trackingKey} (${tipId})`,
      });
    } else if (prevId !== tipId) {
      refUpdates.push({
        type: 'info',
        text: `   ${prevId}..${tipId}  ${branch.padEnd(10)} -> ${trackingKey}`,
      });
    }
  }

  const nextState: GitRepoState = {
    ...state,
    commits: nextCommits,
    remoteTrackingBranches: nextTracking,
  };

  const output: TerminalOutputLine[] =
    refUpdates.length > 0
      ? [{ type: 'info', text: `From ${remoteUrl}` }, ...refUpdates]
      : [{ type: 'muted', text: `From ${remoteUrl} — 远程引用已是最新。` }];

  return {
    nextState,
    success: true,
    remoteName,
    events: [
      {
        type: 'FETCH',
        summary:
          addedCommitIds.length > 0
            ? `从 ${remoteName} 获取了 ${addedCommitIds.length} 个新提交`
            : `从 ${remoteName} 同步了远程分支指针`,
        affectedCommitIds: addedCommitIds,
      },
    ],
    output,
  };
}

export function handlePushCommand(state: GitRepoState, args: string[]): CommandResult {
  if (!state.initialized) {
    return {
      nextState: state,
      success: false,
      events: [],
      output: [{ type: 'error', text: 'fatal: not a git repository: .git' }],
    };
  }

  if (state.mergeState || state.rebaseState) {
    return {
      nextState: state,
      success: false,
      events: [],
      output: [
        { type: 'error', text: 'error: 当前存在未完成的合并或变基操作，请先完成后再推送。' },
      ],
    };
  }

  // Parse optional flags (-u / --set-upstream) and positional args [remote] [branch]
  const positional: string[] = [];
  let setUpstream = false;
  for (const arg of args) {
    if (arg === '-u' || arg === '--set-upstream') {
      setUpstream = true;
    } else if (arg.startsWith('-')) {
      return {
        nextState: state,
        success: false,
        events: [],
        output: [{ type: 'error', text: `error: unknown switch '${arg}'` }],
      };
    } else {
      positional.push(arg);
    }
  }

  const currentBranch = getCurrentBranchName(state);
  const remoteName = positional[0] ?? (Object.keys(state.remotes)[0] || 'origin');
  const branchName = positional[1] ?? currentBranch;

  if (!state.remotes[remoteName]) {
    return {
      nextState: state,
      success: false,
      events: [],
      output: [
        { type: 'error', text: `fatal: '${remoteName}' does not appear to be a git repository` },
        { type: 'hint', text: '提示：请先使用 `git remote add origin <url>` 关联远程仓库。' },
      ],
    };
  }

  if (!branchName) {
    return {
      nextState: state,
      success: false,
      events: [],
      output: [
        { type: 'error', text: 'fatal: You are not currently on a branch (detached HEAD).' },
        { type: 'hint', text: '请先切回某个分支或显式指定 `git push origin <branch>`。' },
      ],
    };
  }

  if (!(branchName in state.branches)) {
    return {
      nextState: state,
      success: false,
      events: [],
      output: [{ type: 'error', text: `error: src refspec ${branchName} does not match any` }],
    };
  }

  const localTip = state.branches[branchName];
  if (!localTip) {
    return {
      nextState: state,
      success: false,
      events: [],
      output: [{ type: 'error', text: `error: 分支 ${branchName} 还没有任何提交，无法推送。` }],
    };
  }

  const remoteUrl = state.remotes[remoteName];
  const remoteRepo: RemoteRepoState = state.remoteRepo
    ? {
        ...state.remoteRepo,
        commits: { ...state.remoteRepo.commits },
        branches: { ...state.remoteRepo.branches },
      }
    : makeDefaultRemoteRepo(remoteName, remoteUrl);

  const remoteTip = remoteRepo.branches[branchName] ?? null;

  if (remoteTip === localTip) {
    const trackingKey = `${remoteName}/${branchName}`;
    const nextState: GitRepoState = {
      ...state,
      remoteTrackingBranches: {
        ...state.remoteTrackingBranches,
        [trackingKey]: localTip,
      },
    };
    return {
      nextState,
      success: true,
      events: [],
      output: [{ type: 'info', text: 'Everything up-to-date' }],
    };
  }

  // Merge commit maps to inspect true ancestry across local & remote
  const combinedCommits: Record<CommitId, CommitNode> = {
    ...remoteRepo.commits,
    ...state.commits,
  };

  // Reject non-fast-forward push if remote has commits not in local history!
  if (remoteTip && !isAncestor(combinedCommits, remoteTip, localTip)) {
    return {
      nextState: state,
      success: false,
      events: [],
      output: [
        { type: 'error', text: `To ${remoteUrl}` },
        { type: 'error', text: ` ! [rejected]        ${branchName} -> ${branchName} (fetch first)` },
        { type: 'error', text: `error: failed to push some refs to '${remoteUrl}'` },
        {
          type: 'hint',
          text: `hint: 远程仓库 ${remoteName}/${branchName} 包含本地尚未合并的新提交 (${remoteTip})。请先执行 \`git pull ${remoteName} ${branchName}\` 拉取并整合更新，再重新 push！`,
        },
      ],
    };
  }

  // Fast-forward push: copy all commits reachable from localTip to remoteRepo
  const reachableFromLocal = getReachableCommitIds(state.commits, [localTip]);
  const pushedIds: CommitId[] = [];
  for (const cid of reachableFromLocal) {
    if (!remoteRepo.commits[cid] && state.commits[cid]) {
      const node = state.commits[cid];
      remoteRepo.commits[cid] = {
        ...node,
        tree: { ...node.tree },
        parentIds: [...node.parentIds],
      };
      pushedIds.push(cid);
    }
  }
  remoteRepo.branches[branchName] = localTip;

  const trackingKey = `${remoteName}/${branchName}`;
  const nextState: GitRepoState = {
    ...state,
    remoteRepo,
    remoteTrackingBranches: {
      ...state.remoteTrackingBranches,
      [trackingKey]: localTip,
    },
  };

  const rangeStr = remoteTip ? `${remoteTip}..${localTip}` : `[new branch]`;
  const output: TerminalOutputLine[] = [
    { type: 'info', text: `Enumerating objects: ${Math.max(pushedIds.length * 3, 3)}, done.` },
    { type: 'info', text: `To ${remoteUrl}` },
    { type: 'success', text: `   ${rangeStr}  ${branchName} -> ${branchName}` },
  ];
  if (setUpstream) {
    output.push({
      type: 'muted',
      text: `branch '${branchName}' set up to track '${trackingKey}'.`,
    });
  }

  const headId = resolveHeadCommitId(nextState);
  const pushedCount = remoteTip
    ? getCommitRange(combinedCommits, remoteTip, localTip).length
    : pushedIds.length;

  return {
    nextState,
    success: true,
    events: [
      {
        type: 'PUSH',
        summary: `推送了 ${pushedCount} 个提交至 ${remoteName}/${branchName}`,
        affectedCommitIds: headId ? [headId] : pushedIds,
      },
    ],
    output,
  };
}
