import { suggestGitSubcommand } from './autocomplete';
import { parseCommandLine } from './commandParser';
import {
  cloneFileMap,
  findLCA,
  getAheadBehind,
  getCommitRange,
  getCurrentBranchName,
  getHeadTree,
  isAncestor,
  isSameTree,
  resolveHeadCommitId,
  resolveRef,
} from './dag';
import {
  computeWorkspaceDiff,
  formatTreeDiff,
  getActiveConflicts,
  hasConflictMarkers,
  hasUnresolvedConflicts,
  threeWayMerge,
} from './diff';
import { createCommitNode, generateRebasedCommitId } from './hash';
import { handlePushCommand, handleRemoteCommand, performFetch } from './remoteSync';
import type {
  CommandResult,
  CommitId,
  CommitNode,
  EngineEvent,
  FileMap,
  GitRepoState,
  RebaseState,
  TerminalOutputLine,
} from './types';

function ok(
  nextState: GitRepoState,
  output: TerminalOutputLine[],
  events: EngineEvent[] = [],
): CommandResult {
  return { nextState, output, success: true, events };
}

function fail(
  state: GitRepoState,
  output: TerminalOutputLine[],
): CommandResult {
  return { nextState: state, output, success: false, events: [] };
}

function requireInit(state: GitRepoState): CommandResult | null {
  if (!state.initialized) {
    return fail(state, [
      { type: 'error', text: 'fatal: not a git repository (or any of the parent directories): .git' },
      { type: 'hint', text: '提示：当前目录还没有初始化为 Git 仓库，请先执行 `git init`。' },
    ]);
  }
  return null;
}

function isValidBranchName(name: string): boolean {
  if (!name || name.startsWith('-') || name.startsWith('/') || name.endsWith('/')) return false;
  if (name === 'HEAD' || name.includes('..') || /\s/.test(name)) return false;
  return /^[A-Za-z0-9._/-]+$/.test(name);
}

/**
 * Direct file edit helper invoked by the UI (e.g., Workspace Editor or Conflict Resolver Modal).
 */
export function applyDirectFileEdit(
  state: GitRepoState,
  path: string,
  content: string,
  isConflictResolution = false,
): CommandResult {
  const trimmedPath = path.trim();
  if (!trimmedPath) {
    return fail(state, [{ type: 'error', text: '文件名不能为空。' }]);
  }

  const nextWorkingDir: FileMap = { ...state.workingDir, [trimmedPath]: content };
  const nextState: GitRepoState = { ...state, workingDir: nextWorkingDir };

  if (isConflictResolution) {
    return ok(
      nextState,
      [
        { type: 'success', text: `已更新冲突文件 "${trimmedPath}" 的内容。` },
        {
          type: 'hint',
          text: `下一步：请执行 \`git add ${trimmedPath}\` 标记冲突已解决，然后执行 \`git commit -m "resolve conflict"\` 完成提交。`,
        },
      ],
      [{ type: 'CONFLICT_RESOLVE', summary: `编辑解决了冲突文件 ${trimmedPath}` }],
    );
  }

  return ok(
    nextState,
    [{ type: 'info', text: `已保存工作区文件 "${trimmedPath}"。` }],
    [{ type: 'FILE_EDIT', summary: `修改了工作区文件 ${trimmedPath}` }],
  );
}

export function applyDirectFileDelete(state: GitRepoState, path: string): CommandResult {
  if (!(path in state.workingDir)) {
    return fail(state, [{ type: 'error', text: `文件 "${path}" 不存在。` }]);
  }
  const nextWorkingDir = { ...state.workingDir };
  delete nextWorkingDir[path];
  return ok(
    { ...state, workingDir: nextWorkingDir },
    [{ type: 'info', text: `已从工作区删除文件 "${path}"。` }],
    [{ type: 'FILE_EDIT', summary: `删除了工作区文件 ${path}` }],
  );
}

/**
 * Main pure-functional entry point: executes a terminal command string against an immutable GitRepoState.
 */
export function executeCommand(state: GitRepoState, rawInput: string): CommandResult {
  const parsed = parseCommandLine(rawInput);
  if (parsed.error) {
    return fail(state, [{ type: 'error', text: parsed.error }]);
  }

  const { tokens, redirect } = parsed;
  if (tokens.length === 0) {
    return ok(state, []);
  }

  const [cmd, ...args] = tokens;

  switch (cmd) {
    case 'clear':
      return { nextState: state, output: [], success: true, events: [], clearTerminal: true };
    case 'hint':
      return { nextState: state, output: [], success: true, events: [], requestHint: true };
    case 'undo':
      return { nextState: state, output: [], success: true, events: [], requestUndo: true };
    case 'reset':
      return { nextState: state, output: [], success: true, events: [], requestReset: true };
    case 'help':
      return handleHelp(state);
    case 'ls':
      return handleLs(state);
    case 'cat':
      return handleCat(state, args);
    case 'touch':
      return handleTouch(state, args);
    case 'echo':
      return handleEcho(state, args, redirect);
    case 'edit':
      return handleEdit(state, args);
    case 'rm':
      return handleRm(state, args);
    case 'resolve':
      return handleResolve(state, args);
    case 'git':
      return handleGitCommand(state, args);
    default:
      return fail(state, [
        { type: 'error', text: `command not found: ${cmd}` },
        { type: 'hint', text: '提示：输入 `help` 查看所有支持的 Git 命令与工作区辅助命令。' },
      ]);
  }
}

function handleHelp(state: GitRepoState): CommandResult {
  return ok(state, [
    { type: 'info', text: '=== 常用 Git 命令 ===' },
    { type: 'muted', text: '  git init                         初始化本地仓库' },
    { type: 'muted', text: '  git status                       查看工作区 / 暂存区 / 冲突状态' },
    { type: 'muted', text: '  git add <file | .>               将文件添加到暂存区 (或标记冲突已解决)' },
    { type: 'muted', text: '  git commit -m "<msg>"            将暂存区快照提交到版本库 (支持 -am)' },
    { type: 'muted', text: '  git log [--oneline]              查看提交历史' },
    { type: 'muted', text: '  git diff [--staged]              查看工作区或暂存区差异' },
    { type: 'muted', text: '  git branch [name | -d name]      查看 / 创建 / 删除分支' },
    { type: 'muted', text: '  git switch [-c] <branch>         切换或创建并切换分支' },
    { type: 'muted', text: '  git checkout [-b] <ref>          切换分支或检出指定提交 (分离 HEAD)' },
    { type: 'muted', text: '  git merge <branch> [--abort]     合并目标分支到当前分支' },
    { type: 'muted', text: '  git rebase <branch>              将当前分支提交变基重放到目标分支之上' },
    { type: 'muted', text: '  git remote add origin <url>      关联远程仓库' },
    { type: 'muted', text: '  git fetch / pull / push          获取 / 拉取合并 / 推送远程更新' },
    { type: 'info', text: '=== 虚拟工作区与终端辅助命令 ===' },
    { type: 'muted', text: '  ls / cat <file> / touch <file> / rm <file>' },
    { type: 'muted', text: '  echo "内容" > <file>  或  edit <file> "内容"' },
    { type: 'muted', text: '  resolve <file> --ours | --theirs | --both    快速解决合并冲突' },
    { type: 'muted', text: '  hint / undo / reset / clear' },
  ]);
}

function handleLs(state: GitRepoState): CommandResult {
  const files = Object.keys(state.workingDir).sort();
  if (files.length === 0) {
    return ok(state, [{ type: 'muted', text: '(工作区为空)' }]);
  }
  return ok(state, [{ type: 'info', text: files.join('   ') }]);
}

function handleCat(state: GitRepoState, args: string[]): CommandResult {
  const file = args[0];
  if (!file) return fail(state, [{ type: 'error', text: 'usage: cat <filename>' }]);
  if (!(file in state.workingDir)) {
    return fail(state, [{ type: 'error', text: `cat: ${file}: No such file or directory` }]);
  }
  const lines = state.workingDir[file].split('\n');
  return ok(
    state,
    lines.map((line) => ({
      type: line.startsWith('<<<<<<<') || line.startsWith('=======') || line.startsWith('>>>>>>>')
        ? 'warning'
        : 'info',
      text: line,
    })),
  );
}

function handleTouch(state: GitRepoState, args: string[]): CommandResult {
  if (args.length === 0) return fail(state, [{ type: 'error', text: 'usage: touch <filename>' }]);
  const nextWorking = { ...state.workingDir };
  for (const file of args) {
    if (!(file in nextWorking)) {
      nextWorking[file] = '';
    }
  }
  return ok(
    { ...state, workingDir: nextWorking },
    [{ type: 'success', text: `已在工作区创建/更新文件：${args.join(', ')}` }],
    [{ type: 'FILE_EDIT', summary: `创建了文件 ${args.join(', ')}` }],
  );
}

function handleEcho(
  state: GitRepoState,
  args: string[],
  redirect?: { mode: 'overwrite' | 'append'; target: string },
): CommandResult {
  const text = args.join(' ');
  if (!redirect) {
    return ok(state, [{ type: 'info', text }]);
  }
  const prev = state.workingDir[redirect.target];
  const nextContent =
    redirect.mode === 'append' && prev !== undefined && prev.length > 0
      ? `${prev}\n${text}`
      : text;
  const nextWorking = { ...state.workingDir, [redirect.target]: nextContent };
  return ok(
    { ...state, workingDir: nextWorking },
    [
      {
        type: 'success',
        text: `已${redirect.mode === 'append' ? '追加' : '写入'}内容到 "${redirect.target}"`,
      },
    ],
    [{ type: 'FILE_EDIT', summary: `写入文件 ${redirect.target}` }],
  );
}

function handleEdit(state: GitRepoState, args: string[]): CommandResult {
  const [file, ...rest] = args;
  if (!file || rest.length === 0) {
    return fail(state, [
      { type: 'error', text: 'usage: edit <filename> "<content>"' },
      { type: 'hint', text: '示例：edit app.js "console.log(\'hello\')"' },
    ]);
  }
  const content = rest.join(' ');
  return applyDirectFileEdit(state, file, content, false);
}

function handleRm(state: GitRepoState, args: string[]): CommandResult {
  const file = args[0];
  if (!file) return fail(state, [{ type: 'error', text: 'usage: rm <filename>' }]);
  return applyDirectFileDelete(state, file);
}

function handleResolve(state: GitRepoState, args: string[]): CommandResult {
  const conflicts = getActiveConflicts(state);
  if (Object.keys(conflicts).length === 0) {
    return fail(state, [{ type: 'error', text: '当前没有任何合并或变基冲突需要解决。' }]);
  }

  const [file, strategy] = args;
  if (!file || !strategy) {
    return fail(state, [
      { type: 'error', text: 'usage: resolve <file> --ours | --theirs | --both' },
      { type: 'hint', text: `当前冲突文件：${Object.keys(conflicts).join(', ')}` },
    ]);
  }

  const conflict = conflicts[file];
  if (!conflict) {
    return fail(state, [{ type: 'error', text: `文件 "${file}" 当前不在冲突列表中。` }]);
  }

  let resolvedText: string;
  if (strategy === '--ours') {
    resolvedText = conflict.oursContent;
  } else if (strategy === '--theirs') {
    resolvedText = conflict.theirsContent;
  } else if (strategy === '--both') {
    resolvedText = `${conflict.oursContent}\n${conflict.theirsContent}`;
  } else {
    return fail(state, [
      { type: 'error', text: `未知策略 "${strategy}"，请使用 --ours、--theirs 或 --both。` },
    ]);
  }

  return applyDirectFileEdit(state, file, resolvedText, true);
}

function handleGitCommand(state: GitRepoState, args: string[]): CommandResult {
  if (args.length === 0) {
    return fail(state, [
      { type: 'info', text: 'usage: git <command> [<args>]' },
      { type: 'hint', text: '常用子命令：init, status, add, commit, branch, switch, merge, rebase, remote, pull, push' },
    ]);
  }

  const [sub, ...rest] = args;
  switch (sub) {
    case 'init':
      return handleGitInit(state, rest);
    case 'status':
      return handleGitStatus(state);
    case 'add':
      return handleGitAdd(state, rest);
    case 'commit':
      return handleGitCommit(state, rest);
    case 'log':
      return handleGitLog(state, rest);
    case 'diff':
      return handleGitDiff(state, rest);
    case 'branch':
      return handleGitBranch(state, rest);
    case 'switch':
      return handleGitSwitch(state, rest);
    case 'checkout':
      return handleGitCheckout(state, rest);
    case 'merge':
      return handleGitMerge(state, rest);
    case 'rebase':
      return handleGitRebase(state, rest);
    case 'remote':
      return handleRemoteCommand(state, rest);
    case 'fetch': {
      const res = performFetch(state, rest[0]);
      return {
        nextState: res.nextState,
        output: res.output,
        success: res.success,
        events: res.events,
      };
    }
    case 'push':
      return handlePushCommand(state, rest);
    case 'pull':
      return handleGitPull(state, rest);
    default: {
      const suggestion = suggestGitSubcommand(sub);
      const output: TerminalOutputLine[] = [
        { type: 'error', text: `git: '${sub}' is not a git command. See 'help'.` },
      ];
      if (suggestion) {
        output.push({ type: 'hint', text: `你是不是想输入 \`git ${suggestion}\`？` });
      }
      return fail(state, output);
    }
  }
}

function handleGitInit(state: GitRepoState, args: string[]): CommandResult {
  let defaultBranch = 'main';
  const bIdx = args.indexOf('-b');
  if (bIdx !== -1 && args[bIdx + 1]) {
    if (!isValidBranchName(args[bIdx + 1])) {
      return fail(state, [{ type: 'error', text: `fatal: '${args[bIdx + 1]}' is not a valid branch name.` }]);
    }
    defaultBranch = args[bIdx + 1];
  }

  if (state.initialized) {
    return ok(state, [
      { type: 'info', text: 'Reinitialized existing Git repository in ~/project/.git/' },
    ]);
  }

  const nextState: GitRepoState = {
    ...state,
    initialized: true,
    stagingArea: {},
    branches: { [defaultBranch]: null },
    head: { type: 'branch', ref: defaultBranch },
  };

  return ok(
    nextState,
    [
      { type: 'success', text: `Initialized empty Git repository in ~/project/.git/` },
      { type: 'muted', text: `默认分支已设为 '${defaultBranch}'（HEAD -> ${defaultBranch}，尚未产生首次提交）。` },
    ],
    [{ type: 'INIT', summary: `初始化了本地 Git 仓库 (默认分支 ${defaultBranch})` }],
  );
}

function handleGitStatus(state: GitRepoState): CommandResult {
  const err = requireInit(state);
  if (err) return err;

  const output: TerminalOutputLine[] = [];
  const branch = getCurrentBranchName(state);
  const headId = resolveHeadCommitId(state);

  if (branch) {
    output.push({ type: 'info', text: `On branch ${branch}` });
    const trackingId = state.remoteTrackingBranches[`origin/${branch}`];
    if (trackingId && headId) {
      const { ahead, behind } = getAheadBehind(state.commits, headId, trackingId);
      if (ahead === 0 && behind === 0) {
        output.push({ type: 'muted', text: `Your branch is up to date with 'origin/${branch}'.` });
      } else if (ahead > 0 && behind === 0) {
        output.push({
          type: 'info',
          text: `Your branch is ahead of 'origin/${branch}' by ${ahead} commit(s).`,
        });
      } else if (ahead === 0 && behind > 0) {
        output.push({
          type: 'warning',
          text: `Your branch is behind 'origin/${branch}' by ${behind} commit(s).`,
        });
      } else {
        output.push({
          type: 'warning',
          text: `Your branch and 'origin/${branch}' have diverged (${ahead} ahead, ${behind} behind).`,
        });
      }
    }
  } else if (headId) {
    output.push({ type: 'warning', text: `HEAD detached at ${headId}` });
  }

  if (!headId) {
    output.push({ type: 'muted', text: 'No commits yet' });
  }

  if (state.mergeState) {
    output.push({
      type: 'warning',
      text: `You have unmerged paths (merging '${state.mergeState.sourceBranch}').`,
    });
    output.push({
      type: 'hint',
      text: '  (解决冲突后运行 `git add <file>` 并 `git commit`，或运行 `git merge --abort` 中止合并)',
    });
  } else if (state.rebaseState) {
    output.push({
      type: 'warning',
      text: `interactive rebase in progress; onto ${state.rebaseState.ontoCommitId}`,
    });
    output.push({
      type: 'hint',
      text: '  (解决冲突后运行 `git add <file>` 并 `git rebase --continue`，或 `git rebase --abort`)',
    });
  }

  const diff = computeWorkspaceDiff(state);

  if (diff.conflictedFiles.length > 0) {
    output.push({ type: 'error', text: 'Unmerged paths (冲突文件):' });
    for (const file of diff.conflictedFiles) {
      output.push({ type: 'error', text: `\tboth modified:   ${file}` });
    }
  }

  if (diff.stagedChanges.length > 0) {
    output.push({ type: 'success', text: 'Changes to be committed (暂存区待提交):' });
    for (const item of diff.stagedChanges) {
      const label = item.status === 'added' ? 'new file' : item.status;
      output.push({ type: 'diff-add', text: `\t${label.padEnd(10)} ${item.path}` });
    }
  }

  if (diff.unstagedChanges.length > 0) {
    output.push({ type: 'warning', text: 'Changes not staged for commit (工作区已修改未暂存):' });
    for (const item of diff.unstagedChanges) {
      output.push({ type: 'diff-del', text: `\t${item.status.padEnd(10)} ${item.path}` });
    }
  }

  if (diff.untrackedFiles.length > 0) {
    output.push({ type: 'warning', text: 'Untracked files (未跟踪文件):' });
    for (const file of diff.untrackedFiles) {
      output.push({ type: 'diff-del', text: `\t${file}` });
    }
  }

  if (diff.isClean && !state.mergeState && !state.rebaseState) {
    output.push({ type: 'success', text: 'nothing to commit, working tree clean' });
  }

  return ok(state, output);
}

function handleGitAdd(state: GitRepoState, args: string[]): CommandResult {
  const err = requireInit(state);
  if (err) return err;

  if (args.length === 0) {
    return fail(state, [
      { type: 'error', text: 'Nothing specified, nothing added.' },
      { type: 'hint', text: '示例：git add .  或  git add README.md' },
    ]);
  }

  const addAll = args.some((a) => a === '.' || a === '-A' || a === '--all');
  const activeConflicts = getActiveConflicts(state);
  const targets = addAll
    ? Array.from(
        new Set([
          ...Object.keys(state.workingDir),
          ...Object.keys(state.stagingArea),
          ...Object.keys(activeConflicts),
        ]),
      ).sort()
    : args;

  const nextStaging = cloneFileMap(state.stagingArea);
  let nextMergeState = state.mergeState
    ? { ...state.mergeState, conflicts: { ...state.mergeState.conflicts } }
    : null;
  let nextRebaseState = state.rebaseState
    ? { ...state.rebaseState, conflicts: { ...state.rebaseState.conflicts } }
    : null;

  const stagedList: string[] = [];
  const resolvedList: string[] = [];

  for (const path of targets) {
    const inWork = path in state.workingDir;
    const inStage = path in state.stagingArea;
    const conflict = activeConflicts[path];

    if (!inWork && !inStage && !conflict) {
      return fail(state, [{ type: 'error', text: `fatal: pathspec '${path}' did not match any files` }]);
    }

    if (conflict && !conflict.resolved) {
      if (inWork && hasConflictMarkers(state.workingDir[path])) {
        return fail(state, [
          {
            type: 'error',
            text: `error: 文件 "${path}" 中仍残留冲突标记 (<<<<<<< / ======= / >>>>>>>)，无法标记为已解决。`,
          },
          {
            type: 'hint',
            text: `请先点击右侧工作区中的 "${path}" 打开冲突解决面板，或执行 \`resolve ${path} --ours|--theirs|--both\`。`,
          },
        ]);
      }

      if (nextMergeState && nextMergeState.conflicts[path]) {
        nextMergeState.conflicts[path] = { ...nextMergeState.conflicts[path], resolved: true };
      }
      if (nextRebaseState && nextRebaseState.conflicts[path]) {
        nextRebaseState.conflicts[path] = { ...nextRebaseState.conflicts[path], resolved: true };
      }
      resolvedList.push(path);
    }

    if (inWork) {
      if (nextStaging[path] !== state.workingDir[path] || conflict) {
        nextStaging[path] = state.workingDir[path];
        stagedList.push(path);
      }
    } else if (inStage) {
      delete nextStaging[path];
      stagedList.push(`${path} (deleted)`);
    }
  }

  const nextState: GitRepoState = {
    ...state,
    stagingArea: nextStaging,
    mergeState: nextMergeState,
    rebaseState: nextRebaseState,
  };

  const output: TerminalOutputLine[] = [];
  if (resolvedList.length > 0) {
    output.push({
      type: 'success',
      text: `已将冲突文件标记为已解决并暂存：${resolvedList.join(', ')}`,
    });
    if (!hasUnresolvedConflicts(nextState)) {
      if (nextState.mergeState) {
        output.push({
          type: 'hint',
          text: '所有冲突已解决！现在请执行 `git commit -m "resolve conflict"` 完成合并提交。',
        });
      } else if (nextState.rebaseState) {
        output.push({
          type: 'hint',
          text: '所有冲突已解决！现在请执行 `git rebase --continue` 继续变基。',
        });
      }
    }
  } else if (stagedList.length > 0) {
    output.push({
      type: 'success',
      text: `已暂存至暂存区 (Staging Area)：${stagedList.join(', ')}`,
    });
  } else {
    output.push({ type: 'muted', text: '没有检测到需要新暂存的改动。' });
  }

  return ok(
    nextState,
    output,
    stagedList.length > 0 || resolvedList.length > 0
      ? [{ type: 'ADD', summary: `暂存了 ${stagedList.length || resolvedList.length} 个文件` }]
      : [],
  );
}

function handleGitCommit(state: GitRepoState, args: string[]): CommandResult {
  const err = requireInit(state);
  if (err) return err;

  if (state.rebaseState) {
    return fail(state, [
      { type: 'error', text: '当前正处于 rebase 过程中，解决冲突并 `git add` 后请运行 `git rebase --continue`。' },
    ]);
  }

  if (hasUnresolvedConflicts(state)) {
    const remaining = Object.values(getActiveConflicts(state))
      .filter((c) => !c.resolved)
      .map((c) => c.path);
    return fail(state, [
      { type: 'error', text: 'error: Committing is not possible because you have unmerged files.' },
      { type: 'error', text: `未解决的冲突文件：${remaining.join(', ')}` },
      { type: 'hint', text: '请先解决冲突并运行 `git add <file>`，然后再 `git commit`。' },
    ]);
  }

  let autoStageTracked = false;
  let message: string | null = null;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '-m') {
      message = args[i + 1] ?? null;
      i++;
    } else if (arg === '-a' || arg === '--all') {
      autoStageTracked = true;
    } else if (arg === '-am' || arg === '-ma') {
      autoStageTracked = true;
      message = args[i + 1] ?? null;
      i++;
    } else if (arg.startsWith('-m') && arg.length > 2) {
      message = arg.slice(2);
    } else {
      return fail(state, [
        { type: 'error', text: `error: unrecognized argument '${arg}'` },
        { type: 'hint', text: '示例：git commit -m "你的提交信息"' },
      ]);
    }
  }

  let workingStaging = cloneFileMap(state.stagingArea);
  if (autoStageTracked) {
    // Stage modifications/deletions of already tracked files only
    for (const path of Object.keys(workingStaging)) {
      if (path in state.workingDir) {
        workingStaging[path] = state.workingDir[path];
      } else {
        delete workingStaging[path];
      }
    }
  }

  const headId = resolveHeadCommitId(state);
  const headTree = getHeadTree(state);
  const currentBranch = getCurrentBranchName(state);

  // Merge commit completion
  if (state.mergeState) {
    const finalMsg =
      message?.trim() ||
      `Merge branch '${state.mergeState.sourceBranch}' into ${currentBranch ?? 'HEAD'}`;
    const newId = `c${state.nextCommitSeq}`;
    const parentIds = headId ? [headId, state.mergeState.sourceCommitId] : [state.mergeState.sourceCommitId];
    const newCommit = createCommitNode({
      id: newId,
      message: finalMsg,
      parentIds,
      tree: workingStaging,
      timestamp: state.nextCommitSeq,
    });

    const nextBranches = { ...state.branches };
    let nextHead = state.head;
    if (state.head.type === 'branch') {
      nextBranches[state.head.ref] = newId;
    } else {
      nextHead = { type: 'detached', commitId: newId };
    }

    const nextState: GitRepoState = {
      ...state,
      stagingArea: workingStaging,
      commits: { ...state.commits, [newId]: newCommit },
      branches: nextBranches,
      head: nextHead,
      mergeState: null,
      nextCommitSeq: state.nextCommitSeq + 1,
    };

    return ok(
      nextState,
      [
        {
          type: 'success',
          text: `[${currentBranch ?? 'detached HEAD'} ${newId} (${newCommit.hash})] ${finalMsg}`,
        },
        {
          type: 'muted',
          text: `已创建双父节点合并提交 ${newId} (parents: ${parentIds.join(', ')})。`,
        },
      ],
      [{ type: 'MERGE_COMMIT', summary: `完成合并提交 ${newId}: ${finalMsg}`, affectedCommitIds: [newId] }],
    );
  }

  // Normal commit
  if (!message || !message.trim()) {
    return fail(state, [
      { type: 'error', text: 'error: 请使用 -m 参数填写提交信息。' },
      { type: 'hint', text: '示例：git commit -m "feat: init project"' },
    ]);
  }

  const hasStagedDiff = headId
    ? !isSameTree(headTree, workingStaging)
    : Object.keys(workingStaging).length > 0;

  if (!hasStagedDiff) {
    const diff = computeWorkspaceDiff({ ...state, stagingArea: workingStaging });
    const output: TerminalOutputLine[] = [
      { type: 'warning', text: 'nothing to commit (暂存区中没有任何新改动)' },
    ];
    if (diff.unstagedChanges.length > 0 || diff.untrackedFiles.length > 0) {
      output.push({
        type: 'hint',
        text: '提示：工作区有未暂存的修改或未跟踪文件，请先运行 `git add .` 将它们放入暂存区！',
      });
    }
    return fail(state, output);
  }

  const newId = `c${state.nextCommitSeq}`;
  const newCommit = createCommitNode({
    id: newId,
    message: message.trim(),
    parentIds: headId ? [headId] : [],
    tree: workingStaging,
    timestamp: state.nextCommitSeq,
  });

  const nextBranches = { ...state.branches };
  let nextHead = state.head;
  if (state.head.type === 'branch') {
    nextBranches[state.head.ref] = newId;
  } else {
    nextHead = { type: 'detached', commitId: newId };
  }

  const nextState: GitRepoState = {
    ...state,
    stagingArea: workingStaging,
    commits: { ...state.commits, [newId]: newCommit },
    branches: nextBranches,
    head: nextHead,
    nextCommitSeq: state.nextCommitSeq + 1,
  };

  const rootTag = headId ? '' : ' (root-commit)';
  return ok(
    nextState,
    [
      {
        type: 'success',
        text: `[${currentBranch ?? 'detached HEAD'}${rootTag} ${newId} (${newCommit.hash})] ${newCommit.message}`,
      },
      {
        type: 'muted',
        text: `快照已保存 (${Object.keys(workingStaging).length} 个文件)`,
      },
    ],
    [{ type: 'COMMIT', summary: `创建提交 ${newId}: ${newCommit.message}`, affectedCommitIds: [newId] }],
  );
}

function handleGitLog(state: GitRepoState, args: string[]): CommandResult {
  const err = requireInit(state);
  if (err) return err;

  const oneline = args.includes('--oneline');
  const headId = resolveHeadCommitId(state);
  if (!headId) {
    return fail(state, [{ type: 'error', text: `fatal: your current branch does not have any commits yet` }]);
  }

  // Gather commits reachable from HEAD sorted newest first
  const visited = new Set<CommitId>();
  const queue: CommitId[] = [headId];
  visited.add(headId);
  const collected: CommitNode[] = [];

  while (queue.length > 0) {
    const cid = queue.shift()!;
    const node = state.commits[cid];
    if (!node) continue;
    collected.push(node);
    for (const p of node.parentIds) {
      if (state.commits[p] && !visited.has(p)) {
        visited.add(p);
        queue.push(p);
      }
    }
  }
  collected.sort((a, b) => b.timestamp - a.timestamp);

  const decorate = (cid: CommitId): string => {
    const labels: string[] = [];
    if (state.head.type === 'detached' && state.head.commitId === cid) {
      labels.push('HEAD');
    }
    for (const [bName, bTip] of Object.entries(state.branches)) {
      if (bTip === cid) {
        if (state.head.type === 'branch' && state.head.ref === bName) {
          labels.push(`HEAD -> ${bName}`);
        } else {
          labels.push(bName);
        }
      }
    }
    for (const [rName, rTip] of Object.entries(state.remoteTrackingBranches)) {
      if (rTip === cid) labels.push(rName);
    }
    return labels.length > 0 ? ` (${labels.join(', ')})` : '';
  };

  const output: TerminalOutputLine[] = [];
  for (const node of collected) {
    const dec = decorate(node.id);
    if (oneline) {
      output.push({
        type: 'info',
        text: `${node.id} ${node.hash}${dec} ${node.message}`,
      });
    } else {
      output.push({ type: 'warning', text: `commit ${node.id} (${node.hash})${dec}` });
      if (node.parentIds.length > 1) {
        output.push({ type: 'muted', text: `Merge: ${node.parentIds.join(' ')}` });
      }
      output.push({ type: 'muted', text: `Author: ${node.author}` });
      output.push({ type: 'info', text: `    ${node.message}` });
      output.push({ type: 'muted', text: '' });
    }
  }

  return ok(state, output);
}

function handleGitDiff(state: GitRepoState, args: string[]): CommandResult {
  const err = requireInit(state);
  if (err) return err;

  const staged = args.includes('--staged') || args.includes('--cached');
  if (staged) {
    const lines = formatTreeDiff(getHeadTree(state), state.stagingArea);
    return ok(
      state,
      lines.length > 0 ? lines : [{ type: 'muted', text: '(暂存区与当前 HEAD 没有差异)' }],
    );
  }

  // Only compare tracked files (present in stagingArea) against workingDir
  const trackedWorking: FileMap = {};
  for (const path of Object.keys(state.stagingArea)) {
    if (path in state.workingDir) {
      trackedWorking[path] = state.workingDir[path];
    }
  }
  const lines = formatTreeDiff(state.stagingArea, trackedWorking);
  return ok(
    state,
    lines.length > 0 ? lines : [{ type: 'muted', text: '(工作区已跟踪文件与暂存区没有差异)' }],
  );
}

function handleGitBranch(state: GitRepoState, args: string[]): CommandResult {
  const err = requireInit(state);
  if (err) return err;

  // List branches
  if (args.length === 0 || args[0] === '-a' || args[0] === '--all' || args[0] === '-v') {
    const showAll = args.includes('-a') || args.includes('--all');
    const verbose = args.includes('-v');
    const currentBranch = getCurrentBranchName(state);
    const output: TerminalOutputLine[] = [];

    for (const branchName of Object.keys(state.branches).sort()) {
      const tipId = state.branches[branchName];
      const prefix = branchName === currentBranch ? '* ' : '  ';
      const extra =
        verbose && tipId && state.commits[tipId]
          ? `  ${tipId} ${state.commits[tipId].message}`
          : '';
      output.push({
        type: branchName === currentBranch ? 'success' : 'info',
        text: `${prefix}${branchName}${extra}`,
      });
    }

    if (showAll) {
      for (const rName of Object.keys(state.remoteTrackingBranches).sort()) {
        output.push({ type: 'warning', text: `  remotes/${rName}` });
      }
    }

    return ok(state, output);
  }

  // Delete branch: -d or -D
  if (args[0] === '-d' || args[0] === '-D') {
    const force = args[0] === '-D';
    const target = args[1];
    if (!target) {
      return fail(state, [{ type: 'error', text: `error: branch name required after ${args[0]}` }]);
    }
    if (!(target in state.branches)) {
      return fail(state, [{ type: 'error', text: `error: branch '${target}' not found.` }]);
    }
    if (getCurrentBranchName(state) === target) {
      return fail(state, [
        { type: 'error', text: `error: Cannot delete branch '${target}' checked out at HEAD.` },
        { type: 'hint', text: '请先切换到其他分支后再删除该分支。' },
      ]);
    }
    const targetTip = state.branches[target];
    const headId = resolveHeadCommitId(state);
    if (!force && targetTip && headId && !isAncestor(state.commits, targetTip, headId)) {
      return fail(state, [
        { type: 'error', text: `error: The branch '${target}' is not fully merged.` },
        { type: 'hint', text: `如果确认强制删除，请运行 \`git branch -D ${target}\`。` },
      ]);
    }

    const nextBranches = { ...state.branches };
    delete nextBranches[target];
    return ok(
      { ...state, branches: nextBranches },
      [{ type: 'info', text: `Deleted branch ${target} (was ${targetTip ?? 'unborn'}).` }],
      [{ type: 'BRANCH_DELETE', summary: `删除分支 ${target}` }],
    );
  }

  // Create branch
  const newBranch = args[0];
  if (!isValidBranchName(newBranch)) {
    return fail(state, [{ type: 'error', text: `fatal: '${newBranch}' is not a valid branch name.` }]);
  }
  if (newBranch in state.branches) {
    return fail(state, [{ type: 'error', text: `fatal: a branch named '${newBranch}' already exists` }]);
  }

  const headId = resolveHeadCommitId(state);
  if (!headId) {
    return fail(state, [
      { type: 'error', text: 'fatal: not a valid object name: HEAD (当前仓库还没有任何提交)' },
      { type: 'hint', text: '请先完成至少一次 `git commit` 再创建新分支。' },
    ]);
  }

  const nextState: GitRepoState = {
    ...state,
    branches: { ...state.branches, [newBranch]: headId },
  };

  return ok(
    nextState,
    [
      { type: 'success', text: `已创建新分支 '${newBranch}'（指向 ${headId}）。` },
      { type: 'muted', text: `提示：HEAD 仍在原分支，如需切换请执行 \`git switch ${newBranch}\`。` },
    ],
    [{ type: 'BRANCH_CREATE', summary: `创建分支 ${newBranch} -> ${headId}`, affectedCommitIds: [headId] }],
  );
}

function checkoutCommitFiles(state: GitRepoState, targetCommitId: CommitId | null): {
  nextWorkingDir: FileMap;
  nextStagingArea: FileMap;
} {
  const targetTree = targetCommitId && state.commits[targetCommitId] ? state.commits[targetCommitId].tree : {};
  // Preserve untracked files that don't collide with targetTree
  const nextWorkingDir = cloneFileMap(targetTree);
  for (const [path, content] of Object.entries(state.workingDir)) {
    if (!(path in state.stagingArea) && !(path in targetTree)) {
      nextWorkingDir[path] = content;
    }
  }
  return {
    nextWorkingDir,
    nextStagingArea: cloneFileMap(targetTree),
  };
}

function checkDirtyBeforeSwitch(state: GitRepoState, targetCommitId: CommitId | null): CommandResult | null {
  if (state.mergeState || state.rebaseState) {
    return fail(state, [
      { type: 'error', text: 'error: 当前存在未完成的合并或变基操作，无法切换分支。' },
    ]);
  }

  const headId = resolveHeadCommitId(state);
  if (headId === targetCommitId) return null;

  const diff = computeWorkspaceDiff(state);
  if (diff.stagedChanges.length > 0 || diff.unstagedChanges.length > 0) {
    return fail(state, [
      { type: 'error', text: 'error: Your local changes to tracked files would be overwritten by checkout/switch.' },
      { type: 'hint', text: '提示：请先 `git commit` 提交当前改动，或回退后再切换分支。' },
    ]);
  }
  return null;
}

function handleGitSwitch(state: GitRepoState, args: string[]): CommandResult {
  const err = requireInit(state);
  if (err) return err;

  if (args.length === 0) {
    return fail(state, [{ type: 'error', text: 'usage: git switch [-c] <branch>' }]);
  }

  if (args[0] === '-c' || args[0] === '--create') {
    const newBranch = args[1];
    if (!newBranch || !isValidBranchName(newBranch)) {
      return fail(state, [{ type: 'error', text: `fatal: '${newBranch ?? ''}' is not a valid branch name.` }]);
    }
    if (newBranch in state.branches) {
      return fail(state, [{ type: 'error', text: `fatal: a branch named '${newBranch}' already exists` }]);
    }
    const headId = resolveHeadCommitId(state);
    if (!headId) {
      return fail(state, [{ type: 'error', text: 'fatal: 当前还没有提交，请先完成首次 commit。' }]);
    }

    const nextState: GitRepoState = {
      ...state,
      branches: { ...state.branches, [newBranch]: headId },
      head: { type: 'branch', ref: newBranch },
    };

    return ok(
      nextState,
      [{ type: 'success', text: `Switched to a new branch '${newBranch}'` }],
      [{ type: 'CHECKOUT', summary: `创建并切换到分支 ${newBranch}`, affectedCommitIds: [headId] }],
    );
  }

  const targetBranch = args[0];
  if (!(targetBranch in state.branches)) {
    return fail(state, [
      { type: 'error', text: `fatal: invalid reference: ${targetBranch}` },
      { type: 'hint', text: `分支 '${targetBranch}' 不存在。如需创建并切换，请运行 \`git switch -c ${targetBranch}\`。` },
    ]);
  }

  if (state.head.type === 'branch' && state.head.ref === targetBranch) {
    return ok(state, [{ type: 'muted', text: `Already on '${targetBranch}'` }]);
  }

  const targetId = state.branches[targetBranch];
  const dirtyErr = checkDirtyBeforeSwitch(state, targetId);
  if (dirtyErr) return dirtyErr;

  const { nextWorkingDir, nextStagingArea } = checkoutCommitFiles(state, targetId);
  const nextState: GitRepoState = {
    ...state,
    workingDir: nextWorkingDir,
    stagingArea: nextStagingArea,
    head: { type: 'branch', ref: targetBranch },
  };

  return ok(
    nextState,
    [{ type: 'success', text: `Switched to branch '${targetBranch}'` }],
    [
      {
        type: 'CHECKOUT',
        summary: `切换 HEAD 到分支 ${targetBranch}`,
        affectedCommitIds: targetId ? [targetId] : undefined,
      },
    ],
  );
}

function handleGitCheckout(state: GitRepoState, args: string[]): CommandResult {
  const err = requireInit(state);
  if (err) return err;

  if (args.length === 0) {
    return fail(state, [{ type: 'error', text: 'usage: git checkout [-b] <branch|commit>' }]);
  }

  if (args[0] === '-b') {
    return handleGitSwitch(state, ['-c', ...args.slice(1)]);
  }

  const target = args[0];
  if (target in state.branches) {
    return handleGitSwitch(state, [target]);
  }

  const targetCommitId = resolveRef(state, target);
  if (!targetCommitId || !state.commits[targetCommitId]) {
    return fail(state, [
      { type: 'error', text: `error: pathspec '${target}' did not match any branch or commit known to git` },
      { type: 'hint', text: `提示：可用 \`git branch\` 查看分支，或 \`git checkout -b ${target}\` 创建新分支。` },
    ]);
  }

  const dirtyErr = checkDirtyBeforeSwitch(state, targetCommitId);
  if (dirtyErr) return dirtyErr;

  const { nextWorkingDir, nextStagingArea } = checkoutCommitFiles(state, targetCommitId);
  const nextState: GitRepoState = {
    ...state,
    workingDir: nextWorkingDir,
    stagingArea: nextStagingArea,
    head: { type: 'detached', commitId: targetCommitId },
  };

  return ok(
    nextState,
    [
      { type: 'warning', text: `Note: switching to '${target}' (${targetCommitId}).` },
      { type: 'warning', text: "You are in 'detached HEAD' state (分离头指针状态)." },
      { type: 'muted', text: `HEAD is now at ${targetCommitId} ${state.commits[targetCommitId].message}` },
    ],
    [{ type: 'CHECKOUT', summary: `分离 HEAD 检出提交 ${targetCommitId}`, affectedCommitIds: [targetCommitId] }],
  );
}

/**
 * Shared internal merge routine used by both `git merge` and `git pull`.
 */
function executeMergeIntoHead(
  state: GitRepoState,
  sourceLabel: string,
  targetId: CommitId,
): CommandResult {
  const headId = resolveHeadCommitId(state);
  const currentBranch = getCurrentBranchName(state);

  if (!headId) {
    // Unborn branch: fast-forward directly to targetId
    const targetNode = state.commits[targetId];
    const nextBranches = { ...state.branches };
    if (currentBranch) nextBranches[currentBranch] = targetId;
    return ok(
      {
        ...state,
        branches: nextBranches,
        workingDir: cloneFileMap(targetNode.tree),
        stagingArea: cloneFileMap(targetNode.tree),
      },
      [{ type: 'success', text: `Fast-forward to ${targetId} (${sourceLabel})` }],
      [{ type: 'MERGE_FF', summary: `快进至 ${targetId}`, affectedCommitIds: [targetId] }],
    );
  }

  if (headId === targetId || isAncestor(state.commits, targetId, headId)) {
    return ok(state, [{ type: 'info', text: 'Already up to date.' }]);
  }

  // Case 1: Fast-Forward merge!
  if (isAncestor(state.commits, headId, targetId)) {
    const targetNode = state.commits[targetId];
    const nextBranches = { ...state.branches };
    let nextHead = state.head;
    if (state.head.type === 'branch') {
      nextBranches[state.head.ref] = targetId;
    } else {
      nextHead = { type: 'detached', commitId: targetId };
    }

    const { nextWorkingDir, nextStagingArea } = checkoutCommitFiles(state, targetId);
    return ok(
      {
        ...state,
        branches: nextBranches,
        head: nextHead,
        workingDir: nextWorkingDir,
        stagingArea: nextStagingArea,
      },
      [
        { type: 'info', text: `Updating ${headId}..${targetId}` },
        { type: 'success', text: 'Fast-forward (快进合并：分支指针直接向前移动，无需新建合并提交)' },
        { type: 'muted', text: `HEAD 现在位于 ${targetId} (${targetNode.message})` },
      ],
      [{ type: 'MERGE_FF', summary: `快进合并 ${sourceLabel} -> ${targetId}`, affectedCommitIds: [targetId] }],
    );
  }

  // Case 2: 3-Way Merge!
  const lcaId = findLCA(state.commits, headId, targetId);
  const baseTree = lcaId && state.commits[lcaId] ? state.commits[lcaId].tree : {};
  const oursTree = state.commits[headId].tree;
  const theirsTree = state.commits[targetId].tree;
  const oursLabel = currentBranch ? `HEAD (${currentBranch})` : `HEAD (${headId})`;

  const { mergedTree, workingTree, conflicts } = threeWayMerge(
    baseTree,
    oursTree,
    theirsTree,
    oursLabel,
    sourceLabel,
  );

  const conflictPaths = Object.keys(conflicts);
  if (conflictPaths.length > 0) {
    const nextState: GitRepoState = {
      ...state,
      workingDir: workingTree,
      stagingArea: mergedTree,
      mergeState: {
        sourceBranch: sourceLabel,
        sourceCommitId: targetId,
        baseCommitId: lcaId,
        conflicts,
      },
    };

    const output: TerminalOutputLine[] = [
      ...conflictPaths.map((p): TerminalOutputLine => ({
        type: 'error',
        text: `CONFLICT (content): Merge conflict in ${p}`,
      })),
      {
        type: 'error',
        text: 'Automatic merge failed; fix conflicts and then commit the result.',
      },
      {
        type: 'hint',
        text: `提示：可点击右侧工作区标红的冲突文件打开「冲突解决器」，或在终端运行 \`cat ${conflictPaths[0]}\` 查看冲突标记，再用 \`resolve ${conflictPaths[0]} --ours|--theirs|--both\` 解决，最后 \`git add\` + \`git commit\`！`,
      },
    ];

    return {
      nextState,
      success: false,
      events: [
        {
          type: 'MERGE_CONFLICT',
          summary: `合并 ${sourceLabel} 时在 ${conflictPaths.join(', ')} 产生冲突`,
        },
      ],
      output,
    };
  }

  // Clean 3-way merge -> auto-create 2-parent merge commit
  const newId = `c${state.nextCommitSeq}`;
  const msg = `Merge '${sourceLabel}' into ${currentBranch ?? 'HEAD'}`;
  const newCommit = createCommitNode({
    id: newId,
    message: msg,
    parentIds: [headId, targetId],
    tree: mergedTree,
    timestamp: state.nextCommitSeq,
  });

  const nextBranches = { ...state.branches };
  let nextHead = state.head;
  if (state.head.type === 'branch') {
    nextBranches[state.head.ref] = newId;
  } else {
    nextHead = { type: 'detached', commitId: newId };
  }

  return ok(
    {
      ...state,
      workingDir: cloneFileMap(mergedTree),
      stagingArea: cloneFileMap(mergedTree),
      commits: { ...state.commits, [newId]: newCommit },
      branches: nextBranches,
      head: nextHead,
      nextCommitSeq: state.nextCommitSeq + 1,
    },
    [
      { type: 'success', text: `Merge made by the 'ort' strategy (三方合并成功).` },
      { type: 'info', text: `已自动创建双父节点合并提交 ${newId} (${newCommit.hash}): ${msg}` },
    ],
    [{ type: 'MERGE_COMMIT', summary: `三方合并创建提交 ${newId}`, affectedCommitIds: [newId] }],
  );
}

function handleGitMerge(state: GitRepoState, args: string[]): CommandResult {
  const err = requireInit(state);
  if (err) return err;

  if (args.length === 0) {
    return fail(state, [{ type: 'error', text: 'usage: git merge <branch> | git merge --abort' }]);
  }

  if (args[0] === '--abort') {
    if (!state.mergeState) {
      return fail(state, [{ type: 'error', text: 'fatal: There is no merge to abort.' }]);
    }
    const headTree = getHeadTree(state);
    return ok(
      {
        ...state,
        workingDir: cloneFileMap(headTree),
        stagingArea: cloneFileMap(headTree),
        mergeState: null,
      },
      [{ type: 'info', text: '已中止合并，工作区与暂存区已恢复至 HEAD 状态。' }],
      [{ type: 'MERGE_ABORT', summary: '中止了合并操作' }],
    );
  }

  if (state.mergeState || state.rebaseState) {
    return fail(state, [
      { type: 'error', text: 'error: 当前存在未完成的合并或变基操作，请先解决冲突或 --abort。' },
    ]);
  }

  const diff = computeWorkspaceDiff(state);
  if (diff.stagedChanges.length > 0 || diff.unstagedChanges.length > 0) {
    return fail(state, [
      { type: 'error', text: 'error: 工作区或暂存区有未提交的改动，请先 commit 后再执行 merge。' },
    ]);
  }

  const targetRef = args[0];
  const targetId = resolveRef(state, targetRef);
  if (!targetId || !state.commits[targetId]) {
    return fail(state, [{ type: 'error', text: `merge: ${targetRef} - not something we can merge` }]);
  }

  return executeMergeIntoHead(state, targetRef, targetId);
}

/**
 * Helper to replay a list of commits onto `ontoCommitId` during rebase.
 */
function replayRebaseCommits(
  state: GitRepoState,
  ontoBranch: string,
  ontoCommitId: CommitId,
  originalBranch: string,
  originalHeadId: CommitId,
  commitsToReplay: CommitId[],
): CommandResult {
  let currCommits = { ...state.commits };
  let currOntoId = ontoCommitId;
  let currSeq = state.nextCommitSeq;
  const createdIds: CommitId[] = [];
  const logLines: TerminalOutputLine[] = [];

  for (let i = 0; i < commitsToReplay.length; i++) {
    const cid = commitsToReplay[i];
    const origNode = currCommits[cid];
    if (!origNode) continue;

    // Skip merge commits in linear replay if any
    const parentTree =
      origNode.parentIds[0] && currCommits[origNode.parentIds[0]]
        ? currCommits[origNode.parentIds[0]].tree
        : {};
    const ontoTree = currCommits[currOntoId].tree;

    const { mergedTree, workingTree, conflicts } = threeWayMerge(
      parentTree,
      ontoTree,
      origNode.tree,
      ontoBranch,
      `${origNode.id} (${origNode.message})`,
    );

    if (Object.keys(conflicts).length > 0) {
      const rebaseState: RebaseState = {
        ontoBranch,
        ontoCommitId: currOntoId,
        originalBranch,
        originalHeadId,
        remainingCommitIds: commitsToReplay.slice(i + 1),
        currentCommitId: cid,
        conflicts,
      };

      const conflictPaths = Object.keys(conflicts);
      return {
        nextState: {
          ...state,
          commits: currCommits,
          workingDir: workingTree,
          stagingArea: mergedTree,
          head: { type: 'detached', commitId: currOntoId },
          rebaseState,
          nextCommitSeq: currSeq,
        },
        success: false,
        events: [{ type: 'REBASE_CONFLICT', summary: `变基重放 ${cid} 时产生冲突` }],
        output: [
          ...logLines,
          ...conflictPaths.map((p): TerminalOutputLine => ({
            type: 'error',
            text: `CONFLICT (content): Merge conflict in ${p} while replaying ${cid}`,
          })),
          {
            type: 'hint',
            text: '请解决冲突并执行 `git add <file>` 后运行 `git rebase --continue`（或 `git rebase --abort` 撤销）。',
          },
        ],
      };
    }

    const newId = generateRebasedCommitId(origNode.id, currCommits);
    const rebasedNode = createCommitNode({
      id: newId,
      message: origNode.message,
      parentIds: [currOntoId],
      tree: mergedTree,
      timestamp: currSeq,
      author: origNode.author,
      rebasedFrom: origNode.id,
    });

    currCommits[newId] = rebasedNode;
    currOntoId = newId;
    currSeq++;
    createdIds.push(newId);
    logLines.push({
      type: 'info',
      text: `Replaying ${origNode.id} -> ${newId} (${rebasedNode.hash}): ${origNode.message}`,
    });
  }

  // All commits replayed cleanly! Move branch pointer to new tip.
  const nextBranches = { ...state.branches, [originalBranch]: currOntoId };
  const finalTree = currCommits[currOntoId].tree;

  const nextState: GitRepoState = {
    ...state,
    commits: currCommits,
    branches: nextBranches,
    head: { type: 'branch', ref: originalBranch },
    workingDir: cloneFileMap(finalTree),
    stagingArea: cloneFileMap(finalTree),
    rebaseState: null,
    nextCommitSeq: currSeq,
  };

  return ok(
    nextState,
    [
      ...logLines,
      {
        type: 'success',
        text: `Successfully rebased and updated refs/heads/${originalBranch}.`,
      },
      {
        type: 'muted',
        text: `变基完成：生成了全新的线性提交 (${createdIds.join(' -> ')})，原来的旧提交在图中已变为半透明游离节点。`,
      },
    ],
    [
      {
        type: 'REBASE',
        summary: `将 ${originalBranch} 变基到 ${ontoBranch} 之上 (${createdIds.join(' -> ')})`,
        affectedCommitIds: createdIds,
      },
    ],
  );
}

function handleGitRebase(state: GitRepoState, args: string[]): CommandResult {
  const err = requireInit(state);
  if (err) return err;

  if (args.length === 0) {
    return fail(state, [
      { type: 'error', text: 'usage: git rebase <branch> | --continue | --abort' },
    ]);
  }

  if (args[0] === '--abort') {
    if (!state.rebaseState) {
      return fail(state, [{ type: 'error', text: 'fatal: No rebase in progress?' }]);
    }
    const { originalBranch, originalHeadId } = state.rebaseState;
    const origTree = state.commits[originalHeadId]?.tree ?? {};
    return ok(
      {
        ...state,
        branches: { ...state.branches, [originalBranch]: originalHeadId },
        head: { type: 'branch', ref: originalBranch },
        workingDir: cloneFileMap(origTree),
        stagingArea: cloneFileMap(origTree),
        rebaseState: null,
      },
      [{ type: 'info', text: `已中止变基，分支 '${originalBranch}' 已恢复至 ${originalHeadId}。` }],
      [{ type: 'REBASE_ABORT', summary: '中止了变基操作' }],
    );
  }

  if (args[0] === '--continue') {
    if (!state.rebaseState) {
      return fail(state, [{ type: 'error', text: 'fatal: No rebase in progress?' }]);
    }
    if (hasUnresolvedConflicts(state)) {
      return fail(state, [
        { type: 'error', text: 'error: 仍有未解决的冲突，请先解决冲突并 `git add` 后再运行 `git rebase --continue`。' },
      ]);
    }
    const rs = state.rebaseState;
    const origNode = rs.currentCommitId ? state.commits[rs.currentCommitId] : null;
    if (!origNode) {
      return fail(state, [{ type: 'error', text: '内部错误：缺少当前重放提交。' }]);
    }
    const newId = generateRebasedCommitId(origNode.id, state.commits);
    const rebasedNode = createCommitNode({
      id: newId,
      message: origNode.message,
      parentIds: [rs.ontoCommitId],
      tree: cloneFileMap(state.stagingArea),
      timestamp: state.nextCommitSeq,
      author: origNode.author,
      rebasedFrom: origNode.id,
    });
    const intermediateState: GitRepoState = {
      ...state,
      commits: { ...state.commits, [newId]: rebasedNode },
      nextCommitSeq: state.nextCommitSeq + 1,
      rebaseState: null,
    };

    return replayRebaseCommits(
      intermediateState,
      rs.ontoBranch,
      newId,
      rs.originalBranch,
      rs.originalHeadId,
      rs.remainingCommitIds,
    );
  }

  if (state.mergeState || state.rebaseState) {
    return fail(state, [{ type: 'error', text: 'error: 当前存在未完成的合并或变基操作。' }]);
  }

  const diff = computeWorkspaceDiff(state);
  if (diff.stagedChanges.length > 0 || diff.unstagedChanges.length > 0) {
    return fail(state, [
      { type: 'error', text: 'error: cannot rebase: You have unstaged or uncommitted changes.' },
    ]);
  }

  const currentBranch = getCurrentBranchName(state);
  if (!currentBranch) {
    return fail(state, [
      { type: 'error', text: 'error: 请先切换到一个分支上再执行 `git rebase`。' },
    ]);
  }

  const headId = resolveHeadCommitId(state);
  if (!headId) {
    return fail(state, [{ type: 'error', text: 'error: 当前分支还没有任何提交。' }]);
  }

  const ontoRef = args[0];
  const ontoId = resolveRef(state, ontoRef);
  if (!ontoId || !state.commits[ontoId]) {
    return fail(state, [{ type: 'error', text: `fatal: invalid upstream '${ontoRef}'` }]);
  }

  if (headId === ontoId || isAncestor(state.commits, ontoId, headId)) {
    return ok(state, [{ type: 'info', text: `Current branch ${currentBranch} is up to date.` }]);
  }

  if (isAncestor(state.commits, headId, ontoId)) {
    const ontoTree = state.commits[ontoId].tree;
    return ok(
      {
        ...state,
        branches: { ...state.branches, [currentBranch]: ontoId },
        workingDir: cloneFileMap(ontoTree),
        stagingArea: cloneFileMap(ontoTree),
      },
      [{ type: 'success', text: `Fast-forwarded ${currentBranch} to ${ontoRef} (${ontoId}).` }],
      [{ type: 'REBASE', summary: `快进变基 ${currentBranch} -> ${ontoId}`, affectedCommitIds: [ontoId] }],
    );
  }

  const lcaId = findLCA(state.commits, headId, ontoId);
  const toReplayNodes = getCommitRange(state.commits, lcaId, headId).filter(
    (n) => n.parentIds.length <= 1,
  );
  const toReplayIds = toReplayNodes.map((n) => n.id);

  return replayRebaseCommits(state, ontoRef, ontoId, currentBranch, headId, toReplayIds);
}

function handleGitPull(state: GitRepoState, args: string[]): CommandResult {
  const err = requireInit(state);
  if (err) return err;

  if (state.mergeState || state.rebaseState) {
    return fail(state, [{ type: 'error', text: 'error: 当前存在未完成的合并或变基操作。' }]);
  }

  const diff = computeWorkspaceDiff(state);
  if (diff.stagedChanges.length > 0 || diff.unstagedChanges.length > 0) {
    return fail(state, [
      { type: 'error', text: 'error: 工作区或暂存区有未提交的改动，请先提交后再执行 `git pull`。' },
    ]);
  }

  let useRebase = false;
  const positional: string[] = [];
  for (const arg of args) {
    if (arg === '--rebase' || arg === '-r') {
      useRebase = true;
    } else if (!arg.startsWith('-')) {
      positional.push(arg);
    }
  }

  const currentBranch = getCurrentBranchName(state);
  const remoteName = positional[0] ?? (Object.keys(state.remotes)[0] || 'origin');
  const branchName = positional[1] ?? currentBranch ?? 'main';

  // Step 1: Fetch from remote
  const fetchRes = performFetch(state, remoteName);
  if (!fetchRes.success) {
    return {
      nextState: fetchRes.nextState,
      output: fetchRes.output,
      success: false,
      events: fetchRes.events,
    };
  }

  const fetchedState = fetchRes.nextState;
  const trackingKey = `${remoteName}/${branchName}`;
  const remoteTip = fetchedState.remoteTrackingBranches[trackingKey];

  if (!remoteTip || !fetchedState.commits[remoteTip]) {
    return ok(
      fetchedState,
      [
        ...fetchRes.output,
        { type: 'muted', text: `远程仓库 '${remoteName}' 上暂无分支 '${branchName}'。` },
      ],
      fetchRes.events,
    );
  }

  // Step 2: Integrate via rebase or merge
  const integrateRes = useRebase
    ? handleGitRebase(fetchedState, [trackingKey])
    : executeMergeIntoHead(fetchedState, trackingKey, remoteTip);

  return {
    nextState: integrateRes.nextState,
    success: integrateRes.success,
    output: [...fetchRes.output, ...integrateRes.output],
    events: [
      ...fetchRes.events,
      ...integrateRes.events,
      ...(integrateRes.success
        ? [{ type: 'PULL' as const, summary: `从 ${trackingKey} 拉取并整合更新` }]
        : []),
    ],
  };
}
