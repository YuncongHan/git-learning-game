import { getHeadTree } from './dag';
import type {
  ConflictEntry,
  FileChangeItem,
  FileMap,
  GitRepoState,
  TerminalOutputLine,
  WorkspaceDiffSummary,
} from './types';

export function getActiveConflicts(state: GitRepoState): Record<string, ConflictEntry> {
  if (state.mergeState) return state.mergeState.conflicts;
  if (state.rebaseState) return state.rebaseState.conflicts;
  if (state.cherryPickState) return state.cherryPickState.conflicts;
  if (state.revertState) return state.revertState.conflicts;
  return {};
}

export function hasUnresolvedConflicts(state: GitRepoState): boolean {
  const conflicts = getActiveConflicts(state);
  return Object.values(conflicts).some((c) => !c.resolved);
}

export function computeWorkspaceDiff(state: GitRepoState): WorkspaceDiffSummary {
  const headTree = state.initialized ? getHeadTree(state) : {};
  const staging = state.initialized ? state.stagingArea : {};
  const working = state.workingDir;

  const activeConflicts = getActiveConflicts(state);
  const conflictedFiles = Object.values(activeConflicts)
    .filter((c) => !c.resolved)
    .map((c) => c.path)
    .sort();
  const conflictSet = new Set(conflictedFiles);

  const stagedChanges: FileChangeItem[] = [];
  const unstagedChanges: FileChangeItem[] = [];
  const untrackedFiles: string[] = [];

  if (state.initialized) {
    // 1. Staged changes: stagingArea vs HEAD
    const stageUnion = new Set([...Object.keys(headTree), ...Object.keys(staging)]);
    for (const path of Array.from(stageUnion).sort()) {
      if (conflictSet.has(path)) continue;
      const inHead = path in headTree;
      const inStage = path in staging;
      if (!inHead && inStage) {
        stagedChanges.push({ path, status: 'added' });
      } else if (inHead && !inStage) {
        stagedChanges.push({ path, status: 'deleted' });
      } else if (inHead && inStage && headTree[path] !== staging[path]) {
        stagedChanges.push({ path, status: 'modified' });
      }
    }

    // 2. Unstaged changes & untracked files: workingDir vs stagingArea
    const workUnion = new Set([...Object.keys(staging), ...Object.keys(working)]);
    for (const path of Array.from(workUnion).sort()) {
      if (conflictSet.has(path)) continue;
      const inStage = path in staging;
      const inWork = path in working;
      if (!inStage && inWork) {
        untrackedFiles.push(path);
      } else if (inStage && !inWork) {
        unstagedChanges.push({ path, status: 'deleted' });
      } else if (inStage && inWork && staging[path] !== working[path]) {
        unstagedChanges.push({ path, status: 'modified' });
      }
    }
  } else {
    for (const path of Object.keys(working).sort()) {
      untrackedFiles.push(path);
    }
  }

  const isClean =
    stagedChanges.length === 0 &&
    unstagedChanges.length === 0 &&
    untrackedFiles.length === 0 &&
    conflictedFiles.length === 0;

  return {
    headTree,
    stagedChanges,
    unstagedChanges,
    untrackedFiles,
    conflictedFiles,
    isClean,
  };
}

export function formatConflictMarkers(
  oursContent: string,
  theirsContent: string,
  oursLabel: string,
  theirsLabel: string,
): string {
  return [
    `<<<<<<< ${oursLabel}`,
    oursContent,
    '=======',
    theirsContent,
    `>>>>>>> ${theirsLabel}`,
  ].join('\n');
}

export function hasConflictMarkers(content: string): boolean {
  return (
    content.includes('<<<<<<<') &&
    content.includes('=======') &&
    content.includes('>>>>>>>')
  );
}

export interface ThreeWayMergeResult {
  mergedTree: FileMap;
  workingTree: FileMap;
  conflicts: Record<string, ConflictEntry>;
}

/**
 * Perform a file-level 3-way merge between baseTree, oursTree, and theirsTree.
 */
export function threeWayMerge(
  baseTree: FileMap,
  oursTree: FileMap,
  theirsTree: FileMap,
  oursLabel: string,
  theirsLabel: string,
): ThreeWayMergeResult {
  const allPaths = new Set([
    ...Object.keys(baseTree),
    ...Object.keys(oursTree),
    ...Object.keys(theirsTree),
  ]);

  const mergedTree: FileMap = {};
  const workingTree: FileMap = {};
  const conflicts: Record<string, ConflictEntry> = {};

  for (const path of Array.from(allPaths).sort()) {
    const base = baseTree[path];
    const ours = oursTree[path];
    const theirs = theirsTree[path];

    if (ours === theirs) {
      if (ours !== undefined) {
        mergedTree[path] = ours;
        workingTree[path] = ours;
      }
    } else if (ours === base) {
      if (theirs !== undefined) {
        mergedTree[path] = theirs;
        workingTree[path] = theirs;
      }
    } else if (theirs === base) {
      if (ours !== undefined) {
        mergedTree[path] = ours;
        workingTree[path] = ours;
      }
    } else {
      // Genuine 3-way conflict!
      const oursText = ours ?? '';
      const theirsText = theirs ?? '';
      const baseText = base ?? '';
      const marked = formatConflictMarkers(oursText, theirsText, oursLabel, theirsLabel);

      conflicts[path] = {
        path,
        baseContent: baseText,
        oursContent: oursText,
        theirsContent: theirsText,
        oursLabel,
        theirsLabel,
        resolved: false,
      };

      // Keep ours in index until user runs `git add <file>`, write markers into workingDir
      if (ours !== undefined) {
        mergedTree[path] = ours;
      }
      workingTree[path] = marked;
    }
  }

  return { mergedTree, workingTree, conflicts };
}

/**
 * Generate concise terminal diff lines comparing beforeTree vs afterTree.
 */
export function formatTreeDiff(beforeTree: FileMap, afterTree: FileMap): TerminalOutputLine[] {
  const paths = Array.from(
    new Set([...Object.keys(beforeTree), ...Object.keys(afterTree)]),
  ).sort();
  const lines: TerminalOutputLine[] = [];

  for (const path of paths) {
    const oldVal = beforeTree[path];
    const newVal = afterTree[path];
    if (oldVal === newVal) continue;

    lines.push({ type: 'info', text: `diff --git a/${path} b/${path}` });
    if (oldVal === undefined) {
      lines.push({ type: 'muted', text: `--- /dev/null` });
      lines.push({ type: 'muted', text: `+++ b/${path}` });
      for (const l of newVal.split('\n')) {
        lines.push({ type: 'diff-add', text: `+${l}` });
      }
    } else if (newVal === undefined) {
      lines.push({ type: 'muted', text: `--- a/${path}` });
      lines.push({ type: 'muted', text: `+++ /dev/null` });
      for (const l of oldVal.split('\n')) {
        lines.push({ type: 'diff-del', text: `-${l}` });
      }
    } else {
      lines.push({ type: 'muted', text: `--- a/${path}` });
      lines.push({ type: 'muted', text: `+++ b/${path}` });
      const oldLines = oldVal.split('\n');
      const newLines = newVal.split('\n');
      const maxLen = Math.max(oldLines.length, newLines.length);
      for (let i = 0; i < maxLen; i++) {
        const o = oldLines[i];
        const n = newLines[i];
        if (o === n) {
          lines.push({ type: 'muted', text: ` ${o}` });
        } else {
          if (o !== undefined) lines.push({ type: 'diff-del', text: `-${o}` });
          if (n !== undefined) lines.push({ type: 'diff-add', text: `+${n}` });
        }
      }
    }
  }

  return lines;
}
