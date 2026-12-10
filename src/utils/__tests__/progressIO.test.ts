import { describe, expect, it } from 'vitest';
import { executeCommand } from '../../engine/gitEngine';
import { localizeLevel } from '../../i18n/levelTranslations';
import { ALL_LEVELS, CAMPAIGN_LEVELS } from '../../levels';
import {
  createProgressSaveData,
  mergeCompletedLevels,
  parseProgressSave,
  serializeProgressSave,
} from '../progressIO';

describe('Offline Progress Export / Import & Bilingual Localization', () => {
  it('serializes and parses a full progress save file including activeSession', () => {
    const level1 = CAMPAIGN_LEVELS[0];
    const repoState = executeCommand(level1.initialState(), 'git init', 'en').nextState;

    const save = createProgressSaveData({
      lang: 'en',
      currentLevelId: 6,
      completedLevels: [3, 1, 2, 1, 999], // duplicates and out-of-range filtered cleanly
      repoState,
      commandHistory: ['git init'],
      includeActiveSession: true,
    });

    expect(save.completedLevels).toEqual([1, 2, 3]);
    expect(save.activeSession?.repoState.initialized).toBe(true);

    const json = serializeProgressSave(save);
    const parsed = parseProgressSave(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.completedLevels).toEqual([1, 2, 3]);
      expect(parsed.data.currentLevelId).toBe(6);
      expect(parsed.data.lang).toBe('en');
      expect(parsed.data.activeSession?.commandHistory).toEqual(['git init']);
    }
  });

  it('merges completed levels without duplicates and rejects invalid JSON safely', () => {
    expect(mergeCompletedLevels([1, 2, 5], [2, 3, 12, 99])).toEqual([1, 2, 3, 5, 12]);

    const badJson = parseProgressSave('{ not valid json');
    expect(badJson.ok).toBe(false);

    const wrongApp = parseProgressSave(JSON.stringify({ app: 'OtherApp', completedLevels: [1] }));
    expect(wrongApp.ok).toBe(false);

    const missingLevels = parseProgressSave(JSON.stringify({ app: 'GitCraft' }));
    expect(missingLevels.ok).toBe(false);
  });

  it('provides complete English translations for all 12 campaign levels + sandbox and English CLI output', () => {
    for (const lvl of ALL_LEVELS) {
      const en = localizeLevel(lvl, 'en');
      expect(en.title).not.toBe(lvl.title);
      expect(en.story).not.toBe(lvl.story);
      for (const g of en.goals) {
        expect(g.description.length).toBeGreaterThan(5);
      }
    }

    const resEn = executeCommand(CAMPAIGN_LEVELS[0].initialState(), 'git status', 'en');
    expect(resEn.success).toBe(false);
    expect(resEn.output.some((l) => l.text.includes('Hint: This folder is not a Git repository'))).toBe(
      true,
    );
  });
});
