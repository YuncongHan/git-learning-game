import type { CommitId, CommitNode, FileMap, GitRepoState, ReflogEntry } from './types';

export function cloneFileMap(files: FileMap): FileMap {
  return { ...files };
}

export function isSameTree(a: FileMap, b: FileMap): boolean {
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  for (const key of aKeys) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

export function resolveHeadCommitId(state: GitRepoState): CommitId | null {
  if (!state.initialized) return null;
  if (state.head.type === 'detached') {
    return state.commits[state.head.commitId] ? state.head.commitId : null;
  }
  return state.branches[state.head.ref] ?? null;
}

export function getHeadTree(state: GitRepoState): FileMap {
  const headId = resolveHeadCommitId(state);
  if (!headId || !state.commits[headId]) return {};
  return state.commits[headId].tree;
}

export function getCurrentBranchName(state: GitRepoState): string | null {
  if (!state.initialized) return null;
  return state.head.type === 'branch' ? state.head.ref : null;
}

/**
 * Append a new entry at the head (HEAD@{0}) of the reflog list.
 */
export function appendReflog(
  state: GitRepoState,
  commitId: CommitId | null,
  action: string,
  message: string,
  branchRefOverride?: string | null,
): ReflogEntry[] {
  const prev = state.reflog ?? [];
  if (!commitId) return prev;
  const entry: ReflogEntry = {
    commitId,
    action,
    message,
    branchRef:
      branchRefOverride !== undefined ? branchRefOverride : getCurrentBranchName(state),
    timestamp: (prev[0]?.timestamp ?? state.nextCommitSeq) + 1,
  };
  return [entry, ...prev].slice(0, 60);
}

/**
 * Resolve a ref expression like HEAD, HEAD@{1}, HEAD~1, HEAD^, main, origin/main, c2, or short hash prefix.
 */
export function resolveRef(state: GitRepoState, refExpr: string): CommitId | null {
  const trimmed = refExpr.trim();
  if (!trimmed) return null;

  // Support reflog selector: HEAD@{n}
  const reflogMatch = trimmed.match(/^HEAD@\{(\d+)\}$/i);
  if (reflogMatch) {
    const idx = Number(reflogMatch[1]);
    const list = state.reflog ?? [];
    if (idx >= 0 && idx < list.length) {
      return list[idx].commitId;
    }
    return idx === 0 ? resolveHeadCommitId(state) : null;
  }

  // Support simple ancestor suffixes: <base>~<n> or <base>^
  const tildeMatch = trimmed.match(/^(.+?)~(\d+)$/);
  if (tildeMatch) {
    const baseId = resolveRef(state, tildeMatch[1]);
    const steps = Number(tildeMatch[2]);
    return walkFirstParent(state.commits, baseId, steps);
  }

  if (trimmed.endsWith('^')) {
    const baseId = resolveRef(state, trimmed.slice(0, -1));
    return walkFirstParent(state.commits, baseId, 1);
  }

  if (trimmed === 'HEAD') {
    return resolveHeadCommitId(state);
  }

  if (trimmed in state.branches) {
    return state.branches[trimmed] ?? null;
  }

  if (trimmed in state.remoteTrackingBranches) {
    return state.remoteTrackingBranches[trimmed] ?? null;
  }

  if (trimmed in state.commits) {
    return trimmed;
  }

  // Match by commit hash prefix (at least 4 chars)
  if (trimmed.length >= 4) {
    const matches = Object.values(state.commits).filter((c) =>
      c.hash.toLowerCase().startsWith(trimmed.toLowerCase()),
    );
    if (matches.length === 1) {
      return matches[0].id;
    }
  }

  return null;
}

function walkFirstParent(
  commits: Record<CommitId, CommitNode>,
  startId: CommitId | null,
  steps: number,
): CommitId | null {
  let curr = startId;
  for (let i = 0; i < steps; i++) {
    if (!curr) return null;
    const node = commits[curr];
    if (!node || node.parentIds.length === 0) return null;
    curr = node.parentIds[0];
  }
  return curr;
}

/**
 * BFS from startId following parentIds, returning map of ancestor -> shortest distance.
 */
export function getAncestorDistances(
  commits: Record<CommitId, CommitNode>,
  startId: CommitId | null,
): Map<CommitId, number> {
  const distances = new Map<CommitId, number>();
  if (!startId || !commits[startId]) return distances;

  const queue: Array<[CommitId, number]> = [[startId, 0]];
  distances.set(startId, 0);

  while (queue.length > 0) {
    const [currId, dist] = queue.shift()!;
    const node = commits[currId];
    if (!node) continue;
    for (const parentId of node.parentIds) {
      if (commits[parentId] && !distances.has(parentId)) {
        distances.set(parentId, dist + 1);
        queue.push([parentId, dist + 1]);
      }
    }
  }
  return distances;
}

export function isAncestor(
  commits: Record<CommitId, CommitNode>,
  maybeAncestorId: CommitId,
  descendantId: CommitId,
): boolean {
  const ancestors = getAncestorDistances(commits, descendantId);
  return ancestors.has(maybeAncestorId);
}

/**
 * Find Lowest Common Ancestor (merge base) of two commits.
 */
export function findLCA(
  commits: Record<CommitId, CommitNode>,
  aId: CommitId,
  bId: CommitId,
): CommitId | null {
  const distA = getAncestorDistances(commits, aId);
  const distB = getAncestorDistances(commits, bId);

  let bestId: CommitId | null = null;
  let bestScore = Infinity;

  for (const [id, dA] of distA.entries()) {
    const dB = distB.get(id);
    if (dB !== undefined) {
      const score = dA + dB;
      if (
        score < bestScore ||
        (score === bestScore &&
          bestId &&
          (commits[id]?.timestamp ?? 0) > (commits[bestId]?.timestamp ?? 0))
      ) {
        bestScore = score;
        bestId = id;
      }
    }
  }
  return bestId;
}

/**
 * Return commits reachable from inclusiveTipId that are NOT reachable from exclusiveBaseId,
 * ordered chronologically (oldest first, parents before children).
 */
export function getCommitRange(
  commits: Record<CommitId, CommitNode>,
  exclusiveBaseId: CommitId | null,
  inclusiveTipId: CommitId,
): CommitNode[] {
  const excluded = exclusiveBaseId
    ? getAncestorDistances(commits, exclusiveBaseId)
    : new Map<CommitId, number>();

  const included = getAncestorDistances(commits, inclusiveTipId);
  const selectedIds: CommitId[] = [];
  for (const id of included.keys()) {
    if (!excluded.has(id)) {
      selectedIds.push(id);
    }
  }

  const selectedSet = new Set(selectedIds);
  const inDegree = new Map<CommitId, number>();
  const childrenMap = new Map<CommitId, CommitId[]>();

  for (const id of selectedIds) {
    inDegree.set(id, 0);
    childrenMap.set(id, []);
  }

  for (const id of selectedIds) {
    const node = commits[id];
    if (!node) continue;
    for (const p of node.parentIds) {
      if (selectedSet.has(p)) {
        inDegree.set(id, (inDegree.get(id) ?? 0) + 1);
        childrenMap.get(p)!.push(id);
      }
    }
  }

  const ready: CommitId[] = selectedIds
    .filter((id) => (inDegree.get(id) ?? 0) === 0)
    .sort((a, b) => (commits[a]?.timestamp ?? 0) - (commits[b]?.timestamp ?? 0));

  const result: CommitNode[] = [];
  while (ready.length > 0) {
    const curr = ready.shift()!;
    const node = commits[curr];
    if (node) result.push(node);

    const nextChildren = childrenMap.get(curr) ?? [];
    for (const childId of nextChildren) {
      const deg = (inDegree.get(childId) ?? 1) - 1;
      inDegree.set(childId, deg);
      if (deg === 0) {
        ready.push(childId);
        ready.sort((a, b) => (commits[a]?.timestamp ?? 0) - (commits[b]?.timestamp ?? 0));
      }
    }
  }

  return result;
}

/**
 * Get all commits reachable from a list of root commit IDs.
 */
export function getReachableCommitIds(
  commits: Record<CommitId, CommitNode>,
  tipIds: Array<CommitId | null | undefined>,
): Set<CommitId> {
  const visited = new Set<CommitId>();
  const stack: CommitId[] = [];

  for (const id of tipIds) {
    if (id && commits[id] && !visited.has(id)) {
      visited.add(id);
      stack.push(id);
    }
  }

  while (stack.length > 0) {
    const curr = stack.pop()!;
    const node = commits[curr];
    if (!node) continue;
    for (const p of node.parentIds) {
      if (commits[p] && !visited.has(p)) {
        visited.add(p);
        stack.push(p);
      }
    }
  }

  return visited;
}

/**
 * Compute ahead/behind counts between two commits.
 */
export function getAheadBehind(
  commits: Record<CommitId, CommitNode>,
  localId: CommitId | null,
  remoteId: CommitId | null,
): { ahead: number; behind: number } {
  if (!localId && !remoteId) return { ahead: 0, behind: 0 };
  if (localId && !remoteId) {
    return { ahead: getAncestorDistances(commits, localId).size, behind: 0 };
  }
  if (!localId && remoteId) {
    return { ahead: 0, behind: getAncestorDistances(commits, remoteId).size };
  }
  const aheadCommits = getCommitRange(commits, remoteId!, localId!);
  const behindCommits = getCommitRange(commits, localId!, remoteId!);
  return { ahead: aheadCommits.length, behind: behindCommits.length };
}
