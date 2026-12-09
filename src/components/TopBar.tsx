import { BookOpen, Check, FlaskConical, GitBranch, RotateCcw, Undo2 } from 'lucide-react';
import { CAMPAIGN_LEVELS } from '../levels';

interface TopBarProps {
  currentLevelId: number;
  completedLevels: number[];
  canUndo: boolean;
  undoCount: number;
  onSelectLevel: (id: number) => void;
  onUndo: () => void;
  onReset: () => void;
  onOpenCheatsheet: () => void;
}

export function TopBar({
  currentLevelId,
  completedLevels,
  canUndo,
  undoCount,
  onSelectLevel,
  onUndo,
  onReset,
  onOpenCheatsheet,
}: TopBarProps) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-800/90 bg-slate-950/95 px-4 backdrop-blur">
      {/* Brand */}
      <div className="flex shrink-0 items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500/20 to-violet-500/20 ring-1 ring-sky-400/35">
          <GitBranch className="h-4 w-4 text-sky-400" />
        </div>
        <div className="leading-tight whitespace-nowrap">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold tracking-tight text-slate-100">GitCraft</span>
            <span className="hidden rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-300 ring-1 ring-sky-500/30 sm:inline-block">
              交互式 Git 实验室
            </span>
          </div>
          <p className="hidden text-[11px] text-slate-400 md:block">
            纯内存引擎 · 实时 DAG 可视化
          </p>
        </div>
      </div>

      {/* Level navigation pills */}
      <nav className="flex min-w-0 items-center gap-1 overflow-x-auto py-1" aria-label="关卡切换">
        {CAMPAIGN_LEVELS.map((level) => {
          const active = currentLevelId === level.id;
          const done = completedLevels.includes(level.id);
          return (
            <button
              key={level.id}
              type="button"
              onClick={() => onSelectLevel(level.id)}
              title={`第 ${level.id} 关：${level.title}`}
              className={`group flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                active
                  ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/50 shadow-sm shadow-sky-500/10'
                  : done
                    ? 'bg-emerald-500/10 text-emerald-300 ring-1 ring-emerald-500/25 hover:bg-emerald-500/20'
                    : 'bg-slate-900 text-slate-400 ring-1 ring-slate-800 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              <span
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  done
                    ? 'bg-emerald-500 text-slate-950'
                    : active
                      ? 'bg-sky-400 text-slate-950'
                      : 'bg-slate-800 text-slate-300'
                }`}
              >
                {done ? <Check className="h-2.5 w-2.5 stroke-[3]" /> : level.id}
              </span>
              <span className="hidden 2xl:inline">{level.title}</span>
              <span className="2xl:hidden">L{level.id}</span>
            </button>
          );
        })}

        <div className="mx-1 h-5 w-px shrink-0 bg-slate-800" />

        <button
          type="button"
          onClick={() => onSelectLevel(0)}
          title="自由沙盒模式"
          className={`flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
            currentLevelId === 0
              ? 'bg-violet-500/20 text-violet-200 ring-1 ring-violet-400/50'
              : 'bg-slate-900 text-slate-400 ring-1 ring-slate-800 hover:bg-slate-800 hover:text-slate-200'
          }`}
        >
          <FlaskConical className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline">沙盒</span>
        </button>
      </nav>

      {/* Global Controls */}
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="撤销上一步 (undo)"
          className="flex shrink-0 whitespace-nowrap items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 ring-1 ring-slate-800 transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          <Undo2 className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden md:inline">撤销</span>
          {undoCount > 0 && (
            <span className="rounded bg-slate-800 px-1 text-[10px] text-slate-400">
              {undoCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onReset}
          title="重置当前关卡 (reset)"
          className="flex shrink-0 whitespace-nowrap items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 ring-1 ring-slate-800 transition hover:bg-slate-800 hover:text-white cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden md:inline">重置</span>
        </button>

        <button
          type="button"
          onClick={onOpenCheatsheet}
          title="查看常用 Git 命令速查表"
          className="flex shrink-0 whitespace-nowrap items-center gap-1 rounded-lg bg-sky-500/15 px-2.5 py-1.5 text-xs font-medium text-sky-300 ring-1 ring-sky-500/30 transition hover:bg-sky-500/25 cursor-pointer"
        >
          <BookOpen className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline">命令速查</span>
        </button>
      </div>
    </header>
  );
}
