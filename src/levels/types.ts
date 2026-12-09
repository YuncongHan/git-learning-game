import type { GitRepoState } from '../engine/types';

export interface LevelGoal {
  id: string;
  description: string;
  check: (state: GitRepoState, commandHistory: string[]) => boolean;
}

export interface LevelDefinition {
  id: number;
  slug: string;
  isSandbox?: boolean;
  title: string;
  subtitle: string;
  concepts: string[];
  story: string;
  conceptExplanation: string;
  hints: string[];
  recommendedCommands: string[];
  showRemoteGraph: boolean;
  initialState: () => GitRepoState;
  goals: LevelGoal[];
}
