import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  applyDirectFileDelete,
  applyDirectFileEdit,
  executeCommand,
  executeInteractiveRebasePlan,
} from '../engine/gitEngine';
import { createPullRequest, mergePullRequest } from '../engine/pullRequest';
import type {
  CommitId,
  EngineEvent,
  GitRepoState,
  InteractiveRebaseSession,
  PrMergeStrategy,
  RebasePlanEntry,
  TerminalLine,
  TerminalOutputLine,
} from '../engine/types';
import { localizeLevel } from '../i18n/levelTranslations';
import type { Language } from '../i18n/types';
import { CAMPAIGN_LEVELS, getLevelById } from '../levels';
import type { LevelDefinition } from '../levels';
import { mergeCompletedLevels } from '../utils/progressIO';
import type { ProgressSaveData } from '../utils/progressIO';

const STORAGE_COMPLETED_KEY = 'gitcraft_completed_levels_v1';
const STORAGE_CURRENT_LEVEL_KEY = 'gitcraft_current_level_v1';

let lineCounter = 1;
function toTerminalLines(items: TerminalOutputLine[]): TerminalLine[] {
  return items.map((item) => ({
    ...item,
    id: `line-${lineCounter++}`,
  }));
}

function makeWelcomeLines(level: LevelDefinition, lang: Language): TerminalLine[] {
  const localized = localizeLevel(level, lang);
  const header =
    lang === 'en'
      ? localized.isSandbox
        ? `Welcome to "${localized.title}" — type \`help\` to list all supported commands.`
        : `Welcome to Level ${localized.id}: "${localized.title}" — type \`help\` for commands or \`hint\` for tips.`
      : localized.isSandbox
        ? `欢迎进入「${localized.title}」— 输入 \`help\` 查看所有可用指令。`
        : `欢迎进入第 ${localized.id} 关「${localized.title}」— 输入 \`help\` 查看指令，或输入 \`hint\` 获取通关提示。`;
  return toTerminalLines([
    { type: 'info', text: header },
    { type: 'muted', text: localized.subtitle },
  ]);
}

function loadCompletedLevels(): number[] {
  try {
    const raw = localStorage.getItem(STORAGE_COMPLETED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'number') : [];
  } catch {
    return [];
  }
}

function loadInitialLevelId(): number {
  try {
    const raw = localStorage.getItem(STORAGE_CURRENT_LEVEL_KEY);
    if (!raw) return 1;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 && parsed <= 12 ? parsed : 1;
  } catch {
    return 1;
  }
}

export interface GoalStatus {
  id: string;
  description: string;
  done: boolean;
}

export function useGameState(lang: Language) {
  const [currentLevelId, setCurrentLevelId] = useState<number>(loadInitialLevelId);
  const [completedLevels, setCompletedLevels] = useState<number[]>(loadCompletedLevels);

  const rawLevel = useMemo(() => getLevelById(currentLevelId), [currentLevelId]);
  // Localizing level text is pure presentation; changing `lang` NEVER resets repoState or history!
  const currentLevel = useMemo(() => localizeLevel(rawLevel, lang), [rawLevel, lang]);

  const [repoState, setRepoState] = useState<GitRepoState>(() => rawLevel.initialState());
  const [undoStack, setUndoStack] = useState<GitRepoState[]>([]);
  const [terminalLines, setTerminalLines] = useState<TerminalLine[]>(() =>
    makeWelcomeLines(rawLevel, lang),
  );
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [lastEvent, setLastEvent] = useState<EngineEvent | null>(null);
  const [highlightedCommitIds, setHighlightedCommitIds] = useState<CommitId[]>([]);
  const [showHints, setShowHints] = useState<boolean>(false);
  const [interactiveRebaseSession, setInteractiveRebaseSession] =
    useState<InteractiveRebaseSession | null>(null);
  const [prModalOpen, setPrModalOpen] = useState<boolean>(false);

  const goalStatuses: GoalStatus[] = useMemo(
    () =>
      currentLevel.goals.map((g) => ({
        id: g.id,
        description: g.description,
        done: g.check(repoState, commandHistory),
      })),
    [currentLevel, repoState, commandHistory],
  );

  const isLevelCompleted = useMemo(
    () => !currentLevel.isSandbox && goalStatuses.length > 0 && goalStatuses.every((g) => g.done),
    [currentLevel.isSandbox, goalStatuses],
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CURRENT_LEVEL_KEY, String(currentLevelId));
    } catch {
      // ignore
    }
  }, [currentLevelId]);

  useEffect(() => {
    if (isLevelCompleted && !completedLevels.includes(currentLevel.id)) {
      const next = [...completedLevels, currentLevel.id].sort((a, b) => a - b);
      setCompletedLevels(next);
      try {
        localStorage.setItem(STORAGE_COMPLETED_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  }, [isLevelCompleted, completedLevels, currentLevel.id]);

  const selectLevel = useCallback(
    (levelId: number) => {
      const nextRaw = getLevelById(levelId);
      setCurrentLevelId(nextRaw.id);
      setRepoState(nextRaw.initialState());
      setUndoStack([]);
      setTerminalLines(makeWelcomeLines(nextRaw, lang));
      setCommandHistory([]);
      setLastEvent(null);
      setHighlightedCommitIds([]);
      setShowHints(false);
      setInteractiveRebaseSession(null);
      setPrModalOpen(false);
    },
    [lang],
  );

  const resetLevel = useCallback(() => {
    setRepoState(rawLevel.initialState());
    setUndoStack([]);
    setCommandHistory([]);
    setTerminalLines(
      toTerminalLines([
        {
          type: 'warning',
          text: lang === 'en' ? '--- Level Reset ---' : '--- 关卡已重置 ---',
        },
        {
          type: 'info',
          text: currentLevel.isSandbox
            ? currentLevel.title
            : lang === 'en'
              ? `Level ${currentLevel.id}: ${currentLevel.title}`
              : `第 ${currentLevel.id} 关：${currentLevel.title}`,
        },
      ]),
    );
    setLastEvent(null);
    setHighlightedCommitIds([]);
    setInteractiveRebaseSession(null);
  }, [rawLevel, currentLevel, lang]);

  const resetAllProgress = useCallback(() => {
    setCompletedLevels([]);
    try {
      localStorage.removeItem(STORAGE_COMPLETED_KEY);
    } catch {
      // ignore
    }
  }, []);

  /**
   * Import offline JSON save file (merge or overwrite completedLevels, optionally restore activeSession).
   */
  const importProgress = useCallback(
    (
      save: ProgressSaveData,
      options: { mode: 'merge' | 'overwrite'; restoreSession: boolean },
    ) => {
      const nextCompleted =
        options.mode === 'merge'
          ? mergeCompletedLevels(completedLevels, save.completedLevels)
          : [...save.completedLevels].sort((a, b) => a - b);

      setCompletedLevels(nextCompleted);
      try {
        localStorage.setItem(STORAGE_COMPLETED_KEY, JSON.stringify(nextCompleted));
      } catch {
        // ignore
      }

      if (options.restoreSession && save.activeSession) {
        const targetId = save.activeSession.levelId;
        setCurrentLevelId(targetId);
        setRepoState(save.activeSession.repoState);
        setCommandHistory(save.activeSession.commandHistory);
        setUndoStack([]);
        setHighlightedCommitIds([]);
        setInteractiveRebaseSession(null);
        setTerminalLines((prev) => [
          ...prev,
          ...toTerminalLines([
            {
              type: 'success',
              text:
                lang === 'en'
                  ? `✔ Imported progress (${nextCompleted.length}/${CAMPAIGN_LEVELS.length} cleared) and restored Level ${targetId} snapshot.`
                  : `✔ 已导入通关记录（${nextCompleted.length}/${CAMPAIGN_LEVELS.length} 关已通关），并恢复第 ${targetId} 关仓库快照。`,
            },
          ]),
        ]);
      } else {
        setTerminalLines((prev) => [
          ...prev,
          ...toTerminalLines([
            {
              type: 'success',
              text:
                lang === 'en'
                  ? `✔ Imported progress (${nextCompleted.length}/${CAMPAIGN_LEVELS.length} levels cleared). Current workspace kept intact.`
                  : `✔ 已导入通关记录（${nextCompleted.length}/${CAMPAIGN_LEVELS.length} 关已通关），当前页面操作状态已保留。`,
            },
          ]),
        ]);
      }
    },
    [completedLevels, lang],
  );

  const undo = useCallback(() => {
    setUndoStack((prevStack) => {
      if (prevStack.length === 0) {
        setTerminalLines((lines) => [
          ...lines,
          ...toTerminalLines([
            {
              type: 'muted',
              text: lang === 'en' ? 'Nothing to undo.' : '没有可撤销的历史步骤。',
            },
          ]),
        ]);
        return prevStack;
      }
      const previous = prevStack[prevStack.length - 1];
      setRepoState(previous);
      setHighlightedCommitIds([]);
      setLastEvent(null);
      setTerminalLines((lines) => [
        ...lines,
        ...toTerminalLines([
          {
            type: 'warning',
            text: lang === 'en' ? '↩ Undid previous repository state change.' : '↩ 已撤销上一步仓库状态变更。',
          },
        ]),
      ]);
      return prevStack.slice(0, -1);
    });
  }, [lang]);

  const clearTerminal = useCallback(() => {
    setTerminalLines([]);
  }, []);

  const runCommand = useCallback(
    (rawInput: string) => {
      const trimmed = rawInput.trim();
      if (!trimmed) return;

      setCommandHistory((prev) =>
        prev[prev.length - 1] === trimmed ? prev : [...prev, trimmed],
      );

      const result = executeCommand(repoState, trimmed, lang);

      if (result.clearTerminal) {
        setTerminalLines([]);
        return;
      }
      if (result.requestUndo) {
        undo();
        return;
      }
      if (result.requestReset) {
        resetLevel();
        return;
      }
      if (result.requestHint) {
        setShowHints(true);
        const hintOutput: TerminalOutputLine[] = [
          { type: 'command', text: trimmed },
          { type: 'hint', text: lang === 'en' ? '=== Level Hints ===' : '=== 关卡提示 ===' },
          ...currentLevel.hints.map((h): TerminalOutputLine => ({ type: 'hint', text: `  ${h}` })),
        ];
        setTerminalLines((prev) => [...prev, ...toTerminalLines(hintOutput)]);
        return;
      }

      if (result.openInteractiveRebase) {
        setInteractiveRebaseSession(result.openInteractiveRebase);
      }
      if (result.openPullRequestModal) {
        setPrModalOpen(true);
      }

      if (result.nextState !== repoState) {
        setUndoStack((prev) => [...prev.slice(-39), repoState]);
        setRepoState(result.nextState);
      }

      const newestEvent = result.events[result.events.length - 1] ?? null;
      if (newestEvent) {
        setLastEvent(newestEvent);
        setHighlightedCommitIds(newestEvent.affectedCommitIds ?? []);
      }

      setTerminalLines((prev) => [
        ...prev,
        ...toTerminalLines([{ type: 'command', text: trimmed }, ...result.output]),
      ]);
    },
    [repoState, currentLevel.hints, lang, undo, resetLevel],
  );

  const confirmInteractiveRebase = useCallback(
    (entries: RebasePlanEntry[]) => {
      if (!interactiveRebaseSession) return;
      const res = executeInteractiveRebasePlan(repoState, interactiveRebaseSession, entries, lang);
      if (res.success && res.nextState !== repoState) {
        setUndoStack((prev) => [...prev.slice(-39), repoState]);
        setRepoState(res.nextState);
        const ev = res.events[res.events.length - 1] ?? null;
        if (ev) {
          setLastEvent(ev);
          setHighlightedCommitIds(ev.affectedCommitIds ?? []);
        }
        setInteractiveRebaseSession(null);
      }
      setTerminalLines((prev) => [
        ...prev,
        ...toTerminalLines([
          { type: 'muted', text: lang === 'en' ? '[Interactive Rebase]' : '[交互式变基执行]' },
          ...res.output,
        ]),
      ]);
    },
    [interactiveRebaseSession, repoState, lang],
  );

  const handleCreatePullRequest = useCallback(
    (params: {
      sourceBranch: string;
      targetBranch: string;
      title: string;
      description: string;
    }) => {
      const res = createPullRequest(repoState, params, lang);
      if (res.success) {
        setUndoStack((prev) => [...prev.slice(-39), repoState]);
        setRepoState(res.nextState);
        const ev = res.events[0] ?? null;
        if (ev) setLastEvent(ev);
      }
      setTerminalLines((prev) => [
        ...prev,
        ...toTerminalLines([
          { type: 'muted', text: lang === 'en' ? '[GitHub PR]' : '[GitHub PR 操作]' },
          ...res.output,
        ]),
      ]);
    },
    [repoState, lang],
  );

  const handleMergePullRequest = useCallback(
    (prId: number, strategy: PrMergeStrategy, customMessage?: string) => {
      const res = mergePullRequest(repoState, prId, strategy, customMessage, lang);
      if (res.success) {
        setUndoStack((prev) => [...prev.slice(-39), repoState]);
        setRepoState(res.nextState);
        const ev = res.events[0] ?? null;
        if (ev) {
          setLastEvent(ev);
          setHighlightedCommitIds(ev.affectedCommitIds ?? []);
        }
      }
      setTerminalLines((prev) => [
        ...prev,
        ...toTerminalLines([
          {
            type: 'muted',
            text: lang === 'en' ? `[GitHub PR Merge · ${strategy}]` : `[GitHub PR 合并 · ${strategy}]`,
          },
          ...res.output,
        ]),
      ]);
    },
    [repoState, lang],
  );

  const editWorkingFile = useCallback(
    (path: string, content: string, isConflictResolution = false) => {
      const res = applyDirectFileEdit(repoState, path, content, isConflictResolution, lang);
      if (res.success) {
        setUndoStack((prev) => [...prev.slice(-39), repoState]);
        setRepoState(res.nextState);
        const ev = res.events[0] ?? null;
        if (ev) setLastEvent(ev);
      }
      setTerminalLines((prev) => [
        ...prev,
        ...toTerminalLines([
          {
            type: 'muted',
            text: lang === 'en' ? `[UI] Saved ${path}` : `[UI 操作] 保存文件 ${path}`,
          },
          ...res.output,
        ]),
      ]);
    },
    [repoState, lang],
  );

  const deleteWorkingFile = useCallback(
    (path: string) => {
      const res = applyDirectFileDelete(repoState, path, lang);
      if (res.success) {
        setUndoStack((prev) => [...prev.slice(-39), repoState]);
        setRepoState(res.nextState);
      }
      setTerminalLines((prev) => [
        ...prev,
        ...toTerminalLines([
          {
            type: 'muted',
            text: lang === 'en' ? `[UI] Deleted ${path}` : `[UI 操作] 删除文件 ${path}`,
          },
          ...res.output,
        ]),
      ]);
    },
    [repoState, lang],
  );

  const nextCampaignLevelId = useMemo(() => {
    if (currentLevel.isSandbox) return null;
    const idx = CAMPAIGN_LEVELS.findIndex((l) => l.id === currentLevel.id);
    if (idx === -1) return null;
    return idx + 1 < CAMPAIGN_LEVELS.length ? CAMPAIGN_LEVELS[idx + 1].id : 0;
  }, [currentLevel]);

  return {
    currentLevel,
    currentLevelId,
    completedLevels,
    repoState,
    undoStack,
    terminalLines,
    commandHistory,
    goalStatuses,
    isLevelCompleted,
    lastEvent,
    highlightedCommitIds,
    showHints,
    setShowHints,
    interactiveRebaseSession,
    setInteractiveRebaseSession,
    confirmInteractiveRebase,
    prModalOpen,
    setPrModalOpen,
    handleCreatePullRequest,
    handleMergePullRequest,
    nextCampaignLevelId,
    selectLevel,
    resetLevel,
    resetAllProgress,
    importProgress,
    undo,
    clearTerminal,
    runCommand,
    editWorkingFile,
    deleteWorkingFile,
  };
}
