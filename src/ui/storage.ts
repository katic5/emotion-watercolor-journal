import type {
  ArtistCorrection,
  EmotionAnalysis,
  EmotionId,
  ExperientialState,
} from '../emotion/types';
import { analyzeJournal } from '../emotion/analyzer';

export interface JournalEntry {
  id: string;
  createdAt: string;
  updatedAt: string;
  text: string;
  seedOffset: number;
  textureSeedOffset: number;
  customTitle?: string;
  correction?: ArtistCorrection;
  reflectionAnswer?: string;
  reflectionLayered?: boolean;
  analysis: EmotionAnalysis;
}

export interface AiListeningSettings {
  enabled: boolean;
  apiKey: string;
}

interface BackupEnvelope {
  app: string;
  version: number;
  exportedAt: string;
  entries: JournalEntry[];
}

const STORAGE_KEY = 'emotion-journal.entries.v1';
const DRAFT_STORAGE_KEY = 'emotion-journal:draft-v1';
const AI_SETTINGS_STORAGE_KEY = 'emotion-journal:ai-settings-v1';
const MAX_ENTRIES = 240;

const VALID_EMOTIONS: ReadonlySet<EmotionId> = new Set([
  'joy',
  'excitement',
  'calm',
  'gratitude',
  'hope',
  'nostalgia',
  'melancholy',
  'anxiety',
  'frustration',
  'wonder',
]);

const VALID_STATES: ReadonlySet<ExperientialState> = new Set([
  'anger',
  'shame',
  'guilt',
  'pride',
  'loneliness',
  'boredom',
  'relief',
  'tenderness',
  'disappointment',
  'envy',
  'exasperation',
  'contentment',
  'fatigue',
  'ambivalence',
  'grief',
  'anticipation',
  'intimacy',
  'focus',
  'overwhelm',
  'awe',
  'tension',
  'stillness',
]);

const VALID_TONE_SHIFTS: ReadonlySet<NonNullable<ArtistCorrection['toneShift']>> = new Set([
  'more-peaceful',
  'more-intense',
  'more-complicated',
  'more-minimal',
]);

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `entry-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function sanitizeCorrection(value: unknown): ArtistCorrection | undefined {
  if (!value || typeof value !== 'object') {
    return undefined;
  }
  const candidate = value as Record<string, unknown>;
  const correction: ArtistCorrection = {};
  if (
    typeof candidate.toneShift === 'string' &&
    VALID_TONE_SHIFTS.has(candidate.toneShift as NonNullable<ArtistCorrection['toneShift']>)
  ) {
    correction.toneShift = candidate.toneShift as NonNullable<ArtistCorrection['toneShift']>;
  }
  if (typeof candidate.emphasizedQuote === 'string' && candidate.emphasizedQuote.trim().length > 0) {
    correction.emphasizedQuote = candidate.emphasizedQuote.trim();
  }
  if (
    typeof candidate.emphasizedFeeling === 'string' &&
    VALID_STATES.has(candidate.emphasizedFeeling as ExperientialState)
  ) {
    correction.emphasizedFeeling = candidate.emphasizedFeeling as ExperientialState;
  }
  if (
    typeof candidate.clarificationNote === 'string' &&
    candidate.clarificationNote.trim().length > 0
  ) {
    correction.clarificationNote = candidate.clarificationNote.trim();
  }
  return correction.toneShift ||
    correction.emphasizedQuote ||
    correction.emphasizedFeeling ||
    correction.clarificationNote
    ? correction
    : undefined;
}

function hasV3Fields(candidate: Partial<EmotionAnalysis>): boolean {
  return (
    Boolean(candidate.dimensions && typeof candidate.dimensions === 'object') &&
    Array.isArray(candidate.moments) &&
    candidate.moments.length > 0 &&
    typeof candidate.suggestedComposition === 'string' &&
    typeof candidate.relationship === 'string'
  );
}

function isValidBaseAnalysis(value: unknown): value is Partial<EmotionAnalysis> {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Partial<EmotionAnalysis>;
  if (
    typeof candidate.primary !== 'string' ||
    !VALID_EMOTIONS.has(candidate.primary as EmotionId)
  ) {
    return false;
  }
  if (!Array.isArray(candidate.emotions) || candidate.emotions.length === 0) {
    return false;
  }
  if (
    typeof candidate.title !== 'string' ||
    typeof candidate.reflection !== 'string' ||
    typeof candidate.seed !== 'number' ||
    !Number.isFinite(candidate.seed)
  ) {
    return false;
  }
  return candidate.emotions.every(
    (score) =>
      score &&
      typeof score === 'object' &&
      typeof score.id === 'string' &&
      VALID_EMOTIONS.has(score.id as EmotionId) &&
      typeof score.label === 'string' &&
      typeof score.weight === 'number' &&
      Number.isFinite(score.weight),
  );
}

function normalizeEntry(value: unknown): JournalEntry | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.id !== 'string' ||
    candidate.id.trim().length === 0 ||
    typeof candidate.text !== 'string' ||
    candidate.text.trim().length === 0
  ) {
    return null;
  }

  const nowIso = new Date().toISOString();
  const createdAt =
    typeof candidate.createdAt === 'string' && !Number.isNaN(Date.parse(candidate.createdAt))
      ? candidate.createdAt
      : nowIso;
  const updatedAt =
    typeof candidate.updatedAt === 'string' && !Number.isNaN(Date.parse(candidate.updatedAt))
      ? candidate.updatedAt
      : createdAt;

  const rawTexture =
    typeof candidate.textureSeedOffset === 'number' && Number.isFinite(candidate.textureSeedOffset)
      ? candidate.textureSeedOffset
      : typeof candidate.seedOffset === 'number' && Number.isFinite(candidate.seedOffset)
        ? candidate.seedOffset
        : 0;
  const textureSeedOffset = Math.max(0, Math.floor(rawTexture));
  const correction = sanitizeCorrection(candidate.correction);
  const customTitle =
    typeof candidate.customTitle === 'string' && candidate.customTitle.trim().length > 0
      ? candidate.customTitle.trim()
      : undefined;
  const reflectionAnswer =
    typeof candidate.reflectionAnswer === 'string' && candidate.reflectionAnswer.trim().length > 0
      ? candidate.reflectionAnswer.trim()
      : undefined;
  const reflectionLayered = Boolean(candidate.reflectionLayered && reflectionAnswer);

  let analysis: EmotionAnalysis;
  if (isValidBaseAnalysis(candidate.analysis) && hasV3Fields(candidate.analysis)) {
    analysis = candidate.analysis as EmotionAnalysis;
  } else {
    // Seamlessly upgrade legacy v1/v2 entries without losing saved days
    analysis = analyzeJournal(candidate.text.trim(), correction);
  }

  return {
    id: candidate.id,
    createdAt,
    updatedAt,
    text: candidate.text.trim(),
    seedOffset: textureSeedOffset,
    textureSeedOffset,
    ...(customTitle ? { customTitle } : {}),
    ...(correction ? { correction } : {}),
    ...(reflectionAnswer ? { reflectionAnswer } : {}),
    ...(reflectionLayered ? { reflectionLayered: true } : {}),
    analysis,
  };
}

function writeEntries(entries: JournalEntry[]): void {
  try {
    const trimmed = entries.slice(0, MAX_ENTRIES);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Storage may be unavailable or full in restricted browser contexts.
  }
}

export function loadEntries(): JournalEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const normalized: JournalEntry[] = [];
    for (const item of parsed) {
      const entry = normalizeEntry(item);
      if (entry) {
        normalized.push(entry);
      }
    }
    return normalized;
  } catch {
    return [];
  }
}

export interface SaveEntryOptions {
  textureSeedOffset?: number;
  customTitle?: string;
  correction?: ArtistCorrection;
  reflectionAnswer?: string;
  reflectionLayered?: boolean;
  existingId?: string | null;
}

export function saveJournalEntry(
  text: string,
  analysis: EmotionAnalysis,
  options: SaveEntryOptions = {},
): { entry: JournalEntry; entries: JournalEntry[] } {
  const normalized = text.trim();
  const now = new Date().toISOString();
  const existing = loadEntries();
  const textureSeedOffset = Math.max(0, Math.floor(options.textureSeedOffset ?? 0));
  const customTitle = options.customTitle?.trim() || undefined;
  const correction = sanitizeCorrection(options.correction);
  const reflectionAnswer = options.reflectionAnswer?.trim() || undefined;
  const reflectionLayered = Boolean(options.reflectionLayered && reflectionAnswer);

  let existingIndex = -1;
  if (options.existingId) {
    existingIndex = existing.findIndex((item) => item.id === options.existingId);
  }
  if (existingIndex < 0) {
    existingIndex = existing.findIndex((item) => item.text.trim() === normalized);
  }

  let entry: JournalEntry;
  let updated: JournalEntry[];

  if (existingIndex >= 0) {
    const previous = existing[existingIndex];
    entry = {
      id: previous.id,
      createdAt: previous.createdAt,
      updatedAt: now,
      text: normalized,
      seedOffset: textureSeedOffset,
      textureSeedOffset,
      ...(customTitle ? { customTitle } : {}),
      ...(correction ? { correction } : {}),
      ...(reflectionAnswer ? { reflectionAnswer } : {}),
      ...(reflectionLayered ? { reflectionLayered: true } : {}),
      analysis,
    };
    updated = [
      entry,
      ...existing.slice(0, existingIndex),
      ...existing.slice(existingIndex + 1),
    ];
  } else {
    entry = {
      id: generateId(),
      createdAt: now,
      updatedAt: now,
      text: normalized,
      seedOffset: textureSeedOffset,
      textureSeedOffset,
      ...(customTitle ? { customTitle } : {}),
      ...(correction ? { correction } : {}),
      ...(reflectionAnswer ? { reflectionAnswer } : {}),
      ...(reflectionLayered ? { reflectionLayered: true } : {}),
      analysis,
    };
    updated = [entry, ...existing];
  }

  const bounded = updated.slice(0, MAX_ENTRIES);
  writeEntries(bounded);
  return { entry, entries: bounded };
}

export function updateEntryTitle(
  id: string,
  customTitle: string | undefined,
): JournalEntry[] {
  const existing = loadEntries();
  const cleaned = customTitle?.trim() || undefined;
  const now = new Date().toISOString();
  const updated = existing.map((item) => {
    if (item.id !== id) {
      return item;
    }
    const next: JournalEntry = {
      ...item,
      updatedAt: now,
    };
    if (cleaned) {
      next.customTitle = cleaned;
    } else {
      delete next.customTitle;
    }
    return next;
  });
  writeEntries(updated);
  return updated;
}

export function updateEntryTextureSeed(
  id: string,
  textureSeedOffset: number,
): JournalEntry[] {
  const existing = loadEntries();
  const safeOffset = Math.max(0, Math.floor(textureSeedOffset));
  const now = new Date().toISOString();
  const updated = existing.map((item) =>
    item.id === id
      ? {
          ...item,
          seedOffset: safeOffset,
          textureSeedOffset: safeOffset,
          updatedAt: now,
        }
      : item,
  );
  writeEntries(updated);
  return updated;
}

export function updateEntryReflection(
  id: string,
  reflectionAnswer: string | undefined,
  reflectionLayered: boolean,
  updatedAnalysis?: EmotionAnalysis,
): JournalEntry[] {
  const existing = loadEntries();
  const cleaned = reflectionAnswer?.trim() || undefined;
  const now = new Date().toISOString();
  const updated = existing.map((item) => {
    if (item.id !== id) {
      return item;
    }
    const next: JournalEntry = {
      ...item,
      updatedAt: now,
      analysis: updatedAnalysis ?? item.analysis,
    };
    if (cleaned) {
      next.reflectionAnswer = cleaned;
    } else {
      delete next.reflectionAnswer;
    }
    if (cleaned && reflectionLayered) {
      next.reflectionLayered = true;
    } else {
      delete next.reflectionLayered;
    }
    return next;
  });
  writeEntries(updated);
  return updated;
}

export function loadDraft(): string {
  try {
    return window.localStorage.getItem(DRAFT_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveDraft(text: string): void {
  try {
    if (text.length === 0) {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } else {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, text);
    }
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

export function clearDraft(): void {
  try {
    window.localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage cleanup errors.
  }
}

export function loadAiSettings(): AiListeningSettings {
  try {
    const raw = window.localStorage.getItem(AI_SETTINGS_STORAGE_KEY);
    if (!raw) {
      return { enabled: false, apiKey: '' };
    }
    const parsed = JSON.parse(raw) as Partial<AiListeningSettings> | null;
    if (!parsed || typeof parsed !== 'object') {
      return { enabled: false, apiKey: '' };
    }
    const apiKey = typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
    const enabled = Boolean(parsed.enabled && apiKey.length > 0);
    return { enabled, apiKey };
  } catch {
    return { enabled: false, apiKey: '' };
  }
}

export function saveAiSettings(settings: AiListeningSettings): AiListeningSettings {
  const apiKey = settings.apiKey.trim();
  const normalized: AiListeningSettings = {
    enabled: Boolean(settings.enabled && apiKey.length > 0),
    apiKey,
  };
  try {
    if (!normalized.enabled && !normalized.apiKey) {
      window.localStorage.removeItem(AI_SETTINGS_STORAGE_KEY);
    } else {
      window.localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
    }
  } catch {
    // Ignore storage errors in restricted contexts.
  }
  return normalized;
}

export function clearAiApiKey(): AiListeningSettings {
  try {
    window.localStorage.removeItem(AI_SETTINGS_STORAGE_KEY);
  } catch {
    // Ignore storage cleanup errors.
  }
  return { enabled: false, apiKey: '' };
}

export function removeJournalEntry(id: string): JournalEntry[] {
  const existing = loadEntries();
  const updated = existing.filter((item) => item.id !== id);
  writeEntries(updated);
  return updated;
}

export function exportEntriesBackupJson(): string {
  const payload: BackupEnvelope = {
    app: 'emotion-watercolor-journal',
    version: 6,
    exportedAt: new Date().toISOString(),
    entries: loadEntries(),
  };
  return JSON.stringify(payload, null, 2);
}

export function importEntriesBackupJson(
  rawJson: string,
): { importedCount: number; entries: JournalEntry[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('That file could not be read as valid JSON.');
  }

  const candidateList: unknown[] | null = Array.isArray(parsed)
    ? parsed
    : parsed &&
        typeof parsed === 'object' &&
        Array.isArray((parsed as { entries?: unknown }).entries)
      ? (parsed as { entries: unknown[] }).entries
      : null;

  if (!candidateList) {
    throw new Error('No journal entries were found in that backup file.');
  }

  const incoming: JournalEntry[] = [];
  for (const item of candidateList) {
    const entry = normalizeEntry(item);
    if (entry) {
      incoming.push(entry);
    }
  }

  if (incoming.length === 0) {
    throw new Error('No valid journal entries were found in that backup file.');
  }

  const existing = loadEntries();
  const byId = new Map<string, JournalEntry>();
  const bySignature = new Set<string>();

  for (const item of existing) {
    byId.set(item.id, item);
    bySignature.add(`${item.createdAt.slice(0, 10)}::${item.text}`);
  }

  let importedCount = 0;
  for (const item of incoming) {
    const sig = `${item.createdAt.slice(0, 10)}::${item.text}`;
    if (!byId.has(item.id) && !bySignature.has(sig)) {
      byId.set(item.id, item);
      bySignature.add(sig);
      importedCount += 1;
    } else if (byId.has(item.id)) {
      const prev = byId.get(item.id)!;
      if (Date.parse(item.updatedAt) > Date.parse(prev.updatedAt)) {
        byId.set(item.id, item);
        importedCount += 1;
      }
    }
  }

  const merged = Array.from(byId.values())
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, MAX_ENTRIES);

  writeEntries(merged);
  return { importedCount, entries: merged };
}
