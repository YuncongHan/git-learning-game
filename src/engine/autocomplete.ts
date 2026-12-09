import type { GitRepoState } from './types';

export const GIT_SUBCOMMANDS = [
  'init',
  'status',
  'add',
  'commit',
  'log',
  'diff',
  'branch',
  'switch',
  'checkout',
  'merge',
  'rebase',
  'remote',
  'fetch',
  'pull',
  'push',
] as const;

export const HELPER_COMMANDS = [
  'ls',
  'cat',
  'touch',
  'echo',
  'edit',
  'rm',
  'resolve',
  'help',
  'clear',
  'hint',
  'undo',
  'reset',
] as const;

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

export function suggestGitSubcommand(typo: string): string | null {
  let best: string | null = null;
  let bestDist = 3;
  for (const cmd of GIT_SUBCOMMANDS) {
    const d = levenshtein(typo.toLowerCase(), cmd);
    if (d < bestDist) {
      bestDist = d;
      best = cmd;
    }
  }
  return best;
}

export interface AutocompleteResult {
  completed: string;
  suggestions: string[];
}

/**
 * Tab auto-completion for terminal input (git subcommands, branches, files, remotes).
 */
export function autocompleteInput(input: string, state: GitRepoState): AutocompleteResult {
  const hasTrailingSpace = /\s$/.test(input);
  const parts = input.trim().length > 0 ? input.trim().split(/\s+/) : [];

  if (parts.length === 0) {
    return { completed: input, suggestions: ['git ', ...HELPER_COMMANDS] };
  }

  // Completing first token
  if (parts.length === 1 && !hasTrailingSpace) {
    const prefix = parts[0].toLowerCase();
    const candidates = ['git', ...HELPER_COMMANDS].filter((c) => c.startsWith(prefix));
    if (candidates.length === 1) {
      return { completed: `${candidates[0]} `, suggestions: candidates };
    }
    return { completed: input, suggestions: candidates };
  }

  const cmd = parts[0];

  // Completing `git <subcommand>`
  if (cmd === 'git' && ((parts.length === 1 && hasTrailingSpace) || (parts.length === 2 && !hasTrailingSpace))) {
    const prefix = parts.length === 2 ? parts[1].toLowerCase() : '';
    const candidates = GIT_SUBCOMMANDS.filter((s) => s.startsWith(prefix));
    if (candidates.length === 1) {
      return { completed: `git ${candidates[0]} `, suggestions: candidates };
    }
    return { completed: input, suggestions: candidates };
  }

  // Completing arguments (files, branches, remotes)
  const lastToken = hasTrailingSpace ? '' : parts[parts.length - 1];
  const basePrefix = hasTrailingSpace
    ? input
    : input.slice(0, input.length - lastToken.length);

  let pool: string[] = [];
  if (cmd === 'git') {
    const sub = parts[1];
    if (sub === 'add') {
      pool = ['.', ...Object.keys(state.workingDir).sort()];
    } else if (sub === 'switch' || sub === 'merge' || sub === 'rebase' || sub === 'branch') {
      pool = Object.keys(state.branches).sort();
    } else if (sub === 'checkout') {
      pool = [
        ...Object.keys(state.branches).sort(),
        ...Object.keys(state.commits).sort(),
      ];
    } else if (sub === 'push' || sub === 'pull' || sub === 'fetch') {
      if ((parts.length === 2 && hasTrailingSpace) || (parts.length === 3 && !hasTrailingSpace)) {
        pool = [...Object.keys(state.remotes), 'origin'];
      } else {
        pool = Object.keys(state.branches).sort();
      }
    } else if (sub === 'remote') {
      pool = ['add', '-v'];
    }
  } else if (['cat', 'rm', 'edit', 'resolve'].includes(cmd)) {
    pool = Object.keys(state.workingDir).sort();
  }

  const uniquePool = Array.from(new Set(pool));
  const matches = uniquePool.filter((item) => item.startsWith(lastToken));
  if (matches.length === 1) {
    return { completed: `${basePrefix}${matches[0]}`, suggestions: matches };
  }
  return { completed: input, suggestions: matches };
}
