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
  squashedFrom?: CommitId[];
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

export interface CherryPickState {
  sourceCommitId: CommitId;
  remainingCommitIds: CommitId[];
  conflicts: Record<string, ConflictEntry>;
}

export interface RevertState {
  targetCommitId: CommitId;
  conflicts: Record<string, ConflictEntry>;
}

export interface StashEntry {
  id: string;
  message: string;
  branch: string;
  headCommitId: CommitId | null;
  workingDir: FileMap;
  stagingArea: FileMap;
  timestamp: number;
}

export interface ReflogEntry {
  commitId: CommitId;
  action: string;
  message: string;
  branchRef: string | null;
  timestamp: number;
}

export type RebaseAction = 'pick' | 'squash' | 'fixup' | 'drop';

export interface RebasePlanEntry {
  commitId: CommitId;
  action: RebaseAction;
  message: string;
}

export interface InteractiveRebaseSession {
  ontoRef: string;
  ontoCommitId: CommitId;
  originalBranch: string;
  originalHeadId: CommitId;
  entries: RebasePlanEntry[];
}

export type PrMergeStrategy = 'merge' | 'squash' | 'rebase';

export interface PullRequestItem {
  id: number;
  title: string;
  description: string;
  sourceBranch: string;
  targetBranch: string;
  status: 'open' | 'merged' | 'closed';
  author: 'You' | 'Teammate';
  mergedStrategy?: PrMergeStrategy;
  mergedCommitId?: CommitId;
}

export interface RemoteRepoState {
  name: string;
  url: string;
  commits: Record<CommitId, CommitNode>;
  branches: Record<string, CommitId>;
  defaultBranch: string;
  pullRequests?: PullRequestItem[];
  nextPrNumber?: number;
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
  cherryPickState?: CherryPickState | null;
  revertState?: RevertState | null;
  stashes?: StashEntry[];
  reflog?: ReflogEntry[];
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
  | 'REBASE_SQUASH'
  | 'CHERRY_PICK'
  | 'CHERRY_PICK_CONFLICT'
  | 'RESET'
  | 'REVERT'
  | 'REVERT_CONFLICT'
  | 'STASH_PUSH'
  | 'STASH_POP'
  | 'REFLOG'
  | 'PR_CREATE'
  | 'PR_MERGE'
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
  openInteractiveRebase?: InteractiveRebaseSession;
  openPullRequestModal?: boolean;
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
