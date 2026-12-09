import { level1Init } from './level1Init';
import { level2Branch } from './level2Branch';
import { level3Merge } from './level3Merge';
import { level4Rebase } from './level4Rebase';
import { level5Remote } from './level5Remote';
import { sandboxLevel } from './sandboxLevel';
import type { LevelDefinition } from './types';

export const CAMPAIGN_LEVELS: LevelDefinition[] = [
  level1Init,
  level2Branch,
  level3Merge,
  level4Rebase,
  level5Remote,
];

export const ALL_LEVELS: LevelDefinition[] = [...CAMPAIGN_LEVELS, sandboxLevel];

export function getLevelById(id: number): LevelDefinition {
  return ALL_LEVELS.find((l) => l.id === id) ?? level1Init;
}

export type { LevelDefinition, LevelGoal } from './types';
