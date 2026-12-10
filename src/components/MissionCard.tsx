import { useState } from 'react';
import {
  ArrowRight,
  BookOpenText,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Lightbulb,
  Sparkles,
  Terminal,
} from 'lucide-react';
import type { GoalStatus } from '../hooks/useGameState';
import { useI18n } from '../i18n/I18nContext';
import { CAMPAIGN_LEVELS } from '../levels';
import type { LevelDefinition } from '../levels';

interface MissionCardProps {
  level: LevelDefinition;
  goalStatuses: GoalStatus[];
  isCompleted: boolean;
  showHints: boolean;
  onToggleHints: () => void;
  nextLevelId: number | null;
  onSelectLevel: (id: number) => void;
  onInsertCommand: (cmd: string) => void;
  compactMobile?: boolean;
}

function renderFormattedText(text: string) {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={i}
          className="mx-0.5 rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[11px] text-sky-300 ring-1 ring-slate-700/80"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export function MissionCard({
  level,
  goalStatuses,
  isCompleted,
  showHints,
  onToggleHints,
  nextLevelId,
  onSelectLevel,
  onInsertCommand,
  compactMobile = false,
}: MissionCardProps) {
  const { tr } = useI18n();
  const [showConcept, setShowConcept] = useState(false);
  const [mobileCollapsed, setMobileCollapsed] = useState(false);

  const totalLevels = CAMPAIGN_LEVELS.length;
  const doneCount = goalStatuses.filter((g) => g.done).length;
  const totalCount = goalStatuses.length;

  return (
    <section className="flex shrink-0 flex-col gap-2.5 rounded-xl border border-slate-800/90 bg-slate-900/75 p-3 shadow-lg shadow-black/20 sm:gap-3 sm:p-3.5">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span
              className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold tracking-wide ${
                level.isSandbox || level.id >= 6
                  ? 'bg-violet-500/20 text-violet-300 ring-1 ring-violet-500/35'
                  : 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/35'
              }`}
            >
              {level.isSandbox ? 'SANDBOX' : `LEVEL ${level.id} / ${totalLevels}`}
            </span>
            <h1 className="truncate text-sm font-bold text-slate-100 sm:text-base">
              {level.title}
            </h1>
          </div>
          {!mobileCollapsed && (
            <p className="text-xs leading-relaxed text-slate-300/90">{level.story}</p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {!level.isSandbox && (
            <div className="rounded-lg bg-slate-950/70 px-2 py-1 text-right ring-1 ring-slate-800">
              <div className="font-mono text-xs font-bold text-sky-300">
                {doneCount}/{totalCount}
              </div>
            </div>
          )}

          {compactMobile && (
            <button
              type="button"
              onClick={() => setMobileCollapsed((v) => !v)}
              title={
                mobileCollapsed
                  ? tr('展开任务详情', 'Expand mission')
                  : tr('收起任务详情', 'Collapse mission')
              }
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-800/80 text-slate-300 md:hidden cursor-pointer touch-manipulation"
            >
              {mobileCollapsed ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronUp className="h-4 w-4" />
              )}
            </button>
          )}
        </div>
      </div>

      {!mobileCollapsed && (
        <>
          <div className="hidden flex-wrap gap-1.5 sm:flex">
            {level.concepts.map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-slate-950/80 px-2 py-0.5 text-[10.5px] text-slate-400 ring-1 ring-slate-800"
              >
                {tag}
              </span>
            ))}
          </div>

          {!level.isSandbox && (
            <ul className="max-h-[140px] space-y-1.5 overflow-y-auto rounded-lg bg-slate-950/65 p-2.5 ring-1 ring-slate-800/80">
              {goalStatuses.map((goal) => (
                <li
                  key={goal.id}
                  className={`flex items-start gap-2 text-xs transition-colors ${
                    goal.done ? 'text-emerald-300' : 'text-slate-300'
                  }`}
                >
                  {goal.done ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : (
                    <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-600" />
                  )}
                  <span
                    className={
                      goal.done ? 'line-through decoration-emerald-500/50 opacity-90' : ''
                    }
                  >
                    {renderFormattedText(goal.description)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {isCompleted && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gradient-to-r from-emerald-500/20 via-teal-500/15 to-sky-500/20 px-3 py-2 ring-1 ring-emerald-400/40">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-200">
                <Sparkles className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  {level.id === totalLevels
                    ? tr(
                        '恭喜通关全部 12 关！已全面掌握 Git & GitHub 实战技能！',
                        'All 12 levels cleared! You mastered Git & GitHub workflows!',
                      )
                    : tr(
                        `太棒了！第 ${level.id} 关目标已达成！`,
                        `Awesome! Level ${level.id} completed!`,
                      )}
                </span>
              </div>
              {nextLevelId !== null && (
                <button
                  type="button"
                  onClick={() => onSelectLevel(nextLevelId)}
                  className="flex shrink-0 items-center gap-1 rounded-md bg-emerald-500 px-3 py-1 text-xs font-semibold text-slate-950 shadow-sm transition hover:bg-emerald-400 cursor-pointer touch-manipulation"
                >
                  <span>
                    {nextLevelId === 0
                      ? tr('自由沙盒', 'Sandbox')
                      : tr(`下一关 (L${nextLevelId})`, `Next (L${nextLevelId})`)}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleHints}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer touch-manipulation ${
                showHints
                  ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40'
                  : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Lightbulb className="h-3.5 w-3.5 text-amber-400" />
              <span>{showHints ? tr('收起提示', 'Hide Hints') : tr('查看提示', 'Hints')}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowConcept((v) => !v)}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer touch-manipulation ${
                showConcept
                  ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40'
                  : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <BookOpenText className="h-3.5 w-3.5 text-sky-400" />
              <span>
                {showConcept ? tr('收起原理', 'Hide Concept') : tr('原理小课堂', 'Under the Hood')}
              </span>
            </button>
          </div>

          {showHints && (
            <div className="max-h-[180px] space-y-2 overflow-y-auto rounded-lg border border-amber-500/25 bg-amber-950/20 p-3 text-xs text-amber-100/90">
              <ol className="space-y-1.5">
                {level.hints.map((hint, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {renderFormattedText(hint)}
                  </li>
                ))}
              </ol>
              <div className="pt-1">
                <div className="mb-1 flex items-center gap-1 text-[11px] text-amber-300/80">
                  <Terminal className="h-3 w-3" />
                  <span>
                    {tr('点击命令可快速填入终端：', 'Click a command to insert into terminal:')}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {level.recommendedCommands.map((cmd) => (
                    <button
                      key={cmd}
                      type="button"
                      onClick={() => onInsertCommand(cmd)}
                      className="rounded bg-slate-950/90 px-2 py-1 font-mono text-[11px] text-sky-300 ring-1 ring-slate-700/90 transition hover:bg-sky-500/15 hover:ring-sky-400/50 cursor-pointer touch-manipulation"
                    >
                      {cmd}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {showConcept && (
            <div className="rounded-lg border border-sky-500/25 bg-sky-950/25 p-3 text-xs leading-relaxed text-sky-100/90">
              {level.conceptExplanation}
            </div>
          )}
        </>
      )}
    </section>
  );
}
