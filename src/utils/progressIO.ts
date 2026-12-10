import type { GitRepoState } from '../engine/types';
import type { Language } from '../i18n/types';
import { CAMPAIGN_LEVELS } from '../levels';

export interface ProgressSaveData {
  app: 'GitCraft';
  schemaVersion: 1;
  exportedAt: string;
  lang: Language;
  currentLevelId: number;
  completedLevels: number[];
  activeSession?: {
    levelId: number;
    repoState: GitRepoState;
    commandHistory: string[];
  };
}

export interface ParsedProgressResult {
  ok: true;
  data: ProgressSaveData;
}

export interface ParsedProgressError {
  ok: false;
  errorZh: string;
  errorEn: string;
}

const VALID_LEVEL_IDS = new Set([0, ...CAMPAIGN_LEVELS.map((l) => l.id)]);
const VALID_CAMPAIGN_IDS = new Set(CAMPAIGN_LEVELS.map((l) => l.id));

export function createProgressSaveData(params: {
  lang: Language;
  currentLevelId: number;
  completedLevels: number[];
  repoState?: GitRepoState;
  commandHistory?: string[];
  includeActiveSession?: boolean;
}): ProgressSaveData {
  const uniqueCompleted = Array.from(
    new Set(params.completedLevels.filter((id) => VALID_CAMPAIGN_IDS.has(id))),
  ).sort((a, b) => a - b);

  const payload: ProgressSaveData = {
    app: 'GitCraft',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    lang: params.lang,
    currentLevelId: VALID_LEVEL_IDS.has(params.currentLevelId) ? params.currentLevelId : 1,
    completedLevels: uniqueCompleted,
  };

  if (params.includeActiveSession && params.repoState) {
    payload.activeSession = {
      levelId: payload.currentLevelId,
      repoState: params.repoState,
      commandHistory: params.commandHistory ?? [],
    };
  }

  return payload;
}

export function serializeProgressSave(data: ProgressSaveData): string {
  return JSON.stringify(data, null, 2);
}

function isValidRepoStateShape(obj: unknown): obj is GitRepoState {
  if (!obj || typeof obj !== 'object') return false;
  const s = obj as Record<string, unknown>;
  return (
    typeof s.initialized === 'boolean' &&
    typeof s.workingDir === 'object' &&
    s.workingDir !== null &&
    typeof s.stagingArea === 'object' &&
    s.stagingArea !== null &&
    typeof s.commits === 'object' &&
    s.commits !== null &&
    typeof s.branches === 'object' &&
    s.branches !== null &&
    typeof s.head === 'object' &&
    s.head !== null &&
    typeof s.nextCommitSeq === 'number'
  );
}

/**
 * Parse and validate an imported JSON save string safely.
 */
export function parseProgressSave(rawJson: string): ParsedProgressResult | ParsedProgressError {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return {
      ok: false,
      errorZh: '导入内容为空，请选择有效的 GitCraft 存档 JSON 文件或粘贴存档文本。',
      errorEn: 'Import content is empty. Please select a valid GitCraft JSON file or paste save data.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      errorZh: 'JSON 格式解析失败，请确认文件完整未被破坏。',
      errorEn: 'Failed to parse JSON. Please make sure the save file is intact and valid JSON.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      errorZh: '存档结构无效：根节点必须是 JSON 对象。',
      errorEn: 'Invalid save structure: root must be a JSON object.',
    };
  }

  const record = parsed as Record<string, unknown>;

  if (record.app !== undefined && record.app !== 'GitCraft') {
    return {
      ok: false,
      errorZh: `存档来源不匹配（检测到 "${String(record.app)}"，需要 "GitCraft"）。`,
      errorEn: `Unrecognized save file app ("${String(record.app)}", expected "GitCraft").`,
    };
  }

  if (!Array.isArray(record.completedLevels)) {
    return {
      ok: false,
      errorZh: '缺少有效的通关记录列表（completedLevels）。',
      errorEn: 'Missing valid completedLevels array in save data.',
    };
  }

  const completedLevels = Array.from(
    new Set(
      record.completedLevels
        .map((x) => Number(x))
        .filter((n) => Number.isInteger(n) && VALID_CAMPAIGN_IDS.has(n)),
    ),
  ).sort((a, b) => a - b);

  const rawCurrent = Number(record.currentLevelId);
  const currentLevelId =
    Number.isInteger(rawCurrent) && VALID_LEVEL_IDS.has(rawCurrent)
      ? rawCurrent
      : completedLevels.length > 0
        ? Math.min(Math.max(...completedLevels) + 1, CAMPAIGN_LEVELS.length)
        : 1;

  const lang: Language = record.lang === 'en' ? 'en' : 'zh';
  const exportedAt =
    typeof record.exportedAt === 'string' ? record.exportedAt : new Date().toISOString();

  let activeSession: ProgressSaveData['activeSession'];
  if (record.activeSession && typeof record.activeSession === 'object') {
    const sess = record.activeSession as Record<string, unknown>;
    const sessLevel = Number(sess.levelId);
    if (
      Number.isInteger(sessLevel) &&
      VALID_LEVEL_IDS.has(sessLevel) &&
      isValidRepoStateShape(sess.repoState)
    ) {
      activeSession = {
        levelId: sessLevel,
        repoState: sess.repoState,
        commandHistory: Array.isArray(sess.commandHistory)
          ? sess.commandHistory.filter((c): c is string => typeof c === 'string')
          : [],
      };
    }
  }

  return {
    ok: true,
    data: {
      app: 'GitCraft',
      schemaVersion: 1,
      exportedAt,
      lang,
      currentLevelId,
      completedLevels,
      ...(activeSession ? { activeSession } : {}),
    },
  };
}

export function mergeCompletedLevels(existing: number[], imported: number[]): number[] {
  return Array.from(
    new Set([...existing, ...imported].filter((id) => VALID_CAMPAIGN_IDS.has(id))),
  ).sort((a, b) => a - b);
}

export function makeSaveFilename(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `gitcraft-progress-${y}-${m}-${day}.json`;
}
