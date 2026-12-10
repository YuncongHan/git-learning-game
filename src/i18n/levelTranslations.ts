import type { LevelDefinition } from '../levels';
import type { Language } from './types';

interface LevelTextOverride {
  title: string;
  subtitle: string;
  concepts: string[];
  story: string;
  conceptExplanation: string;
  hints: string[];
  goalDescriptions: Record<string, string>;
}

export const LEVEL_EN_TRANSLATIONS: Record<number, LevelTextOverride> = {
  0: {
    title: 'Free Sandbox Lab',
    subtitle: 'Experiment freely with branching, merging, conflicts, rebasing, detached HEAD, and GitHub PRs',
    concepts: ['Free Exploration', 'Full Git Engine', 'Local + Remote DAG'],
    story:
      'There are no goal constraints here. Create branches, simulate conflicts, inspect detached HEAD (`git checkout c1`), squash commits with rebase, or open simulated GitHub Pull Requests freely!',
    conceptExplanation:
      'Sandbox comes pre-initialized and linked to a simulated `origin` remote. Use Undo or Reset anytime to experiment fearlessly.',
    hints: [
      'Try: `git switch -c dev` → `edit main.ts "export const version = 2;"` → `git commit -am "feat: v2"` → `git push origin dev`',
      'Type `help` in the terminal to see every supported Git, gh, and virtual workspace command.',
    ],
    goalDescriptions: {},
  },
  1: {
    title: 'Init & First Commit',
    subtitle: 'Understand the flow across Working Directory, Staging Area, and Repository',
    concepts: ['git init', 'Working Dir', 'Staging Area', 'git commit'],
    story:
      'This folder already contains README.md and index.html, but it is not a Git repository yet. Initialize Git, stage both files, and record your very first commit snapshot!',
    conceptExplanation:
      'Git manages files across three areas: Working Directory (files you edit) → Staging Area / Index (the draft snapshot for the next commit, updated by `git add`) → Repository (permanent commit snapshots stored as a DAG via `git commit`).',
    hints: [
      'Step 1: Run `git init` to initialize the local repository (watch the unborn `main` branch and `HEAD` pointer appear).',
      'Step 2: Run `git add .` to stage all files (watch them enter the Staging Area panel).',
      'Step 3: Run `git commit -m "first commit"` to create your root commit `c1`!',
    ],
    goalDescriptions: {
      'init-repo': 'Initialize the local Git repository with `git init`',
      'stage-files': 'Stage both workspace files into the Staging Area with `git add`',
      'first-commit': 'Create the first commit (`c1`) using `git commit -m "..."`',
    },
  },
  2: {
    title: 'Branching & Switching',
    subtitle: 'Learn how branches are lightweight pointers and HEAD controls your active context',
    concepts: ['git branch', 'git switch', 'git checkout', 'HEAD Pointer'],
    story:
      'To keep `main` stable, create a new branch named `feature`, switch `HEAD` onto it, edit or create a file, and make a new commit. Watch the two branch pointers diverge!',
    conceptExplanation:
      'In Git, a branch is not a folder copy—it is simply a lightweight movable pointer to a Commit node. `HEAD` points to your active branch (`HEAD → feature → c3`).',
    hints: [
      'Step 1: Run `git switch -c feature` (or `git branch feature` followed by `git switch feature`).',
      'Step 2: Modify or create a file—e.g. `echo "console.log(1)" > app.js` (or click "New File" in the Working Dir panel).',
      'Step 3: Run `git add .` and `git commit -m "feat: add app"` to commit on `feature`!',
    ],
    goalDescriptions: {
      'create-feature': 'Create a new branch named `feature`',
      'switch-feature': 'Switch the `HEAD` pointer to branch `feature`',
      'commit-on-feature': 'Create at least 1 new commit on `feature` ahead of `main`',
    },
  },
  3: {
    title: 'Merging & Conflict Resolution',
    subtitle: 'Experience 3-way merge, conflict markers, and 2-parent merge commits',
    concepts: ['git merge', 'LCA Merge Base', 'Conflict Markers', 'Merge Commit'],
    story:
      'Both `main` (`c2`) and `feature` (`c3`) diverged from `c1` and edited `theme` in `config.json` differently! Merge `feature` into `main`, resolve the conflict, and finish the 2-parent merge commit.',
    conceptExplanation:
      'A 3-way merge compares the Lowest Common Ancestor (`c1`), Ours (`c2`), and Theirs (`c3`). When both branches edit the same file differently, Git pauses with conflict markers so a human decides the final content before `git add` + `git commit`.',
    hints: [
      'Step 1: You are already on `main`—run `git merge feature` to trigger the merge conflict.',
      'Step 2: Click the red pulsing `config.json` in the Working Dir panel to open the Conflict Resolver (or run `resolve config.json --theirs` in terminal).',
      'Step 3: Run `git add config.json` and `git commit -m "merge feature"` to create the 2-parent merge commit `c4`!',
    ],
    goalDescriptions: {
      'trigger-merge': 'Run `git merge feature` on `main` to trigger conflict detection',
      'resolve-and-stage': 'Resolve the conflict in `config.json` and stage it with `git add config.json`',
      'complete-merge-commit': 'Run `git commit` to finish merging and create a 2-parent merge commit',
    },
  },
  4: {
    title: 'Rebasing Commit History',
    subtitle: 'Master git rebase to replay commits into a clean linear timeline',
    concepts: ['git rebase', "History Rewrite (c3'/c4')", 'Orphaned Commits', 'Fast-Forward'],
    story:
      'You built `c3` and `c4` on `feature` while `main` moved forward to `c2`. Rebase `feature` onto `main` to replay your work linearly on top of `c2`, then fast-forward `main`!',
    conceptExplanation:
      '`git rebase` does not move old commits—it replays their diffs sequentially on top of the new base, creating brand-new commits (`c3\'`, `c4\'`) while old `c3`/`c4` become faded orphaned nodes.',
    hints: [
      'Step 1: You are on `feature`—run `git rebase main` (watch `c3\' → c4\'` appear on `c2` while old `c3/c4` become dashed ghosts).',
      'Step 2: Run `git switch main` to switch back to `main`.',
      'Step 3: Run `git merge feature` to perform a clean Fast-Forward merge with zero merge commits!',
    ],
    goalDescriptions: {
      'rebase-feature': 'Run `git rebase main` on `feature` to replay `c3` and `c4` linearly onto `c2`',
      'switch-to-main': 'Switch back to `main` (`git switch main`)',
      'ff-merge-main': 'Run `git merge feature` on `main` to fast-forward cleanly with linear history',
    },
  },
  5: {
    title: 'Remotes, Pull & Push',
    subtitle: 'Connect local branches, origin/main tracking refs, and a remote GitHub repo',
    concepts: ['git remote add', 'origin/main', 'Non-Fast-Forward Reject', 'git pull / push'],
    story:
      'You committed `c2` locally while a teammate pushed `c3` to GitHub (`https://github.com/demo/git-game.git`)! Link `origin`, see why a direct push is rejected, pull to integrate `c3`, and push everything in sync.',
    conceptExplanation:
      'Remote-tracking branches like `origin/main` record the last known state of the remote server. When the remote has commits you lack, `git push` is rejected (non-fast-forward) until you run `git pull` (`fetch` + `merge`/`rebase`).',
    hints: [
      'Step 1: Run `git remote add origin https://github.com/demo/git-game.git` to link the GitHub remote.',
      'Step 2: (Optional) Try `git push origin main` to see a realistic non-fast-forward rejection! Then run `git pull origin main` (or `git pull --rebase origin main`).',
      'Step 3: Run `git push -u origin main` to sync local `main`, `origin/main`, and remote GitHub `main`!',
    ],
    goalDescriptions: {
      'add-origin': 'Link the remote repository using `git remote add origin <url>`',
      'pull-remote': 'Pull and integrate teammate commit `c3` with `git pull origin main`',
      'push-synced': 'Push unified history with `git push` so local and GitHub `main` match completely',
    },
  },
  6: {
    title: 'Precision Cherry-Pick',
    subtitle: 'Copy a single commit patch with git cherry-pick without pulling unfinished branch work',
    concepts: ['git cherry-pick', 'Patch Replay', 'New Commit Hash'],
    story:
      'Branch `hotfix` has an unfinished experiment `c3` (`experiment.ts`) and an urgent security fix `c4` (`security.ts`). Stay on `main` and use `git cherry-pick` to apply ONLY `c4`!',
    conceptExplanation:
      '`git cherry-pick <commit>` computes the diff introduced by a single commit and replays it on top of `HEAD` as a brand-new commit (`c4\'`), leaving unrelated upstream commits on the other branch untouched.',
    hints: [
      'Stay on `main` and avoid `git merge hotfix` (which would bring unfinished `experiment.ts` along).',
      'Run `git cherry-pick c4` and watch `c4\'` appear on `main` with a dashed trace from `c4`!',
    ],
    goalDescriptions: {
      'cherry-pick-c4': 'Run `git cherry-pick c4` on `main` to copy the security patch onto `main`',
      'exclude-experiment': 'Ensure `main` stays clean (excludes `experiment.ts` and is not a full merge)',
    },
  },
  7: {
    title: 'Time-Travel: Reset --soft vs --hard',
    subtitle: 'Compare how --soft and --hard affect pointers, Staging Area, and Working Directory',
    concepts: ['git reset --soft', 'git reset --hard', 'Three-Area Boundaries'],
    story:
      'You accidentally committed debug noise (`debug.tmp`) in `c3`. First run `git reset --soft HEAD~1` to watch changes stay staged, then run `git reset --hard c2` to wipe dirty changes cleanly!',
    conceptExplanation:
      '`git reset` operates in three layers: `--soft` moves only `HEAD`/branch (changes stay staged); `--mixed` (default) also resets the Staging Area (changes stay unstaged in Working Dir); `--hard` resets all three areas to match the target commit.',
    hints: [
      'Step 1: Run `git reset --soft HEAD~1` (or `git reset --soft c2`) and notice `debug.tmp` remains in the Staging Area.',
      'Step 2: Run `git reset --hard c2` (or `git reset --hard HEAD`) to completely restore both Staging and Working Dir to clean `c2`!',
    ],
    goalDescriptions: {
      'soft-reset': 'Run `git reset --soft HEAD~1` (or `c2`) and observe changes remain staged',
      'hard-reset': 'Run `git reset --hard c2` (or `HEAD`) to discard dirty debug changes completely',
      'clean-at-c2': 'Verify `main` is at `c2` with a completely clean workspace (no `debug.tmp`)',
    },
  },
  8: {
    title: 'Safe Undo with Revert',
    subtitle: 'Create an inverse commit with git revert without rewriting shared public history',
    concepts: ['git revert', 'Inverse Patch', 'Safe Shared Push'],
    story:
      '`main` (`c1 → c2 → c3`) is already pushed to GitHub! Commit `c2` introduced a cache bug while `c3` added valid docs. Use `git revert` to safely undo `c2` and push forward!',
    conceptExplanation:
      'Never rewrite commits already pushed to a shared branch with `reset`. `git revert` computes the exact inverse diff of the bad commit and records a brand-new commit moving forward, allowing a clean fast-forward push.',
    hints: [
      'Step 1: Run `git revert c2`—Git creates `c4` restoring `service.ts` to `"ok"` while keeping `c3` docs intact.',
      'Step 2: Run `git push origin main` to sync safely to GitHub with zero force-push needed!',
    ],
    goalDescriptions: {
      'revert-c2': 'Run `git revert c2` to create an inverse commit fixing `service.ts` while preserving `c3` docs',
      'push-revert': 'Run `git push origin main` to sync the revert commit cleanly to GitHub',
    },
  },
  9: {
    title: 'Temporary Stash Workflow',
    subtitle: 'Use git stash push / pop to switch tasks cleanly without messy WIP commits',
    concepts: ['git stash push', 'git stash pop', 'Stash Stack'],
    story:
      'You have uncommitted work in `feature.ts` on `feature`, when an urgent bug hits `main` (`bug.ts`)! Stash your changes, switch to `main` to commit the hotfix, then return to `feature` and pop your stash.',
    conceptExplanation:
      '`git stash` pushes uncommitted Working Directory and Staging changes onto a LIFO stack (`stash@{0}`) and restores a clean tree so you can switch branches freely. Later, `git stash pop` restores your exact context.',
    hints: [
      'Step 1: Run `git stash push -m "wip chart"` (or `git stash`) to save `feature.ts` to the Stash Stack.',
      'Step 2: Run `git switch main`, fix `bug.ts` (`edit bug.ts "export const fixed = true;"`), and commit (`git commit -am "fix: urgent bug"`).',
      'Step 3: Run `git switch feature` and `git stash pop` to recover your `WIP_UNFINISHED` code!',
    ],
    goalDescriptions: {
      'stash-work': 'Save uncommitted `feature.ts` changes onto the stash stack with `git stash`',
      'hotfix-main': 'Switch to `main`, edit `bug.ts`, and commit the urgent hotfix',
      'restore-stash': 'Return to `feature` and run `git stash pop` to restore unfinished `feature.ts` work',
    },
  },
  10: {
    title: 'Rescue Lost Commits with Reflog',
    subtitle: 'Leverage Git object immutability and git reflog to recover from accidental reset --hard',
    concepts: ['git reflog', 'HEAD@{1}', 'Reviving Orphaned Commits'],
    story:
      'Disaster! Someone ran `git reset --hard c1`, apparently wiping out payment (`c2`) and invoice (`c3`) commits—now faded ghosts on the DAG. Inspect `git reflog` and rescue `c3`!',
    conceptExplanation:
      'Committed objects remain safely in Git\'s object database even after a hard reset. Your local `git reflog` records every `HEAD` movement (`HEAD@{0}`, `HEAD@{1}`...), letting you resurrect lost history instantaneously via `git reset --hard HEAD@{1}`.',
    hints: [
      'Step 1: Run `git reflog` to inspect recent `HEAD` positions—you will see `HEAD@{1}` points straight to `c3`!',
      'Step 2: Run `git reset --hard c3` (or `git reset --hard HEAD@{1}`) to revive `c2` & `c3` along with `payment.ts` and `invoice.ts`!',
    ],
    goalDescriptions: {
      'inspect-reflog': 'Run `git reflog` to inspect the HEAD movement log and locate `c3` (`HEAD@{1}`)',
      'recover-c3': 'Restore `c3` with `git reset --hard c3` (or `HEAD@{1}`) to recover all files',
    },
  },
  11: {
    title: 'Interactive Rebase & Squash',
    subtitle: 'Clean up noisy WIP commits into one cohesive commit with git rebase -i',
    concepts: ['git rebase -i', 'pick / squash / fixup', 'Clean History'],
    story:
      'Your `feature` branch accumulated 3 messy commits (`c2` wip, `c3` typo, `c4` formatting). Before opening a PR, run `git rebase -i main` to squash them into 1 clean commit!',
    conceptExplanation:
      'Interactive rebase (`git rebase -i <base>`) lets you plan each commit: `pick` keeps it, `squash` folds it into the previous commit with combined notes, `fixup` silently absorbs its diff, and `drop` removes it.',
    hints: [
      'Option A (Interactive UI): Run `git rebase -i main` to open the visual Rebase Plan editor → click "Squash All into 1 Commit" → click "Run Interactive Rebase"!',
      'Option B (CLI shortcut): Run `git rebase --squash main -m "feat: add Modal component"` in one line!',
    ],
    goalDescriptions: {
      'squash-into-one': 'Squash the 3 commits (`c2`/`c3`/`c4`) on `feature` into 1 clean commit directly off `c1`',
      'preserve-final-code': 'Ensure the squashed commit preserves the complete final `modal.tsx` code',
    },
  },
  12: {
    title: 'GitHub Pull Request & Merge Strategies',
    subtitle: 'Complete the full PR loop: Push branch → Open PR → Merge / Squash / Rebase → Sync main',
    concepts: ['Pull Request', 'Merge Commit', 'Squash and Merge', 'Rebase and Merge'],
    story:
      'You finished `c2` and `c3` on `feature/search`, while a teammate advanced remote `main` to `c4`. Push your branch, open a PR on simulated GitHub using any of the 3 merge strategies, and pull updated `main` locally!',
    conceptExplanation:
      'GitHub PRs offer 3 strategies: (1) Merge Commit preserves full branch divergence with a 2-parent merge node; (2) Squash and Merge folds all PR commits into 1 clean commit on `main`; (3) Rebase and Merge replays each PR commit linearly onto `main`.',
    hints: [
      'Step 1: Push your branch with `git push -u origin feature/search`.',
      'Step 2: Click the **Pull Requests** button on the Remote GitHub header (or run `gh pr create --title "feat: search"`), compare all 3 strategies, and merge the PR!',
      'Step 3: Run `git switch main` and `git pull origin main` to sync the merged GitHub history back locally!',
    ],
    goalDescriptions: {
      'push-feature-branch': 'Push `feature/search` to GitHub via `git push -u origin feature/search`',
      'merge-github-pr': 'Create and merge PR `feature/search → main` via GitHub PR modal (or `gh pr`) using any strategy',
      'sync-local-main': 'Switch to local `main` and run `git pull origin main` to sync the merged result',
    },
  },
};

export function localizeLevel(level: LevelDefinition, lang: Language): LevelDefinition {
  if (lang === 'zh') return level;
  const override = LEVEL_EN_TRANSLATIONS[level.id];
  if (!override) return level;
  return {
    ...level,
    title: override.title,
    subtitle: override.subtitle,
    concepts: override.concepts,
    story: override.story,
    conceptExplanation: override.conceptExplanation,
    hints: override.hints,
    goals: level.goals.map((g) => ({
      ...g,
      description: override.goalDescriptions[g.id] ?? g.description,
    })),
  };
}
