import { describe, expect, it } from 'vitest';
import { createCommitNode } from '../hash';
import { executeCommand } from '../gitEngine';
import type { GitRepoState } from '../types';

function makeLevel5RemoteState(): GitRepoState {
  const c1 = createCommitNode({
    id: 'c1',
    message: 'init project',
    parentIds: [],
    tree: { 'README.md': '# GitCraft', 'ui.tsx': '// v1' },
    timestamp: 1,
  });
  const c2 = createCommitNode({
    id: 'c2',
    message: 'feat: local ui update',
    parentIds: ['c1'],
    tree: { 'README.md': '# GitCraft', 'ui.tsx': 'export const App = () => "v2";' },
    timestamp: 2,
    author: 'You',
  });
  const c3 = createCommitNode({
    id: 'c3',
    message: 'docs: teammate typo fix',
    parentIds: ['c1'],
    tree: { 'README.md': '# GitCraft — Interactive Git Game', 'ui.tsx': '// v1' },
    timestamp: 3,
    author: 'Teammate',
  });

  return {
    initialized: true,
    workingDir: { ...c2.tree },
    stagingArea: { ...c2.tree },
    commits: { c1, c2 },
    branches: { main: 'c2' },
    head: { type: 'branch', ref: 'main' },
    remotes: {},
    remoteTrackingBranches: {},
    remoteRepo: {
      name: 'origin',
      url: 'https://github.com/demo/git-game.git',
      commits: { c1, c3 },
      branches: { main: 'c3' },
      defaultBranch: 'main',
    },
    mergeState: null,
    rebaseState: null,
    nextCommitSeq: 4,
  };
}

describe('Git Engine — Remote Sync (remote add / push rejection / pull / push)', () => {
  it('links remote, rejects non-fast-forward push, pulls cleanly, and pushes unified history', () => {
    let state = makeLevel5RemoteState();

    // Push fails before adding remote
    expect(executeCommand(state, 'git push origin main').success).toBe(false);

    // Add remote origin
    const addRes = executeCommand(
      state,
      'git remote add origin https://github.com/demo/git-game.git',
    );
    expect(addRes.success).toBe(true);
    state = addRes.nextState;
    expect(state.remotes.origin).toBe('https://github.com/demo/git-game.git');

    // Direct push rejected because remote has c3 (non-fast-forward)
    const rejPush = executeCommand(state, 'git push origin main');
    expect(rejPush.success).toBe(false);
    expect(rejPush.output.some((l) => l.text.includes('rejected'))).toBe(true);

    // Pull integrates remote c3 with local c2 via clean 3-way merge -> c4
    const pullRes = executeCommand(state, 'git pull origin main');
    expect(pullRes.success).toBe(true);
    state = pullRes.nextState;

    expect(state.remoteTrackingBranches['origin/main']).toBe('c3');
    expect(state.branches.main).toBe('c4');
    expect(state.commits.c4.parentIds).toEqual(['c2', 'c3']);
    expect(state.commits.c4.tree['README.md']).toBe('# GitCraft — Interactive Git Game');
    expect(state.commits.c4.tree['ui.tsx']).toBe('export const App = () => "v2";');

    // Now push succeeds and syncs local main, origin/main, and remote main!
    const pushRes = executeCommand(state, 'git push -u origin main');
    expect(pushRes.success).toBe(true);
    state = pushRes.nextState;

    expect(state.remoteRepo?.branches.main).toBe('c4');
    expect(state.remoteTrackingBranches['origin/main']).toBe('c4');
    expect(state.remoteRepo?.commits.c2).toBeDefined();
    expect(state.remoteRepo?.commits.c4).toBeDefined();
  });

  it('also supports git pull --rebase origin main before push', () => {
    let state = makeLevel5RemoteState();
    state = executeCommand(
      state,
      'git remote add origin https://github.com/demo/git-game.git',
    ).nextState;

    const pullRebaseRes = executeCommand(state, 'git pull --rebase origin main');
    expect(pullRebaseRes.success).toBe(true);
    state = pullRebaseRes.nextState;

    expect(state.branches.main).toBe("c2'");
    expect(state.commits["c2'"].parentIds).toEqual(['c3']);

    const pushRes = executeCommand(state, 'git push origin main');
    expect(pushRes.success).toBe(true);
    expect(pushRes.nextState.remoteRepo?.branches.main).toBe("c2'");
  });
});
