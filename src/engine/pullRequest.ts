import type { Language } from '../i18n/types';
import { findLCA, getCommitRange, isAncestor } from './dag';
import { threeWayMerge } from './diff';
import { createCommitNode, generateRebasedCommitId } from './hash';
import type {
  CommandResult,
  CommitId,
  CommitNode,
  GitRepoState,
  PrMergeStrategy,
  PullRequestItem,
  RemoteRepoState,
} from './types';

function nextRemoteCommitId(remote: RemoteRepoState, localSeq: number): { id: CommitId; nextSeq: number } {
  let seq = localSeq;
  while (remote.commits[`c${seq}`]) {
    seq++;
  }
  return { id: `c${seq}`, nextSeq: seq + 1 };
}

export function createPullRequest(
  state: GitRepoState,
  params: {
    sourceBranch: string;
    targetBranch: string;
    title: string;
    description?: string;
  },
  lang: Language = 'zh',
): CommandResult {
  const L = (zh: string, en: string) => (lang === 'en' ? en : zh);

  if (!state.remoteRepo || Object.keys(state.remotes).length === 0) {
    return {
      nextState: state,
      success: false,
      events: [],
      output: [
        {
          type: 'error',
          text: L(
            '无法创建 Pull Request：尚未关联远程 GitHub 仓库。',
            'Cannot create Pull Request: no remote GitHub repository linked.',
          ),
        },
      ],
    };
  }

  const remote = state.remoteRepo;
  const { sourceBranch, targetBranch, title, description = '' } = params;

  if (!sourceBranch || !targetBranch) {
    return {
      nextState: state,
      success: false,
      events: [],
      output: [
        {
          type: 'error',
          text: L('请选择源分支（head）与目标分支（base）。', 'Please specify both head and base branches.'),
        },
      ],
    };
  }

  if (sourceBranch === targetBranch) {
    return {
      nextState: state,
      success: false,
      events: [],
      output: [
        {
          type: 'error',
          text: L('源分支与目标分支不能相同。', 'Source and target branches must be different.'),
        },
      ],
    };
  }

  const sourceTip = remote.branches[sourceBranch];
  const targetTip = remote.branches[targetBranch];

  if (!sourceTip) {
    return {
      nextState: state,
      success: false,
      events: [],
      output: [
        {
          type: 'error',
          text: L(
            `远程仓库中不存在分支 '${sourceBranch}'。`,
            `Remote branch '${sourceBranch}' does not exist.`,
          ),
        },
        {
          type: 'hint',
          text: L(
            `提示：请先执行 \`git push -u origin ${sourceBranch}\` 将分支推送到 GitHub。`,
            `Hint: Push the branch first using \`git push -u origin ${sourceBranch}\`.`,
          ),
        },
      ],
    };
  }

  if (!targetTip) {
    return {
      nextState: state,
      success: false,
      events: [],
      output: [
        {
          type: 'error',
          text: L(
            `远程仓库中不存在目标分支 '${targetBranch}'。`,
            `Remote target branch '${targetBranch}' does not exist.`,
          ),
        },
      ],
    };
  }

  if (sourceTip === targetTip || isAncestor(remote.commits, sourceTip, targetTip)) {
    return {
      nextState: state,
      success: false,
      events: [],
      output: [
        {
          type: 'warning',
          text: L(
            `分支 '${sourceBranch}' 相比 '${targetBranch}' 没有需要合并的新提交。`,
            `Branch '${sourceBranch}' has no new commits ahead of '${targetBranch}'.`,
          ),
        },
      ],
    };
  }

  const existingPRs = remote.pullRequests ?? [];
  const duplicateOpen = existingPRs.find(
    (p) => p.status === 'open' && p.sourceBranch === sourceBranch && p.targetBranch === targetBranch,
  );
  if (duplicateOpen) {
    return {
      nextState: state,
      success: false,
      events: [],
      output: [
        {
          type: 'warning',
          text: L(
            `已存在进行中的 PR #${duplicateOpen.id} (${sourceBranch} -> ${targetBranch})，可直接合并它。`,
            `An open PR #${duplicateOpen.id} (${sourceBranch} -> ${targetBranch}) already exists.`,
          ),
        },
      ],
    };
  }

  const nextId = remote.nextPrNumber ?? existingPRs.length + 1;
  const newPr: PullRequestItem = {
    id: nextId,
    title: title.trim() || `Merge ${sourceBranch} into ${targetBranch}`,
    description: description.trim(),
    sourceBranch,
    targetBranch,
    status: 'open',
    author: 'You',
  };

  const nextRemote: RemoteRepoState = {
    ...remote,
    pullRequests: [newPr, ...existingPRs],
    nextPrNumber: nextId + 1,
  };

  return {
    nextState: { ...state, remoteRepo: nextRemote },
    success: true,
    events: [
      {
        type: 'PR_CREATE',
        summary: L(
          `在 GitHub 创建了 PR #${newPr.id}: ${newPr.title}`,
          `Created GitHub PR #${newPr.id}: ${newPr.title}`,
        ),
      },
    ],
    output: [
      {
        type: 'success',
        text: L(
          `已创建 GitHub Pull Request #${newPr.id}: "${newPr.title}" (${sourceBranch} -> ${targetBranch})`,
          `Created GitHub Pull Request #${newPr.id}: "${newPr.title}" (${sourceBranch} -> ${targetBranch})`,
        ),
      },
      {
        type: 'hint',
        text: L(
          '提示：可在右侧 GitHub PR 面板选择 Merge Commit / Squash / Rebase 三种策略之一完成合并，或在终端运行 `gh pr merge 1 --merge|--squash|--rebase`。',
          'Tip: Open the GitHub PR modal to pick Merge Commit / Squash / Rebase, or run `gh pr merge 1 --merge|--squash|--rebase`.',
        ),
      },
    ],
  };
}

export function mergePullRequest(
  state: GitRepoState,
  prId: number,
  strategy: PrMergeStrategy,
  customMessage?: string,
  lang: Language = 'zh',
): CommandResult {
  const L = (zh: string, en: string) => (lang === 'en' ? en : zh);

  if (!state.remoteRepo) {
    return {
      nextState: state,
      success: false,
      events: [],
      output: [
        { type: 'error', text: L('没有关联的远程 GitHub 仓库。', 'No remote GitHub repository linked.') },
      ],
    };
  }

  const remote = state.remoteRepo;
  const prs = remote.pullRequests ?? [];
  const pr = prs.find((p) => p.id === prId);
  if (!pr) {
    return {
      nextState: state,
      success: false,
      events: [],
      output: [
        { type: 'error', text: L(`未找到编号为 #${prId} 的 Pull Request。`, `Pull Request #${prId} not found.`) },
      ],
    };
  }
  if (pr.status !== 'open') {
    return {
      nextState: state,
      success: false,
      events: [],
      output: [
        {
          type: 'warning',
          text: L(
            `PR #${pr.id} 当前状态为 ${pr.status}，无法重复合并。`,
            `PR #${pr.id} is already ${pr.status}.`,
          ),
        },
      ],
    };
  }

  const sourceTip = remote.branches[pr.sourceBranch];
  const targetTip = remote.branches[pr.targetBranch];
  if (!sourceTip || !targetTip) {
    return {
      nextState: state,
      success: false,
      events: [],
      output: [
        { type: 'error', text: L('PR 关联的远程分支已不存在。', 'Remote branches for this PR no longer exist.') },
      ],
    };
  }

  const lcaId = findLCA(remote.commits, targetTip, sourceTip);
  const lcaTree = lcaId && remote.commits[lcaId] ? remote.commits[lcaId].tree : {};
  const targetTree = remote.commits[targetTip].tree;
  const sourceTree = remote.commits[sourceTip].tree;
  const prCommits = getCommitRange(remote.commits, lcaId, sourceTip).filter(
    (c) => c.parentIds.length <= 1,
  );

  const nextCommits: Record<CommitId, CommitNode> = { ...remote.commits };
  let nextSeq = state.nextCommitSeq;
  let finalTipId: CommitId = targetTip;
  const createdIds: CommitId[] = [];
  let strategyDesc = '';

  if (strategy === 'merge') {
    const { mergedTree, conflicts } = threeWayMerge(
      lcaTree,
      targetTree,
      sourceTree,
      pr.targetBranch,
      pr.sourceBranch,
    );
    if (Object.keys(conflicts).length > 0) {
      return {
        nextState: state,
        success: false,
        events: [],
        output: [
          {
            type: 'error',
            text: L(
              `PR #${pr.id} 存在合并冲突 (${Object.keys(conflicts).join(', ')})，请先在本地解决冲突后再推送。`,
              `PR #${pr.id} has merge conflicts (${Object.keys(conflicts).join(', ')}). Resolve locally first.`,
            ),
          },
        ],
      };
    }

    const allocated = nextRemoteCommitId(remote, nextSeq);
    const mergeId = allocated.id;
    nextSeq = allocated.nextSeq;

    const msg =
      customMessage?.trim() || `Merge pull request #${pr.id} from ${pr.sourceBranch}`;
    nextCommits[mergeId] = createCommitNode({
      id: mergeId,
      message: msg,
      parentIds: [targetTip, sourceTip],
      tree: mergedTree,
      timestamp: nextSeq,
      author: 'You',
    });
    finalTipId = mergeId;
    createdIds.push(mergeId);
    strategyDesc = L(
      `Merge Commit（保留分支完整历史，生成双父节点合并提交 ${mergeId}）`,
      `Merge Commit (preserved full branch history with 2-parent merge commit ${mergeId})`,
    );
  } else if (strategy === 'squash') {
    const { mergedTree, conflicts } = threeWayMerge(
      lcaTree,
      targetTree,
      sourceTree,
      pr.targetBranch,
      pr.sourceBranch,
    );
    if (Object.keys(conflicts).length > 0) {
      return {
        nextState: state,
        success: false,
        events: [],
        output: [
          {
            type: 'error',
            text: L(
              `PR #${pr.id} 无法 Squash 合并：存在冲突 (${Object.keys(conflicts).join(', ')})。`,
              `PR #${pr.id} cannot squash-merge due to conflicts (${Object.keys(conflicts).join(', ')}).`,
            ),
          },
        ],
      };
    }

    const allocated = nextRemoteCommitId(remote, nextSeq);
    const sqId = allocated.id;
    nextSeq = allocated.nextSeq;

    const msg = customMessage?.trim() || `${pr.title} (#${pr.id})`;
    nextCommits[sqId] = createCommitNode({
      id: sqId,
      message: msg,
      parentIds: [targetTip],
      tree: mergedTree,
      timestamp: nextSeq,
      author: 'You',
      squashedFrom: prCommits.map((c) => c.id),
    });
    finalTipId = sqId;
    createdIds.push(sqId);
    strategyDesc = L(
      `Squash and Merge（将 ${prCommits.length} 个提交压缩为单个提交 ${sqId} 追加到 ${pr.targetBranch}）`,
      `Squash and Merge (combined ${prCommits.length} commit(s) into single commit ${sqId} on ${pr.targetBranch})`,
    );
  } else {
    let currOnto = targetTip;
    for (const orig of prCommits) {
      const parentTree =
        orig.parentIds[0] && nextCommits[orig.parentIds[0]]
          ? nextCommits[orig.parentIds[0]].tree
          : {};
      const ontoTree = nextCommits[currOnto].tree;
      const { mergedTree, conflicts } = threeWayMerge(
        parentTree,
        ontoTree,
        orig.tree,
        pr.targetBranch,
        orig.id,
      );
      if (Object.keys(conflicts).length > 0) {
        return {
          nextState: state,
          success: false,
          events: [],
          output: [
            {
              type: 'error',
              text: L(
                `PR #${pr.id} 无法 Rebase 合并：重放 ${orig.id} 时产生冲突。`,
                `PR #${pr.id} cannot rebase-merge due to conflict replaying ${orig.id}.`,
              ),
            },
          ],
        };
      }
      const newId = generateRebasedCommitId(orig.id, nextCommits);
      nextSeq++;
      nextCommits[newId] = createCommitNode({
        id: newId,
        message: orig.message,
        parentIds: [currOnto],
        tree: mergedTree,
        timestamp: nextSeq,
        author: orig.author,
        rebasedFrom: orig.id,
      });
      currOnto = newId;
      createdIds.push(newId);
    }
    finalTipId = currOnto;
    strategyDesc = L(
      `Rebase and Merge（将 PR 提交线性重放到 ${pr.targetBranch} 上：${createdIds.join(' -> ')}）`,
      `Rebase and Merge (replayed PR commits linearly onto ${pr.targetBranch}: ${createdIds.join(' -> ')})`,
    );
  }

  const nextPrs = prs.map((p) =>
    p.id === pr.id
      ? {
          ...p,
          status: 'merged' as const,
          mergedStrategy: strategy,
          mergedCommitId: finalTipId,
        }
      : p,
  );

  const nextRemote: RemoteRepoState = {
    ...remote,
    commits: nextCommits,
    branches: {
      ...remote.branches,
      [pr.targetBranch]: finalTipId,
    },
    pullRequests: nextPrs,
  };

  return {
    nextState: {
      ...state,
      remoteRepo: nextRemote,
      nextCommitSeq: nextSeq,
    },
    success: true,
    events: [
      {
        type: 'PR_MERGE',
        summary: L(
          `通过 ${strategy.toUpperCase()} 策略合并了 PR #${pr.id} -> ${pr.targetBranch}`,
          `Merged PR #${pr.id} -> ${pr.targetBranch} via ${strategy.toUpperCase()}`,
        ),
        affectedCommitIds: createdIds,
      },
    ],
    output: [
      {
        type: 'success',
        text: L(
          `✔ GitHub PR #${pr.id} 已成功合并至 ${pr.targetBranch}！`,
          `✔ GitHub PR #${pr.id} merged into ${pr.targetBranch}!`,
        ),
      },
      { type: 'info', text: L(`合并策略：${strategyDesc}`, `Strategy: ${strategyDesc}`) },
      {
        type: 'hint',
        text: L(
          `提示：远端 ${pr.targetBranch} 已更新至 ${finalTipId}，可切回本地 ${pr.targetBranch} 并执行 \`git pull origin ${pr.targetBranch}\` 同步到本地。`,
          `Tip: Remote ${pr.targetBranch} is now at ${finalTipId}. Switch to local ${pr.targetBranch} and run \`git pull origin ${pr.targetBranch}\` to sync.`,
        ),
      },
    ],
  };
}
