import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  GitBranch,
  RotateCcw,
  Undo2,
} from 'lucide-react';
import { CAMPAIGN_LEVELS } from '../levels';
import type { LevelDefinition } from '../levels';

interface TopBarProps {
  currentLevel: LevelDefinition;
  completedLevels: number[];
  canUndo: boolean;
  undoCount: number;
  onSelectLevel: (id: number) => void;
  onOpenLevelDrawer: () => void;
  onUndo: () => void;
  onReset: () => void;
  onOpenCheatsheet: () => void;
}

export function TopBar({
  currentLevel,
  completedLevels,
  canUndo,
  undoCount,
  onSelectLevel,
  onOpenLevelDrawer,
  onUndo,
  onReset,
  onOpenCheatsheet,
}: TopBarProps) {
  const totalLevels = CAMPAIGN_LEVELS.length;
  const completedCount = completedLevels.filter((id) => id >= 1 && id <= totalLevels).length;
  const isCurrentDone = !currentLevel.isSandbox && completedLevels.includes(currentLevel.id);

  const prevLevelId =
    currentLevel.isSandbox
      ? totalLevels
      : currentLevel.id > 1
        ? currentLevel.id - 1
        : null;
  const nextLevelId =
    currentLevel.isSandbox
      ? null
      : currentLevel.id < totalLevels
        ? currentLevel.id + 1
        : 0;

  return (
    <header className="flex h-13 shrink-0 items-center justify-between gap-2 border-b border-slate-800/90 bg-slate-950/95 px-2.5 pt-[env(safe-area-inset-top)] backdrop-blur sm:h-14 sm:gap-3 sm:px-4">
      {/* Brand */}
      <div className="flex shrink-0 items-center gap-2">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500/20 to-violet-500/20 ring-1 ring-sky-400/35">
          <GitBranch className="h-4 w-4 text-sky-400" />
        </div>
        <div className="hidden leading-tight whitespace-nowrap sm:block">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold tracking-tight text-slate-100">GitCraft</span>
            <span className="hidden rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-300 ring-1 ring-sky-500/30 lg:inline-block">
              Git 实验室
            </span>
          </div>
          <p className="hidden text-[10.5px] text-slate-400 xl:block">
            纯内存引擎 · 实时 DAG 可视化
          </p>
        </div>
      </div>

      {/* Center: Adaptive 12-Level Selector (compact picker on mobile/iPad/desktop + quick prev/next) */}
      <div className="flex min-w-0 items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          disabled={prevLevelId === null}
          onClick={() => prevLevelId !== null && onSelectLevel(prevLevelId)}
          title="上一关"
          className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-slate-300 ring-1 ring-slate-800 transition hover:bg-slate-800 hover:text-white disabled:opacity-30 cursor-pointer touch-manipulation"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onOpenLevelDrawer}
          title="点击展开全部 12 关路线图"
          className="flex min-w-0 items-center gap-2 rounded-lg bg-slate-900/95 px-2.5 py-1.5 text-xs font-medium text-slate-100 ring-1 ring-slate-700/90 transition hover:bg-slate-800 hover:ring-sky-500/50 cursor-pointer touch-manipulation sm:px-3"
        >
          <span
            className={`flex h-5 shrink-0 items-center justify-center rounded-md px-1.5 font-mono text-[10.5px] font-bold ${
              currentLevel.isSandbox
                ? 'bg-violet-500/25 text-violet-200'
                : isCurrentDone
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-sky-500/25 text-sky-200'
            }`}
          >
            {currentLevel.isSandbox ? (
              <FlaskConical className="h-3 w-3" />
            ) : isCurrentDone ? (
              <span className="flex items-center gap-0.5">
                <Check className="h-3 w-3 stroke-[3]" />L{currentLevel.id}
              </span>
            ) : (
              `L${currentLevel.id}`
            )}
          </span>

          <span className="max-w-[115px] truncate font-semibold sm:max-w-[180px] md:max-w-[230px]">
            {currentLevel.title}
          </span>

          <span className="hidden shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300 md:inline-block">
            {completedCount}/{totalLevels}
          </span>

          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        </button>

        <button
          type="button"
          disabled={nextLevelId === null}
          onClick={() => nextLevelId !== null && onSelectLevel(nextLevelId)}
          title="下一关"
          className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-slate-300 ring-1 ring-slate-800 transition hover:bg-slate-800 hover:text-white disabled:opacity-30 cursor-pointer touch-manipulation"
        >
          <ChevronRight className="h-4 w-4" />
        </button>

        {/* Quick Sandbox toggle on wide desktop */}
        <button
          type="button"
          onClick={() => onSelectLevel(0)}
          title="自由沙盒模式"
          className={`hidden shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition lg:flex cursor-pointer ${
            currentLevel.isSandbox
              ? 'bg-violet-500/20 text-violet-200 ring-1 ring-violet-400/50'
              : 'bg-slate-900 text-slate-400 ring-1 ring-slate-800 hover:bg-slate-800 hover:text-slate-200'
          }`}
        >
          <FlaskConical className="h-3.5 w-3.5" />
          <span>沙盒</span>
        </button>
      </div>

      {/* Global Controls */}
      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="撤销上一步 (undo)"
          className="flex h-8 shrink-0 whitespace-nowrap items-center gap-1 rounded-lg bg-slate-900 px-2 text-xs font-medium text-slate-300 ring-1 ring-slate-800 transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer touch-manipulation sm:px-2.5"
        >
          <Undo2 className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden md:inline">撤销</span>
          {undoCount > 0 && (
            <span className="rounded bg-slate-800 px-1 font-mono text-[10px] text-slate-400">
              {undoCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onReset}
          title="重置当前关卡 (reset)"
          className="flex h-8 shrink-0 whitespace-nowrap items-center gap-1 rounded-lg bg-slate-900 px-2 text-xs font-medium text-slate-300 ring-1 ring-slate-800 transition hover:bg-slate-800 hover:text-white cursor-pointer touch-manipulation sm:px-2.5"
        >
          <RotateCcw className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden md:inline">重置</span>
        </button>

        <button
          type="button"
          onClick={onOpenCheatsheet}
          title="查看常用 Git 命令速查表"
          className="flex h-8 shrink-0 whitespace-nowrap items-center gap-1 rounded-lg bg-sky-500/15 px-2 text-xs font-medium text-sky-300 ring-1 ring-sky-500/30 transition hover:bg-sky-500/25 cursor-pointer touch-manipulation sm:px-2.5"
        >
          <BookOpen className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline">命令速查</span>
        </button>
      </div>
    </header>
  );
}
