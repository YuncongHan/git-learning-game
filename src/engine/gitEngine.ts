import type { Language } from '../i18n/types';
import { suggestGitSubcommand } from './autocomplete';
import { parseCommandLine } from './commandParser';
import {
  appendReflog,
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
import { createPullRequest, mergePullRequest } from './pullRequest';
import { handlePushCommand, handleRemoteCommand, performFetch } from './remoteSync';
import type {
  CommandResult,
  CommitId,
  CommitNode,
  EngineEvent,
  FileMap,
  GitRepoState,
  InteractiveRebaseSession,
  PrMergeStrategy,
  RebasePlanEntry,
  RebaseState,
  StashEntry,
  TerminalOutputLine,
} from './types';

function ok(
  nextState: GitRepoState,
  output: TerminalOutputLine[],
  events: EngineEvent[] = [],
): CommandResult {
  return { nextState, output, success: true, events };
}

function fail(state: GitRepoState, output: TerminalOutputLine[]): CommandResult {
  return { nextState: state, output, success: false, events: [] };
}

function tx(lang: Language, zh: string, en: string): string {
  return lang === 'en' ? en : zh;
}

function requireInit(state: GitRepoState, lang: Language): CommandResult | null {
  if (!state.initialized) {
    return fail(state, [
      { type: 'error', text: 'fatal: not a git repository (or any of the parent directories): .git' },
      {
        type: 'hint',
        text: tx(
          lang,
          '提示：当前目录还没有初始化为 Git 仓库，请先执行 `git init`。',
          'Hint: This folder is not a Git repository yet. Run `git init` first.',
        ),
      },
    ]);
  }
  return null;
}

function hasActiveMultiStepOp(state: GitRepoState): boolean {
  return Boolean(
    state.mergeState || state.rebaseState || state.cherryPickState || state.revertState,
  );
}

function isValidBranchName(name: string): boolean {
  if (!name || name.startsWith('-') || name.startsWith('/') || name.endsWith('/')) return false;
  if (name === 'HEAD' || name.includes('..') || /\s/.test(name)) return false;
  return /^[A-Za-z0-9._/-]+$/.test(name);
}

export function applyDirectFileEdit(
  state: GitRepoState,
  path: string,
  content: string,
  isConflictResolution = false,
  lang: Language = 'zh',
): CommandResult {
  const trimmedPath = path.trim();
  if (!trimmedPath) {
    return fail(state, [{ type: 'error', text: tx(lang, '文件名不能为空。', 'Filename cannot be empty.') }]);
  }

  const nextWorkingDir: FileMap = { ...state.workingDir, [trimmedPath]: content };
  const nextState: GitRepoState = { ...state, workingDir: nextWorkingDir };

  if (isConflictResolution) {
    const nextAction = state.rebaseState
      ? `git rebase --continue`
      : state.cherryPickState
        ? `git cherry-pick --continue`
        : state.revertState
          ? `git revert --continue`
          : `git commit -m "resolve conflict"`;
    return ok(
      nextState,
      [
        {
          type: 'success',
          text: tx(
            lang,
            `已更新冲突文件 "${trimmedPath}" 的内容。`,
            `Updated conflicted file "${trimmedPath}".`,
          ),
        },
        {
          type: 'hint',
          text: tx(
            lang,
            `下一步：请执行 \`git add ${trimmedPath}\` 标记冲突已解决，然后执行 \`${nextAction}\` 完成操作。`,
            `Next: run \`git add ${trimmedPath}\` to mark resolved, then \`${nextAction}\`.`,
          ),
        },
      ],
      [
        {
          type: 'CONFLICT_RESOLVE',
          summary: tx(lang, `编辑解决了冲突文件 ${trimmedPath}`, `Resolved conflict in ${trimmedPath}`),
        },
      ],
    );
  }

  return ok(
    nextState,
    [
      {
        type: 'info',
        text: tx(lang, `已保存工作区文件 "${trimmedPath}"。`, `Saved working directory file "${trimmedPath}".`),
      },
    ],
    [
      {
        type: 'FILE_EDIT',
        summary: tx(lang, `修改了工作区文件 ${trimmedPath}`, `Edited file ${trimmedPath}`),
      },
    ],
  );
}

export function applyDirectFileDelete(
  state: GitRepoState,
  path: string,
  lang: Language = 'zh',
): CommandResult {
  if (!(path in state.workingDir)) {
    return fail(state, [
      { type: 'error', text: tx(lang, `文件 "${path}" 不存在。`, `File "${path}" does not exist.`) },
    ]);
  }
  const nextWorkingDir = { ...state.workingDir };
  delete nextWorkingDir[path];
  return ok(
    { ...state, workingDir: nextWorkingDir },
    [
      {
        type: 'info',
        text: tx(lang, `已从工作区删除文件 "${path}"。`, `Deleted "${path}" from working directory.`),
      },
    ],
    [
      {
        type: 'FILE_EDIT',
        summary: tx(lang, `删除了工作区文件 ${path}`, `Deleted file ${path}`),
      },
    ],
  );
}

export function executeInteractiveRebasePlan(
  state: GitRepoState,
  session: InteractiveRebaseSession,
  planEntries: RebasePlanEntry[],
  lang: Language = 'zh',
): CommandResult {
  const kept = planEntries.filter((e) => e.action !== 'drop');
  if (kept.length === 0) {
    const ontoNode = state.commits[session.ontoCommitId];
    const nextBranches = { ...state.branches, [session.originalBranch]: session.ontoCommitId };
    const nextState: GitRepoState = {
      ...state,
      branches: nextBranches,
      head: { type: 'branch', ref: session.originalBranch },
      workingDir: cloneFileMap(ontoNode.tree),
      stagingArea: cloneFileMap(ontoNode.tree),
      reflog: appendReflog(
        state,
        session.ontoCommitId,
        'rebase -i',
        `rebase (finish): dropped all commits onto ${session.ontoCommitId}`,
        session.originalBranch,
      ),
    };
    return ok(
      nextState,
      [
        {
          type: 'success',
          text: tx(
            lang,
            `变基完成：已丢弃所选提交，${session.originalBranch} 现指向 ${session.ontoCommitId}。`,
            `Rebase finished: dropped selected commits; ${session.originalBranch} now points to ${session.ontoCommitId}.`,
          ),
        },
      ],
      [
        {
          type: 'REBASE_SQUASH',
          summary: tx(
            lang,
            `变基清理分支 ${session.originalBranch}`,
            `Cleaned branch ${session.originalBranch} via rebase`,
          ),
          affectedCommitIds: [session.ontoCommitId],
        },
      ],
    );
  }

  if (kept[0].action === 'squash' || kept[0].action === 'fixup') {
    return fail(state, [
      {
        type: 'error',
        text: tx(
          lang,
          'error: 第一个保留的提交不能设为 squash 或 fixup，必须为 pick！',
          'error: The first kept commit must be `pick` (cannot be `squash` or `fixup`).',
        ),
      },
    ]);
  }

  const groups: RebasePlanEntry[][] = [];
  for (const entry of kept) {
    if (entry.action === 'pick') {
      groups.push([entry]);
    } else {
      groups[groups.length - 1].push(entry);
    }
  }

  const nextCommits: Record<CommitId, CommitNode> = { ...state.commits };
  let currOntoId = session.ontoCommitId;
  let currSeq = state.nextCommitSeq;
  const createdIds: CommitId[] = [];
  const logLines: TerminalOutputLine[] = [];

  for (const group of groups) {
    let workingTree = cloneFileMap(nextCommits[currOntoId].tree);

    for (const step of group) {
      const orig = nextCommits[step.commitId];
      if (!orig) continue;
      const parentTree =
        orig.parentIds[0] && nextCommits[orig.parentIds[0]]
          ? nextCommits[orig.parentIds[0]].tree
          : {};
      const { mergedTree, conflicts } = threeWayMerge(
        parentTree,
        workingTree,
        orig.tree,
        session.ontoRef,
        `${orig.id} (${orig.message})`,
      );
      if (Object.keys(conflicts).length > 0) {
        return fail(state, [
          {
            type: 'error',
            text: tx(
              lang,
              `变基压缩重放 ${orig.id} 时在 ${Object.keys(conflicts).join(', ')} 发生冲突，操作已中止。`,
              `Conflict in ${Object.keys(conflicts).join(', ')} while replaying ${orig.id}; interactive rebase aborted.`,
            ),
          },
        ]);
      }
      workingTree = mergedTree;
    }

    const isSquashGroup = group.length > 1;
    const baseEntry = group[0];
    const combinedMessage = isSquashGroup
      ? baseEntry.message.trim() ||
        group
          .filter((g) => g.action !== 'fixup')
          .map((g) => g.message)
          .join(' + ')
      : baseEntry.message.trim() || nextCommits[baseEntry.commitId]?.message || 'rebased commit';

    const newId = isSquashGroup
      ? `c${currSeq}`
      : generateRebasedCommitId(baseEntry.commitId, nextCommits);

    const newNode = createCommitNode({
      id: newId,
      message: combinedMessage,
      parentIds: [currOntoId],
      tree: workingTree,
      timestamp: currSeq,
      author: 'You',
      rebasedFrom: isSquashGroup ? undefined : baseEntry.commitId,
      squashedFrom: isSquashGroup ? group.map((g) => g.commitId) : undefined,
    });

    nextCommits[newId] = newNode;
    currOntoId = newId;
    currSeq++;
    createdIds.push(newId);

    if (isSquashGroup) {
      logLines.push({
        type: 'info',
        text: `Squashed [${group.map((g) => g.commitId).join(' + ')}] -> ${newId} (${newNode.hash}): ${combinedMessage}`,
      });
    } else {
      logLines.push({
        type: 'info',
        text: `Picked ${baseEntry.commitId} -> ${newId} (${newNode.hash}): ${combinedMessage}`,
      });
    }
  }

  const finalTree = nextCommits[currOntoId].tree;
  const nextState: GitRepoState = {
    ...state,
    commits: nextCommits,
    branches: { ...state.branches, [session.originalBranch]: currOntoId },
    head: { type: 'branch', ref: session.originalBranch },
    workingDir: cloneFileMap(finalTree),
    stagingArea: cloneFileMap(finalTree),
    rebaseState: null,
    nextCommitSeq: currSeq,
    reflog: appendReflog(
      state,
      currOntoId,
      'rebase -i',
      `rebase (finish): returning to refs/heads/${session.originalBranch}`,
      session.originalBranch,
    ),
  };

  return ok(
    nextState,
    [
      ...logLines,
      {
        type: 'success',
        text: `Successfully rebased and updated refs/heads/${session.originalBranch} (${createdIds.join(' -> ')}).`,
      },
    ],
    [
      {
        type: 'REBASE_SQUASH',
        summary: tx(
          lang,
          `交互式变基压缩完成 -> ${createdIds.join(' -> ')}`,
          `Interactive rebase finished -> ${createdIds.join(' -> ')}`,
        ),
        affectedCommitIds: createdIds,
      },
    ],
  );
}

export function executeCommand(
  state: GitRepoState,
  rawInput: string,
  lang: Language = 'zh',
): CommandResult {
  const parsed = parseCommandLine(rawInput);
  if (parsed.error) {
    return fail(state, [
      {
        type: 'error',
        text: lang === 'en' ? `Syntax error: check quotes or redirection syntax.` : parsed.error,
      },
    ]);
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
      return handleHelp(state, lang);
    case 'ls':
      return handleLs(state, lang);
    case 'cat':
      return handleCat(state, args);
    case 'touch':
      return handleTouch(state, args, lang);
    case 'echo':
      return handleEcho(state, args, redirect, lang);
    case 'edit':
      return handleEdit(state, args, lang);
    case 'rm':
      return handleRm(state, args, lang);
    case 'resolve':
      return handleResolve(state, args, lang);
    case 'gh':
      return handleGhCommand(state, args, lang);
    case 'git':
      return handleGitCommand(state, args, lang);
    default:
      return fail(state, [
        { type: 'error', text: `command not found: ${cmd}` },
        {
          type: 'hint',
          text: tx(
            lang,
            '提示：输入 `help` 查看所有支持的 Git / gh 命令与工作区辅助命令。',
            'Hint: Type `help` to list all supported Git, gh, and virtual workspace commands.',
          ),
        },
      ]);
  }
}

function handleHelp(state: GitRepoState, lang: Language): CommandResult {
  if (lang === 'en') {
    return ok(state, [
      { type: 'info', text: '=== Core Git Commands (L1–L5) ===' },
      { type: 'muted', text: '  git init / status / add <file|.> / commit -m "<msg>"' },
      { type: 'muted', text: '  git log [--oneline] / diff [--staged]' },
      { type: 'muted', text: '  git branch [name|-d] / switch [-c] <br> / checkout [-b] <ref>' },
      { type: 'muted', text: '  git merge <br> [--abort] / rebase <br>' },
      { type: 'muted', text: '  git remote add origin <url> / fetch / pull / push' },
      { type: 'info', text: '=== Advanced History & GitHub PR Commands (L6–L12) ===' },
      { type: 'muted', text: '  git cherry-pick <commit>               Copy a single commit onto HEAD' },
      { type: 'muted', text: '  git reset --soft|--mixed|--hard <ref>  Move HEAD / index / working tree' },
      { type: 'muted', text: '  git revert <commit>                    Safely undo a commit with a new one' },
      { type: 'muted', text: '  git stash [push|pop|apply|list]        Temporarily stash dirty changes' },
      { type: 'muted', text: '  git reflog                             Inspect HEAD log & rescue commits' },
      { type: 'muted', text: '  git rebase -i <base>                   Open interactive squash editor' },
      { type: 'muted', text: '  gh pr create / list / merge            Simulate GitHub Pull Requests' },
      { type: 'info', text: '=== Virtual Workspace & Terminal Helpers ===' },
      { type: 'muted', text: '  ls / cat / touch / echo ".." > file / edit / rm / resolve' },
      { type: 'muted', text: '  hint / undo / reset / clear' },
    ]);
  }

  return ok(state, [
    { type: 'info', text: '=== 基础与分支命令 (L1–L5) ===' },
    { type: 'muted', text: '  git init / status / add <file|.> / commit -m "<msg>"' },
    { type: 'muted', text: '  git log [--oneline] / diff [--staged]' },
    { type: 'muted', text: '  git branch [name|-d] / switch [-c] <br> / checkout [-b] <ref>' },
    { type: 'muted', text: '  git merge <br> [--abort] / rebase <br>' },
    { type: 'muted', text: '  git remote add origin <url> / fetch / pull / push' },
    { type: 'info', text: '=== 进阶历史操控与协作命令 (L6–L12) ===' },
    { type: 'muted', text: '  git cherry-pick <commit>         摘取单个提交应用到当前分支' },
    { type: 'muted', text: '  git reset --soft|--mixed|--hard <ref>  回退指针/暂存区/工作区' },
    { type: 'muted', text: '  git revert <commit>              生成反向提交安全撤销公共历史' },
    { type: 'muted', text: '  git stash [push|pop|apply|list]  储藏与恢复未提交的工作区改动' },
    { type: 'muted', text: '  git reflog                       查看 HEAD 移动记录并找回孤立提交' },
    { type: 'muted', text: '  git rebase -i <base>             打开交互式变基压缩编辑器 (或 --squash)' },
    { type: 'muted', text: '  gh pr create / list / merge      创建并合并模拟 GitHub Pull Request' },
    { type: 'info', text: '=== 虚拟工作区与终端辅助 ===' },
    { type: 'muted', text: '  ls / cat / touch / echo ".." > file / edit / rm / resolve' },
    { type: 'muted', text: '  hint / undo / reset / clear' },
  ]);
}

function handleLs(state: GitRepoState, lang: Language): CommandResult {
  const files = Object.keys(state.workingDir).sort();
  if (files.length === 0) {
    return ok(state, [{ type: 'muted', text: tx(lang, '(工作区为空)', '(working directory is empty)') }]);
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
      type:
        line.startsWith('<<<<<<<') || line.startsWith('=======') || line.startsWith('>>>>>>>')
          ? 'warning'
          : 'info',
      text: line,
    })),
  );
}

function handleTouch(state: GitRepoState, args: string[], lang: Language): CommandResult {
  if (args.length === 0) return fail(state, [{ type: 'error', text: 'usage: touch <filename>' }]);
  const nextWorking = { ...state.workingDir };
  for (const file of args) {
    if (!(file in nextWorking)) {
      nextWorking[file] = '';
    }
  }
  return ok(
    { ...state, workingDir: nextWorking },
    [
      {
        type: 'success',
        text: tx(lang, `已在工作区创建/更新文件：${args.join(', ')}`, `Created/touched: ${args.join(', ')}`),
      },
    ],
    [{ type: 'FILE_EDIT', summary: tx(lang, `创建了文件 ${args.join(', ')}`, `Created ${args.join(', ')}`) }],
  );
}

function handleEcho(
  state: GitRepoState,
  args: string[],
  redirect: { mode: 'overwrite' | 'append'; target: string } | undefined,
  lang: Language,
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
        text: tx(
          lang,
          `已${redirect.mode === 'append' ? '追加' : '写入'}内容到 "${redirect.target}"`,
          `${redirect.mode === 'append' ? 'Appended' : 'Wrote'} content to "${redirect.target}"`,
        ),
      },
    ],
    [{ type: 'FILE_EDIT', summary: tx(lang, `写入文件 ${redirect.target}`, `Updated ${redirect.target}`) }],
  );
}

function handleEdit(state: GitRepoState, args: string[], lang: Language): CommandResult {
  const [file, ...rest] = args;
  if (!file || rest.length === 0) {
    return fail(state, [
      { type: 'error', text: 'usage: edit <filename> "<content>"' },
      { type: 'hint', text: tx(lang, '示例：edit app.js "console.log(\'hello\')"', 'Example: edit app.js "console.log(\'hello\')"') },
    ]);
  }
  return applyDirectFileEdit(state, file, rest.join(' '), false, lang);
}

function handleRm(state: GitRepoState, args: string[], lang: Language): CommandResult {
  const file = args[0];
  if (!file) return fail(state, [{ type: 'error', text: 'usage: rm <filename>' }]);
  return applyDirectFileDelete(state, file, lang);
}

function handleResolve(state: GitRepoState, args: string[], lang: Language): CommandResult {
  const conflicts = getActiveConflicts(state);
  if (Object.keys(conflicts).length === 0) {
    return fail(state, [
      { type: 'error', text: tx(lang, '当前没有任何冲突需要解决。', 'There are no active conflicts to resolve.') },
    ]);
  }

  const [file, strategy] = args;
  if (!file || !strategy) {
    return fail(state, [
      { type: 'error', text: 'usage: resolve <file> --ours | --theirs | --both' },
      {
        type: 'hint',
        text: tx(
          lang,
          `当前冲突文件：${Object.keys(conflicts).join(', ')}`,
          `Conflicted files: ${Object.keys(conflicts).join(', ')}`,
        ),
      },
    ]);
  }

  const conflict = conflicts[file];
  if (!conflict) {
    return fail(state, [
      {
        type: 'error',
        text: tx(lang, `文件 "${file}" 当前不在冲突列表中。`, `File "${file}" is not currently conflicted.`),
      },
    ]);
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
      {
        type: 'error',
        text: tx(
          lang,
          `未知策略 "${strategy}"，请使用 --ours、--theirs 或 --both。`,
          `Unknown strategy "${strategy}". Use --ours, --theirs, or --both.`,
        ),
      },
    ]);
  }

  return applyDirectFileEdit(state, file, resolvedText, true, lang);
}

function handleGhCommand(state: GitRepoState, args: string[], lang: Language): CommandResult {
  if (args.length === 0 || args[0] !== 'pr') {
    return fail(state, [
      { type: 'info', text: 'usage: gh pr <list | create | merge> [options]' },
      {
        type: 'hint',
        text: tx(
          lang,
          '示例：gh pr create --title "feat: search"  或  gh pr merge 1 --squash',
          'Example: gh pr create --title "feat: search"  or  gh pr merge 1 --squash',
        ),
      },
    ]);
  }

  const sub = args[1];
  const rest = args.slice(2);

  if (!sub || sub === 'view') {
    return {
      nextState: state,
      success: true,
      events: [],
      output: [
        {
          type: 'info',
          text: tx(lang, '正在打开模拟 GitHub Pull Requests 面板...', 'Opening simulated GitHub Pull Requests modal...'),
        },
      ],
      openPullRequestModal: true,
    };
  }

  if (sub === 'list') {
    const prs = state.remoteRepo?.pullRequests ?? [];
    if (prs.length === 0) {
      return ok(state, [
        { type: 'muted', text: tx(lang, 'GitHub 远程仓库暂无 Pull Request。', 'No Pull Requests found on remote GitHub.') },
      ]);
    }
    return ok(
      state,
      prs.map((pr) => ({
        type: pr.status === 'open' ? 'info' : 'success',
        text: `#${pr.id} [${pr.status.toUpperCase()}${pr.mergedStrategy ? `:${pr.mergedStrategy}` : ''}] ${pr.title} (${pr.sourceBranch} -> ${pr.targetBranch})`,
      })),
    );
  }

  if (sub === 'create') {
    const currentBranch = getCurrentBranchName(state) ?? '';
    let headBranch = currentBranch;
    let baseBranch = state.remoteRepo?.defaultBranch ?? 'main';
    let title = '';
    for (let i = 0; i < rest.length; i++) {
      if ((rest[i] === '--head' || rest[i] === '-H') && rest[i + 1]) {
        headBranch = rest[++i];
      } else if ((rest[i] === '--base' || rest[i] === '-B') && rest[i + 1]) {
        baseBranch = rest[++i];
      } else if ((rest[i] === '--title' || rest[i] === '-t') && rest[i + 1]) {
        title = rest[++i];
      }
    }
    if (!title) {
      title = `feat: merge ${headBranch} into ${baseBranch}`;
    }
    return createPullRequest(
      state,
      { sourceBranch: headBranch, targetBranch: baseBranch, title },
      lang,
    );
  }

  if (sub === 'merge') {
    let strategy: PrMergeStrategy = 'merge';
    let prId: number | null = null;
    for (const token of rest) {
      if (token === '--squash' || token === '-s') strategy = 'squash';
      else if (token === '--rebase' || token === '-r') strategy = 'rebase';
      else if (token === '--merge' || token === '-m') strategy = 'merge';
      else if (/^#?\d+$/.test(token)) prId = Number(token.replace(/^#/, ''));
    }
    if (prId === null) {
      const openPr = (state.remoteRepo?.pullRequests ?? []).find((p) => p.status === 'open');
      if (!openPr) {
        return fail(state, [
          {
            type: 'error',
            text: tx(
              lang,
              '没有找到可合并的 Open Pull Request，请先 `gh pr create`。',
              'No open Pull Request found. Create one first with `gh pr create`.',
            ),
          },
        ]);
      }
      prId = openPr.id;
    }
    return mergePullRequest(state, prId, strategy, undefined, lang);
  }

  return fail(state, [
    { type: 'error', text: `unknown gh pr subcommand: ${sub}` },
    { type: 'hint', text: 'Usage: gh pr list | gh pr create | gh pr merge <id> --merge|--squash|--rebase' },
  ]);
}

function handleGitCommand(state: GitRepoState, args: string[], lang: Language): CommandResult {
  if (args.length === 0) {
    return fail(state, [
      { type: 'info', text: 'usage: git <command> [<args>]' },
      {
        type: 'hint',
        text: tx(
          lang,
          '常用子命令：init, status, add, commit, branch, switch, merge, rebase, cherry-pick, reset, revert, stash, reflog, remote, pull, push',
          'Common commands: init, status, add, commit, branch, switch, merge, rebase, cherry-pick, reset, revert, stash, reflog, remote, pull, push',
        ),
      },
    ]);
  }

  const [sub, ...rest] = args;
  switch (sub) {
    case 'init':
      return handleGitInit(state, rest, lang);
    case 'status':
      return handleGitStatus(state, lang);
    case 'add':
      return handleGitAdd(state, rest, lang);
    case 'commit':
      return handleGitCommit(state, rest, lang);
    case 'log':
      return handleGitLog(state, rest, lang);
    case 'diff':
      return handleGitDiff(state, rest, lang);
    case 'branch':
      return handleGitBranch(state, rest, lang);
    case 'switch':
      return handleGitSwitch(state, rest, lang);
    case 'checkout':
      return handleGitCheckout(state, rest, lang);
    case 'merge':
      return handleGitMerge(state, rest, lang);
    case 'rebase':
      return handleGitRebase(state, rest, lang);
    case 'cherry-pick':
      return handleGitCherryPick(state, rest, lang);
    case 'reset':
      return handleGitReset(state, rest, lang);
    case 'revert':
      return handleGitRevert(state, rest, lang);
    case 'stash':
      return handleGitStash(state, rest, lang);
    case 'reflog':
      return handleGitReflog(state, rest, lang);
    case 'remote':
      return handleRemoteCommand(state, rest, lang);
    case 'fetch': {
      const res = performFetch(state, rest[0], lang);
      return {
        nextState: res.nextState,
        output: res.output,
        success: res.success,
        events: res.events,
      };
    }
    case 'push':
      return handlePushCommand(state, rest, lang);
    case 'pull':
      return handleGitPull(state, rest, lang);
    default: {
      const suggestion = suggestGitSubcommand(sub);
      const output: TerminalOutputLine[] = [
        { type: 'error', text: `git: '${sub}' is not a git command. See 'help'.` },
      ];
      if (suggestion) {
        output.push({
          type: 'hint',
          text: tx(lang, `你是不是想输入 \`git ${suggestion}\`？`, `Did you mean \`git ${suggestion}\`?`),
        });
      }
      return fail(state, output);
    }
  }
}

function handleGitInit(state: GitRepoState, args: string[], lang: Language): CommandResult {
  let defaultBranch = 'main';
  const bIdx = args.indexOf('-b');
  if (bIdx !== -1 && args[bIdx + 1]) {
    if (!isValidBranchName(args[bIdx + 1])) {
      return fail(state, [
        { type: 'error', text: `fatal: '${args[bIdx + 1]}' is not a valid branch name.` },
      ]);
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
    stashes: state.stashes ?? [],
    reflog: state.reflog ?? [],
  };

  return ok(
    nextState,
    [
      { type: 'success', text: `Initialized empty Git repository in ~/project/.git/` },
      {
        type: 'muted',
        text: tx(
          lang,
          `默认分支已设为 '${defaultBranch}'（HEAD -> ${defaultBranch}，尚未产生首次提交）。`,
          `Default branch set to '${defaultBranch}' (HEAD -> ${defaultBranch}, unborn).`,
        ),
      },
    ],
    [
      {
        type: 'INIT',
        summary: tx(
          lang,
          `初始化了本地 Git 仓库 (默认分支 ${defaultBranch})`,
          `Initialized local Git repo (branch ${defaultBranch})`,
        ),
      },
    ],
  );
}

function handleGitStatus(state: GitRepoState, lang: Language): CommandResult {
  const err = requireInit(state, lang);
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

  const stashCount = state.stashes?.length ?? 0;
  if (stashCount > 0) {
    output.push({
      type: 'muted',
      text: tx(
        lang,
        `Stashed entries: ${stashCount} (可用 \`git stash list\` 查看)`,
        `Stashed entries: ${stashCount} (use \`git stash list\` to inspect)`,
      ),
    });
  }

  if (state.mergeState) {
    output.push({
      type: 'warning',
      text: `You have unmerged paths (merging '${state.mergeState.sourceBranch}').`,
    });
    output.push({
      type: 'hint',
      text: tx(
        lang,
        '  (解决冲突后运行 `git add <file>` 并 `git commit`，或运行 `git merge --abort` 中止合并)',
        '  (fix conflicts and run `git add <file>` then `git commit`, or `git merge --abort`)',
      ),
    });
  } else if (state.rebaseState) {
    output.push({
      type: 'warning',
      text: `rebase in progress; onto ${state.rebaseState.ontoCommitId}`,
    });
  } else if (state.cherryPickState) {
    output.push({
      type: 'warning',
      text: `cherry-pick in progress (${state.cherryPickState.sourceCommitId})`,
    });
  } else if (state.revertState) {
    output.push({
      type: 'warning',
      text: `revert in progress (${state.revertState.targetCommitId})`,
    });
  }

  const diff = computeWorkspaceDiff(state);

  if (diff.conflictedFiles.length > 0) {
    output.push({
      type: 'error',
      text: tx(lang, 'Unmerged paths (冲突文件):', 'Unmerged paths:'),
    });
    for (const file of diff.conflictedFiles) {
      output.push({ type: 'error', text: `\tboth modified:   ${file}` });
    }
  }

  if (diff.stagedChanges.length > 0) {
    output.push({
      type: 'success',
      text: tx(lang, 'Changes to be committed (暂存区待提交):', 'Changes to be committed:'),
    });
    for (const item of diff.stagedChanges) {
      const label = item.status === 'added' ? 'new file' : item.status;
      output.push({ type: 'diff-add', text: `\t${label.padEnd(10)} ${item.path}` });
    }
  }

  if (diff.unstagedChanges.length > 0) {
    output.push({
      type: 'warning',
      text: tx(lang, 'Changes not staged for commit (工作区已修改未暂存):', 'Changes not staged for commit:'),
    });
    for (const item of diff.unstagedChanges) {
      output.push({ type: 'diff-del', text: `\t${item.status.padEnd(10)} ${item.path}` });
    }
  }

  if (diff.untrackedFiles.length > 0) {
    output.push({
      type: 'warning',
      text: tx(lang, 'Untracked files (未跟踪文件):', 'Untracked files:'),
    });
    for (const file of diff.untrackedFiles) {
      output.push({ type: 'diff-del', text: `\t${file}` });
    }
  }

  if (diff.isClean && !hasActiveMultiStepOp(state)) {
    output.push({ type: 'success', text: 'nothing to commit, working tree clean' });
  }

  return ok(state, output);
}

function handleGitAdd(state: GitRepoState, args: string[], lang: Language): CommandResult {
  const err = requireInit(state, lang);
  if (err) return err;

  if (args.length === 0) {
    return fail(state, [
      { type: 'error', text: 'Nothing specified, nothing added.' },
      { type: 'hint', text: tx(lang, '示例：git add .  或  git add README.md', 'Example: git add .  or  git add README.md') },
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
  const nextMergeState = state.mergeState
    ? { ...state.mergeState, conflicts: { ...state.mergeState.conflicts } }
    : null;
  const nextRebaseState = state.rebaseState
    ? { ...state.rebaseState, conflicts: { ...state.rebaseState.conflicts } }
    : null;
  const nextCherryPickState = state.cherryPickState
    ? { ...state.cherryPickState, conflicts: { ...state.cherryPickState.conflicts } }
    : null;
  const nextRevertState = state.revertState
    ? { ...state.revertState, conflicts: { ...state.revertState.conflicts } }
    : null;

  const stagedList: string[] = [];
  const resolvedList: string[] = [];

  for (const path of targets) {
    const inWork = path in state.workingDir;
    const inStage = path in state.stagingArea;
    const conflict = activeConflicts[path];

    if (!inWork && !inStage && !conflict) {
      return fail(state, [
        { type: 'error', text: `fatal: pathspec '${path}' did not match any files` },
      ]);
    }

    if (conflict && !conflict.resolved) {
      if (inWork && hasConflictMarkers(state.workingDir[path])) {
        return fail(state, [
          {
            type: 'error',
            text: tx(
              lang,
              `error: 文件 "${path}" 中仍残留冲突标记 (<<<<<<< / ======= / >>>>>>>)，无法标记为已解决。`,
              `error: File "${path}" still contains conflict markers (<<<<<<< / ======= / >>>>>>>).`,
            ),
          },
          {
            type: 'hint',
            text: tx(
              lang,
              `请先点击工作区中的 "${path}" 打开冲突解决面板，或执行 \`resolve ${path} --ours|--theirs|--both\`。`,
              `Click "${path}" in Working Dir to resolve visually, or run \`resolve ${path} --ours|--theirs|--both\`.`,
            ),
          },
        ]);
      }

      if (nextMergeState?.conflicts[path]) {
        nextMergeState.conflicts[path] = { ...nextMergeState.conflicts[path], resolved: true };
      }
      if (nextRebaseState?.conflicts[path]) {
        nextRebaseState.conflicts[path] = { ...nextRebaseState.conflicts[path], resolved: true };
      }
      if (nextCherryPickState?.conflicts[path]) {
        nextCherryPickState.conflicts[path] = {
          ...nextCherryPickState.conflicts[path],
          resolved: true,
        };
      }
      if (nextRevertState?.conflicts[path]) {
        nextRevertState.conflicts[path] = { ...nextRevertState.conflicts[path], resolved: true };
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
    cherryPickState: nextCherryPickState,
    revertState: nextRevertState,
  };

  const output: TerminalOutputLine[] = [];
  if (resolvedList.length > 0) {
    output.push({
      type: 'success',
      text: tx(
        lang,
        `已将冲突文件标记为已解决并暂存：${resolvedList.join(', ')}`,
        `Marked conflict resolved and staged: ${resolvedList.join(', ')}`,
      ),
    });
    if (!hasUnresolvedConflicts(nextState)) {
      if (nextState.mergeState) {
        output.push({
          type: 'hint',
          text: tx(
            lang,
            '所有冲突已解决！现在请执行 `git commit -m "resolve conflict"` 完成合并提交。',
            'All conflicts resolved! Run `git commit -m "resolve conflict"` to complete the merge.',
          ),
        });
      } else if (nextState.rebaseState) {
        output.push({
          type: 'hint',
          text: tx(
            lang,
            '所有冲突已解决！现在请执行 `git rebase --continue` 继续变基。',
            'All conflicts resolved! Run `git rebase --continue` to proceed.',
          ),
        });
      } else if (nextState.cherryPickState) {
        output.push({
          type: 'hint',
          text: tx(
            lang,
            '所有冲突已解决！现在请执行 `git cherry-pick --continue` 完成摘取。',
            'All conflicts resolved! Run `git cherry-pick --continue`.',
          ),
        });
      } else if (nextState.revertState) {
        output.push({
          type: 'hint',
          text: tx(
            lang,
            '所有冲突已解决！现在请执行 `git revert --continue` 完成撤销提交。',
            'All conflicts resolved! Run `git revert --continue`.',
          ),
        });
      }
    }
  } else if (stagedList.length > 0) {
    output.push({
      type: 'success',
      text: tx(
        lang,
        `已暂存至暂存区 (Staging Area)：${stagedList.join(', ')}`,
        `Staged to Index (Staging Area): ${stagedList.join(', ')}`,
      ),
    });
  } else {
    output.push({
      type: 'muted',
      text: tx(lang, '没有检测到需要新暂存的改动。', 'No new changes detected to stage.'),
    });
  }

  return ok(
    nextState,
    output,
    stagedList.length > 0 || resolvedList.length > 0
      ? [
          {
            type: 'ADD',
            summary: tx(
              lang,
              `暂存了 ${stagedList.length || resolvedList.length} 个文件`,
              `Staged ${stagedList.length || resolvedList.length} file(s)`,
            ),
          },
        ]
      : [],
  );
}

function handleGitCommit(state: GitRepoState, args: string[], lang: Language): CommandResult {
  const err = requireInit(state, lang);
  if (err) return err;

  if (state.rebaseState) {
    return fail(state, [
      {
        type: 'error',
        text: tx(
          lang,
          '当前正处于 rebase 过程中，解决冲突并 `git add` 后请运行 `git rebase --continue`。',
          'Rebase in progress. Resolve conflicts, `git add`, then run `git rebase --continue`.',
        ),
      },
    ]);
  }
  if (state.cherryPickState) {
    return fail(state, [
      {
        type: 'error',
        text: tx(
          lang,
          '当前正处于 cherry-pick 过程中，请运行 `git cherry-pick --continue`。',
          'Cherry-pick in progress. Run `git cherry-pick --continue`.',
        ),
      },
    ]);
  }
  if (state.revertState) {
    return fail(state, [
      {
        type: 'error',
        text: tx(
          lang,
          '当前正处于 revert 过程中，请运行 `git revert --continue`。',
          'Revert in progress. Run `git revert --continue`.',
        ),
      },
    ]);
  }

  if (hasUnresolvedConflicts(state)) {
    const remaining = Object.values(getActiveConflicts(state))
      .filter((c) => !c.resolved)
      .map((c) => c.path);
    return fail(state, [
      { type: 'error', text: 'error: Committing is not possible because you have unmerged files.' },
      { type: 'error', text: tx(lang, `未解决的冲突文件：${remaining.join(', ')}`, `Unresolved: ${remaining.join(', ')}`) },
      {
        type: 'hint',
        text: tx(
          lang,
          '请先解决冲突并运行 `git add <file>`，然后再 `git commit`。',
          'Resolve conflicts and run `git add <file>` before committing.',
        ),
      },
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
        { type: 'hint', text: tx(lang, '示例：git commit -m "你的提交信息"', 'Example: git commit -m "your message"') },
      ]);
    }
  }

  const workingStaging = cloneFileMap(state.stagingArea);
  if (autoStageTracked) {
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

  if (state.mergeState) {
    const finalMsg =
      message?.trim() ||
      `Merge branch '${state.mergeState.sourceBranch}' into ${currentBranch ?? 'HEAD'}`;
    const newId = `c${state.nextCommitSeq}`;
    const parentIds = headId
      ? [headId, state.mergeState.sourceCommitId]
      : [state.mergeState.sourceCommitId];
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
      reflog: appendReflog(state, newId, 'commit (merge)', finalMsg),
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
          text: tx(
            lang,
            `已创建双父节点合并提交 ${newId} (parents: ${parentIds.join(', ')})。`,
            `Created 2-parent merge commit ${newId} (parents: ${parentIds.join(', ')}).`,
          ),
        },
      ],
      [
        {
          type: 'MERGE_COMMIT',
          summary: tx(lang, `完成合并提交 ${newId}: ${finalMsg}`, `Completed merge commit ${newId}`),
          affectedCommitIds: [newId],
        },
      ],
    );
  }

  if (!message || !message.trim()) {
    return fail(state, [
      { type: 'error', text: tx(lang, 'error: 请使用 -m 参数填写提交信息。', 'error: Please supply a commit message with -m.') },
      { type: 'hint', text: 'Example: git commit -m "feat: init project"' },
    ]);
  }

  const hasStagedDiff = headId
    ? !isSameTree(headTree, workingStaging)
    : Object.keys(workingStaging).length > 0;

  if (!hasStagedDiff) {
    const diff = computeWorkspaceDiff({ ...state, stagingArea: workingStaging });
    const output: TerminalOutputLine[] = [
      {
        type: 'warning',
        text: tx(
          lang,
          'nothing to commit (暂存区中没有任何新改动)',
          'nothing to commit (no staged changes in Index)',
        ),
      },
    ];
    if (diff.unstagedChanges.length > 0 || diff.untrackedFiles.length > 0) {
      output.push({
        type: 'hint',
        text: tx(
          lang,
          '提示：工作区有未暂存的修改或未跟踪文件，请先运行 `git add .` 将它们放入暂存区！',
          'Hint: You have unstaged or untracked files—run `git add .` first!',
        ),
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
    reflog: appendReflog(
      state,
      newId,
      headId ? 'commit' : 'commit (initial)',
      newCommit.message,
    ),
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
        text: tx(
          lang,
          `快照已保存 (${Object.keys(workingStaging).length} 个文件)`,
          `Snapshot recorded (${Object.keys(workingStaging).length} file(s))`,
        ),
      },
    ],
    [
      {
        type: 'COMMIT',
        summary: tx(lang, `创建提交 ${newId}: ${newCommit.message}`, `Committed ${newId}: ${newCommit.message}`),
        affectedCommitIds: [newId],
      },
    ],
  );
}

function handleGitLog(state: GitRepoState, args: string[], lang: Language): CommandResult {
  const err = requireInit(state, lang);
  if (err) return err;

  const oneline = args.includes('--oneline');
  const headId = resolveHeadCommitId(state);
  if (!headId) {
    return fail(state, [
      { type: 'error', text: `fatal: your current branch does not have any commits yet` },
    ]);
  }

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

function handleGitDiff(state: GitRepoState, args: string[], lang: Language): CommandResult {
  const err = requireInit(state, lang);
  if (err) return err;

  const staged = args.includes('--staged') || args.includes('--cached');
  if (staged) {
    const lines = formatTreeDiff(getHeadTree(state), state.stagingArea);
    return ok(
      state,
      lines.length > 0
        ? lines
        : [{ type: 'muted', text: tx(lang, '(暂存区与当前 HEAD 没有差异)', '(no staged diff against HEAD)') }],
    );
  }

  const trackedWorking: FileMap = {};
  for (const path of Object.keys(state.stagingArea)) {
    if (path in state.workingDir) {
      trackedWorking[path] = state.workingDir[path];
    }
  }
  const lines = formatTreeDiff(state.stagingArea, trackedWorking);
  return ok(
    state,
    lines.length > 0
      ? lines
      : [{ type: 'muted', text: tx(lang, '(工作区已跟踪文件与暂存区没有差异)', '(no unstaged diff)') }],
  );
}

function handleGitBranch(state: GitRepoState, args: string[], lang: Language): CommandResult {
  const err = requireInit(state, lang);
  if (err) return err;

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
        { type: 'hint', text: tx(lang, '请先切换到其他分支后再删除该分支。', 'Switch to another branch first before deleting it.') },
      ]);
    }
    const targetTip = state.branches[target];
    const headId = resolveHeadCommitId(state);
    if (!force && targetTip && headId && !isAncestor(state.commits, targetTip, headId)) {
      return fail(state, [
        { type: 'error', text: `error: The branch '${target}' is not fully merged.` },
        {
          type: 'hint',
          text: tx(
            lang,
            `如果确认强制删除，请运行 \`git branch -D ${target}\`。`,
            `If you are sure, run \`git branch -D ${target}\` to force delete.`,
          ),
        },
      ]);
    }

    const nextBranches = { ...state.branches };
    delete nextBranches[target];
    return ok(
      { ...state, branches: nextBranches },
      [{ type: 'info', text: `Deleted branch ${target} (was ${targetTip ?? 'unborn'}).` }],
      [{ type: 'BRANCH_DELETE', summary: tx(lang, `删除分支 ${target}`, `Deleted branch ${target}`) }],
    );
  }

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
      { type: 'error', text: 'fatal: not a valid object name: HEAD' },
      { type: 'hint', text: tx(lang, '请先完成至少一次 `git commit` 再创建新分支。', 'Create at least one commit before branching.') },
    ]);
  }

  const nextState: GitRepoState = {
    ...state,
    branches: { ...state.branches, [newBranch]: headId },
  };

  return ok(
    nextState,
    [
      {
        type: 'success',
        text: tx(
          lang,
          `已创建新分支 '${newBranch}'（指向 ${headId}）。`,
          `Created branch '${newBranch}' at ${headId}.`,
        ),
      },
      {
        type: 'muted',
        text: tx(
          lang,
          `提示：HEAD 仍在原分支，如需切换请执行 \`git switch ${newBranch}\`。`,
          `Tip: HEAD did not move. Run \`git switch ${newBranch}\` to switch to it.`,
        ),
      },
    ],
    [
      {
        type: 'BRANCH_CREATE',
        summary: tx(lang, `创建分支 ${newBranch} -> ${headId}`, `Created branch ${newBranch} at ${headId}`),
        affectedCommitIds: [headId],
      },
    ],
  );
}

function checkoutCommitFiles(state: GitRepoState, targetCommitId: CommitId | null): {
  nextWorkingDir: FileMap;
  nextStagingArea: FileMap;
} {
  const targetTree =
    targetCommitId && state.commits[targetCommitId] ? state.commits[targetCommitId].tree : {};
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

function checkDirtyBeforeSwitch(
  state: GitRepoState,
  targetCommitId: CommitId | null,
  lang: Language,
): CommandResult | null {
  if (hasActiveMultiStepOp(state)) {
    return fail(state, [
      {
        type: 'error',
        text: tx(
          lang,
          'error: 当前存在未完成的合并/变基/摘取操作，无法切换分支。',
          'error: Cannot switch branches while a merge/rebase/cherry-pick is in progress.',
        ),
      },
    ]);
  }

  const headId = resolveHeadCommitId(state);
  if (headId === targetCommitId) return null;

  const diff = computeWorkspaceDiff(state);
  if (diff.stagedChanges.length > 0 || diff.unstagedChanges.length > 0) {
    return fail(state, [
      {
        type: 'error',
        text: 'error: Your local changes to tracked files would be overwritten by checkout/switch.',
      },
      {
        type: 'hint',
        text: tx(
          lang,
          '提示：你可以先 `git commit` 提交改动，或用 `git stash` 暂存工作区现场后再切换分支！',
          'Hint: Commit your changes or run `git stash` before switching branches!',
        ),
      },
    ]);
  }
  return null;
}

function handleGitSwitch(state: GitRepoState, args: string[], lang: Language): CommandResult {
  const err = requireInit(state, lang);
  if (err) return err;

  if (args.length === 0) {
    return fail(state, [{ type: 'error', text: 'usage: git switch [-c] <branch>' }]);
  }

  if (args[0] === '-c' || args[0] === '--create') {
    const newBranch = args[1];
    if (!newBranch || !isValidBranchName(newBranch)) {
      return fail(state, [
        { type: 'error', text: `fatal: '${newBranch ?? ''}' is not a valid branch name.` },
      ]);
    }
    if (newBranch in state.branches) {
      return fail(state, [
        { type: 'error', text: `fatal: a branch named '${newBranch}' already exists` },
      ]);
    }
    const headId = resolveHeadCommitId(state);
    if (!headId) {
      return fail(state, [
        { type: 'error', text: tx(lang, 'fatal: 当前还没有提交，请先完成首次 commit。', 'fatal: Create your first commit before creating a branch.') },
      ]);
    }
    const prevBranch = getCurrentBranchName(state) ?? headId;

    const nextState: GitRepoState = {
      ...state,
      branches: { ...state.branches, [newBranch]: headId },
      head: { type: 'branch', ref: newBranch },
      reflog: appendReflog(
        state,
        headId,
        'checkout',
        `moving from ${prevBranch} to ${newBranch}`,
        newBranch,
      ),
    };

    return ok(
      nextState,
      [{ type: 'success', text: `Switched to a new branch '${newBranch}'` }],
      [
        {
          type: 'CHECKOUT',
          summary: tx(lang, `创建并切换到分支 ${newBranch}`, `Switched to new branch ${newBranch}`),
          affectedCommitIds: [headId],
        },
      ],
    );
  }

  const targetBranch = args[0];
  if (!(targetBranch in state.branches)) {
    return fail(state, [
      { type: 'error', text: `fatal: invalid reference: ${targetBranch}` },
      {
        type: 'hint',
        text: tx(
          lang,
          `分支 '${targetBranch}' 不存在。如需创建并切换，请运行 \`git switch -c ${targetBranch}\`。`,
          `Branch '${targetBranch}' does not exist. Use \`git switch -c ${targetBranch}\` to create it.`,
        ),
      },
    ]);
  }

  if (state.head.type === 'branch' && state.head.ref === targetBranch) {
    return ok(state, [{ type: 'muted', text: `Already on '${targetBranch}'` }]);
  }

  const targetId = state.branches[targetBranch];
  const dirtyErr = checkDirtyBeforeSwitch(state, targetId, lang);
  if (dirtyErr) return dirtyErr;

  const prevLabel = getCurrentBranchName(state) ?? resolveHeadCommitId(state) ?? 'HEAD';
  const { nextWorkingDir, nextStagingArea } = checkoutCommitFiles(state, targetId);
  const nextState: GitRepoState = {
    ...state,
    workingDir: nextWorkingDir,
    stagingArea: nextStagingArea,
    head: { type: 'branch', ref: targetBranch },
    reflog: appendReflog(
      state,
      targetId,
      'checkout',
      `moving from ${prevLabel} to ${targetBranch}`,
      targetBranch,
    ),
  };

  return ok(
    nextState,
    [{ type: 'success', text: `Switched to branch '${targetBranch}'` }],
    [
      {
        type: 'CHECKOUT',
        summary: tx(lang, `切换 HEAD 到分支 ${targetBranch}`, `Switched HEAD to ${targetBranch}`),
        affectedCommitIds: targetId ? [targetId] : undefined,
      },
    ],
  );
}

function handleGitCheckout(state: GitRepoState, args: string[], lang: Language): CommandResult {
  const err = requireInit(state, lang);
  if (err) return err;

  if (args.length === 0) {
    return fail(state, [{ type: 'error', text: 'usage: git checkout [-b] <branch|commit>' }]);
  }

  if (args[0] === '-b') {
    return handleGitSwitch(state, ['-c', ...args.slice(1)], lang);
  }

  const target = args[0];
  if (target in state.branches) {
    return handleGitSwitch(state, [target], lang);
  }

  const targetCommitId = resolveRef(state, target);
  if (!targetCommitId || !state.commits[targetCommitId]) {
    return fail(state, [
      {
        type: 'error',
        text: `error: pathspec '${target}' did not match any branch or commit known to git`,
      },
      {
        type: 'hint',
        text: tx(
          lang,
          `提示：可用 \`git branch\` 查看分支，或 \`git checkout -b ${target}\` 创建新分支。`,
          `Hint: Run \`git branch\` to list branches, or \`git checkout -b ${target}\` to create one.`,
        ),
      },
    ]);
  }

  const dirtyErr = checkDirtyBeforeSwitch(state, targetCommitId, lang);
  if (dirtyErr) return dirtyErr;

  const prevLabel = getCurrentBranchName(state) ?? resolveHeadCommitId(state) ?? 'HEAD';
  const { nextWorkingDir, nextStagingArea } = checkoutCommitFiles(state, targetCommitId);
  const nextState: GitRepoState = {
    ...state,
    workingDir: nextWorkingDir,
    stagingArea: nextStagingArea,
    head: { type: 'detached', commitId: targetCommitId },
    reflog: appendReflog(
      state,
      targetCommitId,
      'checkout',
      `moving from ${prevLabel} to ${targetCommitId} (detached)`,
      null,
    ),
  };

  return ok(
    nextState,
    [
      { type: 'warning', text: `Note: switching to '${target}' (${targetCommitId}).` },
      {
        type: 'warning',
        text: tx(
          lang,
          "You are in 'detached HEAD' state (分离头指针状态).",
          "You are in 'detached HEAD' state.",
        ),
      },
      {
        type: 'muted',
        text: `HEAD is now at ${targetCommitId} ${state.commits[targetCommitId].message}`,
      },
    ],
    [
      {
        type: 'CHECKOUT',
        summary: tx(lang, `分离 HEAD 检出提交 ${targetCommitId}`, `Detached HEAD at ${targetCommitId}`),
        affectedCommitIds: [targetCommitId],
      },
    ],
  );
}

function executeMergeIntoHead(
  state: GitRepoState,
  sourceLabel: string,
  targetId: CommitId,
  lang: Language,
): CommandResult {
  const headId = resolveHeadCommitId(state);
  const currentBranch = getCurrentBranchName(state);

  if (!headId) {
    const targetNode = state.commits[targetId];
    const nextBranches = { ...state.branches };
    if (currentBranch) nextBranches[currentBranch] = targetId;
    return ok(
      {
        ...state,
        branches: nextBranches,
        workingDir: cloneFileMap(targetNode.tree),
        stagingArea: cloneFileMap(targetNode.tree),
        reflog: appendReflog(state, targetId, 'merge', `Fast-forward to ${sourceLabel}`),
      },
      [{ type: 'success', text: `Fast-forward to ${targetId} (${sourceLabel})` }],
      [{ type: 'MERGE_FF', summary: tx(lang, `快进至 ${targetId}`, `Fast-forwarded to ${targetId}`), affectedCommitIds: [targetId] }],
    );
  }

  if (headId === targetId || isAncestor(state.commits, targetId, headId)) {
    return ok(state, [{ type: 'info', text: 'Already up to date.' }]);
  }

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
        reflog: appendReflog(state, targetId, 'merge', `${sourceLabel}: Fast-forward`),
      },
      [
        { type: 'info', text: `Updating ${headId}..${targetId}` },
        {
          type: 'success',
          text: tx(
            lang,
            'Fast-forward (快进合并：分支指针直接向前移动，无需新建合并提交)',
            'Fast-forward (branch pointer moved directly with no extra merge commit)',
          ),
        },
        {
          type: 'muted',
          text: `HEAD is now at ${targetId} (${targetNode.message})`,
        },
      ],
      [
        {
          type: 'MERGE_FF',
          summary: tx(lang, `快进合并 ${sourceLabel} -> ${targetId}`, `Fast-forward merged ${sourceLabel} -> ${targetId}`),
          affectedCommitIds: [targetId],
        },
      ],
    );
  }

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
      ...conflictPaths.map(
        (p): TerminalOutputLine => ({
          type: 'error',
          text: `CONFLICT (content): Merge conflict in ${p}`,
        }),
      ),
      {
        type: 'error',
        text: 'Automatic merge failed; fix conflicts and then commit the result.',
      },
      {
        type: 'hint',
        text: tx(
          lang,
          `提示：可点击工作区标红的冲突文件打开「冲突解决器」，或在终端运行 \`cat ${conflictPaths[0]}\` 与 \`resolve ${conflictPaths[0]} --ours|--theirs|--both\` 解决，最后 \`git add\` + \`git commit\`！`,
          `Hint: Click "${conflictPaths[0]}" in Working Dir to resolve visually, or run \`resolve ${conflictPaths[0]} --ours|--theirs|--both\`, then \`git add\` + \`git commit\`.`,
        ),
      },
    ];

    return {
      nextState,
      success: false,
      events: [
        {
          type: 'MERGE_CONFLICT',
          summary: tx(
            lang,
            `合并 ${sourceLabel} 时在 ${conflictPaths.join(', ')} 产生冲突`,
            `Merge conflict in ${conflictPaths.join(', ')}`,
          ),
        },
      ],
      output,
    };
  }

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
      reflog: appendReflog(state, newId, 'merge', msg),
    },
    [
      { type: 'success', text: `Merge made by the 'ort' strategy.` },
      {
        type: 'info',
        text: tx(
          lang,
          `已自动创建双父节点合并提交 ${newId} (${newCommit.hash}): ${msg}`,
          `Created 2-parent merge commit ${newId} (${newCommit.hash}): ${msg}`,
        ),
      },
    ],
    [
      {
        type: 'MERGE_COMMIT',
        summary: tx(lang, `三方合并创建提交 ${newId}`, `3-way merge created ${newId}`),
        affectedCommitIds: [newId],
      },
    ],
  );
}

function handleGitMerge(state: GitRepoState, args: string[], lang: Language): CommandResult {
  const err = requireInit(state, lang);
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
      [
        {
          type: 'info',
          text: tx(lang, '已中止合并，工作区与暂存区已恢复至 HEAD 状态。', 'Merge aborted; working tree restored to HEAD.'),
        },
      ],
      [{ type: 'MERGE_ABORT', summary: tx(lang, '中止了合并操作', 'Aborted merge') }],
    );
  }

  if (hasActiveMultiStepOp(state)) {
    return fail(state, [
      {
        type: 'error',
        text: tx(lang, 'error: 当前存在未完成的合并或变基操作，请先解决冲突或 --abort。', 'error: Another merge/rebase operation is in progress.'),
      },
    ]);
  }

  const diff = computeWorkspaceDiff(state);
  if (diff.stagedChanges.length > 0 || diff.unstagedChanges.length > 0) {
    return fail(state, [
      {
        type: 'error',
        text: tx(
          lang,
          'error: 工作区或暂存区有未提交的改动，请先 commit 或 stash 后再执行 merge。',
          'error: Uncommitted changes present. Commit or stash before merging.',
        ),
      },
    ]);
  }

  const targetRef = args[0];
  const targetId = resolveRef(state, targetRef);
  if (!targetId || !state.commits[targetId]) {
    return fail(state, [{ type: 'error', text: `merge: ${targetRef} - not something we can merge` }]);
  }

  return executeMergeIntoHead(state, targetRef, targetId, lang);
}

function replayRebaseCommits(
  state: GitRepoState,
  ontoBranch: string,
  ontoCommitId: CommitId,
  originalBranch: string,
  originalHeadId: CommitId,
  commitsToReplay: CommitId[],
  lang: Language,
): CommandResult {
  const currCommits = { ...state.commits };
  let currOntoId = ontoCommitId;
  let currSeq = state.nextCommitSeq;
  const createdIds: CommitId[] = [];
  const logLines: TerminalOutputLine[] = [];

  for (let i = 0; i < commitsToReplay.length; i++) {
    const cid = commitsToReplay[i];
    const origNode = currCommits[cid];
    if (!origNode) continue;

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
        events: [{ type: 'REBASE_CONFLICT', summary: tx(lang, `变基重放 ${cid} 时产生冲突`, `Rebase conflict at ${cid}`) }],
        output: [
          ...logLines,
          ...conflictPaths.map(
            (p): TerminalOutputLine => ({
              type: 'error',
              text: `CONFLICT (content): Merge conflict in ${p} while replaying ${cid}`,
            }),
          ),
          {
            type: 'hint',
            text: tx(
              lang,
              '请解决冲突并执行 `git add <file>` 后运行 `git rebase --continue`（或 `git rebase --abort` 撤销）。',
              'Resolve conflicts, run `git add <file>`, then `git rebase --continue` (or `--abort`).',
            ),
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
    reflog: appendReflog(
      state,
      currOntoId,
      'rebase',
      `rebase (finish): returning to refs/heads/${originalBranch}`,
      originalBranch,
    ),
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
        text: tx(
          lang,
          `变基完成：生成了全新的线性提交 (${createdIds.join(' -> ')})，原来的旧提交在图中已变为半透明游离节点。`,
          `Rebase complete: created linear commits (${createdIds.join(' -> ')}); old commits are now faded orphaned nodes.`,
        ),
      },
    ],
    [
      {
        type: 'REBASE',
        summary: tx(
          lang,
          `将 ${originalBranch} 变基到 ${ontoBranch} 之上 (${createdIds.join(' -> ')})`,
          `Rebased ${originalBranch} onto ${ontoBranch} (${createdIds.join(' -> ')})`,
        ),
        affectedCommitIds: createdIds,
      },
    ],
  );
}

function handleGitRebase(state: GitRepoState, args: string[], lang: Language): CommandResult {
  const err = requireInit(state, lang);
  if (err) return err;

  if (args.length === 0) {
    return fail(state, [
      { type: 'error', text: 'usage: git rebase [-i | --squash] <base> | --continue | --abort' },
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
      [
        {
          type: 'info',
          text: tx(
            lang,
            `已中止变基，分支 '${originalBranch}' 已恢复至 ${originalHeadId}。`,
            `Rebase aborted; branch '${originalBranch}' restored to ${originalHeadId}.`,
          ),
        },
      ],
      [{ type: 'REBASE_ABORT', summary: tx(lang, '中止了变基操作', 'Aborted rebase') }],
    );
  }

  if (args[0] === '--continue') {
    if (!state.rebaseState) {
      return fail(state, [{ type: 'error', text: 'fatal: No rebase in progress?' }]);
    }
    if (hasUnresolvedConflicts(state)) {
      return fail(state, [
        {
          type: 'error',
          text: tx(
            lang,
            'error: 仍有未解决的冲突，请先解决冲突并 `git add` 后再运行 `git rebase --continue`。',
            'error: Unresolved conflicts remain. Resolve & `git add` before `git rebase --continue`.',
          ),
        },
      ]);
    }
    const rs = state.rebaseState;
    const origNode = rs.currentCommitId ? state.commits[rs.currentCommitId] : null;
    if (!origNode) {
      return fail(state, [{ type: 'error', text: 'Internal error: missing current rebase commit.' }]);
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
      lang,
    );
  }

  if (hasActiveMultiStepOp(state)) {
    return fail(state, [
      { type: 'error', text: tx(lang, 'error: 当前存在未完成的合并/变基/摘取操作。', 'error: Another operation is in progress.') },
    ]);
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
      { type: 'error', text: tx(lang, 'error: 请先切换到一个分支上再执行 `git rebase`。', 'error: Switch to a branch before running `git rebase`.') },
    ]);
  }

  const headId = resolveHeadCommitId(state);
  if (!headId) {
    return fail(state, [
      { type: 'error', text: tx(lang, 'error: 当前分支还没有任何提交。', 'error: Current branch has no commits yet.') },
    ]);
  }

  let interactive = false;
  let directSquash = false;
  let squashMsg: string | null = null;
  let ontoRef = '';

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '-i' || a === '--interactive') {
      interactive = true;
    } else if (a === '--squash') {
      directSquash = true;
    } else if (a === '-m' && args[i + 1]) {
      squashMsg = args[++i];
    } else if (!a.startsWith('-')) {
      ontoRef = a;
    }
  }

  if (!ontoRef) {
    return fail(state, [
      { type: 'error', text: 'usage: git rebase [-i | --squash] <base-branch|HEAD~N>' },
    ]);
  }

  const ontoId = resolveRef(state, ontoRef);
  if (!ontoId || !state.commits[ontoId]) {
    return fail(state, [{ type: 'error', text: `fatal: invalid upstream '${ontoRef}'` }]);
  }

  const lcaId = findLCA(state.commits, headId, ontoId);
  const toReplayNodes = getCommitRange(state.commits, lcaId, headId).filter(
    (n) => n.parentIds.length <= 1,
  );

  if (interactive) {
    if (toReplayNodes.length === 0) {
      return ok(state, [
        { type: 'info', text: tx(lang, '没有需要交互式变基的提交。', 'Nothing to rebase (already up to date).') },
      ]);
    }
    const session: InteractiveRebaseSession = {
      ontoRef,
      ontoCommitId: ontoId,
      originalBranch: currentBranch,
      originalHeadId: headId,
      entries: toReplayNodes.map((n) => ({
        commitId: n.id,
        action: 'pick',
        message: n.message,
      })),
    };
    return {
      nextState: state,
      success: true,
      events: [],
      openInteractiveRebase: session,
      output: [
        {
          type: 'info',
          text: tx(
            lang,
            `已打开交互式变基计划编辑器（基底：${ontoRef} [${ontoId}]，共 ${toReplayNodes.length} 个提交）。`,
            `Opened Interactive Rebase Planner (onto ${ontoRef} [${ontoId}], ${toReplayNodes.length} commits).`,
          ),
        },
        {
          type: 'hint',
          text: tx(
            lang,
            `提示：可在弹窗中将后续提交设为 squash / fixup 压缩为 1 个干净提交，也可运行 \`git rebase --squash ${ontoRef} -m "提交信息"\`！`,
            `Tip: Pick squash/fixup in the modal to collapse commits, or run \`git rebase --squash ${ontoRef} -m "commit msg"\`.`,
          ),
        },
      ],
    };
  }

  if (directSquash) {
    if (toReplayNodes.length === 0) {
      return ok(state, [
        { type: 'info', text: tx(lang, '当前分支没有可压缩的新提交。', 'No commits to squash.') },
      ]);
    }
    const session: InteractiveRebaseSession = {
      ontoRef,
      ontoCommitId: ontoId,
      originalBranch: currentBranch,
      originalHeadId: headId,
      entries: toReplayNodes.map((n, idx) => ({
        commitId: n.id,
        action: idx === 0 ? 'pick' : 'squash',
        message: idx === 0 && squashMsg ? squashMsg : n.message,
      })),
    };
    return executeInteractiveRebasePlan(state, session, session.entries, lang);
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
        reflog: appendReflog(state, ontoId, 'rebase', `Fast-forward to ${ontoRef}`, currentBranch),
      },
      [{ type: 'success', text: `Fast-forwarded ${currentBranch} to ${ontoRef} (${ontoId}).` }],
      [
        {
          type: 'REBASE',
          summary: tx(lang, `快进变基 ${currentBranch} -> ${ontoId}`, `Fast-forward rebased ${currentBranch} -> ${ontoId}`),
          affectedCommitIds: [ontoId],
        },
      ],
    );
  }

  return replayRebaseCommits(
    state,
    ontoRef,
    ontoId,
    currentBranch,
    headId,
    toReplayNodes.map((n) => n.id),
    lang,
  );
}

function applyCherryPickList(
  state: GitRepoState,
  commitIds: CommitId[],
  lang: Language,
): CommandResult {
  let currState = state;
  const createdIds: CommitId[] = [];
  const logLines: TerminalOutputLine[] = [];

  for (let i = 0; i < commitIds.length; i++) {
    const srcId = commitIds[i];
    const srcNode = currState.commits[srcId];
    const headId = resolveHeadCommitId(currState);
    if (!srcNode || !headId) continue;

    const parentTree =
      srcNode.parentIds[0] && currState.commits[srcNode.parentIds[0]]
        ? currState.commits[srcNode.parentIds[0]].tree
        : {};
    const headTree = currState.commits[headId].tree;
    const currentBranch = getCurrentBranchName(currState);
    const oursLabel = currentBranch ? `HEAD (${currentBranch})` : `HEAD (${headId})`;

    const { mergedTree, workingTree, conflicts } = threeWayMerge(
      parentTree,
      headTree,
      srcNode.tree,
      oursLabel,
      `${srcNode.id} (${srcNode.message})`,
    );

    if (Object.keys(conflicts).length > 0) {
      const conflictPaths = Object.keys(conflicts);
      return {
        nextState: {
          ...currState,
          workingDir: workingTree,
          stagingArea: mergedTree,
          cherryPickState: {
            sourceCommitId: srcId,
            remainingCommitIds: commitIds.slice(i + 1),
            conflicts,
          },
        },
        success: false,
        events: [
          {
            type: 'CHERRY_PICK_CONFLICT',
            summary: tx(lang, `摘取 ${srcId} 时产生冲突`, `Cherry-pick conflict at ${srcId}`),
          },
        ],
        output: [
          ...logLines,
          ...conflictPaths.map(
            (p): TerminalOutputLine => ({
              type: 'error',
              text: `CONFLICT (content): Merge conflict in ${p} while cherry-picking ${srcId}`,
            }),
          ),
          {
            type: 'hint',
            text: tx(
              lang,
              '请解决冲突并 `git add <file>` 后执行 `git cherry-pick --continue`（或 `--abort`）。',
              'Resolve conflicts, `git add <file>`, then run `git cherry-pick --continue` (or `--abort`).',
            ),
          },
        ],
      };
    }

    const newId = generateRebasedCommitId(srcNode.id, currState.commits);
    const newCommit = createCommitNode({
      id: newId,
      message: srcNode.message,
      parentIds: [headId],
      tree: mergedTree,
      timestamp: currState.nextCommitSeq,
      author: srcNode.author,
      rebasedFrom: srcNode.id,
    });

    const nextBranches = { ...currState.branches };
    let nextHead = currState.head;
    if (currState.head.type === 'branch') {
      nextBranches[currState.head.ref] = newId;
    } else {
      nextHead = { type: 'detached', commitId: newId };
    }

    currState = {
      ...currState,
      commits: { ...currState.commits, [newId]: newCommit },
      branches: nextBranches,
      head: nextHead,
      workingDir: cloneFileMap(mergedTree),
      stagingArea: cloneFileMap(mergedTree),
      cherryPickState: null,
      nextCommitSeq: currState.nextCommitSeq + 1,
      reflog: appendReflog(currState, newId, 'cherry-pick', srcNode.message),
    };

    createdIds.push(newId);
    logLines.push({
      type: 'success',
      text: `[${currentBranch ?? 'detached HEAD'} ${newId} (${newCommit.hash})] ${newCommit.message}`,
    });
    logLines.push({
      type: 'muted',
      text: tx(
        lang,
        `已将 ${srcId} 的改动精准复制到当前分支，生成新提交 ${newId}。`,
        `Copied patch from ${srcId} onto current branch as new commit ${newId}.`,
      ),
    });
  }

  return ok(currState, logLines, [
    {
      type: 'CHERRY_PICK',
      summary: tx(
        lang,
        `cherry-pick 生成新提交 ${createdIds.join(', ')}`,
        `Cherry-picked -> ${createdIds.join(', ')}`,
      ),
      affectedCommitIds: createdIds,
    },
  ]);
}

function handleGitCherryPick(state: GitRepoState, args: string[], lang: Language): CommandResult {
  const err = requireInit(state, lang);
  if (err) return err;

  if (args.length === 0) {
    return fail(state, [
      { type: 'error', text: 'usage: git cherry-pick <commit...> | --continue | --abort' },
    ]);
  }

  if (args[0] === '--abort') {
    if (!state.cherryPickState) {
      return fail(state, [{ type: 'error', text: 'error: no cherry-pick in progress' }]);
    }
    const headTree = getHeadTree(state);
    return ok(
      {
        ...state,
        workingDir: cloneFileMap(headTree),
        stagingArea: cloneFileMap(headTree),
        cherryPickState: null,
      },
      [{ type: 'info', text: tx(lang, '已中止 cherry-pick，工作区已恢复至 HEAD。', 'Cherry-pick aborted; working tree restored to HEAD.') }],
    );
  }

  if (args[0] === '--continue') {
    if (!state.cherryPickState) {
      return fail(state, [{ type: 'error', text: 'error: no cherry-pick in progress' }]);
    }
    if (hasUnresolvedConflicts(state)) {
      return fail(state, [
        { type: 'error', text: tx(lang, 'error: 仍有未解决的冲突，请解决并 `git add` 后再 `--continue`。', 'error: Unresolved conflicts remain.') },
      ]);
    }
    const cp = state.cherryPickState;
    const srcNode = state.commits[cp.sourceCommitId];
    const headId = resolveHeadCommitId(state);
    if (!srcNode || !headId) {
      return fail(state, [{ type: 'error', text: 'Internal error: missing cherry-pick source commit.' }]);
    }
    const newId = generateRebasedCommitId(srcNode.id, state.commits);
    const newCommit = createCommitNode({
      id: newId,
      message: srcNode.message,
      parentIds: [headId],
      tree: cloneFileMap(state.stagingArea),
      timestamp: state.nextCommitSeq,
      author: srcNode.author,
      rebasedFrom: srcNode.id,
    });
    const nextBranches = { ...state.branches };
    let nextHead = state.head;
    if (state.head.type === 'branch') nextBranches[state.head.ref] = newId;
    else nextHead = { type: 'detached', commitId: newId };

    const intermediate: GitRepoState = {
      ...state,
      commits: { ...state.commits, [newId]: newCommit },
      branches: nextBranches,
      head: nextHead,
      cherryPickState: null,
      nextCommitSeq: state.nextCommitSeq + 1,
      reflog: appendReflog(state, newId, 'cherry-pick', srcNode.message),
    };

    if (cp.remainingCommitIds.length > 0) {
      return applyCherryPickList(intermediate, cp.remainingCommitIds, lang);
    }
    return ok(
      intermediate,
      [{ type: 'success', text: `Completed cherry-pick -> ${newId}: ${newCommit.message}` }],
      [{ type: 'CHERRY_PICK', summary: `cherry-pick -> ${newId}`, affectedCommitIds: [newId] }],
    );
  }

  if (hasActiveMultiStepOp(state)) {
    return fail(state, [
      { type: 'error', text: tx(lang, 'error: 当前存在未完成的合并/变基操作。', 'error: Another merge/rebase is in progress.') },
    ]);
  }

  const diff = computeWorkspaceDiff(state);
  if (diff.stagedChanges.length > 0 || diff.unstagedChanges.length > 0) {
    return fail(state, [
      {
        type: 'error',
        text: tx(
          lang,
          'error: 工作区或暂存区有未提交改动，请先提交或 stash 后再 cherry-pick。',
          'error: Uncommitted changes present. Commit or stash before cherry-pick.',
        ),
      },
    ]);
  }

  const headId = resolveHeadCommitId(state);
  if (!headId) {
    return fail(state, [{ type: 'error', text: 'error: HEAD does not point to any commit.' }]);
  }

  const resolvedIds: CommitId[] = [];
  for (const ref of args) {
    const cid = resolveRef(state, ref);
    if (!cid || !state.commits[cid]) {
      return fail(state, [{ type: 'error', text: `fatal: bad revision '${ref}'` }]);
    }
    resolvedIds.push(cid);
  }

  return applyCherryPickList(state, resolvedIds, lang);
}

function handleGitReset(state: GitRepoState, args: string[], lang: Language): CommandResult {
  const err = requireInit(state, lang);
  if (err) return err;

  let mode: 'soft' | 'mixed' | 'hard' = 'mixed';
  let targetRef = 'HEAD';

  for (const arg of args) {
    if (arg === '--soft') mode = 'soft';
    else if (arg === '--mixed') mode = 'mixed';
    else if (arg === '--hard') mode = 'hard';
    else if (arg.startsWith('-')) {
      return fail(state, [{ type: 'error', text: `error: unknown option '${arg}'` }]);
    } else {
      targetRef = arg;
    }
  }

  const targetId = resolveRef(state, targetRef);
  if (!targetId || !state.commits[targetId]) {
    return fail(state, [
      { type: 'error', text: `fatal: ambiguous argument '${targetRef}': unknown revision` },
      {
        type: 'hint',
        text: tx(
          lang,
          '示例：git reset --soft HEAD~1  或  git reset --hard c2  或  git reset --hard HEAD@{1}',
          'Example: git reset --soft HEAD~1  or  git reset --hard c2  or  git reset --hard HEAD@{1}',
        ),
      },
    ]);
  }

  const targetNode = state.commits[targetId];
  const nextBranches = { ...state.branches };
  let nextHead = state.head;
  if (state.head.type === 'branch') {
    nextBranches[state.head.ref] = targetId;
  } else {
    nextHead = { type: 'detached', commitId: targetId };
  }

  const nextStagingArea =
    mode === 'soft' ? cloneFileMap(state.stagingArea) : cloneFileMap(targetNode.tree);
  const nextWorkingDir =
    mode === 'hard' ? cloneFileMap(targetNode.tree) : cloneFileMap(state.workingDir);

  const nextState: GitRepoState = {
    ...state,
    branches: nextBranches,
    head: nextHead,
    stagingArea: nextStagingArea,
    workingDir: nextWorkingDir,
    mergeState: mode === 'soft' ? state.mergeState : null,
    rebaseState: mode === 'hard' ? null : state.rebaseState,
    cherryPickState: mode === 'soft' ? state.cherryPickState : null,
    revertState: mode === 'soft' ? state.revertState : null,
    reflog: appendReflog(state, targetId, `reset --${mode}`, `moving to ${targetRef}`),
  };

  const modeHint =
    mode === 'soft'
      ? tx(
          lang,
          '（--soft：仅移动分支/HEAD 指针，原提交改动已保留在「暂存区」）',
          '(--soft: moved HEAD/branch only; previous changes remain staged in Index)',
        )
      : mode === 'mixed'
        ? tx(
            lang,
            '（--mixed：移动指针并重置暂存区，原改动保留在「工作区」未暂存）',
            '(--mixed: moved HEAD and reset Index; changes remain unstaged in Working Dir)',
          )
        : tx(
            lang,
            '（--hard：指针、暂存区与工作区全部强行对齐至目标提交快照！）',
            '(--hard: reset HEAD, Index, and Working Directory to match target commit!)',
          );

  return ok(
    nextState,
    [
      {
        type: 'success',
        text: `HEAD is now at ${targetId} (${targetNode.hash}) ${targetNode.message}`,
      },
      { type: 'muted', text: modeHint },
    ],
    [
      {
        type: 'RESET',
        summary: tx(lang, `reset --${mode} 到 ${targetId}`, `reset --${mode} to ${targetId}`),
        affectedCommitIds: [targetId],
      },
    ],
  );
}

function handleGitRevert(state: GitRepoState, args: string[], lang: Language): CommandResult {
  const err = requireInit(state, lang);
  if (err) return err;

  if (args.length === 0) {
    return fail(state, [
      { type: 'error', text: 'usage: git revert <commit> | --continue | --abort' },
    ]);
  }

  if (args[0] === '--abort') {
    if (!state.revertState) {
      return fail(state, [{ type: 'error', text: 'error: no revert in progress' }]);
    }
    const headTree = getHeadTree(state);
    return ok(
      {
        ...state,
        workingDir: cloneFileMap(headTree),
        stagingArea: cloneFileMap(headTree),
        revertState: null,
      },
      [{ type: 'info', text: tx(lang, '已中止 revert，工作区已恢复至 HEAD。', 'Revert aborted; working tree restored to HEAD.') }],
    );
  }

  if (args[0] === '--continue') {
    if (!state.revertState) {
      return fail(state, [{ type: 'error', text: 'error: no revert in progress' }]);
    }
    if (hasUnresolvedConflicts(state)) {
      return fail(state, [
        { type: 'error', text: tx(lang, 'error: 仍有未解决的冲突。', 'error: Unresolved conflicts remain.') },
      ]);
    }
    const targetNode = state.commits[state.revertState.targetCommitId];
    const headId = resolveHeadCommitId(state);
    if (!targetNode || !headId) {
      return fail(state, [{ type: 'error', text: 'Internal error: missing revert target commit.' }]);
    }
    const newId = `c${state.nextCommitSeq}`;
    const msg = `Revert "${targetNode.message}"`;
    const newCommit = createCommitNode({
      id: newId,
      message: msg,
      parentIds: [headId],
      tree: cloneFileMap(state.stagingArea),
      timestamp: state.nextCommitSeq,
    });
    const nextBranches = { ...state.branches };
    let nextHead = state.head;
    if (state.head.type === 'branch') nextBranches[state.head.ref] = newId;
    else nextHead = { type: 'detached', commitId: newId };

    return ok(
      {
        ...state,
        commits: { ...state.commits, [newId]: newCommit },
        branches: nextBranches,
        head: nextHead,
        revertState: null,
        nextCommitSeq: state.nextCommitSeq + 1,
        reflog: appendReflog(state, newId, 'revert', msg),
      },
      [{ type: 'success', text: `Completed revert -> ${newId}: ${msg}` }],
      [{ type: 'REVERT', summary: `revert -> ${newId}`, affectedCommitIds: [newId] }],
    );
  }

  if (hasActiveMultiStepOp(state)) {
    return fail(state, [
      { type: 'error', text: tx(lang, 'error: 当前存在未完成的合并或变基操作。', 'error: Another merge/rebase is in progress.') },
    ]);
  }

  const diff = computeWorkspaceDiff(state);
  if (diff.stagedChanges.length > 0 || diff.unstagedChanges.length > 0) {
    return fail(state, [
      {
        type: 'error',
        text: tx(
          lang,
          'error: 工作区有未提交改动，请先提交或 stash 后再执行 revert。',
          'error: Uncommitted changes present. Commit or stash before reverting.',
        ),
      },
    ]);
  }

  const headId = resolveHeadCommitId(state);
  if (!headId) {
    return fail(state, [{ type: 'error', text: 'error: HEAD has no commits yet.' }]);
  }

  const targetRef = args[0];
  const targetId = resolveRef(state, targetRef);
  if (!targetId || !state.commits[targetId]) {
    return fail(state, [{ type: 'error', text: `fatal: bad revision '${targetRef}'` }]);
  }

  const targetNode = state.commits[targetId];
  const parentTree =
    targetNode.parentIds[0] && state.commits[targetNode.parentIds[0]]
      ? state.commits[targetNode.parentIds[0]].tree
      : {};
  const headTree = state.commits[headId].tree;
  const currentBranch = getCurrentBranchName(state);
  const oursLabel = currentBranch ? `HEAD (${currentBranch})` : `HEAD (${headId})`;

  const { mergedTree, workingTree, conflicts } = threeWayMerge(
    targetNode.tree,
    headTree,
    parentTree,
    oursLabel,
    `parent of ${targetNode.id}`,
  );

  if (Object.keys(conflicts).length > 0) {
    const conflictPaths = Object.keys(conflicts);
    return {
      nextState: {
        ...state,
        workingDir: workingTree,
        stagingArea: mergedTree,
        revertState: { targetCommitId: targetId, conflicts },
      },
      success: false,
      events: [{ type: 'REVERT_CONFLICT', summary: tx(lang, `revert ${targetId} 时产生冲突`, `Revert conflict at ${targetId}`) }],
      output: [
        ...conflictPaths.map(
          (p): TerminalOutputLine => ({
            type: 'error',
            text: `CONFLICT (content): Merge conflict in ${p} while reverting ${targetId}`,
          }),
        ),
        {
          type: 'hint',
          text: tx(
            lang,
            '请解决冲突并 `git add <file>` 后执行 `git revert --continue`（或 `--abort`）。',
            'Resolve conflicts, `git add <file>`, then run `git revert --continue` (or `--abort`).',
          ),
        },
      ],
    };
  }

  const newId = `c${state.nextCommitSeq}`;
  const msg = `Revert "${targetNode.message}"`;
  const newCommit = createCommitNode({
    id: newId,
    message: msg,
    parentIds: [headId],
    tree: mergedTree,
    timestamp: state.nextCommitSeq,
  });

  const nextBranches = { ...state.branches };
  let nextHead = state.head;
  if (state.head.type === 'branch') nextBranches[state.head.ref] = newId;
  else nextHead = { type: 'detached', commitId: newId };

  return ok(
    {
      ...state,
      commits: { ...state.commits, [newId]: newCommit },
      branches: nextBranches,
      head: nextHead,
      workingDir: cloneFileMap(mergedTree),
      stagingArea: cloneFileMap(mergedTree),
      nextCommitSeq: state.nextCommitSeq + 1,
      reflog: appendReflog(state, newId, 'revert', msg),
    },
    [
      {
        type: 'success',
        text: `[${currentBranch ?? 'detached HEAD'} ${newId} (${newCommit.hash})] ${msg}`,
      },
      {
        type: 'muted',
        text: tx(
          lang,
          `安全撤销完成：已用新增的反向提交 ${newId} 抵消 ${targetId} 的改动，原有公共历史完全保留！`,
          `Safe undo complete: created inverse commit ${newId} undoing ${targetId} while keeping history intact!`,
        ),
      },
    ],
    [
      {
        type: 'REVERT',
        summary: tx(lang, `安全撤销 ${targetId} -> 生成 ${newId}`, `Reverted ${targetId} -> ${newId}`),
        affectedCommitIds: [newId],
      },
    ],
  );
}

function handleGitStash(state: GitRepoState, args: string[], lang: Language): CommandResult {
  const err = requireInit(state, lang);
  if (err) return err;

  const sub = args[0] ?? 'push';
  const stashes = state.stashes ?? [];

  if (sub === 'list') {
    if (stashes.length === 0) {
      return ok(state, [
        { type: 'muted', text: tx(lang, '(储藏栈为空 — 没有已储藏的记录)', '(stash stack is empty)') },
      ]);
    }
    return ok(
      state,
      stashes.map((s, idx) => ({
        type: 'info',
        text: `stash@{${idx}}: On ${s.branch}: ${s.message}`,
      })),
    );
  }

  if (sub === 'push' || sub === 'save') {
    if (hasActiveMultiStepOp(state)) {
      return fail(state, [
        { type: 'error', text: tx(lang, 'error: 合并或变基冲突期间无法执行 stash。', 'error: Cannot stash during conflict resolution.') },
      ]);
    }
    const diff = computeWorkspaceDiff(state);
    if (diff.isClean) {
      return ok(state, [
        { type: 'muted', text: 'No local changes to save' },
      ]);
    }

    let customMsg = '';
    const mIdx = args.indexOf('-m');
    if (mIdx !== -1 && args[mIdx + 1]) {
      customMsg = args[mIdx + 1];
    } else if (sub === 'save' && args[1]) {
      customMsg = args.slice(1).join(' ');
    }

    const headId = resolveHeadCommitId(state);
    const branch = getCurrentBranchName(state) ?? headId ?? 'HEAD';
    const headMsg = headId && state.commits[headId] ? state.commits[headId].message : 'initial';
    const message = customMsg || `WIP on ${branch}: ${headId ?? ''} ${headMsg}`.trim();

    const entry: StashEntry = {
      id: `stash-${Date.now()}-${stashes.length}`,
      message,
      branch,
      headCommitId: headId,
      workingDir: cloneFileMap(state.workingDir),
      stagingArea: cloneFileMap(state.stagingArea),
      timestamp: state.nextCommitSeq + stashes.length,
    };

    const headTree = getHeadTree(state);
    const nextState: GitRepoState = {
      ...state,
      workingDir: cloneFileMap(headTree),
      stagingArea: cloneFileMap(headTree),
      stashes: [entry, ...stashes],
    };

    return ok(
      nextState,
      [
        { type: 'success', text: `Saved working directory and index state: "${message}"` },
        {
          type: 'muted',
          text: tx(
            lang,
            '工作区与暂存区已临时清空恢复至 HEAD，现在可放心切换分支！',
            'Working tree and index restored to HEAD; safe to switch branches now!',
          ),
        },
      ],
      [
        {
          type: 'STASH_PUSH',
          summary: tx(lang, `储藏了工作区改动 (${message})`, `Stashed workspace changes (${message})`),
        },
      ],
    );
  }

  if (sub === 'pop' || sub === 'apply') {
    if (stashes.length === 0) {
      return fail(state, [{ type: 'error', text: 'error: No stash entries found.' }]);
    }
    let idx = 0;
    if (args[1]) {
      const m = args[1].match(/^(?:stash@\{)?(\d+)\}?$/);
      if (m) idx = Number(m[1]);
    }
    const target = stashes[idx];
    if (!target) {
      return fail(state, [{ type: 'error', text: `error: stash@{${idx}} does not exist.` }]);
    }

    const baseTree =
      target.headCommitId && state.commits[target.headCommitId]
        ? state.commits[target.headCommitId].tree
        : {};
    const { mergedTree, workingTree, conflicts } = threeWayMerge(
      baseTree,
      state.workingDir,
      target.workingDir,
      'Updated upstream',
      `stash@{${idx}}`,
    );

    if (Object.keys(conflicts).length > 0) {
      return fail(state, [
        {
          type: 'error',
          text: tx(
            lang,
            `CONFLICT: 恢复 stash@{${idx}} 时在 ${Object.keys(conflicts).join(', ')} 发生冲突，已保留储藏记录。`,
            `CONFLICT restoring stash@{${idx}} in ${Object.keys(conflicts).join(', ')}; stash entry kept.`,
          ),
        },
      ]);
    }

    const nextStashes = sub === 'pop' ? stashes.filter((_, i) => i !== idx) : stashes;

    const nextState: GitRepoState = {
      ...state,
      workingDir: cloneFileMap(workingTree),
      stagingArea: cloneFileMap(state.stagingArea),
      stashes: nextStashes,
    };

    const restoredFiles = Object.keys(mergedTree).filter(
      (k) => mergedTree[k] !== state.workingDir[k],
    );

    return ok(
      nextState,
      [
        {
          type: 'success',
          text: tx(
            lang,
            sub === 'pop'
              ? `已恢复并弹出 stash@{${idx}} ("${target.message}")`
              : `已应用 stash@{${idx}} ("${target.message}")`,
            sub === 'pop'
              ? `Applied and dropped stash@{${idx}} ("${target.message}")`
              : `Applied stash@{${idx}} ("${target.message}")`,
          ),
        },
        ...(restoredFiles.length > 0
          ? [
              {
                type: 'muted' as const,
                text: tx(
                  lang,
                  `已还原改动文件：${restoredFiles.join(', ')}`,
                  `Restored files: ${restoredFiles.join(', ')}`,
                ),
              },
            ]
          : []),
      ],
      [
        {
          type: 'STASH_POP',
          summary: tx(
            lang,
            `${sub === 'pop' ? '弹出' : '应用'}了 stash@{${idx}}`,
            `${sub === 'pop' ? 'Popped' : 'Applied'} stash@{${idx}}`,
          ),
        },
      ],
    );
  }

  if (sub === 'drop') {
    if (stashes.length === 0) {
      return fail(state, [{ type: 'error', text: 'error: No stash entries found.' }]);
    }
    const dropped = stashes[0];
    return ok(
      { ...state, stashes: stashes.slice(1) },
      [{ type: 'info', text: `Dropped stash@{0} (${dropped.message})` }],
    );
  }

  if (sub === 'clear') {
    return ok(
      { ...state, stashes: [] },
      [{ type: 'info', text: tx(lang, '已清空全部 stash 记录。', 'Cleared all stash entries.') }],
    );
  }

  return fail(state, [
    { type: 'error', text: `error: unknown stash subcommand '${sub}'` },
    { type: 'hint', text: 'Usage: git stash [push [-m "..."] | pop | apply | list | drop]' },
  ]);
}

function handleGitReflog(state: GitRepoState, args: string[], lang: Language): CommandResult {
  const err = requireInit(state, lang);
  if (err) return err;

  const list = state.reflog ?? [];
  if (list.length === 0) {
    const headId = resolveHeadCommitId(state);
    if (!headId || !state.commits[headId]) {
      return ok(state, [{ type: 'muted', text: tx(lang, '(暂无 reflog 记录)', '(no reflog entries yet)') }]);
    }
    const node = state.commits[headId];
    return ok(
      state,
      [{ type: 'info', text: `${node.id} (${node.hash}) HEAD@{0}: initial: ${node.message}` }],
      [{ type: 'REFLOG', summary: tx(lang, '查看了 HEAD 引用日志 (reflog)', 'Inspected HEAD reflog') }],
    );
  }

  const limit = args[0] === '-n' && args[1] ? Math.max(1, Number(args[1])) : 20;
  const shown = list.slice(0, limit);

  const output: TerminalOutputLine[] = [
    ...shown.map((entry, idx): TerminalOutputLine => {
      const node = state.commits[entry.commitId];
      const hashStr = node ? node.hash : '???????';
      return {
        type: idx === 0 ? 'success' : 'info',
        text: `${entry.commitId.padEnd(4)} (${hashStr}) HEAD@{${idx}}: ${entry.action}: ${entry.message}`,
      };
    }),
    {
      type: 'hint',
      text: tx(
        lang,
        '提示：你可以使用 `git reset --hard <commitId>` 或 `git reset --hard HEAD@{1}` 瞬间找回历史提交！',
        'Hint: Run `git reset --hard <commitId>` or `git reset --hard HEAD@{1}` to rescue lost commits!',
      ),
    },
  ];

  return ok(state, output, [
    { type: 'REFLOG', summary: tx(lang, '查看了 HEAD 引用日志 (reflog)', 'Inspected HEAD reflog') },
  ]);
}

function handleGitPull(state: GitRepoState, args: string[], lang: Language): CommandResult {
  const err = requireInit(state, lang);
  if (err) return err;

  if (hasActiveMultiStepOp(state)) {
    return fail(state, [
      { type: 'error', text: tx(lang, 'error: 当前存在未完成的合并或变基操作。', 'error: Another merge/rebase is in progress.') },
    ]);
  }

  const diff = computeWorkspaceDiff(state);
  if (diff.stagedChanges.length > 0 || diff.unstagedChanges.length > 0) {
    return fail(state, [
      {
        type: 'error',
        text: tx(
          lang,
          'error: 工作区或暂存区有未提交的改动，请先提交或 stash 后再执行 `git pull`。',
          'error: Uncommitted changes present. Commit or stash before pulling.',
        ),
      },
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

  const fetchRes = performFetch(state, remoteName, lang);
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
        {
          type: 'muted',
          text: tx(
            lang,
            `远程仓库 '${remoteName}' 上暂无分支 '${branchName}'。`,
            `Remote '${remoteName}' does not have branch '${branchName}' yet.`,
          ),
        },
      ],
      fetchRes.events,
    );
  }

  const integrateRes = useRebase
    ? handleGitRebase(fetchedState, [trackingKey], lang)
    : executeMergeIntoHead(fetchedState, trackingKey, remoteTip, lang);

  return {
    nextState: integrateRes.nextState,
    success: integrateRes.success,
    output: [...fetchRes.output, ...integrateRes.output],
    events: [
      ...fetchRes.events,
      ...integrateRes.events,
      ...(integrateRes.success
        ? [
            {
              type: 'PULL' as const,
              summary: tx(
                lang,
                `从 ${trackingKey} 拉取并整合更新`,
                `Pulled and integrated updates from ${trackingKey}`,
              ),
            },
          ]
        : []),
    ],
  };
}
