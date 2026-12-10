import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudOff,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  HardDrive,
  Link2,
} from 'lucide-react';
import { getAheadBehind, resolveHeadCommitId } from '../engine/dag';
import type { CommitId, CommitNode, GitRepoState } from '../engine/types';
import { useI18n } from '../i18n/I18nContext';
import { computeDagLayout, NODE_RADIUS } from '../visualization/dagLayout';
import type { DagGraphLayout, LayoutNode } from '../visualization/dagLayout';

interface GitGraphCanvasProps {
  repoState: GitRepoState;
  showRemoteGraph: boolean;
  highlightedCommitIds: CommitId[];
  onSelectCommit: (commit: CommitNode, source: 'local' | 'remote') => void;
  onOpenPrModal: () => void;
}

function truncate(str: string, max: number): string {
  return str.length > max ? `${str.slice(0, max - 1)}…` : str;
}

interface DagSvgProps {
  layout: DagGraphLayout;
  source: 'local' | 'remote';
  highlightedIds: Set<CommitId>;
  emptyMessage: string;
  unbornHint: string;
  commitTooltipHint: string;
  onSelectCommit: (commit: CommitNode, source: 'local' | 'remote') => void;
}

function DagSvg({
  layout,
  source,
  highlightedIds,
  emptyMessage,
  unbornHint,
  commitTooltipHint,
  onSelectCommit,
}: DagSvgProps) {
  const lane0MaxBadges = layout.nodes
    .filter((n) => n.lane === 0)
    .reduce((acc, n) => Math.max(acc, n.badges.length + (n.isDetachedHead ? 1 : 0)), 0);
  const extraTop = Math.max(0, (lane0MaxBadges - 1) * 24);
  const svgHeight = layout.height + extraTop;

  if (layout.nodes.length === 0) {
    if (layout.isUnborn && layout.unbornBranchName) {
      return (
        <div className="touch-scroll w-full overflow-x-auto">
          <svg width={480} height={145} viewBox="0 0 480 145" className="block select-none">
            <g transform="translate(120, 88)">
              <g transform="translate(0, -48)">
                <rect
                  x={-84}
                  y={-12}
                  width={52}
                  height={22}
                  rx={6}
                  fill="#F59E0B"
                  fillOpacity={0.2}
                  stroke="#F59E0B"
                  strokeWidth={1.3}
                />
                <text
                  x={-58}
                  y={3}
                  textAnchor="middle"
                  fill="#FDE68A"
                  fontSize={10.5}
                  fontWeight={700}
                  className="font-mono"
                >
                  HEAD
                </text>
                <text x={-23} y={3} textAnchor="middle" fill="#FBBF24" fontSize={12}>
                  →
                </text>
                <rect
                  x={-13}
                  y={-12}
                  width={64}
                  height={22}
                  rx={6}
                  fill="#38BDF8"
                  fillOpacity={0.2}
                  stroke="#38BDF8"
                  strokeWidth={1.3}
                />
                <text
                  x={19}
                  y={3}
                  textAnchor="middle"
                  fill="#E0F2FE"
                  fontSize={10.5}
                  fontWeight={600}
                  className="font-mono"
                >
                  {layout.unbornBranchName}
                </text>
                <line
                  x1={0}
                  y1={11}
                  x2={0}
                  y2={24}
                  stroke="#38BDF8"
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                />
              </g>

              <circle
                r={NODE_RADIUS}
                fill="#0F172A"
                stroke="#38BDF8"
                strokeWidth={2}
                strokeDasharray="4 4"
                opacity={0.85}
              />
              <text y={4} textAnchor="middle" fill="#7DD3FC" fontSize={10} className="font-mono">
                unborn
              </text>
              <text x={32} y={4} fill="#94A3B8" fontSize={11.5}>
                {unbornHint}
              </text>
            </g>
          </svg>
        </div>
      );
    }

    return (
      <div className="flex h-[120px] w-full items-center justify-center px-4 text-center text-xs text-slate-400">
        <div className="flex flex-col items-center gap-1.5 rounded-lg border border-dashed border-slate-700/80 bg-slate-900/40 px-4 py-3">
          <GitCommitHorizontal className="h-5 w-5 text-slate-500" />
          <span>{emptyMessage}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="touch-scroll w-full overflow-x-auto overflow-y-auto">
      <svg
        width={Math.max(layout.width, 460)}
        height={svgHeight}
        viewBox={`0 0 ${Math.max(layout.width, 460)} ${svgHeight}`}
        className="block select-none"
      >
        <defs>
          <marker
            id={`rebase-arrow-${source}`}
            viewBox="0 0 10 10"
            refX={8}
            refY={5}
            markerWidth={5}
            markerHeight={5}
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#A78BFA" opacity={0.75} />
          </marker>
          <filter id={`glow-${source}`} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <g transform={`translate(0, ${extraTop})`}>
          {layout.edges.map((edge) => {
            if (edge.kind === 'rebase-trace') {
              return (
                <path
                  key={edge.id}
                  d={edge.path}
                  fill="none"
                  stroke={edge.color}
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  opacity={0.55}
                  markerEnd={`url(#rebase-arrow-${source})`}
                  className="dag-edge-path"
                />
              );
            }
            return (
              <path
                key={edge.id}
                d={edge.path}
                fill="none"
                stroke={edge.color}
                strokeWidth={edge.kind === 'orphaned' ? 1.8 : 2.8}
                strokeDasharray={edge.kind === 'orphaned' ? '5 4' : undefined}
                strokeLinecap="round"
                opacity={edge.kind === 'orphaned' ? 0.4 : 0.85}
                className="dag-edge-path"
              />
            );
          })}

          {layout.nodes.map((node) => (
            <CommitNodeSvg
              key={node.id}
              node={node}
              source={source}
              isHighlighted={highlightedIds.has(node.id)}
              tooltipHint={commitTooltipHint}
              onClick={() => onSelectCommit(node.commit, source)}
            />
          ))}
        </g>
      </svg>
    </div>
  );
}

interface CommitNodeSvgProps {
  node: LayoutNode;
  source: 'local' | 'remote';
  isHighlighted: boolean;
  tooltipHint: string;
  onClick: () => void;
}

function CommitNodeSvg({
  node,
  source,
  isHighlighted,
  tooltipHint,
  onClick,
}: CommitNodeSvgProps) {
  const pillBaseY = -NODE_RADIUS - 14;

  return (
    <g
      transform={`translate(${node.x}, ${node.y})`}
      className="dag-node-group cursor-pointer"
      onClick={onClick}
    >
      <title>{`${node.id} (${node.commit.hash}) — ${node.commit.message}\n${tooltipHint}`}</title>

      {node.badges.map((badge, idx) => {
        const yOff = pillBaseY - idx * 24;
        const labelWidth = Math.max(46, badge.name.length * 7.2 + 16);
        const isTracking = badge.kind === 'remote-tracking';

        return (
          <g key={`${badge.kind}:${badge.name}`} transform={`translate(0, ${yOff})`}>
            {idx === 0 && (
              <line
                x1={0}
                y1={6}
                x2={0}
                y2={14}
                stroke={badge.color}
                strokeWidth={1.6}
                strokeDasharray={isTracking ? '2 2' : undefined}
                opacity={0.8}
              />
            )}

            {badge.isCurrentBranch ? (
              <g>
                <rect
                  x={-(labelWidth / 2) - 56}
                  y={-15}
                  width={44}
                  height={20}
                  rx={5}
                  fill="#F59E0B"
                  fillOpacity={0.22}
                  stroke="#FBBF24"
                  strokeWidth={1.3}
                />
                <text
                  x={-(labelWidth / 2) - 34}
                  y={-1.5}
                  textAnchor="middle"
                  fill="#FEF08A"
                  fontSize={10}
                  fontWeight={800}
                  className="font-mono"
                >
                  HEAD
                </text>
                <text
                  x={-(labelWidth / 2) - 6}
                  y={-1}
                  textAnchor="middle"
                  fill="#FBBF24"
                  fontSize={11}
                  fontWeight={700}
                >
                  →
                </text>
                <rect
                  x={-labelWidth / 2}
                  y={-15}
                  width={labelWidth}
                  height={20}
                  rx={5}
                  fill={badge.color}
                  fillOpacity={0.25}
                  stroke={badge.color}
                  strokeWidth={1.6}
                />
                <text
                  x={0}
                  y={-1.5}
                  textAnchor="middle"
                  fill="#F8FAFC"
                  fontSize={10.5}
                  fontWeight={700}
                  className="font-mono"
                >
                  {badge.name}
                </text>
              </g>
            ) : (
              <g>
                <rect
                  x={-labelWidth / 2}
                  y={-15}
                  width={labelWidth}
                  height={20}
                  rx={5}
                  fill={badge.color}
                  fillOpacity={isTracking ? 0.14 : 0.22}
                  stroke={badge.color}
                  strokeWidth={1.3}
                  strokeDasharray={isTracking ? '3 2' : undefined}
                />
                <text
                  x={0}
                  y={-1.5}
                  textAnchor="middle"
                  fill={isTracking ? '#FDE68A' : '#F1F5F9'}
                  fontSize={10.5}
                  fontWeight={600}
                  className="font-mono"
                >
                  {badge.name}
                </text>
              </g>
            )}
          </g>
        );
      })}

      {node.isDetachedHead && (
        <g transform={`translate(0, ${pillBaseY - node.badges.length * 24})`}>
          {node.badges.length === 0 && (
            <line
              x1={0}
              y1={6}
              x2={0}
              y2={14}
              stroke="#F59E0B"
              strokeWidth={1.6}
              strokeDasharray="3 2"
            />
          )}
          <rect
            x={-48}
            y={-15}
            width={96}
            height={20}
            rx={5}
            fill="#F59E0B"
            fillOpacity={0.25}
            stroke="#FBBF24"
            strokeWidth={1.4}
            strokeDasharray="3 2"
          />
          <text
            x={0}
            y={-1.5}
            textAnchor="middle"
            fill="#FEF08A"
            fontSize={10}
            fontWeight={700}
            className="font-mono"
          >
            HEAD (detached)
          </text>
        </g>
      )}

      <g className={isHighlighted ? 'animate-node-pop' : undefined}>
        {(node.isHeadCommit || isHighlighted) && !node.isOrphaned && (
          <circle
            r={NODE_RADIUS + 5.5}
            fill="none"
            stroke={node.isHeadCommit ? '#FBBF24' : node.color}
            strokeWidth={1.6}
            opacity={0.45}
            filter={`url(#glow-${source})`}
          />
        )}

        {node.isMerge && !node.isOrphaned && (
          <circle
            r={NODE_RADIUS + 3}
            fill="none"
            stroke={node.color}
            strokeWidth={1.4}
            opacity={0.75}
          />
        )}

        <circle
          r={NODE_RADIUS}
          fill={node.isOrphaned ? '#0F172A' : '#0B1221'}
          stroke={node.color}
          strokeWidth={node.isOrphaned ? 1.8 : 2.8}
          strokeDasharray={node.isOrphaned ? '4 3' : undefined}
          opacity={node.isOrphaned ? 0.52 : 1}
        />

        <text
          y={4}
          textAnchor="middle"
          fill={node.isOrphaned ? '#94A3B8' : '#F8FAFC'}
          fontSize={node.id.length > 3 ? 10.5 : 12}
          fontWeight={700}
          className="font-mono"
        >
          {node.id}
        </text>
      </g>

      <text
        y={NODE_RADIUS + 15}
        textAnchor="middle"
        fill={node.isOrphaned ? '#64748B' : '#94A3B8'}
        fontSize={10}
      >
        {truncate(node.commit.message, 15)}
      </text>
    </g>
  );
}

export function GitGraphCanvas({
  repoState,
  showRemoteGraph,
  highlightedCommitIds,
  onSelectCommit,
  onOpenPrModal,
}: GitGraphCanvasProps) {
  const { tr } = useI18n();
  const [remoteManuallyExpanded, setRemoteManuallyExpanded] = useState(false);

  const hasConfiguredRemote = Object.keys(repoState.remotes).length > 0;
  const isRemoteExpanded = showRemoteGraph || hasConfiguredRemote || remoteManuallyExpanded;

  const highlightedSet = useMemo(() => new Set(highlightedCommitIds), [highlightedCommitIds]);

  const localLayout = useMemo(() => {
    if (!repoState.initialized) {
      return {
        nodes: [],
        edges: [],
        width: 460,
        height: 140,
        isUnborn: false,
        unbornBranchName: null,
      };
    }
    return computeDagLayout({
      commits: repoState.commits,
      branches: repoState.branches,
      remoteTrackingBranches: repoState.remoteTrackingBranches,
      head: repoState.head,
      isRemoteGraph: false,
    });
  }, [repoState]);

  const preferredRemoteColumns = useMemo(() => {
    const map: Record<CommitId, number> = {};
    for (const node of localLayout.nodes) {
      map[node.id] = node.col;
    }
    return map;
  }, [localLayout.nodes]);

  const remoteLayout = useMemo(() => {
    if (!repoState.remoteRepo) {
      return {
        nodes: [],
        edges: [],
        width: 460,
        height: 140,
        isUnborn: false,
        unbornBranchName: null,
      };
    }
    return computeDagLayout({
      commits: repoState.remoteRepo.commits,
      branches: repoState.remoteRepo.branches,
      isRemoteGraph: true,
      preferredColumns: preferredRemoteColumns,
    });
  }, [repoState.remoteRepo, preferredRemoteColumns]);

  const remotePrInfo = useMemo(() => {
    const remote = repoState.remoteRepo;
    if (!remote) return { openCount: 0, totalCount: 0, hasFeatureBranch: false };
    const prs = remote.pullRequests ?? [];
    const openCount = prs.filter((p) => p.status === 'open').length;
    const hasFeatureBranch = Object.keys(remote.branches).some((b) => b !== 'main' && b !== 'master');
    return { openCount, totalCount: prs.length, hasFeatureBranch };
  }, [repoState.remoteRepo]);

  const syncStatus = useMemo(() => {
    if (!hasConfiguredRemote) {
      return { label: tr('未关联 origin', 'Unlinked origin'), tone: 'amber' as const };
    }
    if (!repoState.remoteRepo) {
      return { label: tr('远端为空', 'Empty remote'), tone: 'slate' as const };
    }
    const localMain = repoState.branches.main ?? resolveHeadCommitId(repoState);
    const remoteMain = repoState.remoteRepo.branches.main ?? null;
    if (localMain && remoteMain && localMain === remoteMain) {
      return { label: tr('已同步 ✓', 'Synced ✓'), tone: 'emerald' as const };
    }
    const combined = { ...repoState.remoteRepo.commits, ...repoState.commits };
    const { ahead, behind } = getAheadBehind(combined, localMain, remoteMain);
    if (ahead > 0 && behind > 0) {
      return {
        label: tr(`分叉 (+${ahead}/-${behind})`, `Diverged (+${ahead}/-${behind})`),
        tone: 'rose' as const,
      };
    }
    if (ahead > 0) {
      return { label: tr(`本地领先 +${ahead}`, `Ahead +${ahead}`), tone: 'sky' as const };
    }
    if (behind > 0) {
      return { label: tr(`远端领先 +${behind}`, `Behind -${behind}`), tone: 'amber' as const };
    }
    return { label: tr('已关联', 'Linked'), tone: 'slate' as const };
  }, [hasConfiguredRemote, repoState, tr]);

  const syncToneStyles = {
    emerald: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/35',
    amber: 'bg-amber-500/15 text-amber-300 ring-amber-500/35',
    rose: 'bg-rose-500/15 text-rose-300 ring-rose-500/35',
    sky: 'bg-sky-500/15 text-sky-300 ring-sky-500/35',
    slate: 'bg-slate-800 text-slate-300 ring-slate-700',
  }[syncStatus.tone];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 sm:gap-3">
      {/* 1. Local Repository SVG DAG */}
      <section className="flex min-h-[180px] flex-1 flex-col overflow-hidden rounded-xl border border-slate-800/90 bg-dag-grid shadow-lg shadow-black/25">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/85 px-3 py-2 backdrop-blur-sm">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-sky-400" />
            <h2 className="text-xs font-semibold tracking-wide text-slate-100">
              {tr('本地版本库 (Local DAG)', 'Local Repository (DAG)')}
            </h2>
            {repoState.initialized ? (
              <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] text-sky-300 ring-1 ring-sky-500/30">
                {Object.keys(repoState.commits).length} commits
              </span>
            ) : (
              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                {tr('未初始化', 'Uninitialized')}
              </span>
            )}
          </div>

          <div className="hidden flex-wrap items-center gap-3 text-[10.5px] text-slate-400 sm:flex">
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full border-2 border-sky-400 bg-slate-950" />
              {tr('提交', 'Commit')}
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full border border-dashed border-slate-400 bg-slate-950" />
              {tr('游离旧提交', 'Orphaned')}
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-400/30 ring-1 ring-amber-400" />
              HEAD
            </span>
            <span className="hidden text-slate-500 xl:inline">
              {tr('· 点击节点看快照', '· Click node for snapshot')}
            </span>
          </div>
        </div>

        <div className="touch-scroll flex flex-1 overflow-auto">
          <div className="my-auto w-full">
            <DagSvg
              layout={localLayout}
              source="local"
              highlightedIds={highlightedSet}
              emptyMessage={tr(
                '尚未初始化 Git 版本库 — 请在终端输入 `git init`',
                'Repository not initialized — run `git init` in the terminal',
              )}
              unbornHint={tr(
                '仓库已初始化！执行 git add 与 git commit 生成 c1',
                'Repo initialized! Run git add & git commit to create c1',
              )}
              commitTooltipHint={tr('点击查看提交详情与文件快照', 'Click to inspect commit snapshot')}
              onSelectCommit={onSelectCommit}
            />
          </div>
        </div>
      </section>

      {/* 2. Remote GitHub Repository SVG DAG */}
      <section className="flex shrink-0 flex-col overflow-hidden rounded-xl border border-slate-800/90 bg-remote-grid shadow-lg shadow-black/25">
        <div
          onClick={() => {
            if (!showRemoteGraph && !hasConfiguredRemote) {
              setRemoteManuallyExpanded((v) => !v);
            }
          }}
          className={`flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/85 px-3 py-2 ${
            !showRemoteGraph && !hasConfiguredRemote ? 'cursor-pointer hover:bg-slate-900' : ''
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            {!showRemoteGraph && !hasConfiguredRemote ? (
              isRemoteExpanded ? (
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              )
            ) : null}
            {hasConfiguredRemote ? (
              <Cloud className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <CloudOff className="h-4 w-4 shrink-0 text-slate-500" />
            )}
            <h2 className="truncate text-xs font-semibold tracking-wide text-slate-100">
              {tr('远程 GitHub (origin)', 'Remote GitHub (origin)')}
            </h2>
            {repoState.remoteRepo && (
              <span className="hidden items-center gap-1 truncate rounded bg-slate-950/80 px-2 py-0.5 font-mono text-[10px] text-slate-400 ring-1 ring-slate-800 xl:inline-flex">
                <Link2 className="h-2.5 w-2.5 text-emerald-400" />
                {repoState.remoteRepo.url.replace(/^https?:\/\//, '')}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {hasConfiguredRemote && repoState.remoteRepo && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenPrModal();
                }}
                className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold ring-1 transition cursor-pointer touch-manipulation ${
                  remotePrInfo.openCount > 0 || remotePrInfo.hasFeatureBranch
                    ? 'bg-emerald-500/20 text-emerald-200 ring-emerald-400/50 hover:bg-emerald-500/30'
                    : 'bg-slate-800 text-slate-300 ring-slate-700 hover:bg-slate-700'
                }`}
              >
                <GitPullRequest className="h-3.5 w-3.5" />
                <span>Pull Requests</span>
                {remotePrInfo.totalCount > 0 && (
                  <span className="rounded bg-slate-950/70 px-1 font-mono text-[10px]">
                    {remotePrInfo.totalCount}
                  </span>
                )}
              </button>
            )}

            <span className={`rounded px-2 py-0.5 text-[10.5px] font-medium ring-1 ${syncToneStyles}`}>
              {syncStatus.label}
            </span>
          </div>
        </div>

        {isRemoteExpanded && (
          <div className="relative">
            {!hasConfiguredRemote && repoState.remoteRepo && (
              <div className="flex items-center justify-between gap-2 border-b border-amber-500/20 bg-amber-950/25 px-3 py-1.5 text-[11px] text-amber-200/90">
                <span className="flex flex-wrap items-center gap-1.5">
                  <GitBranch className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>
                    {tr('远端已有提交，尚未关联 — 运行 ', 'Remote has commits but is not linked — run ')}
                    <code className="rounded bg-slate-900 px-1 py-0.5 font-mono text-sky-300">
                      git remote add origin {repoState.remoteRepo.url}
                    </code>
                  </span>
                </span>
              </div>
            )}

            <div className={!hasConfiguredRemote ? 'opacity-65 transition-opacity' : ''}>
              <DagSvg
                layout={remoteLayout}
                source="remote"
                highlightedIds={highlightedSet}
                emptyMessage={
                  hasConfiguredRemote
                    ? tr(
                        '远程仓库目前为空 — 运行 `git push -u origin main` 推送本地历史',
                        'Remote repository is empty — run `git push -u origin main`',
                      )
                    : tr(
                        '尚未关联远程仓库 — 运行 `git remote add origin <url>` 创建远程连接',
                        'No remote linked — run `git remote add origin <url>`',
                      )
                }
                unbornHint=""
                commitTooltipHint={tr('点击查看远端提交快照', 'Click to inspect remote snapshot')}
                onSelectCommit={onSelectCommit}
              />
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
