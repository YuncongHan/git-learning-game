import { useCallback, useState } from 'react';
import { CheatsheetModal } from './components/CheatsheetModal';
import { CommitDetailPopover } from './components/CommitDetailPopover';
import { ConflictResolverModal } from './components/ConflictResolverModal';
import { FileEditorModal } from './components/FileEditorModal';
import { GitGraphCanvas } from './components/GitGraphCanvas';
import { MissionCard } from './components/MissionCard';
import { TerminalPanel } from './components/TerminalPanel';
import { TopBar } from './components/TopBar';
import { WorkspaceInspector } from './components/WorkspaceInspector';
import type { CommitNode, ConflictEntry } from './engine/types';
import { useGameState } from './hooks/useGameState';

export function App() {
  const game = useGameState();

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
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100 lg:h-screen lg:overflow-hidden">
      <TopBar
        currentLevelId={game.currentLevelId}
        completedLevels={game.completedLevels}
        canUndo={game.undoStack.length > 0}
        undoCount={game.undoStack.length}
        onSelectLevel={game.selectLevel}
        onUndo={game.undo}
        onReset={game.resetLevel}
        onOpenCheatsheet={() => setShowCheatsheet(true)}
      />

      {/* Main Responsive Split Workspace */}
      <main className="flex flex-1 flex-col gap-3 p-3 lg:grid lg:min-h-0 lg:grid-cols-12 lg:overflow-hidden">
        {/* Left Column: Mission Card + Simulated Terminal */}
        <div className="flex flex-col gap-3 lg:col-span-5 lg:min-h-0">
          <MissionCard
            level={game.currentLevel}
            goalStatuses={game.goalStatuses}
            isCompleted={game.isLevelCompleted}
            showHints={game.showHints}
            onToggleHints={() => game.setShowHints((v) => !v)}
            nextLevelId={game.nextCampaignLevelId}
            onSelectLevel={game.selectLevel}
            onInsertCommand={insertCommand}
          />

          <TerminalPanel
            repoState={game.repoState}
            lines={game.terminalLines}
            commandHistory={game.commandHistory}
            prefillSignal={prefillSignal}
            onExecute={game.runCommand}
            onClear={game.clearTerminal}
          />
        </div>

        {/* Right Column: Dual SVG DAG Visualizer + Three-Area Workspace Inspector */}
        <div className="flex flex-col gap-3 lg:col-span-7 lg:min-h-0">
          <GitGraphCanvas
            repoState={game.repoState}
            showRemoteGraph={game.currentLevel.showRemoteGraph}
            highlightedCommitIds={game.highlightedCommitIds}
            onSelectCommit={(commit, source) => setSelectedCommit({ commit, source })}
          />

          <WorkspaceInspector
            repoState={game.repoState}
            onCreateFile={() => setFileEditor({ mode: 'create', path: '', content: '' })}
            onEditFile={(path, content) =>
              setFileEditor({ mode: 'edit', path, content })
            }
            onResolveConflict={(conflict) => setActiveConflict(conflict)}
          />
        </div>
      </main>

      {/* Modals */}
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
    </div>
  );
}

export default App;
