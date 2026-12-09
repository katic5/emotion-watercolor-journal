import type { EmotionAnalysis, EmotionId } from '../emotion/types';

export interface JournalEntry {
  id: string;
  createdAt: string;
  updatedAt: string;
  text: string;
  seedOffset: number;
  analysis: EmotionAnalysis;
}

const STORAGE_KEY = 'emotion-journal.entries.v1';
const MAX_ENTRIES = 40;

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

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `entry-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function isValidAnalysis(value: unknown): value is EmotionAnalysis {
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
      Number.isFinite(score.weight) &&
      typeof score.headline === 'string' &&
      typeof score.explanation === 'string',
  );
}

function isValidEntry(value: unknown): value is JournalEntry {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Partial<JournalEntry>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.length > 0 &&
    typeof candidate.createdAt === 'string' &&
    typeof candidate.updatedAt === 'string' &&
    typeof candidate.text === 'string' &&
    candidate.text.trim().length > 0 &&
    typeof candidate.seedOffset === 'number' &&
    Number.isFinite(candidate.seedOffset) &&
    isValidAnalysis(candidate.analysis)
  );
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
    return parsed.filter(isValidEntry);
  } catch {
    return [];
  }
}

export function saveJournalEntry(
  text: string,
  analysis: EmotionAnalysis,
  seedOffset = 0,
): { entry: JournalEntry; entries: JournalEntry[] } {
  const normalized = text.trim();
  const now = new Date().toISOString();
  const existing = loadEntries();
  const existingIndex = existing.findIndex(
    (item) => item.text.trim() === normalized,
  );

  let entry: JournalEntry;
  let updated: JournalEntry[];

  if (existingIndex >= 0) {
    const previous = existing[existingIndex];
    entry = {
      ...previous,
      text: normalized,
      updatedAt: now,
      seedOffset,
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
      seedOffset,
      analysis,
    };
    updated = [entry, ...existing];
  }

  const bounded = updated.slice(0, MAX_ENTRIES);
  writeEntries(bounded);
  return { entry, entries: bounded };
}

export function updateEntrySeedOffset(
  id: string,
  seedOffset: number,
): JournalEntry[] {
  const existing = loadEntries();
  const now = new Date().toISOString();
  const updated = existing.map((item) =>
    item.id === id ? { ...item, seedOffset, updatedAt: now } : item,
  );
  writeEntries(updated);
  return updated;
}

export function removeJournalEntry(id: string): JournalEntry[] {
  const existing = loadEntries();
  const updated = existing.filter((item) => item.id !== id);
  writeEntries(updated);
  return updated;
}
