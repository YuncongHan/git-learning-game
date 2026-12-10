import { useMemo } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Database,
  FileCode2,
  FilePlus2,
  FolderOpen,
  Layers,
} from 'lucide-react';
import { resolveHeadCommitId } from '../engine/dag';
import type { ConflictEntry, GitRepoState } from '../engine/types';
import { useI18n } from '../i18n/I18nContext';
import { buildThreeAreaView } from '../visualization/workspaceDiff';
import type { WorkingFileBadge } from '../visualization/workspaceDiff';

interface WorkspaceInspectorProps {
  repoState: GitRepoState;
  onCreateFile: () => void;
  onEditFile: (path: string, content: string) => void;
  onResolveConflict: (conflict: ConflictEntry) => void;
  onQuickPopStash?: () => void;
}

export function WorkspaceInspector({
  repoState,
  onCreateFile,
  onEditFile,
  onResolveConflict,
  onQuickPopStash,
}: WorkspaceInspectorProps) {
  const { tr } = useI18n();
  const areas = useMemo(() => buildThreeAreaView(repoState), [repoState]);
  const headCommitId = resolveHeadCommitId(repoState);
  const stashes = repoState.stashes ?? [];

  const WORKING_BADGE_UI: Record<WorkingFileBadge, { label: string; className: string }> = {
    conflict: {
      label: tr('解决冲突', 'Resolve!'),
      className: 'bg-rose-500/25 text-rose-200 ring-1 ring-rose-400/50 animate-pulse',
    },
    untracked: {
      label: tr('未跟踪', 'Untracked'),
      className: 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/35',
    },
    modified: {
      label: tr('已修改', 'Modified'),
      className: 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/35',
    },
    deleted: {
      label: tr('已删除', 'Deleted'),
      className: 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30',
    },
    clean: {
      label: tr('已同步', 'Clean'),
      className: 'bg-slate-800/80 text-slate-400 ring-1 ring-slate-700/80',
    },
  };

  return (
    <section className="shrink-0 rounded-xl border border-slate-800/90 bg-slate-900/75 p-3 shadow-lg shadow-black/25">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
          <span>{tr('Git 三区文件状态', 'Git Three-Area File State')}</span>
          <span className="hidden items-center gap-1 text-[11px] font-normal text-slate-400 xl:inline-flex">
            <span>{tr('工作区', 'Working')}</span>
            <ArrowRight className="h-3 w-3 text-sky-400" />
            <code className="font-mono text-sky-300">git add</code>
            <ArrowRight className="h-3 w-3 text-sky-400" />
            <span>{tr('暂存区', 'Staging')}</span>
            <ArrowRight className="h-3 w-3 text-emerald-400" />
            <code className="font-mono text-emerald-300">git commit</code>
            <ArrowRight className="h-3 w-3 text-emerald-400" />
            <span>{tr('HEAD 快照', 'HEAD')}</span>
          </span>
        </div>

        <button
          type="button"
          onClick={onCreateFile}
          className="flex items-center gap-1 rounded-md bg-slate-800 px-2.5 py-1.5 text-[11px] font-medium text-sky-300 ring-1 ring-slate-700 transition hover:bg-slate-700 cursor-pointer touch-manipulation"
        >
          <FilePlus2 className="h-3.5 w-3.5" />
          <span>{tr('新建文件', 'New File')}</span>
        </button>
      </div>

      {/* Stash Stack Strip */}
      {stashes.length > 0 && (
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-950/25 px-3 py-2 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <Archive className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span className="font-semibold text-amber-200">
              {tr(`储藏栈 (${stashes.length})：`, `Stash Stack (${stashes.length}):`)}
            </span>
            <span className="truncate font-mono text-[11px] text-amber-100/90">
              stash@&#123;0&#125;: {stashes[0].message}
            </span>
          </div>
          {onQuickPopStash && (
            <button
              type="button"
              onClick={onQuickPopStash}
              className="shrink-0 rounded bg-amber-500/20 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-200 ring-1 ring-amber-400/40 hover:bg-amber-500/30 cursor-pointer"
            >
              git stash pop
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {/* Column 1: Working Directory */}
        <div className="flex max-h-[168px] flex-col rounded-lg border border-slate-800 bg-slate-950/75">
          <div className="flex items-center justify-between border-b border-slate-800/80 px-2.5 py-1.5">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
              <FolderOpen className="h-3.5 w-3.5" />
              {tr('工作区 (Working)', 'Working Dir')}
            </span>
            <span className="font-mono text-[10px] text-slate-500">
              {areas.workingFiles.length}
            </span>
          </div>
          <div className="flex-1 space-y-1 overflow-y-auto p-2">
            {areas.workingFiles.length === 0 ? (
              <div className="py-3 text-center text-[11px] text-slate-500">
                {tr('工作区为空', 'Empty working dir')}
              </div>
            ) : (
              areas.workingFiles.map((file) => {
                const badgeUi = WORKING_BADGE_UI[file.badge];
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => {
                      if (file.badge === 'conflict' && file.conflict) {
                        onResolveConflict(file.conflict);
                      } else {
                        onEditFile(file.path, file.content);
                      }
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition cursor-pointer touch-manipulation ${
                      file.badge === 'conflict'
                        ? 'bg-rose-950/45 ring-1 ring-rose-500/45 hover:bg-rose-950/70'
                        : 'bg-slate-900/70 hover:bg-slate-800/90'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5 truncate font-mono text-[11.5px] text-slate-200">
                      {file.badge === 'conflict' ? (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                      ) : (
                        <FileCode2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      )}
                      <span className="truncate">{file.path}</span>
                    </span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${badgeUi.className}`}
                    >
                      {badgeUi.label}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Column 2: Staging Area */}
        <div className="flex max-h-[168px] flex-col rounded-lg border border-slate-800 bg-slate-950/75">
          <div className="flex items-center justify-between border-b border-slate-800/80 px-2.5 py-1.5">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-300">
              <Layers className="h-3.5 w-3.5" />
              {tr('暂存区 (Staging)', 'Staging Area')}
            </span>
            <span className="font-mono text-[10px] text-slate-500">
              {repoState.initialized ? areas.stagedFiles.length : '-'}
            </span>
          </div>
          <div className="flex-1 space-y-1 overflow-y-auto p-2">
            {!repoState.initialized ? (
              <div className="py-3 text-center text-[11px] text-slate-500">
                {tr('运行 ', 'Run ')}
                <code className="font-mono text-sky-400">git init</code>
                {tr(' 后启用', ' to enable')}
              </div>
            ) : areas.stagedFiles.length === 0 ? (
              <div className="py-3 text-center text-[11px] text-slate-500">
                {tr('暂无暂存文件（git add）', 'Nothing staged (git add)')}
              </div>
            ) : (
              areas.stagedFiles.map((file) => {
                const statusBadge =
                  file.status === 'added'
                    ? {
                        label: tr('+ 待提交', '+ Staged'),
                        cls: 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/35',
                      }
                    : file.status === 'modified'
                      ? {
                          label: tr('~ 已暂存', '~ Staged'),
                          cls: 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/35',
                        }
                      : file.status === 'deleted'
                        ? {
                            label: tr('- 待删除', '- Deleted'),
                            cls: 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/35',
                          }
                        : { label: tr('同 HEAD', '= HEAD'), cls: 'bg-slate-800/80 text-slate-500' };

                return (
                  <div
                    key={file.path}
                    className="flex items-center justify-between gap-2 rounded-md bg-slate-900/65 px-2 py-1.5 text-xs"
                  >
                    <span className="flex min-w-0 items-center gap-1.5 truncate font-mono text-[11.5px] text-slate-200">
                      <FileCode2 className="h-3.5 w-3.5 shrink-0 text-sky-400/80" />
                      <span className="truncate">{file.path}</span>
                    </span>
                    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${statusBadge.cls}`}>
                      {statusBadge.label}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Column 3: HEAD Snapshot */}
        <div className="flex max-h-[168px] flex-col rounded-lg border border-slate-800 bg-slate-950/75">
          <div className="flex items-center justify-between border-b border-slate-800/80 px-2.5 py-1.5">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
              <Database className="h-3.5 w-3.5" />
              {tr('HEAD 快照', 'HEAD Snapshot')}
            </span>
            <span className="font-mono text-[10px] text-emerald-400/80">
              {headCommitId ?? 'none'}
            </span>
          </div>
          <div className="flex-1 space-y-1 overflow-y-auto p-2">
            {!headCommitId ? (
              <div className="py-3 text-center text-[11px] text-slate-500">
                {tr('尚无提交记录（git commit）', 'No commits yet')}
              </div>
            ) : (
              areas.headFiles.map((file) => (
                <div
                  key={file.path}
                  className="flex items-center justify-between gap-2 rounded-md bg-slate-900/65 px-2 py-1.5 text-xs"
                >
                  <span className="flex min-w-0 items-center gap-1.5 truncate font-mono text-[11.5px] text-slate-300">
                    <FileCode2 className="h-3.5 w-3.5 shrink-0 text-emerald-400/80" />
                    <span className="truncate">{file.path}</span>
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-slate-500">
                    {file.content.length}B
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
