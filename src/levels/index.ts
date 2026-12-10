import { level1Init } from './level1Init';
import { level2Branch } from './level2Branch';
import { level3Merge } from './level3Merge';
import { level4Rebase } from './level4Rebase';
import { level5Remote } from './level5Remote';
import { level6CherryPick } from './level6CherryPick';
import { level7Reset } from './level7Reset';
import { level8Revert } from './level8Revert';
import { level9Stash } from './level9Stash';
import { level10Reflog } from './level10Reflog';
import { level11RebaseSquash } from './level11RebaseSquash';
import { level12PullRequest } from './level12PullRequest';
import { sandboxLevel } from './sandboxLevel';
import type { LevelDefinition } from './types';

export const BASIC_LEVELS: LevelDefinition[] = [
  level1Init,
  level2Branch,
  level3Merge,
  level4Rebase,
  level5Remote,
];

export const ADVANCED_LEVELS: LevelDefinition[] = [
  level6CherryPick,
  level7Reset,
  level8Revert,
  level9Stash,
  level10Reflog,
  level11RebaseSquash,
  level12PullRequest,
];

export const CAMPAIGN_LEVELS: LevelDefinition[] = [...BASIC_LEVELS, ...ADVANCED_LEVELS];

export const ALL_LEVELS: LevelDefinition[] = [...CAMPAIGN_LEVELS, sandboxLevel];

export function getLevelById(id: number): LevelDefinition {
  return ALL_LEVELS.find((l) => l.id === id) ?? level1Init;
}

export type { LevelDefinition, LevelGoal } from './types';
