import { describe, expect, it } from 'vitest';
import { createCommitNode } from '../hash';
import { executeCommand } from '../gitEngine';
import type { GitRepoState } from '../types';

function makeDivergedConflictState(): GitRepoState {
  const c1 = createCommitNode({
    id: 'c1',
    message: 'init config',
    parentIds: [],
    tree: { 'config.json': '{\n  "theme": "system"\n}', 'README.md': '# App' },
    timestamp: 1,
  });
  const c2 = createCommitNode({
    id: 'c2',
    message: 'chore: set light theme on main',
    parentIds: ['c1'],
    tree: { 'config.json': '{\n  "theme": "light"\n}', 'README.md': '# App' },
    timestamp: 2,
  });
  const c3 = createCommitNode({
    id: 'c3',
    message: 'feat: set dark theme on feature',
    parentIds: ['c1'],
    tree: { 'config.json': '{\n  "theme": "dark"\n}', 'README.md': '# App' },
    timestamp: 3,
  });

  return {
    initialized: true,
    workingDir: { ...c2.tree },
    stagingArea: { ...c2.tree },
    commits: { c1, c2, c3 },
    branches: { main: 'c2', feature: 'c3' },
    head: { type: 'branch', ref: 'main' },
    remotes: {},
    remoteTrackingBranches: {},
    remoteRepo: null,
    mergeState: null,
    rebaseState: null,
    nextCommitSeq: 4,
  };
}

function makeDivergedCleanRebaseState(): GitRepoState {
  const c1 = createCommitNode({
    id: 'c1',
    message: 'init repo',
    parentIds: [],
    tree: { 'docs.md': '# Docs v1', 'auth.ts': '// auth' },
    timestamp: 1,
  });
  const c2 = createCommitNode({
    id: 'c2',
    message: 'docs: update guide',
    parentIds: ['c1'],
    tree: { 'docs.md': '# Docs v2', 'auth.ts': '// auth' },
    timestamp: 2,
  });
  const c3 = createCommitNode({
    id: 'c3',
    message: 'feat: login',
    parentIds: ['c1'],
    tree: { 'docs.md': '# Docs v1', 'auth.ts': 'export function login() {}' },
    timestamp: 3,
  });
  const c4 = createCommitNode({
    id: 'c4',
    message: 'feat: logout',
    parentIds: ['c3'],
    tree: {
      'docs.md': '# Docs v1',
      'auth.ts': 'export function login() {}\nexport function logout() {}',
    },
    timestamp: 4,
  });

  return {
    initialized: true,
    workingDir: { ...c4.tree },
    stagingArea: { ...c4.tree },
    commits: { c1, c2, c3, c4 },
    branches: { main: 'c2', feature: 'c4' },
    head: { type: 'branch', ref: 'feature' },
    remotes: {},
    remoteTrackingBranches: {},
    remoteRepo: null,
    mergeState: null,
    rebaseState: null,
    nextCommitSeq: 5,
  };
}

describe('Git Engine — Merge Conflicts & Rebase History Rewriting', () => {
  it('detects 3-way merge conflict, blocks commit until resolved & staged, then creates 2-parent merge commit', () => {
    let state = makeDivergedConflictState();

    // Merge triggers conflict
    const mergeRes = executeCommand(state, 'git merge feature');
    expect(mergeRes.success).toBe(false);
    state = mergeRes.nextState;
    expect(state.mergeState).not.toBeNull();
    expect(state.workingDir['config.json']).toContain('<<<<<<<');
    expect(state.workingDir['config.json']).toContain('>>>>>>> feature');

    // Cannot git add while conflict markers remain!
    const badAdd = executeCommand(state, 'git add config.json');
    expect(badAdd.success).toBe(false);

    // Cannot commit while unresolved!
    const badCommit = executeCommand(state, 'git commit -m "fail"');
    expect(badCommit.success).toBe(false);

    // Resolve via CLI helper, add, and commit
    state = executeCommand(state, 'resolve config.json --theirs').nextState;
    expect(state.workingDir['config.json']).toContain('"dark"');

    const goodAdd = executeCommand(state, 'git add config.json');
    expect(goodAdd.success).toBe(true);
    state = goodAdd.nextState;

    const mergeCommitRes = executeCommand(state, 'git commit -m "merge feature dark theme"');
    expect(mergeCommitRes.success).toBe(true);
    state = mergeCommitRes.nextState;

    expect(state.mergeState).toBeNull();
    expect(state.branches.main).toBe('c4');
    expect(state.commits.c4.parentIds).toEqual(['c2', 'c3']);
    expect(state.commits.c4.tree['config.json']).toContain('"dark"');
  });

  it('supports git merge --abort cleanly', () => {
    let state = makeDivergedConflictState();
    state = executeCommand(state, 'git merge feature').nextState;
    expect(state.mergeState).not.toBeNull();

    const abortRes = executeCommand(state, 'git merge --abort');
    expect(abortRes.success).toBe(true);
    expect(abortRes.nextState.mergeState).toBeNull();
    expect(abortRes.nextState.workingDir['config.json']).toContain('"light"');
  });

  it('rebases feature onto main creating new replayed commits and then fast-forwards main', () => {
    let state = makeDivergedCleanRebaseState();

    const rebaseRes = executeCommand(state, 'git rebase main');
    expect(rebaseRes.success).toBe(true);
    state = rebaseRes.nextState;

    expect(state.branches.feature).toBe("c4'");
    expect(state.commits["c3'"].parentIds).toEqual(['c2']);
    expect(state.commits["c3'"].rebasedFrom).toBe('c3');
    expect(state.commits["c4'"].parentIds).toEqual(["c3'"]);
    expect(state.commits["c4'"].rebasedFrom).toBe('c4');
    // Both docs.md from main (c2) and auth.ts from feature (c4) are preserved!
    expect(state.commits["c4'"].tree['docs.md']).toBe('# Docs v2');
    expect(state.commits["c4'"].tree['auth.ts']).toContain('logout');
    // Old c3 & c4 still exist in commits map for ghost/orphaned visualization
    expect(state.commits.c3).toBeDefined();
    expect(state.commits.c4).toBeDefined();

    // Switch to main and fast-forward merge feature
    state = executeCommand(state, 'git switch main').nextState;
    const ffRes = executeCommand(state, 'git merge feature');
    expect(ffRes.success).toBe(true);
    expect(ffRes.nextState.branches.main).toBe("c4'");
  });
});
