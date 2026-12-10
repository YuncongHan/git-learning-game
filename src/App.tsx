import { useCallback, useMemo, useState } from 'react';
import { FolderGit2, GitBranch, Layers, Terminal } from 'lucide-react';
import { CheatsheetModal } from './components/CheatsheetModal';
import { CommitDetailPopover } from './components/CommitDetailPopover';
import { ConflictResolverModal } from './components/ConflictResolverModal';
import { FileEditorModal } from './components/FileEditorModal';
import { GitGraphCanvas } from './components/GitGraphCanvas';
import { LevelDrawerModal } from './components/LevelDrawerModal';
import { MissionCard } from './components/MissionCard';
import { PullRequestModal } from './components/PullRequestModal';
import { RebaseSquashModal } from './components/RebaseSquashModal';
import { TerminalPanel } from './components/TerminalPanel';
import { TopBar } from './components/TopBar';
import { WorkspaceInspector } from './components/WorkspaceInspector';
import { computeWorkspaceDiff } from './engine/diff';
import type { CommitNode, ConflictEntry } from './engine/types';
import { useGameState } from './hooks/useGameState';

type MobileTab = 'terminal' | 'graph' | 'workspace';
type TabletTopView = 'graph' | 'workspace';

export function App() {
  const game = useGameState();

  const [mobileTab, setMobileTab] = useState<MobileTab>('terminal');
  const [tabletTopView, setTabletTopView] = useState<TabletTopView>('graph');
  const [showLevelDrawer, setShowLevelDrawer] = useState(false);
  const [showCheatsheet, setShowCheatsheet] = useState(false);
  const [prefillSignal, setPrefillSignal] = useState<{ cmd: string; seq: number } | null>(null);
  const [selectedCommit, setSelectedCommit] = useState<{
    commit: CommitNode;
    source: 'local' | 'remote';
  } | null>(null);
  const [activeConflict, setActiveConflict] = useState<ConflictEntry | null>(null);
  const [fileEditor, setFileEditor] = useState<{
    mode: 'create' | 'edit';
    path: string;
    content: string;
  } | null>(null);

  const insertCommand = useCallback((cmd: string) => {
    setPrefillSignal((prev) => ({ cmd, seq: (prev?.seq ?? 0) + 1 }));
    setMobileTab('terminal');
  }, []);

  const workspaceStatus = useMemo(() => {
    const diff = computeWorkspaceDiff(game.repoState);
    const stashCount = game.repoState.stashes?.length ?? 0;
    return {
      hasConflicts: diff.conflictedFiles.length > 0,
      pendingCount:
        diff.stagedChanges.length +
        diff.unstagedChanges.length +
        diff.untrackedFiles.length +
        stashCount,
    };
  }, [game.repoState]);

  const handleSelectLevel = useCallback(
    (id: number) => {
      game.selectLevel(id);
      setMobileTab('terminal');
      setTabletTopView('graph');
    },
    [game],
  );

  const missionNode = (compactMobile: boolean) => (
    <MissionCard
      level={game.currentLevel}
      goalStatuses={game.goalStatuses}
      isCompleted={game.isLevelCompleted}
      showHints={game.showHints}
      onToggleHints={() => game.setShowHints((v) => !v)}
      nextLevelId={game.nextCampaignLevelId}
      onSelectLevel={handleSelectLevel}
      onInsertCommand={insertCommand}
      compactMobile={compactMobile}
    />
  );

  const terminalNode = (
    <TerminalPanel
      repoState={game.repoState}
      lines={game.terminalLines}
      commandHistory={game.commandHistory}
      recommendedCommands={game.currentLevel.recommendedCommands}
      prefillSignal={prefillSignal}
      onExecute={game.runCommand}
      onClear={game.clearTerminal}
    />
  );

  const graphNode = (
    <GitGraphCanvas
      repoState={game.repoState}
      showRemoteGraph={game.currentLevel.showRemoteGraph}
      highlightedCommitIds={game.highlightedCommitIds}
      onSelectCommit={(commit, source) => setSelectedCommit({ commit, source })}
      onOpenPrModal={() => game.setPrModalOpen(true)}
    />
  );

  const workspaceNode = (
    <WorkspaceInspector
      repoState={game.repoState}
      onCreateFile={() => setFileEditor({ mode: 'create', path: '', content: '' })}
      onEditFile={(path, content) => setFileEditor({ mode: 'edit', path, content })}
      onResolveConflict={(conflict) => setActiveConflict(conflict)}
      onQuickPopStash={() => game.runCommand('git stash pop')}
    />
  );

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-slate-950 text-slate-100">
      <TopBar
        currentLevel={game.currentLevel}
        completedLevels={game.completedLevels}
        canUndo={game.undoStack.length > 0}
        undoCount={game.undoStack.length}
        onSelectLevel={handleSelectLevel}
        onOpenLevelDrawer={() => setShowLevelDrawer(true)}
        onUndo={game.undo}
        onReset={game.resetLevel}
        onOpenCheatsheet={() => setShowCheatsheet(true)}
      />

      {/* ================================================================
          TIER 1: iPhone / Compact Mobile (< 768px) — 3-Tab Focused Layout
         ================================================================ */}
      <div className="flex min-h-0 flex-1 flex-col md:hidden">
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden p-2.5">
          {mobileTab === 'terminal' && (
            <>
              {missionNode(true)}

              {/* Compact live visual jump banner so mobile learners see instant DAG feedback */}
              {game.lastEvent && (
                <button
                  type="button"
                  onClick={() =>
                    setMobileTab(workspaceStatus.hasConflicts ? 'workspace' : 'graph')
                  }
                  className={`flex shrink-0 items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left text-[11.5px] ring-1 transition touch-manipulation ${
                    workspaceStatus.hasConflicts
                      ? 'bg-rose-950/50 text-rose-200 ring-rose-500/45'
                      : 'bg-sky-950/40 text-sky-200 ring-sky-500/35'
                  }`}
                >
                  <span className="truncate">{game.lastEvent.summary}</span>
                  <span className="shrink-0 font-semibold">
                    {workspaceStatus.hasConflicts ? '去解决冲突 →' : '看提交树 →'}
                  </span>
                </button>
              )}

              {terminalNode}
            </>
          )}

          {mobileTab === 'graph' && (
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{graphNode}</div>
          )}

          {mobileTab === 'workspace' && (
            <div className="touch-scroll flex min-h-0 flex-1 flex-col overflow-y-auto">
              {workspaceNode}
            </div>
          )}
        </div>

        {/* Sticky iPhone Bottom Tab Bar with safe-area support */}
        <nav
          aria-label="移动视图切换"
          className="grid shrink-0 grid-cols-3 border-t border-slate-800/90 bg-slate-950/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur"
        >
          <button
            type="button"
            onClick={() => setMobileTab('terminal')}
            className={`flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[11px] font-medium transition touch-manipulation ${
              mobileTab === 'terminal'
                ? 'bg-sky-500/15 text-sky-300'
                : 'text-slate-400 active:bg-slate-900'
            }`}
          >
            <Terminal className="h-4 w-4" />
            <span>终端 & 任务</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('graph')}
            className={`relative flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[11px] font-medium transition touch-manipulation ${
              mobileTab === 'graph'
                ? 'bg-sky-500/15 text-sky-300'
                : 'text-slate-400 active:bg-slate-900'
            }`}
          >
            <GitBranch className="h-4 w-4" />
            <span>提交树 DAG</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('workspace')}
            className={`relative flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[11px] font-medium transition touch-manipulation ${
              mobileTab === 'workspace'
                ? 'bg-sky-500/15 text-sky-300'
                : 'text-slate-400 active:bg-slate-900'
            }`}
          >
            <div className="relative">
              <Layers className="h-4 w-4" />
              {workspaceStatus.hasConflicts ? (
                <span className="absolute -top-1 -right-2 h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500 ring-2 ring-slate-950" />
              ) : workspaceStatus.pendingCount > 0 ? (
                <span className="absolute -top-1 -right-2 h-2 w-2 rounded-full bg-amber-400 ring-2 ring-slate-950" />
              ) : null}
            </div>
            <span>三区 & 储藏</span>
          </button>
        </nav>
      </div>

      {/* ================================================================
          TIER 2: iPad Portrait (768px – 1023px) — Top Visual + Bottom Split
         ================================================================ */}
      <div className="hidden min-h-0 flex-1 flex-col gap-3 overflow-hidden p-3 md:flex lg:hidden">
        {/* Top ~52%: Live SVG DAG or Three-Area Inspector toggle */}
        <div className="flex min-h-0 flex-[52] flex-col gap-2">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <div className="inline-flex rounded-lg bg-slate-900 p-0.5 ring-1 ring-slate-800">
              <button
                type="button"
                onClick={() => setTabletTopView('graph')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition cursor-pointer touch-manipulation ${
                  tabletTopView === 'graph'
                    ? 'bg-sky-500/20 text-sky-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <GitBranch className="h-3.5 w-3.5" />
                <span>提交树 DAG</span>
              </button>
              <button
                type="button"
                onClick={() => setTabletTopView('workspace')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition cursor-pointer touch-manipulation ${
                  tabletTopView === 'workspace'
                    ? 'bg-sky-500/20 text-sky-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <FolderGit2 className="h-3.5 w-3.5" />
                <span>三区 & 储藏</span>
                {workspaceStatus.hasConflicts && (
                  <span className="rounded bg-rose-500 px-1.5 py-0.5 text-[9.5px] font-bold text-white">
                    冲突!
                  </span>
                )}
              </button>
            </div>

            {game.lastEvent && (
              <span className="truncate text-xs text-slate-400">{game.lastEvent.summary}</span>
            )}
          </div>

          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            {tabletTopView === 'graph' ? graphNode : workspaceNode}
          </div>
        </div>

        {/* Bottom ~48%: MissionCard (left) + Terminal (right) simultaneously visible */}
        <div className="grid min-h-0 flex-[48] grid-cols-12 gap-3">
          <div className="touch-scroll col-span-5 flex min-h-0 flex-col overflow-y-auto">
            {missionNode(false)}
          </div>
          <div className="col-span-7 flex min-h-0 flex-col">{terminalNode}</div>
        </div>
      </div>

      {/* ================================================================
          TIER 3: iPad Landscape & Desktop (>= 1024px) — 12-Col IDE Split
         ================================================================ */}
      <main className="hidden min-h-0 flex-1 grid-cols-12 gap-3 overflow-hidden p-3 lg:grid">
        {/* Left Column: Mission Card + Simulated Terminal */}
        <div className="col-span-5 flex min-h-0 flex-col gap-3">
          {missionNode(false)}
          {terminalNode}
        </div>

        {/* Right Column: Dual SVG DAG Visualizer + Three-Area Workspace Inspector */}
        <div className="col-span-7 flex min-h-0 flex-col gap-3">
          {graphNode}
          {workspaceNode}
        </div>
      </main>

      {/* Modals */}
      {showLevelDrawer && (
        <LevelDrawerModal
          currentLevelId={game.currentLevelId}
          completedLevels={game.completedLevels}
          onSelectLevel={handleSelectLevel}
          onResetProgress={game.resetAllProgress}
          onClose={() => setShowLevelDrawer(false)}
        />
      )}

      {showCheatsheet && (
        <CheatsheetModal
          onInsertCommand={insertCommand}
          onClose={() => setShowCheatsheet(false)}
        />
      )}

      {selectedCommit && (
        <CommitDetailPopover
          commit={selectedCommit.commit}
          source={selectedCommit.source}
          onClose={() => setSelectedCommit(null)}
        />
      )}

      {activeConflict && (
        <ConflictResolverModal
          conflict={activeConflict}
          currentWorkingContent={game.repoState.workingDir[activeConflict.path] ?? ''}
          onSave={(path, resolvedContent) =>
            game.editWorkingFile(path, resolvedContent, true)
          }
          onClose={() => setActiveConflict(null)}
        />
      )}

      {fileEditor && (
        <FileEditorModal
          mode={fileEditor.mode}
          initialPath={fileEditor.path}
          initialContent={fileEditor.content}
          onSave={(path, content) => game.editWorkingFile(path, content, false)}
          onDelete={(path) => game.deleteWorkingFile(path)}
          onClose={() => setFileEditor(null)}
        />
      )}

      {game.interactiveRebaseSession && (
        <RebaseSquashModal
          session={game.interactiveRebaseSession}
          onConfirm={game.confirmInteractiveRebase}
          onClose={() => game.setInteractiveRebaseSession(null)}
        />
      )}

      {game.prModalOpen && game.repoState.remoteRepo && (
        <PullRequestModal
          remoteRepo={game.repoState.remoteRepo}
          onCreatePr={game.handleCreatePullRequest}
          onMergePr={game.handleMergePullRequest}
          onClose={() => game.setPrModalOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
