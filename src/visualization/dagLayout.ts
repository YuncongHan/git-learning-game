import { getReachableCommitIds } from '../engine/dag';
import type { CommitId, CommitNode, HeadRef } from '../engine/types';

export interface RefBadge {
  name: string;
  kind: 'local-branch' | 'remote-tracking' | 'remote-branch';
  isCurrentBranch: boolean;
  color: string;
}

export interface LayoutNode {
  id: CommitId;
  commit: CommitNode;
  col: number;
  lane: number;
  x: number;
  y: number;
  isOrphaned: boolean;
  isMerge: boolean;
  isHeadCommit: boolean;
  isDetachedHead: boolean;
  badges: RefBadge[];
  color: string;
}

export interface LayoutEdge {
  id: string;
  fromId: CommitId; // parent (left)
  toId: CommitId;   // child (right)
  path: string;
  kind: 'normal' | 'merge' | 'orphaned' | 'rebase-trace';
  color: string;
}

export interface DagGraphLayout {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  width: number;
  height: number;
  isUnborn: boolean;
  unbornBranchName: string | null;
}

export interface DagLayoutInput {
  commits: Record<CommitId, CommitNode>;
  branches: Record<string, CommitId | null>;
  remoteTrackingBranches?: Record<string, CommitId>;
  head?: HeadRef;
  isRemoteGraph?: boolean;
  /** Optional shared column map so local & remote commits with the same ID align horizontally */
  preferredColumns?: Record<CommitId, number>;
}

const LANE_COLORS = [
  '#38BDF8', // lane 0 (main): sky-400
  '#A78BFA', // lane 1 (feature): violet-400
  '#34D399', // lane 2: emerald-400
  '#FB923C', // lane 3: orange-400
  '#F472B6', // lane 4: pink-400
];

const ORPHAN_COLOR = '#64748B'; // slate-500

const PADDING_LEFT = 112;
const PADDING_RIGHT = 110;
const PADDING_TOP = 64;
const PADDING_BOTTOM = 40;
const COL_GAP = 112;
const LANE_GAP = 76;
export const NODE_RADIUS = 19;

export function getBranchColor(branchName: string, laneIndex = 0): string {
  if (branchName === 'main' || branchName === 'master') return LANE_COLORS[0];
  if (branchName.startsWith('origin/')) return '#F59E0B'; // amber-500
  if (branchName === 'feature' || branchName.startsWith('feat')) return LANE_COLORS[1];
  return LANE_COLORS[Math.max(1, laneIndex) % LANE_COLORS.length];
}

function buildCubicPath(x1: number, y1: number, x2: number, y2: number): string {
  if (Math.abs(y1 - y2) < 1) {
    return `M ${x1} ${y1} L ${x2} ${y2}`;
  }
  const dx = Math.max(Math.abs(x2 - x1) * 0.55, 34);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

export function computeDagLayout(input: DagLayoutInput): DagGraphLayout {
  const {
    commits,
    branches,
    remoteTrackingBranches = {},
    head,
    isRemoteGraph = false,
    preferredColumns,
  } = input;

  const commitList = Object.values(commits);
  if (commitList.length === 0) {
    const unbornName =
      head?.type === 'branch'
        ? head.ref
        : Object.keys(branches)[0] ?? null;
    return {
      nodes: [],
      edges: [],
      width: 440,
      height: 185,
      isUnborn: Boolean(unbornName),
      unbornBranchName: unbornName,
    };
  }

  // 1. Determine reachable commits from all refs
  const activeTips: Array<CommitId | null | undefined> = [
    ...Object.values(branches),
    ...Object.values(remoteTrackingBranches),
    head?.type === 'detached' ? head.commitId : null,
  ];
  const reachable = getReachableCommitIds(commits, activeTips);

  // 2. Topological depth (column X) via memoized longest-path from roots
  const colMap = new Map<CommitId, number>();
  const visiting = new Set<CommitId>();

  const computeCol = (id: CommitId): number => {
    if (colMap.has(id)) return colMap.get(id)!;
    if (visiting.has(id)) return 0;
    visiting.add(id);

    const node = commits[id];
    let col = 0;
    if (node) {
      for (const pid of node.parentIds) {
        if (commits[pid]) {
          col = Math.max(col, computeCol(pid) + 1);
        }
      }
    }
    if (preferredColumns && preferredColumns[id] !== undefined) {
      col = Math.max(col, preferredColumns[id]);
    }
    visiting.delete(id);
    colMap.set(id, col);
    return col;
  };

  for (const c of commitList) {
    computeCol(c.id);
  }

  // 3. Lane assignment (Y axis)
  const laneMap = new Map<CommitId, number>();
  const occupied = new Set<string>(); // `${col}:${lane}`

  const markCell = (id: CommitId, lane: number) => {
    laneMap.set(id, lane);
    occupied.add(`${colMap.get(id) ?? 0}:${lane}`);
  };

  const assignFirstParentChain = (tipId: CommitId | null | undefined, preferredLane: number) => {
    if (!tipId || !commits[tipId]) return;
    // Collect unassigned commits along first-parent spine
    const spine: CommitId[] = [];
    let curr: CommitId | null = tipId;
    const seen = new Set<CommitId>();
    while (curr && commits[curr] && !seen.has(curr) && !laneMap.has(curr)) {
      seen.add(curr);
      spine.push(curr);
      curr = commits[curr].parentIds[0] ?? null;
    }
    if (spine.length === 0) return;

    // Pick lowest lane >= preferredLane with zero collision for the entire spine
    let chosenLane = preferredLane;
    while (
      spine.some((cid) => occupied.has(`${colMap.get(cid) ?? 0}:${chosenLane}`))
    ) {
      chosenLane++;
    }
    for (const cid of spine) {
      markCell(cid, chosenLane);
    }
  };

  // Pin main / master first on lane 0
  if (branches.main) {
    assignFirstParentChain(branches.main, 0);
  } else if (branches.master) {
    assignFirstParentChain(branches.master, 0);
  }

  // Assign other local/remote branches
  const otherBranchNames = Object.keys(branches)
    .filter((b) => b !== 'main' && b !== 'master')
    .sort();
  for (const bName of otherBranchNames) {
    assignFirstParentChain(branches[bName], 1);
  }

  // Assign remote-tracking branches (e.g. origin/main)
  for (const rName of Object.keys(remoteTrackingBranches).sort()) {
    assignFirstParentChain(remoteTrackingBranches[rName], 1);
  }

  // Assign detached HEAD chain if needed
  if (head?.type === 'detached') {
    assignFirstParentChain(head.commitId, 1);
  }

  // Assign any remaining reachable commits (e.g., 2nd parent branches of merged commits)
  const remainingReachable = commitList
    .filter((c) => reachable.has(c.id) && !laneMap.has(c.id))
    .sort((a, b) => b.timestamp - a.timestamp);
  for (const c of remainingReachable) {
    assignFirstParentChain(c.id, 1);
  }

  // Assign orphaned / unreachable commits (e.g. pre-rebase commits) on a clear lower lane
  const currentMaxLane = Math.max(0, ...Array.from(laneMap.values()));
  const orphans = commitList
    .filter((c) => !laneMap.has(c.id))
    .sort((a, b) => b.timestamp - a.timestamp);
  for (const c of orphans) {
    assignFirstParentChain(c.id, currentMaxLane + 1);
  }

  // 4. Build badge map per commit
  const badgeMap = new Map<CommitId, RefBadge[]>();
  const pushBadge = (cid: CommitId, badge: RefBadge) => {
    const arr = badgeMap.get(cid) ?? [];
    arr.push(badge);
    badgeMap.set(cid, arr);
  };

  const sortedBranchEntries = Object.entries(branches).sort(([a], [b]) => {
    if (a === 'main') return -1;
    if (b === 'main') return 1;
    return a.localeCompare(b);
  });

  for (const [bName, tipId] of sortedBranchEntries) {
    if (!tipId || !commits[tipId]) continue;
    const isCurrent = Boolean(!isRemoteGraph && head?.type === 'branch' && head.ref === bName);
    const lane = laneMap.get(tipId) ?? 0;
    pushBadge(tipId, {
      name: bName,
      kind: isRemoteGraph ? 'remote-branch' : 'local-branch',
      isCurrentBranch: isCurrent,
      color: isRemoteGraph ? '#10B981' : getBranchColor(bName, lane),
    });
  }

  for (const [rName, tipId] of Object.entries(remoteTrackingBranches).sort()) {
    if (!tipId || !commits[tipId]) continue;
    pushBadge(tipId, {
      name: rName,
      kind: 'remote-tracking',
      isCurrentBranch: false,
      color: '#F59E0B',
    });
  }

  // 5. Build positioned LayoutNodes
  const headCommitId =
    !isRemoteGraph && head
      ? head.type === 'detached'
        ? head.commitId
        : branches[head.ref] ?? null
      : null;

  const nodeMap = new Map<CommitId, LayoutNode>();
  let maxCol = 0;
  let maxLane = 0;

  for (const commit of commitList) {
    const col = colMap.get(commit.id) ?? 0;
    const lane = laneMap.get(commit.id) ?? 0;
    maxCol = Math.max(maxCol, col);
    maxLane = Math.max(maxLane, lane);

    const x = PADDING_LEFT + col * COL_GAP;
    const y = PADDING_TOP + lane * LANE_GAP;
    const isOrphaned = !reachable.has(commit.id);
    const color = isOrphaned
      ? ORPHAN_COLOR
      : isRemoteGraph
        ? '#10B981'
        : LANE_COLORS[lane % LANE_COLORS.length];

    const layoutNode: LayoutNode = {
      id: commit.id,
      commit,
      col,
      lane,
      x,
      y,
      isOrphaned,
      isMerge: commit.parentIds.length > 1,
      isHeadCommit: headCommitId === commit.id,
      isDetachedHead: Boolean(!isRemoteGraph && head?.type === 'detached' && head.commitId === commit.id),
      badges: badgeMap.get(commit.id) ?? [],
      color,
    };
    nodeMap.set(commit.id, layoutNode);
  }

  // 6. Build edges (parent -> child left-to-right flow, plus dashed rebase-trace arrows!)
  const edges: LayoutEdge[] = [];
  for (const childNode of nodeMap.values()) {
    childNode.commit.parentIds.forEach((parentId, idx) => {
      const parentNode = nodeMap.get(parentId);
      if (!parentNode) return;
      const kind = childNode.isOrphaned
        ? 'orphaned'
        : idx > 0
          ? 'merge'
          : 'normal';
      edges.push({
        id: `${parentId}->${childNode.id}`,
        fromId: parentId,
        toId: childNode.id,
        path: buildCubicPath(parentNode.x, parentNode.y, childNode.x, childNode.y),
        kind,
        color:
          kind === 'orphaned'
            ? ORPHAN_COLOR
            : kind === 'merge'
              ? parentNode.color
              : childNode.color,
      });
    });

    if (childNode.commit.rebasedFrom) {
      const origNode = nodeMap.get(childNode.commit.rebasedFrom);
      if (origNode) {
        edges.push({
          id: `rebase:${origNode.id}->${childNode.id}`,
          fromId: origNode.id,
          toId: childNode.id,
          path: buildCubicPath(origNode.x, origNode.y, childNode.x, childNode.y),
          kind: 'rebase-trace',
          color: '#A78BFA',
        });
      }
    }

    if (childNode.commit.squashedFrom) {
      for (const origId of childNode.commit.squashedFrom) {
        const origNode = nodeMap.get(origId);
        if (origNode) {
          edges.push({
            id: `squash:${origNode.id}->${childNode.id}`,
            fromId: origNode.id,
            toId: childNode.id,
            path: buildCubicPath(origNode.x, origNode.y, childNode.x, childNode.y),
            kind: 'rebase-trace',
            color: '#C084FC',
          });
        }
      }
    }
  }

  const nodes = Array.from(nodeMap.values()).sort((a, b) => a.col - b.col || a.lane - b.lane);
  const width = Math.max(460, PADDING_LEFT + maxCol * COL_GAP + PADDING_RIGHT);
  const height = Math.max(138, PADDING_TOP + maxLane * LANE_GAP + PADDING_BOTTOM);

  return {
    nodes,
    edges,
    width,
    height,
    isUnborn: false,
    unbornBranchName: null,
  };
}
