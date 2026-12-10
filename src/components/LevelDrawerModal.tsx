import { Check, FlaskConical, Map, Trash2, Trophy, X } from 'lucide-react';
import { ADVANCED_LEVELS, BASIC_LEVELS, CAMPAIGN_LEVELS } from '../levels';
import type { LevelDefinition } from '../levels';

interface LevelDrawerModalProps {
  currentLevelId: number;
  completedLevels: number[];
  onSelectLevel: (id: number) => void;
  onResetProgress: () => void;
  onClose: () => void;
}

export function LevelDrawerModal({
  currentLevelId,
  completedLevels,
  onSelectLevel,
  onResetProgress,
  onClose,
}: LevelDrawerModalProps) {
  const totalCount = CAMPAIGN_LEVELS.length;
  const completedCount = completedLevels.filter((id) => id >= 1 && id <= totalCount).length;
  const pct = Math.round((completedCount / totalCount) * 100);

  const renderLevelCard = (level: LevelDefinition) => {
    const active = currentLevelId === level.id;
    const done = completedLevels.includes(level.id);

    return (
      <button
        key={level.id}
        type="button"
        onClick={() => {
          onSelectLevel(level.id);
          onClose();
        }}
        className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition cursor-pointer touch-manipulation ${
          active
            ? 'border-sky-400/70 bg-sky-500/15 ring-1 ring-sky-400/30'
            : done
              ? 'border-emerald-500/30 bg-emerald-950/15 hover:bg-emerald-950/30'
              : 'border-slate-800 bg-slate-950/70 hover:border-slate-700 hover:bg-slate-900'
        }`}
      >
        <div
          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold ${
            done
              ? 'bg-emerald-500 text-slate-950'
              : active
                ? 'bg-sky-400 text-slate-950'
                : 'bg-slate-800 text-slate-300'
          }`}
        >
          {done ? <Check className="h-4 w-4 stroke-[3]" /> : level.id}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-bold text-slate-100">
              第 {level.id} 关 · {level.title}
            </span>
            {active && (
              <span className="shrink-0 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                当前
              </span>
            )}
          </div>
          <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-400">{level.subtitle}</p>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {level.concepts.slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="rounded bg-slate-900/90 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 ring-1 ring-slate-800"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-slate-700/90 bg-slate-900 shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <Map className="h-5 w-5 text-sky-400" />
            <div>
              <h3 className="text-sm font-bold text-slate-100">全部关卡路线图 (12 关 + 沙盒)</h3>
              <p className="text-[11px] text-slate-400">
                通关进度自动保存在浏览器本地 (localStorage)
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

        {/* Progress Bar */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-950/60 px-4 py-2.5 sm:px-5">
          <div className="flex flex-1 items-center gap-3">
            <Trophy className="h-4 w-4 shrink-0 text-amber-400" />
            <div className="flex-1">
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200">总通关进度</span>
                <span className="font-mono font-bold text-emerald-300">
                  {completedCount} / {totalCount} ({pct}%)
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          </div>

          {completedCount > 0 && (
            <button
              type="button"
              onClick={onResetProgress}
              title="清除全部通关记录"
              className="flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] text-slate-400 ring-1 ring-slate-800 hover:bg-rose-950/40 hover:text-rose-300 cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
              <span className="hidden sm:inline">清空记录</span>
            </button>
          )}
        </div>

        {/* Levels Grid */}
        <div className="flex-1 space-y-5 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
          {/* Phase 1 */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-sky-300">
              第一阶段 · 核心基石（第 1–5 关）
            </h4>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {BASIC_LEVELS.map(renderLevelCard)}
            </div>
          </div>

          {/* Phase 2 */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-violet-300">
              第二阶段 · 进阶实战与团队协作（第 6–12 关）
            </h4>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ADVANCED_LEVELS.map(renderLevelCard)}
            </div>
          </div>

          {/* Sandbox */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              自由实验
            </h4>
            <button
              type="button"
              onClick={() => {
                onSelectLevel(0);
                onClose();
              }}
              className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition cursor-pointer ${
                currentLevelId === 0
                  ? 'border-violet-400/70 bg-violet-500/15'
                  : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/20 text-violet-300">
                  <FlaskConical className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-100">自由沙盒实验室 (Sandbox)</div>
                  <div className="text-[11px] text-slate-400">
                    无目标限制，自由练习所有 Git 指令、变基压缩与模拟 GitHub PR
                  </div>
                </div>
              </div>
              <span className="shrink-0 rounded-md bg-violet-500/20 px-2 py-1 text-[11px] font-semibold text-violet-200">
                进入 →
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
