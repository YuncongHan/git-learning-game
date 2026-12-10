import { useMemo, useState } from 'react';
import { GitCommitHorizontal, Layers, Play, Sparkles, X } from 'lucide-react';
import type {
  InteractiveRebaseSession,
  RebaseAction,
  RebasePlanEntry,
} from '../engine/types';
import { useI18n } from '../i18n/I18nContext';

interface RebaseSquashModalProps {
  session: InteractiveRebaseSession;
  onConfirm: (entries: RebasePlanEntry[]) => void;
  onClose: () => void;
}

export function RebaseSquashModal({
  session,
  onConfirm,
  onClose,
}: RebaseSquashModalProps) {
  const { tr } = useI18n();
  const [entries, setEntries] = useState<RebasePlanEntry[]>(() =>
    session.entries.map((e) => ({ ...e })),
  );

  const actionOptions: Array<{ value: RebaseAction; label: string; desc: string; cls: string }> = [
    { value: 'pick', label: 'pick', desc: tr('保留提交', 'Keep commit'), cls: 'bg-sky-500/20 text-sky-300 ring-sky-500/40' },
    { value: 'squash', label: 'squash', desc: tr('压缩到上一条', 'Fold into previous'), cls: 'bg-violet-500/20 text-violet-300 ring-violet-500/40' },
    { value: 'fixup', label: 'fixup', desc: tr('静默压缩', 'Fold & discard msg'), cls: 'bg-fuchsia-500/20 text-fuchsia-300 ring-fuchsia-500/40' },
    { value: 'drop', label: 'drop', desc: tr('丢弃', 'Drop commit'), cls: 'bg-rose-500/20 text-rose-300 ring-rose-500/40' },
  ];

  const validation = useMemo(() => {
    const kept = entries.filter((e) => e.action !== 'drop');
    if (kept.length > 0 && (kept[0].action === 'squash' || kept[0].action === 'fixup')) {
      return {
        valid: false,
        error: tr(
          '第一条保留的提交必须是 pick，不能直接设为 squash 或 fixup。',
          'The first kept commit must be `pick` (cannot be `squash` or `fixup`).',
        ),
        resultCount: 0,
      };
    }
    const resultCount = kept.filter((e) => e.action === 'pick').length;
    return { valid: true, error: null, resultCount };
  }, [entries, tr]);

  const setAction = (idx: number, action: RebaseAction) => {
    setEntries((prev) => prev.map((item, i) => (i === idx ? { ...item, action } : item)));
  };

  const setMessage = (idx: number, message: string) => {
    setEntries((prev) => prev.map((item, i) => (i === idx ? { ...item, message } : item)));
  };

  const squashAllIntoOne = () => {
    setEntries((prev) =>
      prev.map((item, idx) => ({
        ...item,
        action: idx === 0 ? 'pick' : 'squash',
        message: idx === 0 ? item.message.replace(/^wip:\s*/i, 'feat: ') : item.message,
      })),
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-violet-500/35 bg-slate-900 shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 bg-violet-950/30 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Layers className="h-5 w-5 shrink-0 text-violet-400" />
            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold text-slate-100">
                {tr('交互式变基计划', 'Interactive Rebase Plan')} (
                <code className="font-mono text-violet-300">git rebase -i {session.ontoRef}</code>)
              </h3>
              <p className="text-[11px] text-slate-400">
                {tr('基底', 'Onto')} <code className="font-mono text-sky-300">{session.ontoCommitId}</code> ·{' '}
                {tr('编排或压缩', 'Plan or squash commits on')}{' '}
                <code className="font-mono text-violet-300">{session.originalBranch}</code>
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

        <div className="flex-1 space-y-3.5 overflow-y-auto p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-500/25 bg-violet-950/20 px-3.5 py-2.5">
            <div className="text-xs text-violet-200">
              {tr('预计输出：', 'Output: ')}
              <strong className="font-mono text-violet-300">{validation.resultCount}</strong>{' '}
              {tr('个干净的新提交（原提交将变为虚线游离节点）', 'clean new commit(s) (old ones become ghost nodes)')}
            </div>
            <button
              type="button"
              onClick={squashAllIntoOne}
              className="flex items-center gap-1.5 rounded-lg bg-violet-500/25 px-3 py-1.5 text-xs font-semibold text-violet-200 ring-1 ring-violet-400/50 transition hover:bg-violet-500/35 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{tr('一键压缩为 1 个提交', 'Squash All into 1 Commit')}</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {entries.map((entry, idx) => {
              const isDropped = entry.action === 'drop';
              const isSquashed = entry.action === 'squash' || entry.action === 'fixup';
              return (
                <div
                  key={entry.commitId}
                  className={`rounded-xl border p-3 transition ${
                    isDropped
                      ? 'border-rose-500/30 bg-rose-950/15 opacity-60'
                      : isSquashed
                        ? 'border-violet-500/35 bg-violet-950/20'
                        : 'border-slate-800 bg-slate-950/80'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <GitCommitHorizontal className="h-4 w-4 text-sky-400" />
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs font-bold text-slate-100">
                        {entry.commitId}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {idx === 0
                          ? tr('最早提交', 'Oldest')
                          : isSquashed
                            ? tr('↑ 并入上一条', '↑ Fold into above')
                            : `#${idx + 1}`}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {actionOptions.map((opt) => {
                        const active = entry.action === opt.value;
                        const disabled = idx === 0 && (opt.value === 'squash' || opt.value === 'fixup');
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            disabled={disabled}
                            onClick={() => setAction(idx, opt.value)}
                            title={opt.desc}
                            className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold ring-1 transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-30 ${
                              active
                                ? opt.cls
                                : 'bg-slate-900 text-slate-400 ring-slate-800 hover:bg-slate-800 hover:text-slate-200'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {!isDropped && entry.action === 'pick' && (
                    <div className="mt-2.5">
                      <label className="mb-1 block text-[10.5px] text-slate-400">
                        {tr('提交说明（可直接修改为更清晰的 Commit Message）', 'Commit message (editable)')}
                      </label>
                      <input
                        type="text"
                        value={entry.message}
                        onChange={(e) => setMessage(idx, e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-base text-slate-100 focus:border-violet-400 focus:outline-none sm:text-xs"
                      />
                    </div>
                  )}

                  {!isDropped && entry.action !== 'pick' && (
                    <div className="mt-2 font-mono text-xs text-slate-400">
                      {tr('原始信息：', 'Original: ')}
                      {entry.message}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {validation.error && (
            <p className="rounded-lg bg-rose-950/40 px-3 py-2 text-xs text-rose-300 ring-1 ring-rose-500/30">
              ⚠ {validation.error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-800 bg-slate-950/70 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-700 cursor-pointer"
          >
            {tr('取消', 'Cancel')}
          </button>
          <button
            type="button"
            disabled={!validation.valid}
            onClick={() => onConfirm(entries)}
            className="flex items-center gap-1.5 rounded-lg bg-violet-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{tr('执行交互式变基', 'Run Interactive Rebase')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
