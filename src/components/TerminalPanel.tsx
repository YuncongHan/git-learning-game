import { useEffect, useRef, useState } from 'react';
import { CornerDownLeft, Terminal as TerminalIcon, Trash2 } from 'lucide-react';
import { autocompleteInput } from '../engine/autocomplete';
import { getCurrentBranchName } from '../engine/dag';
import type { GitRepoState, TerminalLine, TerminalLineType } from '../engine/types';

interface TerminalPanelProps {
  repoState: GitRepoState;
  lines: TerminalLine[];
  commandHistory: string[];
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
  prefillSignal,
  onExecute,
  onClear,
}: TerminalPanelProps) {
  const [input, setInput] = useState('');
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [draftInput, setDraftInput] = useState('');
  const [tabSuggestions, setTabSuggestions] = useState<string[]>([]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll to bottom when new lines appear
  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [lines]);

  // Populate input when user clicks a command chip from hints or cheatsheet
  useEffect(() => {
    if (prefillSignal) {
      setInput(prefillSignal.cmd);
      setHistoryIndex(-1);
      setTabSuggestions([]);
      inputRef.current?.focus();
    }
  }, [prefillSignal]);

  const branchName = getCurrentBranchName(repoState);
  const headLabel = !repoState.initialized
    ? null
    : branchName
      ? repoState.mergeState
        ? `${branchName}|MERGING`
        : repoState.rebaseState
          ? `${branchName}|REBASING`
          : branchName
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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitCommand();
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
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
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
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
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const res = autocompleteInput(input, repoState);
      setInput(res.completed);
      setTabSuggestions(res.suggestions.length > 1 ? res.suggestions.slice(0, 8) : []);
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
      className="flex h-[320px] flex-col overflow-hidden rounded-xl border border-slate-800/90 bg-[#070b14] shadow-lg shadow-black/30 lg:h-auto lg:min-h-[240px] lg:flex-1"
    >
      {/* Terminal titlebar */}
      <div className="flex shrink-0 items-center justify-between border-b border-slate-800/80 bg-slate-900/90 px-3 py-2">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
          </div>
          <div className="ml-1 flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <TerminalIcon className="h-3.5 w-3.5 text-sky-400" />
            <span>Git 模拟终端</span>
          </div>
          {headLabel && (
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                repoState.mergeState || repoState.rebaseState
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

        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <span className="hidden sm:inline">↑↓ 历史 · Tab 补全</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClear();
            }}
            title="清屏 (clear)"
            className="rounded p-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Output area */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-3.5 py-3 font-mono text-[12.5px] leading-relaxed"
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
          <span className="text-slate-500">补全候选:</span>
          {tabSuggestions.map((s) => (
            <span
              key={s}
              className="rounded bg-slate-800 px-1.5 py-0.5 text-sky-300"
            >
              {s}
            </span>
          ))}
        </div>
      )}

      {/* Command Input Line */}
      <div className="flex shrink-0 items-center gap-2 border-t border-slate-800/90 bg-slate-950/95 px-3 py-2.5 font-mono text-[13px]">
        <div className="flex shrink-0 items-center gap-1 select-none">
          <span className="text-sky-400">~/project</span>
          {headLabel && (
            <span
              className={
                repoState.mergeState || repoState.rebaseState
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
          placeholder="输入 git 命令，例如 git status ..."
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          aria-label="Git 命令输入框"
          className="min-w-0 flex-1 bg-transparent text-slate-100 placeholder:text-slate-600 focus:outline-none"
        />

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            submitCommand();
          }}
          title="执行命令 (Enter)"
          className="flex shrink-0 items-center gap-1 rounded-md bg-sky-500/20 px-2 py-1 text-xs font-sans font-medium text-sky-300 ring-1 ring-sky-500/30 transition hover:bg-sky-500/30 cursor-pointer"
        >
          <CornerDownLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">执行</span>
        </button>
      </div>
    </section>
  );
}
