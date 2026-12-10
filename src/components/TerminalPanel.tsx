import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CornerDownLeft,
  Terminal as TerminalIcon,
  Trash2,
} from 'lucide-react';
import { autocompleteInput } from '../engine/autocomplete';
import { getCurrentBranchName } from '../engine/dag';
import type { GitRepoState, TerminalLine, TerminalLineType } from '../engine/types';
import { useI18n } from '../i18n/I18nContext';

interface TerminalPanelProps {
  repoState: GitRepoState;
  lines: TerminalLine[];
  commandHistory: string[];
  recommendedCommands?: string[];
  prefillSignal: { cmd: string; seq: number } | null;
  onExecute: (cmd: string) => void;
  onClear: () => void;
}

const LINE_STYLE_MAP: Record<TerminalLineType, string> = {
  command: 'text-slate-100 font-semibold mt-1.5',
  info: 'text-slate-200',
  success: 'text-emerald-400',
  error: 'text-rose-400',
  warning: 'text-amber-300',
  'diff-add': 'text-emerald-300',
  'diff-del': 'text-rose-300',
  hint: 'text-sky-300',
  muted: 'text-slate-400',
};

export function TerminalPanel({
  repoState,
  lines,
  commandHistory,
  recommendedCommands = [],
  prefillSignal,
  onExecute,
  onClear,
}: TerminalPanelProps) {
  const { tr } = useI18n();
  const [input, setInput] = useState('');
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [draftInput, setDraftInput] = useState('');
  const [tabSuggestions, setTabSuggestions] = useState<string[]>([]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [lines]);

  useEffect(() => {
    if (prefillSignal) {
      setInput(prefillSignal.cmd);
      setHistoryIndex(-1);
      setTabSuggestions([]);
      inputRef.current?.focus();
    }
  }, [prefillSignal]);

  const branchName = getCurrentBranchName(repoState);
  const activeOpSuffix = repoState.mergeState
    ? '|MERGING'
    : repoState.rebaseState
      ? '|REBASING'
      : repoState.cherryPickState
        ? '|CHERRY-PICK'
        : repoState.revertState
          ? '|REVERTING'
          : '';

  const isInConflictOp = Boolean(activeOpSuffix);

  const headLabel = !repoState.initialized
    ? null
    : branchName
      ? `${branchName}${activeOpSuffix}`
      : repoState.head.type === 'detached'
        ? `detached:${repoState.head.commitId}`
        : null;

  const submitCommand = () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    onExecute(trimmed);
    setInput('');
    setHistoryIndex(-1);
    setDraftInput('');
    setTabSuggestions([]);
  };

  const navigateHistoryUp = () => {
    if (commandHistory.length === 0) return;
    if (historyIndex === -1) {
      setDraftInput(input);
      const nextIdx = commandHistory.length - 1;
      setHistoryIndex(nextIdx);
      setInput(commandHistory[nextIdx]);
    } else if (historyIndex > 0) {
      const nextIdx = historyIndex - 1;
      setHistoryIndex(nextIdx);
      setInput(commandHistory[nextIdx]);
    }
    setTabSuggestions([]);
  };

  const navigateHistoryDown = () => {
    if (historyIndex === -1) return;
    if (historyIndex < commandHistory.length - 1) {
      const nextIdx = historyIndex + 1;
      setHistoryIndex(nextIdx);
      setInput(commandHistory[nextIdx]);
    } else {
      setHistoryIndex(-1);
      setInput(draftInput);
    }
    setTabSuggestions([]);
  };

  const triggerTabComplete = () => {
    const res = autocompleteInput(input, repoState);
    setInput(res.completed);
    setTabSuggestions(res.suggestions.length > 1 ? res.suggestions.slice(0, 8) : []);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitCommand();
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      navigateHistoryUp();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      navigateHistoryDown();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      triggerTabComplete();
      return;
    }
    if (e.key === 'l' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      onClear();
    }
  };

  return (
    <section
      onClick={() => inputRef.current?.focus()}
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-800/90 bg-[#070b14] shadow-lg shadow-black/30"
    >
      {/* Terminal titlebar */}
      <div className="flex shrink-0 items-center justify-between border-b border-slate-800/80 bg-slate-900/90 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="hidden items-center gap-1.5 sm:flex">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
          </div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <TerminalIcon className="h-3.5 w-3.5 text-sky-400" />
            <span>{tr('Git 终端', 'Git Terminal')}</span>
          </div>
          {headLabel && (
            <span
              className={`truncate rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                isInConflictOp
                  ? 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/35'
                  : repoState.head.type === 'detached'
                    ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/35'
                    : 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
              }`}
            >
              {headLabel}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2 text-[11px] text-slate-500">
          <span className="hidden xl:inline">
            {tr('↑↓ 历史 · Tab 补全', '↑↓ History · Tab Complete')}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClear();
            }}
            title={tr('清屏 (clear)', 'Clear terminal (clear)')}
            className="rounded p-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200 cursor-pointer touch-manipulation"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Output area */}
      <div
        ref={scrollRef}
        className="touch-scroll flex-1 overflow-y-auto px-3 py-2.5 font-mono text-[12px] leading-relaxed sm:px-3.5 sm:text-[12.5px]"
      >
        {lines.map((line) => (
          <div
            key={line.id}
            className={`whitespace-pre-wrap break-words ${LINE_STYLE_MAP[line.type]}`}
          >
            {line.type === 'command' ? (
              <span>
                <span className="mr-1.5 text-sky-400">$</span>
                {line.text}
              </span>
            ) : (
              line.text || '\u00A0'
            )}
          </div>
        ))}
      </div>

      {/* Tab completion suggestions */}
      {tabSuggestions.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-800/70 bg-slate-900/70 px-3 py-1.5 font-mono text-[11px] text-slate-400">
          <span className="text-slate-500">{tr('补全:', 'Tab:')}</span>
          {tabSuggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setInput((prev) => {
                  const hasSpace = /\s$/.test(prev);
                  if (hasSpace) return `${prev}${s}`;
                  const tokens = prev.split(/\s+/);
                  tokens[tokens.length - 1] = s;
                  return tokens.join(' ');
                });
                setTabSuggestions([]);
                inputRef.current?.focus();
              }}
              className="rounded bg-slate-800 px-1.5 py-0.5 text-sky-300 hover:bg-sky-500/20 cursor-pointer touch-manipulation"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {/* Touch Keyboard Assist Bar for iPhone & iPad (< lg) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="no-scrollbar flex shrink-0 items-center gap-1.5 overflow-x-auto border-t border-slate-800/80 bg-slate-900/80 px-2.5 py-1.5 lg:hidden"
      >
        <button
          type="button"
          onClick={navigateHistoryUp}
          title={tr('上一条历史命令', 'Previous command')}
          className="flex h-7 shrink-0 items-center justify-center rounded-md bg-slate-800 px-2 text-xs text-slate-200 active:bg-slate-700 touch-manipulation"
        >
          <ArrowUp className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={navigateHistoryDown}
          title={tr('下一条历史命令', 'Next command')}
          className="flex h-7 shrink-0 items-center justify-center rounded-md bg-slate-800 px-2 text-xs text-slate-200 active:bg-slate-700 touch-manipulation"
        >
          <ArrowDown className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={triggerTabComplete}
          className="flex h-7 shrink-0 items-center justify-center rounded-md bg-slate-800 px-2.5 font-mono text-[11px] font-semibold text-sky-300 active:bg-slate-700 touch-manipulation"
        >
          Tab
        </button>
        <div className="h-4 w-px shrink-0 bg-slate-700" />
        {recommendedCommands.slice(0, 4).map((cmd) => (
          <button
            key={cmd}
            type="button"
            onClick={() => {
              setInput(cmd);
              inputRef.current?.focus();
            }}
            className="h-7 shrink-0 whitespace-nowrap rounded-md bg-slate-950/90 px-2.5 font-mono text-[11px] text-emerald-300 ring-1 ring-slate-700/90 active:bg-sky-500/20 touch-manipulation"
          >
            {cmd}
          </button>
        ))}
      </div>

      {/* Command Input Line */}
      <div className="flex shrink-0 items-center gap-2 border-t border-slate-800/90 bg-slate-950/95 px-3 py-2 font-mono">
        <div className="flex shrink-0 items-center gap-1 text-xs select-none sm:text-[13px]">
          <span className="hidden text-sky-400 sm:inline">~/project</span>
          {headLabel && (
            <span
              className={
                isInConflictOp
                  ? 'text-rose-400'
                  : repoState.head.type === 'detached'
                    ? 'text-amber-400'
                    : 'text-emerald-400'
              }
            >
              ({headLabel})
            </span>
          )}
          <span className="text-slate-500">$</span>
        </div>

        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setTabSuggestions([]);
          }}
          onKeyDown={handleKeyDown}
          placeholder={tr('输入 git 命令，如 git status', 'Type a git command, e.g. git status')}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          enterKeyHint="send"
          aria-label={tr('Git 命令输入框', 'Git command input')}
          className="min-w-0 flex-1 bg-transparent text-base text-slate-100 placeholder:text-slate-600 focus:outline-none sm:text-[13px]"
        />

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            submitCommand();
          }}
          title={tr('执行命令 (Enter)', 'Run command (Enter)')}
          className="flex h-8 shrink-0 items-center gap-1 rounded-md bg-sky-500/20 px-2.5 text-xs font-sans font-medium text-sky-300 ring-1 ring-sky-500/30 transition hover:bg-sky-500/30 cursor-pointer touch-manipulation"
        >
          <CornerDownLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{tr('执行', 'Run')}</span>
        </button>
      </div>
    </section>
  );
}
