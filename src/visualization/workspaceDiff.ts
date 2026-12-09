import { computeWorkspaceDiff, getActiveConflicts } from '../engine/diff';
import type { ConflictEntry, GitRepoState } from '../engine/types';

export type WorkingFileBadge = 'untracked' | 'modified' | 'deleted' | 'conflict' | 'clean';

export interface WorkingFileView {
  path: string;
  content: string;
  badge: WorkingFileBadge;
  conflict?: ConflictEntry;
}

export interface StagedFileView {
  path: string;
  content: string;
  status: 'added' | 'modified' | 'deleted' | 'unchanged';
}

export interface HeadFileView {
  path: string;
  content: string;
}

export interface ThreeAreaView {
  workingFiles: WorkingFileView[];
  stagedFiles: StagedFileView[];
  headFiles: HeadFileView[];
  hasChangesToStage: boolean;
  hasChangesToCommit: boolean;
  hasConflicts: boolean;
}

export function buildThreeAreaView(state: GitRepoState): ThreeAreaView {
  const diff = computeWorkspaceDiff(state);
  const activeConflicts = getActiveConflicts(state);
  const unstagedMap = new Map(diff.unstagedChanges.map((c) => [c.path, c.status]));
  const stagedMap = new Map(diff.stagedChanges.map((c) => [c.path, c.status]));
  const untrackedSet = new Set(diff.untrackedFiles);
  const conflictSet = new Set(diff.conflictedFiles);

  // Working Directory view (include working files + deleted tracked files)
  const workingPaths = Array.from(
    new Set([
      ...Object.keys(state.workingDir),
      ...diff.unstagedChanges.filter((u) => u.status === 'deleted').map((u) => u.path),
    ]),
  ).sort();

  const workingFiles: WorkingFileView[] = workingPaths.map((path) => {
    const content = state.workingDir[path] ?? '';
    let badge: WorkingFileBadge = 'clean';
    if (conflictSet.has(path)) {
      badge = 'conflict';
    } else if (untrackedSet.has(path)) {
      badge = 'untracked';
    } else if (unstagedMap.get(path) === 'deleted') {
      badge = 'deleted';
    } else if (unstagedMap.get(path) === 'modified') {
      badge = 'modified';
    }
    return {
      path,
      content,
      badge,
      conflict: activeConflicts[path],
    };
  });

  // Staging Area view
  const stagedPaths = Array.from(
    new Set([
      ...(state.initialized ? Object.keys(state.stagingArea) : []),
      ...diff.stagedChanges.map((s) => s.path),
    ]),
  ).sort();

  const stagedFiles: StagedFileView[] = stagedPaths.map((path) => ({
    path,
    content: state.stagingArea[path] ?? '',
    status: stagedMap.get(path) ?? 'unchanged',
  }));

  // HEAD Snapshot view
  const headFiles: HeadFileView[] = Object.keys(diff.headTree)
    .sort()
    .map((path) => ({
      path,
      content: diff.headTree[path],
    }));

  return {
    workingFiles,
    stagedFiles,
    headFiles,
    hasChangesToStage: diff.untrackedFiles.length > 0 || diff.unstagedChanges.length > 0,
    hasChangesToCommit: diff.stagedChanges.length > 0,
    hasConflicts: diff.conflictedFiles.length > 0,
  };
}
