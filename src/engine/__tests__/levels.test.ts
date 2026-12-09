import { describe, expect, it } from 'vitest';
import { executeCommand } from '../gitEngine';
import { CAMPAIGN_LEVELS } from '../../levels';
import { LEVEL5_REMOTE_URL } from '../../levels/level5Remote';
import type { GitRepoState } from '../types';

function runSequence(initial: GitRepoState, cmds: string[]): GitRepoState {
  let state = initial;
  for (const cmd of cmds) {
    state = executeCommand(state, cmd).nextState;
  }
  return state;
}

describe('All 5 Campaign Levels — End-to-End Walkthrough Verification', () => {
  it('Level 1: init, add, commit satisfies all goals', () => {
    const level = CAMPAIGN_LEVELS[0];
    const finalState = runSequence(level.initialState(), [
      'git init',
      'git add .',
      'git commit -m "feat: initial commit"',
    ]);
    for (const goal of level.goals) {
      expect(goal.check(finalState, [])).toBe(true);
    }
  });

  it('Level 2: branch creation, switch, edit, commit satisfies all goals', () => {
    const level = CAMPAIGN_LEVELS[1];
    const finalState = runSequence(level.initialState(), [
      'git switch -c feature',
      'echo "console.log(42)" > app.js',
      'git add app.js',
      'git commit -m "feat: add app.js"',
    ]);
    for (const goal of level.goals) {
      expect(goal.check(finalState, [])).toBe(true);
    }
  });

  it('Level 3: merge conflict, resolve, add, commit satisfies all goals', () => {
    const level = CAMPAIGN_LEVELS[2];
    const finalState = runSequence(level.initialState(), [
      'git merge feature',
      'resolve config.json --theirs',
      'git add config.json',
      'git commit -m "merge: pick dark theme"',
    ]);
    for (const goal of level.goals) {
      expect(goal.check(finalState, [])).toBe(true);
    }
  });

  it('Level 4: rebase feature onto main and fast-forward merge main satisfies all goals', () => {
    const level = CAMPAIGN_LEVELS[3];
    const finalState = runSequence(level.initialState(), [
      'git rebase main',
      'git switch main',
      'git merge feature',
    ]);
    for (const goal of level.goals) {
      expect(goal.check(finalState, [])).toBe(true);
    }
  });

  it('Level 5: remote add, pull, push satisfies all goals', () => {
    const level = CAMPAIGN_LEVELS[4];
    const finalState = runSequence(level.initialState(), [
      `git remote add origin ${LEVEL5_REMOTE_URL}`,
      'git pull origin main',
      'git push -u origin main',
    ]);
    for (const goal of level.goals) {
      expect(goal.check(finalState, [])).toBe(true);
    }
  });
});
