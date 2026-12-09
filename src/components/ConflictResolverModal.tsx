import { useState } from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';
import { hasConflictMarkers } from '../engine/diff';
import type { ConflictEntry } from '../engine/types';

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
  const [content, setContent] = useState(currentWorkingContent);
  const stillHasMarkers = hasConflictMarkers(content);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-rose-500/35 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-rose-950/30 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 text-rose-400" />
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                合并冲突解决器 — <code className="font-mono text-rose-300">{conflict.path}</code>
              </h3>
              <p className="text-xs text-slate-400">
                选择要保留的改动或手动编辑下方最终结果，保存后再运行{' '}
                <code className="font-mono text-sky-300">git add {conflict.path}</code> 与{' '}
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

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Side-by-side Ours vs Theirs */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-sky-500/30 bg-slate-950/80 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-sky-300">
                  当前分支 ({conflict.oursLabel})
                </span>
                <button
                  type="button"
                  onClick={() => setContent(conflict.oursContent)}
                  className="rounded-md bg-sky-500/20 px-2.5 py-1 text-[11px] font-medium text-sky-200 ring-1 ring-sky-400/40 hover:bg-sky-500/30 cursor-pointer"
                >
                  采用当前 (Ours)
                </button>
              </div>
              <pre className="max-h-36 overflow-auto rounded bg-slate-900/90 p-2.5 font-mono text-xs text-slate-200">
                {conflict.oursContent || '(空)'}
              </pre>
            </div>

            <div className="rounded-xl border border-violet-500/30 bg-slate-950/80 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-violet-300">
                  传入分支 ({conflict.theirsLabel})
                </span>
                <button
                  type="button"
                  onClick={() => setContent(conflict.theirsContent)}
                  className="rounded-md bg-violet-500/20 px-2.5 py-1 text-[11px] font-medium text-violet-200 ring-1 ring-violet-400/40 hover:bg-violet-500/30 cursor-pointer"
                >
                  采用传入 (Theirs)
                </button>
              </div>
              <pre className="max-h-36 overflow-auto rounded bg-slate-900/90 p-2.5 font-mono text-xs text-slate-200">
                {conflict.theirsContent || '(空)'}
              </pre>
            </div>
          </div>

          {/* Final editable content */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="conflict-result-editor"
                className="text-xs font-semibold text-slate-200"
              >
                最终写入工作区的文件内容（需清除 &lt;&lt;&lt;&lt;&lt;&lt;&lt; / ======= / &gt;&gt;&gt;&gt;&gt;&gt;&gt; 冲突标记）
              </label>
              <button
                type="button"
                onClick={() => setContent(`${conflict.oursContent}\n${conflict.theirsContent}`)}
                className="rounded-md bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:bg-slate-700 cursor-pointer"
              >
                保留双方内容 (Both)
              </button>
            </div>

            <textarea
              id="conflict-result-editor"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={7}
              spellCheck={false}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100 focus:border-sky-400 focus:outline-none"
            />

            {stillHasMarkers && (
              <p className="text-xs text-amber-300">
                ⚠ 检测到内容中仍保留冲突标记，请点击上方按钮选择版本或手动删去冲突标记行。
              </p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-800 bg-slate-950/60 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-800 px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-700 cursor-pointer"
          >
            取消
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
            <span>保存解决方案到工作区</span>
          </button>
        </div>
      </div>
    </div>
  );
}
