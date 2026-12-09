import { describe, expect, it } from 'vitest';
import { computeWorkspaceDiff } from '../diff';
import { executeCommand } from '../gitEngine';
import type { GitRepoState } from '../types';

function makeFreshState(): GitRepoState {
  return {
    initialized: false,
    workingDir: {
      'README.md': '# Hello Git',
      'index.html': '<h1>Welcome</h1>',
    },
    stagingArea: {},
    commits: {},
    branches: {},
    head: { type: 'branch', ref: 'main' },
    remotes: {},
    remoteTrackingBranches: {},
    remoteRepo: null,
    mergeState: null,
    rebaseState: null,
    nextCommitSeq: 1,
  };
}

describe('Git Engine — Basic Init / Staging / Commit / Branch Flow', () => {
  it('blocks git commands before git init and succeeds after init', () => {
    const s0 = makeFreshState();
    const failStatus = executeCommand(s0, 'git status');
    expect(failStatus.success).toBe(false);

    const initRes = executeCommand(s0, 'git init');
    expect(initRes.success).toBe(true);
    expect(initRes.nextState.initialized).toBe(true);
    expect(initRes.nextState.branches.main).toBeNull();
    expect(initRes.nextState.head).toEqual({ type: 'branch', ref: 'main' });

    const diff = computeWorkspaceDiff(initRes.nextState);
    expect(diff.untrackedFiles).toEqual(['README.md', 'index.html']);
    expect(diff.stagedChanges).toHaveLength(0);
  });

  it('stages files, prevents empty commits, and creates root commit c1', () => {
    let state = executeCommand(makeFreshState(), 'git init').nextState;

    const emptyCommit = executeCommand(state, 'git commit -m "empty"');
    expect(emptyCommit.success).toBe(false);

    state = executeCommand(state, 'git add README.md').nextState;
    expect(computeWorkspaceDiff(state).stagedChanges).toEqual([
      { path: 'README.md', status: 'added' },
    ]);
    expect(computeWorkspaceDiff(state).untrackedFiles).toEqual(['index.html']);

    state = executeCommand(state, 'git add .').nextState;
    expect(computeWorkspaceDiff(state).stagedChanges).toHaveLength(2);

    const commitRes = executeCommand(state, 'git commit -m "feat: initial commit"');
    expect(commitRes.success).toBe(true);
    state = commitRes.nextState;

    expect(state.branches.main).toBe('c1');
    expect(state.commits.c1.parentIds).toEqual([]);
    expect(state.commits.c1.message).toBe('feat: initial commit');
    expect(computeWorkspaceDiff(state).isClean).toBe(true);
  });

  it('creates, switches, commits on a feature branch, and supports detached HEAD', () => {
    let state = executeCommand(makeFreshState(), 'git init').nextState;
    state = executeCommand(state, 'git add .').nextState;
    state = executeCommand(state, 'git commit -m "init"').nextState;

    // Create & switch to feature
    const swRes = executeCommand(state, 'git switch -c feature');
    expect(swRes.success).toBe(true);
    state = swRes.nextState;
    expect(state.head).toEqual({ type: 'branch', ref: 'feature' });
    expect(state.branches.feature).toBe('c1');

    // Edit file via echo redirect & commit
    state = executeCommand(state, 'echo "console.log(1)" > app.js').nextState;
    state = executeCommand(state, 'git add app.js').nextState;
    state = executeCommand(state, 'git commit -m "feat: add app.js"').nextState;

    expect(state.branches.feature).toBe('c2');
    expect(state.branches.main).toBe('c1');
    expect(state.commits.c2.parentIds).toEqual(['c1']);

    // Switch back to main -> app.js should not exist on main
    state = executeCommand(state, 'git switch main').nextState;
    expect(state.head).toEqual({ type: 'branch', ref: 'main' });
    expect(state.workingDir['app.js']).toBeUndefined();

    // Checkout commit hash / ID -> detached HEAD
    const detachRes = executeCommand(state, 'git checkout c2');
    expect(detachRes.success).toBe(true);
    expect(detachRes.nextState.head).toEqual({ type: 'detached', commitId: 'c2' });
    expect(detachRes.nextState.workingDir['app.js']).toBe('console.log(1)');
  });
});
