export type CommitId = string;
export type FileMap = Record<string, string>;

export interface CommitNode {
  id: CommitId;
  hash: string;
  message: string;
  parentIds: CommitId[];
  tree: FileMap;
  timestamp: number;
  author: 'You' | 'Teammate';
  rebasedFrom?: CommitId;
}

export type HeadRef =
  | { type: 'branch'; ref: string }
  | { type: 'detached'; commitId: CommitId };

export interface ConflictEntry {
  path: string;
  baseContent: string;
  oursContent: string;
  theirsContent: string;
  oursLabel: string;
  theirsLabel: string;
  resolved: boolean;
}

export interface MergeState {
  sourceBranch: string;
  sourceCommitId: CommitId;
  baseCommitId: CommitId | null;
  conflicts: Record<string, ConflictEntry>;
}

export interface RebaseState {
  ontoBranch: string;
  ontoCommitId: CommitId;
  originalBranch: string;
  originalHeadId: CommitId;
  remainingCommitIds: CommitId[];
  currentCommitId: CommitId | null;
  conflicts: Record<string, ConflictEntry>;
}

export interface RemoteRepoState {
  name: string;
  url: string;
  commits: Record<CommitId, CommitNode>;
  branches: Record<string, CommitId>;
  defaultBranch: string;
}

export interface GitRepoState {
  initialized: boolean;
  workingDir: FileMap;
  stagingArea: FileMap;
  commits: Record<CommitId, CommitNode>;
  branches: Record<string, CommitId | null>;
  head: HeadRef;
  remotes: Record<string, string>;
  remoteTrackingBranches: Record<string, CommitId>;
  remoteRepo: RemoteRepoState | null;
  mergeState: MergeState | null;
  rebaseState: RebaseState | null;
  nextCommitSeq: number;
}

export type TerminalLineType =
  | 'command'
  | 'info'
  | 'success'
  | 'error'
  | 'warning'
  | 'diff-add'
  | 'diff-del'
  | 'hint'
  | 'muted';

export interface TerminalOutputLine {
  type: TerminalLineType;
  text: string;
}

export interface TerminalLine extends TerminalOutputLine {
  id: string;
}

export type EngineEventType =
  | 'INIT'
  | 'ADD'
  | 'COMMIT'
  | 'BRANCH_CREATE'
  | 'BRANCH_DELETE'
  | 'CHECKOUT'
  | 'MERGE_FF'
  | 'MERGE_COMMIT'
  | 'MERGE_CONFLICT'
  | 'MERGE_ABORT'
  | 'REBASE'
  | 'REBASE_CONFLICT'
  | 'REBASE_ABORT'
  | 'REMOTE_ADD'
  | 'FETCH'
  | 'PULL'
  | 'PUSH'
  | 'FILE_EDIT'
  | 'CONFLICT_RESOLVE';

export interface EngineEvent {
  type: EngineEventType;
  summary: string;
  affectedCommitIds?: CommitId[];
}

export interface CommandResult {
  nextState: GitRepoState;
  output: TerminalOutputLine[];
  success: boolean;
  events: EngineEvent[];
  clearTerminal?: boolean;
  requestHint?: boolean;
  requestUndo?: boolean;
  requestReset?: boolean;
}

export interface FileChangeItem {
  path: string;
  status: 'added' | 'modified' | 'deleted';
}

export interface WorkspaceDiffSummary {
  headTree: FileMap;
  stagedChanges: FileChangeItem[];
  unstagedChanges: FileChangeItem[];
  untrackedFiles: string[];
  conflictedFiles: string[];
  isClean: boolean;
}
