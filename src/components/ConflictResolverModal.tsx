import { useState } from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';
import { hasConflictMarkers } from '../engine/diff';
import type { ConflictEntry } from '../engine/types';
import { useI18n } from '../i18n/I18nContext';

interface ConflictResolverModalProps {
  conflict: ConflictEntry;
  currentWorkingContent: string;
  onSave: (path: string, resolvedContent: string) => void;
  onClose: () => void;
}

export function ConflictResolverModal({
  conflict,
  currentWorkingContent,
  onSave,
  onClose,
}: ConflictResolverModalProps) {
  const { tr } = useI18n();
  const [content, setContent] = useState(currentWorkingContent);
  const stillHasMarkers = hasConflictMarkers(content);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-rose-500/35 bg-slate-900 shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 bg-rose-950/30 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle className="h-5 w-5 shrink-0 text-rose-400" />
            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold text-slate-100">
                {tr('合并冲突解决器', 'Merge Conflict Resolver')} —{' '}
                <code className="font-mono text-rose-300">{conflict.path}</code>
              </h3>
              <p className="text-xs text-slate-400">
                {tr('选择保留版本或手动编辑，保存后运行 ', 'Pick a resolution or edit manually, then run ')}
                <code className="font-mono text-sky-300">git add {conflict.path}</code> &amp;{' '}
                <code className="font-mono text-sky-300">git commit</code>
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

        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-sky-500/30 bg-slate-950/80 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-sky-300">
                  {tr('当前分支', 'Current')} ({conflict.oursLabel})
                </span>
                <button
                  type="button"
                  onClick={() => setContent(conflict.oursContent)}
                  className="rounded-md bg-sky-500/20 px-2.5 py-1 text-[11px] font-medium text-sky-200 ring-1 ring-sky-400/40 hover:bg-sky-500/30 cursor-pointer"
                >
                  {tr('采用当前 (Ours)', 'Accept Current (Ours)')}
                </button>
              </div>
              <pre className="max-h-36 overflow-auto rounded bg-slate-900/90 p-2.5 font-mono text-xs text-slate-200">
                {conflict.oursContent || '(empty)'}
              </pre>
            </div>

            <div className="rounded-xl border border-violet-500/30 bg-slate-950/80 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-violet-300">
                  {tr('传入分支', 'Incoming')} ({conflict.theirsLabel})
                </span>
                <button
                  type="button"
                  onClick={() => setContent(conflict.theirsContent)}
                  className="rounded-md bg-violet-500/20 px-2.5 py-1 text-[11px] font-medium text-violet-200 ring-1 ring-violet-400/40 hover:bg-violet-500/30 cursor-pointer"
                >
                  {tr('采用传入 (Theirs)', 'Accept Incoming (Theirs)')}
                </button>
              </div>
              <pre className="max-h-36 overflow-auto rounded bg-slate-900/90 p-2.5 font-mono text-xs text-slate-200">
                {conflict.theirsContent || '(empty)'}
              </pre>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="conflict-result-editor" className="text-xs font-semibold text-slate-200">
                {tr(
                  '最终写入工作区的内容（需清除 <<<<<<< / ======= / >>>>>>> 标记）',
                  'Final file content (remove all <<<<<<< / ======= / >>>>>>> markers)',
                )}
              </label>
              <button
                type="button"
                onClick={() => setContent(`${conflict.oursContent}\n${conflict.theirsContent}`)}
                className="rounded-md bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:bg-slate-700 cursor-pointer"
              >
                {tr('保留双方 (Both)', 'Accept Both')}
              </button>
            </div>

            <textarea
              id="conflict-result-editor"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={6}
              spellCheck={false}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-base leading-relaxed text-slate-100 focus:border-sky-400 focus:outline-none sm:text-xs"
            />

            {stillHasMarkers && (
              <p className="text-xs text-amber-300">
                ⚠{' '}
                {tr(
                  '检测到内容中仍保留冲突标记，请点击上方按钮选择版本或手动删去冲突标记行。',
                  'Conflict markers still detected. Pick an option above or remove marker lines manually.',
                )}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-800 bg-slate-950/60 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-800 px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-700 cursor-pointer"
          >
            {tr('取消', 'Cancel')}
          </button>
          <button
            type="button"
            disabled={stillHasMarkers}
            onClick={() => {
              onSave(conflict.path, content);
              onClose();
            }}
            className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" />
            <span>{tr('保存解决方案到工作区', 'Save Resolution')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
