import { FileText, GitCommitHorizontal, User, X } from 'lucide-react';
import type { CommitNode } from '../engine/types';
import { useI18n } from '../i18n/I18nContext';

interface CommitDetailPopoverProps {
  commit: CommitNode;
  source: 'local' | 'remote';
  onClose: () => void;
}

export function CommitDetailPopover({
  commit,
  source,
  onClose,
}: CommitDetailPopoverProps) {
  const { tr } = useI18n();
  const files = Object.entries(commit.tree).sort(([a], [b]) => a.localeCompare(b));

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[88dvh] w-full max-w-xl overflow-hidden rounded-t-2xl border border-slate-700/90 bg-slate-900 shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <GitCommitHorizontal className="h-5 w-5 text-sky-400" />
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-bold text-slate-100">{commit.id}</span>
              <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
                {commit.hash}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                  source === 'remote'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-sky-500/20 text-sky-300'
                }`}
              >
                {source === 'remote' ? tr('GitHub 远端', 'GitHub Remote') : tr('本地仓库', 'Local Repo')}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[72dvh] space-y-4 overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-xs">
          <div className="space-y-1.5 rounded-xl bg-slate-950/75 p-3.5 ring-1 ring-slate-800">
            <div className="text-sm font-semibold text-slate-100">{commit.message}</div>
            <div className="flex flex-wrap items-center gap-3 text-slate-400">
              <span className="flex items-center gap-1">
                <User className="h-3.5 w-3.5" />
                {commit.author}
              </span>
              <span>
                {tr('父提交 (Parents):', 'Parents:')}{' '}
                <code className="font-mono text-sky-300">
                  {commit.parentIds.length > 0
                    ? commit.parentIds.join(', ')
                    : tr('无 (root commit)', 'none (root commit)')}
                </code>
              </span>
              {commit.rebasedFrom && (
                <span>
                  {tr('源自提交:', 'Derived from:')}{' '}
                  <code className="font-mono text-violet-300">{commit.rebasedFrom}</code>
                </span>
              )}
              {commit.squashedFrom && commit.squashedFrom.length > 0 && (
                <span>
                  {tr('压缩源自:', 'Squashed from:')}{' '}
                  <code className="font-mono text-fuchsia-300">
                    {commit.squashedFrom.join(' + ')}
                  </code>
                </span>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-slate-300">
              {tr(`提交快照内容 (${files.length} 个文件)`, `Commit Tree Snapshot (${files.length} file(s))`)}
            </div>
            {files.map(([path, content]) => (
              <div
                key={path}
                className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950/90"
              >
                <div className="flex items-center gap-1.5 border-b border-slate-800/80 bg-slate-900/70 px-3 py-1.5 font-mono text-[11px] text-sky-300">
                  <FileText className="h-3.5 w-3.5" />
                  <span>{path}</span>
                </div>
                <pre className="max-h-36 overflow-auto p-3 font-mono text-[11.5px] leading-relaxed text-slate-200">
                  {content || tr('(空文件)', '(empty file)')}
                </pre>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
