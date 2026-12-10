import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  GitBranch,
  HardDriveDownload,
  Languages,
  RotateCcw,
  Undo2,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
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
  onOpenProgressModal: () => void;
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
  onOpenProgressModal,
  onOpenCheatsheet,
}: TopBarProps) {
  const { lang, toggleLang, tr } = useI18n();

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
    <header className="flex h-13 shrink-0 items-center justify-between gap-1.5 border-b border-slate-800/90 bg-slate-950/95 px-2 pt-[env(safe-area-inset-top)] backdrop-blur sm:h-14 sm:gap-2.5 sm:px-3.5">
      {/* Brand */}
      <div className="flex shrink-0 items-center gap-2">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500/20 to-violet-500/20 ring-1 ring-sky-400/35">
          <GitBranch className="h-4 w-4 text-sky-400" />
        </div>
        <div className="hidden leading-tight whitespace-nowrap sm:block">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold tracking-tight text-slate-100">GitCraft</span>
            <span className="hidden rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-300 ring-1 ring-sky-500/30 xl:inline-block">
              {tr('Git 实验室', 'Git Lab')}
            </span>
          </div>
          <p className="hidden text-[10.5px] text-slate-400 2xl:block">
            {tr('纯内存引擎 · 实时 DAG 可视化', 'In-Memory Engine · Live SVG DAG')}
          </p>
        </div>
      </div>

      {/* Center: Adaptive 12-Level Selector */}
      <div className="flex min-w-0 items-center gap-1">
        <button
          type="button"
          disabled={prevLevelId === null}
          onClick={() => prevLevelId !== null && onSelectLevel(prevLevelId)}
          title={tr('上一关', 'Previous Level')}
          className="flex h-8 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-slate-300 ring-1 ring-slate-800 transition hover:bg-slate-800 hover:text-white disabled:opacity-30 cursor-pointer touch-manipulation sm:w-7"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onOpenLevelDrawer}
          title={tr('点击展开全部 12 关路线图', 'Open 12-Level Roadmap')}
          className="flex min-w-0 items-center gap-1.5 rounded-lg bg-slate-900/95 px-2 py-1.5 text-xs font-medium text-slate-100 ring-1 ring-slate-700/90 transition hover:bg-slate-800 hover:ring-sky-500/50 cursor-pointer touch-manipulation sm:gap-2 sm:px-2.5"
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

          <span className="max-w-[82px] truncate font-semibold sm:max-w-[145px] md:max-w-[200px]">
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
          title={tr('下一关', 'Next Level')}
          className="flex h-8 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-slate-300 ring-1 ring-slate-800 transition hover:bg-slate-800 hover:text-white disabled:opacity-30 cursor-pointer touch-manipulation sm:w-7"
        >
          <ChevronRight className="h-4 w-4" />
        </button>

        {/* Quick Sandbox toggle on wide desktop */}
        <button
          type="button"
          onClick={() => onSelectLevel(0)}
          title={tr('自由沙盒模式', 'Free Sandbox Mode')}
          className={`hidden shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition xl:flex cursor-pointer ${
            currentLevel.isSandbox
              ? 'bg-violet-500/20 text-violet-200 ring-1 ring-violet-400/50'
              : 'bg-slate-900 text-slate-400 ring-1 ring-slate-800 hover:bg-slate-800 hover:text-slate-200'
          }`}
        >
          <FlaskConical className="h-3.5 w-3.5" />
          <span>{tr('沙盒', 'Sandbox')}</span>
        </button>
      </div>

      {/* Global Controls: Language Switch + Save/Load + Undo + Reset + Cheatsheet */}
      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          onClick={toggleLang}
          title={tr('切换到英文版（保留当前数据）', 'Switch to Chinese (preserves current state)')}
          aria-label={tr('切换语言', 'Toggle Language')}
          className="flex h-8 shrink-0 whitespace-nowrap items-center gap-1 rounded-lg bg-violet-500/15 px-2 text-xs font-semibold text-violet-200 ring-1 ring-violet-500/35 transition hover:bg-violet-500/25 cursor-pointer touch-manipulation"
        >
          <Languages className="h-3.5 w-3.5 shrink-0 text-violet-300" />
          <span className="font-mono text-[11px]">{lang === 'en' ? '中文' : 'EN'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenProgressModal}
          title={tr('导出或读取离线通关存档 (.json)', 'Export / Import Offline Progress (.json)')}
          className="flex h-8 shrink-0 whitespace-nowrap items-center gap-1 rounded-lg bg-emerald-500/15 px-2 text-xs font-medium text-emerald-200 ring-1 ring-emerald-500/35 transition hover:bg-emerald-500/25 cursor-pointer touch-manipulation"
        >
          <HardDriveDownload className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
          <span className="hidden lg:inline">{tr('存档', 'Save/Load')}</span>
        </button>

        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title={tr('撤销上一步 (undo)', 'Undo last step (undo)')}
          className="flex h-8 shrink-0 whitespace-nowrap items-center gap-1 rounded-lg bg-slate-900 px-2 text-xs font-medium text-slate-300 ring-1 ring-slate-800 transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer touch-manipulation"
        >
          <Undo2 className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden xl:inline">{tr('撤销', 'Undo')}</span>
          {undoCount > 0 && (
            <span className="rounded bg-slate-800 px-1 font-mono text-[10px] text-slate-400">
              {undoCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onReset}
          title={tr('重置当前关卡 (reset)', 'Reset current level (reset)')}
          className="flex h-8 shrink-0 whitespace-nowrap items-center gap-1 rounded-lg bg-slate-900 px-2 text-xs font-medium text-slate-300 ring-1 ring-slate-800 transition hover:bg-slate-800 hover:text-white cursor-pointer touch-manipulation"
        >
          <RotateCcw className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden xl:inline">{tr('重置', 'Reset')}</span>
        </button>

        <button
          type="button"
          onClick={onOpenCheatsheet}
          title={tr('查看常用 Git 命令速查表', 'Open Git Command Cheatsheet')}
          className="flex h-8 shrink-0 whitespace-nowrap items-center gap-1 rounded-lg bg-sky-500/15 px-2 text-xs font-medium text-sky-300 ring-1 ring-sky-500/30 transition hover:bg-sky-500/25 cursor-pointer touch-manipulation"
        >
          <BookOpen className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden md:inline">{tr('速查', 'Docs')}</span>
        </button>
      </div>
    </header>
  );
}
