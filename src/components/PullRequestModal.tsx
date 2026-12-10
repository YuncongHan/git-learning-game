import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  GitCommitHorizontal,
  GitMerge,
  GitPullRequest,
  Layers,
  Plus,
  Spline,
  X,
} from 'lucide-react';
import { findLCA, getCommitRange, isAncestor } from '../engine/dag';
import type { PrMergeStrategy, RemoteRepoState } from '../engine/types';

interface PullRequestModalProps {
  remoteRepo: RemoteRepoState;
  onCreatePr: (params: {
    sourceBranch: string;
    targetBranch: string;
    title: string;
    description: string;
  }) => void;
  onMergePr: (prId: number, strategy: PrMergeStrategy, customMessage?: string) => void;
  onClose: () => void;
}

const STRATEGIES: Array<{
  id: PrMergeStrategy;
  name: string;
  badge: string;
  desc: string;
  diagram: string;
  icon: typeof GitMerge;
  activeCls: string;
}> = [
  {
    id: 'merge',
    name: 'Create a merge commit',
    badge: 'Merge Commit',
    desc: '保留分支完整分叉历史，在目标分支创建 1 个双父节点合并提交。',
    diagram: 'c1 ── c4 ── M (双父)\n  └─ c2 ─ c3 ┘',
    icon: GitMerge,
    activeCls: 'border-sky-400 bg-sky-500/15 ring-1 ring-sky-400/40',
  },
  {
    id: 'squash',
    name: 'Squash and merge',
    badge: 'Squash',
    desc: '将 PR 内所有零碎提交压缩合并成 1 个干净提交，追加到目标分支顶端。',
    diagram: 'c1 ── c4 ── c5 (压缩单提交)',
    icon: Layers,
    activeCls: 'border-violet-400 bg-violet-500/15 ring-1 ring-violet-400/40',
  },
  {
    id: 'rebase',
    name: 'Rebase and merge',
    badge: 'Rebase',
    desc: '逐条将 PR 提交线性重放到目标分支顶端，保持绝对线性无合并节点。',
    diagram: "c1 ── c4 ── c2' ── c3'",
    icon: Spline,
    activeCls: 'border-emerald-400 bg-emerald-500/15 ring-1 ring-emerald-400/40',
  },
];

export function PullRequestModal({
  remoteRepo,
  onCreatePr,
  onMergePr,
  onClose,
}: PullRequestModalProps) {
  const remoteBranchNames = useMemo(
    () => Object.keys(remoteRepo.branches).sort(),
    [remoteRepo.branches],
  );
  const defaultTarget = remoteRepo.branches.main ? 'main' : remoteBranchNames[0] ?? 'main';
  const candidateSources = useMemo(
    () =>
      remoteBranchNames.filter((b) => {
        if (b === defaultTarget) return false;
        const srcTip = remoteRepo.branches[b];
        const tgtTip = remoteRepo.branches[defaultTarget];
        if (!srcTip || !tgtTip) return false;
        return srcTip !== tgtTip && !isAncestor(remoteRepo.commits, srcTip, tgtTip);
      }),
    [remoteBranchNames, defaultTarget, remoteRepo],
  );

  const [sourceBranch, setSourceBranch] = useState(candidateSources[0] ?? '');
  const [targetBranch, setTargetBranch] = useState(defaultTarget);
  const [title, setTitle] = useState(
    candidateSources[0] ? `feat: merge ${candidateSources[0]}` : '',
  );
  const [description, setDescription] = useState('');
  const [selectedStrategy, setSelectedStrategy] = useState<PrMergeStrategy>('squash');

  const prs = remoteRepo.pullRequests ?? [];
  const openPrs = prs.filter((p) => p.status === 'open');
  const mergedPrs = prs.filter((p) => p.status === 'merged');

  const previewCommits = useMemo(() => {
    const srcTip = remoteRepo.branches[sourceBranch];
    const tgtTip = remoteRepo.branches[targetBranch];
    if (!srcTip || !tgtTip || sourceBranch === targetBranch) return [];
    const lca = findLCA(remoteRepo.commits, tgtTip, srcTip);
    return getCommitRange(remoteRepo.commits, lca, srcTip);
  }, [remoteRepo, sourceBranch, targetBranch]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-emerald-500/35 bg-slate-900 shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-emerald-950/30 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <GitPullRequest className="h-5 w-5 shrink-0 text-emerald-400" />
            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold text-slate-100">
                GitHub Pull Requests —{' '}
                <span className="font-mono text-emerald-300">
                  {remoteRepo.url.replace(/^https?:\/\//, '')}
                </span>
              </h3>
              <p className="text-[11px] text-slate-400">
                创建 PR 并对比 Merge Commit / Squash / Rebase 三种云端合并策略对提交树的影响
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
          {/* Section 1: Open PRs with 3-Strategy Merge Controls */}
          {openPrs.length > 0 && (
            <div className="space-y-3">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                <GitPullRequest className="h-3.5 w-3.5" />
                进行中的 Pull Requests ({openPrs.length})
              </h4>

              {openPrs.map((pr) => {
                const srcTip = remoteRepo.branches[pr.sourceBranch];
                const tgtTip = remoteRepo.branches[pr.targetBranch];
                const lca =
                  srcTip && tgtTip ? findLCA(remoteRepo.commits, tgtTip, srcTip) : null;
                const commits = srcTip
                  ? getCommitRange(remoteRepo.commits, lca, srcTip)
                  : [];

                return (
                  <div
                    key={pr.id}
                    className="space-y-3.5 rounded-xl border border-emerald-500/35 bg-slate-950/85 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-300 ring-1 ring-emerald-500/40">
                            Open
                          </span>
                          <span className="text-sm font-bold text-slate-100">
                            {pr.title}{' '}
                            <span className="font-mono font-normal text-slate-500">#{pr.id}</span>
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-400">
                          请求将{' '}
                          <code className="rounded bg-violet-500/15 px-1.5 py-0.5 font-mono text-violet-300">
                            {pr.sourceBranch}
                          </code>{' '}
                          的 {commits.length} 个提交合并入{' '}
                          <code className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-sky-300">
                            {pr.targetBranch}
                          </code>
                        </p>
                      </div>
                    </div>

                    {/* Included Commits */}
                    <div className="space-y-1 rounded-lg bg-slate-900/90 p-2.5">
                      {commits.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center gap-2 font-mono text-[11.5px] text-slate-300"
                        >
                          <GitCommitHorizontal className="h-3.5 w-3.5 shrink-0 text-violet-400" />
                          <span className="font-bold text-slate-100">{c.id}</span>
                          <span className="text-slate-500">{c.hash}</span>
                          <span className="truncate font-sans text-slate-300">{c.message}</span>
                        </div>
                      ))}
                    </div>

                    {/* Strategy Selection */}
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-200">
                        选择 GitHub 合并策略（观察下方远程 DAG 结构变化）：
                      </div>
                      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                        {STRATEGIES.map((st) => {
                          const Icon = st.icon;
                          const active = selectedStrategy === st.id;
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => setSelectedStrategy(st.id)}
                              className={`flex flex-col justify-between gap-2 rounded-xl border p-3 text-left transition cursor-pointer ${
                                active
                                  ? st.activeCls
                                  : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
                              }`}
                            >
                              <div>
                                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                                  <Icon className="h-3.5 w-3.5 shrink-0" />
                                  <span>{st.badge}</span>
                                </div>
                                <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                                  {st.desc}
                                </p>
                              </div>
                              <pre className="rounded bg-slate-950/90 px-2 py-1.5 font-mono text-[10px] leading-snug text-slate-300">
                                {st.diagram}
                              </pre>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => onMergePr(pr.id, selectedStrategy)}
                        className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-emerald-400 cursor-pointer"
                      >
                        <GitMerge className="h-4 w-4" />
                        <span>
                          确认合并 ({STRATEGIES.find((s) => s.id === selectedStrategy)?.badge})
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Section 2: Create New Pull Request */}
          <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
              <Plus className="h-3.5 w-3.5 text-sky-400" />
              新建 Pull Request
            </h4>

            {candidateSources.length === 0 ? (
              <p className="text-xs text-slate-400">
                当前远端没有领先于 <code className="font-mono text-sky-300">{defaultTarget}</code>{' '}
                的特性分支。请先在终端推送特性分支（例如{' '}
                <code className="font-mono text-sky-300">git push -u origin feature/search</code>
                ）后再来创建 PR！
              </p>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">
                      源分支 (Compare / Head)
                    </label>
                    <select
                      value={sourceBranch}
                      onChange={(e) => {
                        setSourceBranch(e.target.value);
                        setTitle(`feat: merge ${e.target.value}`);
                      }}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 font-mono text-base text-violet-300 focus:border-sky-400 focus:outline-none sm:text-xs"
                    >
                      {candidateSources.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">
                      目标分支 (Base)
                    </label>
                    <select
                      value={targetBranch}
                      onChange={(e) => setTargetBranch(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 font-mono text-base text-sky-300 focus:border-sky-400 focus:outline-none sm:text-xs"
                    >
                      {remoteBranchNames.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">PR 标题</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="例如 feat: fuzzy search"
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-base text-slate-100 focus:border-sky-400 focus:outline-none sm:text-xs"
                  />
                </div>

                {previewCommits.length > 0 && (
                  <div className="text-[11px] text-slate-400">
                    将包含 {previewCommits.length} 个待合并提交：{' '}
                    <span className="font-mono text-violet-300">
                      {previewCommits.map((c) => c.id).join(' → ')}
                    </span>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!sourceBranch || sourceBranch === targetBranch}
                    onClick={() => {
                      onCreatePr({
                        sourceBranch,
                        targetBranch,
                        title: title.trim() || `Merge ${sourceBranch} into ${targetBranch}`,
                        description,
                      });
                      setDescription('');
                    }}
                    className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-40 cursor-pointer"
                  >
                    <GitPullRequest className="h-3.5 w-3.5" />
                    <span>Create Pull Request</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Section 3: Merged PR History */}
          {mergedPrs.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-400">
                已合并的 Pull Requests ({mergedPrs.length})
              </h4>
              {mergedPrs.map((pr) => (
                <div
                  key={pr.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-500/25 bg-violet-950/15 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-violet-400" />
                    <span className="font-semibold text-slate-200">
                      #{pr.id} {pr.title}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      ({pr.sourceBranch} → {pr.targetBranch})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-violet-500/20 px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase text-violet-300">
                      {pr.mergedStrategy}
                    </span>
                    {pr.mergedCommitId && (
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10.5px] text-emerald-300">
                        {pr.mergedCommitId}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
