import { useState } from 'react';
import { FileCode2, Save, Trash2, X } from 'lucide-react';

interface FileEditorModalProps {
  mode: 'create' | 'edit';
  initialPath: string;
  initialContent: string;
  onSave: (path: string, content: string) => void;
  onDelete?: (path: string) => void;
  onClose: () => void;
}

export function FileEditorModal({
  mode,
  initialPath,
  initialContent,
  onSave,
  onDelete,
  onClose,
}: FileEditorModalProps) {
  const [path, setPath] = useState(initialPath);
  const [content, setContent] = useState(initialContent);

  const canSave = path.trim().length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <FileCode2 className="h-4 w-4 text-sky-400" />
            <span>{mode === 'create' ? '新建工作区文件' : `编辑文件：${initialPath}`}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-5">
          <div>
            <label htmlFor="file-path-input" className="mb-1 block text-xs text-slate-400">
              文件名
            </label>
            <input
              id="file-path-input"
              type="text"
              value={path}
              disabled={mode === 'edit'}
              onChange={(e) => setPath(e.target.value)}
              placeholder="例如 app.js 或 notes.md"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-sky-400 focus:outline-none disabled:opacity-60"
            />
          </div>

          <div>
            <label htmlFor="file-content-input" className="mb-1 block text-xs text-slate-400">
              文件内容
            </label>
            <textarea
              id="file-content-input"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={7}
              spellCheck={false}
              placeholder="输入文件内容..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100 focus:border-sky-400 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/60 px-5 py-3">
          <div>
            {mode === 'edit' && onDelete && (
              <button
                type="button"
                onClick={() => {
                  onDelete(initialPath);
                  onClose();
                }}
                className="flex items-center gap-1 rounded-lg bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-300 ring-1 ring-rose-500/30 hover:bg-rose-500/25 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>删除文件</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-slate-800 px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-700 cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              disabled={!canSave}
              onClick={() => {
                onSave(path.trim(), content);
                onClose();
              }}
              className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-45 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              <span>保存到工作区</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
