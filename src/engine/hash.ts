import type { CommitId, CommitNode, FileMap } from './types';

/**
 * Compute a deterministic 7-character hex hash resembling a Git short SHA-1.
 */
export function computeShortHash(
  id: CommitId,
  parentIds: CommitId[],
  message: string,
  tree: FileMap,
  timestamp: number,
): string {
  const sortedEntries = Object.keys(tree)
    .sort()
    .map((k) => `${k}:${tree[k]}`)
    .join('|');
  const payload = `${id}#${parentIds.join(',')}#${message}#${sortedEntries}#${timestamp}`;

  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((h1 >>> 5) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const combined =
    (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
  return combined.slice(0, 7);
}

export function createCommitNode(params: {
  id: CommitId;
  message: string;
  parentIds: CommitId[];
  tree: FileMap;
  timestamp: number;
  author?: 'You' | 'Teammate';
  rebasedFrom?: CommitId;
  squashedFrom?: CommitId[];
}): CommitNode {
  const treeCopy: FileMap = { ...params.tree };
  const author = params.author ?? 'You';
  const hash = computeShortHash(
    params.id,
    params.parentIds,
    params.message,
    treeCopy,
    params.timestamp,
  );

  return {
    id: params.id,
    hash,
    message: params.message,
    parentIds: [...params.parentIds],
    tree: treeCopy,
    timestamp: params.timestamp,
    author,
    ...(params.rebasedFrom ? { rebasedFrom: params.rebasedFrom } : {}),
    ...(params.squashedFrom && params.squashedFrom.length > 0
      ? { squashedFrom: [...params.squashedFrom] }
      : {}),
  };
}

/**
 * Generate a distinct rebased / cherry-picked commit id like c3', c3'', etc.
 */
export function generateRebasedCommitId(
  originalId: CommitId,
  existingCommits: Record<CommitId, CommitNode>,
): CommitId {
  let candidate = `${originalId}'`;
  while (existingCommits[candidate]) {
    candidate = `${candidate}'`;
  }
  return candidate;
}
