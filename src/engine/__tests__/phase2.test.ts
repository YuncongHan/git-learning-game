import { describe, expect, it } from 'vitest';
import { computeWorkspaceDiff } from '../diff';
import { executeCommand, executeInteractiveRebasePlan } from '../gitEngine';
import { createPullRequest, mergePullRequest } from '../pullRequest';
import { ADVANCED_LEVELS } from '../../levels';
import type { GitRepoState, PrMergeStrategy } from '../types';

function runAll(initial: GitRepoState, cmds: string[]): { state: GitRepoState; history: string[] } {
  let state = initial;
  const history: string[] = [];
  for (const cmd of cmds) {
    history.push(cmd);
    state = executeCommand(state, cmd).nextState;
  }
  return { state, history };
}

describe('Phase 2 Git Engine & Levels 6–12 End-to-End Verification', () => {
  it('Level 6: git cherry-pick copies c4 onto main without bringing c3 experiment.ts', () => {
    const level = ADVANCED_LEVELS[0];
    const { state, history } = runAll(level.initialState(), ['git cherry-pick c4']);

    expect(state.branches.main).toBe("c4'");
    expect(state.commits["c4'"].rebasedFrom).toBe('c4');
    expect(state.workingDir['security.ts']).toContain('safe = true');
    expect(state.workingDir['experiment.ts']).toBeUndefined();
    for (const g of level.goals) {
      expect(g.check(state, history)).toBe(true);
    }
  });

  it('Level 7: git reset --soft preserves staged changes, --hard cleans staging & working dir', () => {
    const level = ADVANCED_LEVELS[1];
    let state = level.initialState();

    // Soft reset moves pointer to c2 while debug.tmp stays in stagingArea!
    const softRes = executeCommand(state, 'git reset --soft HEAD~1');
    expect(softRes.success).toBe(true);
    state = softRes.nextState;
    expect(state.branches.main).toBe('c2');
    expect('debug.tmp' in state.stagingArea).toBe(true);
    expect(computeWorkspaceDiff(state).stagedChanges.some((c) => c.path === 'debug.tmp')).toBe(true);

    // Hard reset clears stagingArea and workingDir back to c2
    const hardRes = executeCommand(state, 'git reset --hard c2');
    expect(hardRes.success).toBe(true);
    state = hardRes.nextState;
    expect(computeWorkspaceDiff(state).isClean).toBe(true);
    expect('debug.tmp' in state.workingDir).toBe(false);

    for (const g of level.goals) {
      expect(g.check(state, [])).toBe(true);
    }
  });

  it('Level 8: git revert c2 undoes bug while preserving c3 docs and pushes fast-forward', () => {
    const level = ADVANCED_LEVELS[2];
    const { state, history } = runAll(level.initialState(), [
      'git revert c2',
      'git push origin main',
    ]);

    expect(state.branches.main).toBe('c4');
    expect(state.remoteRepo?.branches.main).toBe('c4');
    expect(state.workingDir['service.ts']).toContain('"ok"');
    expect(state.workingDir['README.md']).toContain('Updated API guide');
    for (const g of level.goals) {
      expect(g.check(state, history)).toBe(true);
    }
  });

  it('Level 9: git stash push/pop enables switching to main for hotfix and resuming feature', () => {
    const level = ADVANCED_LEVELS[3];
    let state = level.initialState();

    // Switching before stash should fail due to dirty feature.ts
    expect(executeCommand(state, 'git switch main').success).toBe(false);

    const { state: finalState, history } = runAll(state, [
      'git stash push -m "wip chart"',
      'git switch main',
      'edit bug.ts "export const fixed = true;"',
      'git commit -am "fix: urgent bug"',
      'git switch feature',
      'git stash pop',
    ]);

    expect(finalState.stashes).toHaveLength(0);
    expect(finalState.workingDir['feature.ts']).toContain('WIP_UNFINISHED');
    expect(finalState.commits[finalState.branches.main!].tree['bug.ts']).toContain('true');
    for (const g of level.goals) {
      expect(g.check(finalState, history)).toBe(true);
    }
  });

  it('Level 10: git reflog + git reset --hard HEAD@{1} rescues orphaned commits c2 & c3', () => {
    const level = ADVANCED_LEVELS[4];
    const initial = level.initialState();
    const reflogRes = executeCommand(initial, 'git reflog');
    expect(reflogRes.success).toBe(true);
    expect(reflogRes.output.some((l) => l.text.includes('HEAD@{1}'))).toBe(true);

    const { state, history } = runAll(initial, ['git reflog', 'git reset --hard HEAD@{1}']);
    expect(state.branches.main).toBe('c3');
    expect(state.workingDir['invoice.ts']).toContain('exportPdf');
    for (const g of level.goals) {
      expect(g.check(state, history)).toBe(true);
    }
  });

  it('Level 11: git rebase -i & --squash collapses 3 WIP commits into 1 clean commit', () => {
    const level = ADVANCED_LEVELS[5];
    const initial = level.initialState();

    // Interactive mode opens session
    const interactiveRes = executeCommand(initial, 'git rebase -i main');
    expect(interactiveRes.success).toBe(true);
    expect(interactiveRes.openInteractiveRebase?.entries).toHaveLength(3);

    // Execute interactive squash plan
    const session = interactiveRes.openInteractiveRebase!;
    const planRes = executeInteractiveRebasePlan(initial, session, [
      { commitId: 'c2', action: 'pick', message: 'feat: add Modal component' },
      { commitId: 'c3', action: 'squash', message: 'fix: typo' },
      { commitId: 'c4', action: 'fixup', message: 'style: format' },
    ]);
    expect(planRes.success).toBe(true);
    const squashedState = planRes.nextState;
    expect(squashedState.branches.feature).toBe('c5');
    expect(squashedState.commits.c5.parentIds).toEqual(['c1']);
    expect(squashedState.commits.c5.squashedFrom).toEqual(['c2', 'c3', 'c4']);

    for (const g of level.goals) {
      expect(g.check(squashedState, [])).toBe(true);
    }

    // Direct CLI --squash also satisfies level 11
    const cliSquash = executeCommand(
      initial,
      'git rebase --squash main -m "feat: clean modal"',
    );
    expect(cliSquash.success).toBe(true);
    for (const g of level.goals) {
      expect(g.check(cliSquash.nextState, [])).toBe(true);
    }
  });

  it.each<PrMergeStrategy>(['merge', 'squash', 'rebase'])(
    'Level 12: GitHub Pull Request workflow with %s strategy satisfies all goals',
    (strategy) => {
      const level = ADVANCED_LEVELS[6];
      let state = executeCommand(level.initialState(), 'git push -u origin feature/search').nextState;

      // Create PR via helper
      const prRes = createPullRequest(state, {
        sourceBranch: 'feature/search',
        targetBranch: 'main',
        title: 'feat: add fuzzy search',
      });
      expect(prRes.success).toBe(true);
      state = prRes.nextState;

      // Merge PR with selected strategy
      const mergeRes = mergePullRequest(state, 1, strategy);
      expect(mergeRes.success).toBe(true);
      state = mergeRes.nextState;

      const remoteMainTip = state.remoteRepo!.branches.main;
      const tipNode = state.remoteRepo!.commits[remoteMainTip];
      if (strategy === 'merge') {
        expect(tipNode.parentIds).toHaveLength(2);
      } else if (strategy === 'squash') {
        expect(tipNode.parentIds).toEqual(['c4']);
        expect(tipNode.squashedFrom).toEqual(['c2', 'c3']);
      } else {
        expect(tipNode.rebasedFrom).toBe('c3');
        expect(tipNode.parentIds).toEqual(["c2'"]);
      }

      // Sync back locally
      state = executeCommand(state, 'git switch main').nextState;
      state = executeCommand(state, 'git pull origin main').nextState;

      for (const g of level.goals) {
        expect(g.check(state, [])).toBe(true);
      }
    },
  );
});
