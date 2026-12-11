import type {
  ArtistCorrection,
  CompositionId,
  EmotionAnalysis,
  EmotionId,
  ExperientialState,
} from '../emotion/types';
import { analyzeJournal, appendReflectionLayer } from '../emotion/analyzer';
import { EXAMPLE_DAYS } from '../emotion/examples';
import { analyzeJournalWithGemini } from '../emotion/llm';
import {
  exportPaintingDataUrl,
  exportPostcardDataUrl,
  getEmotionAmbientColors,
  getEmotionSwatchColor,
  getPigment,
  paintEmotion,
  renderEmotionSwatch,
  renderEmptyPaper,
  type PaintedRegion,
  type PaintHandle,
  type PigmentId,
} from '../painter/index';
import { renderMonthCalendar } from './calendar';
import {
  clearAiApiKey,
  clearDraft,
  exportEntriesBackupJson,
  importEntriesBackupJson,
  loadAiSettings,
  loadDraft,
  loadEntries,
  removeJournalEntry,
  saveAiSettings,
  saveDraft,
  saveJournalEntry,
  updateEntryReflection,
  updateEntryTextureSeed,
  updateEntryTitle,
  type AiListeningSettings,
  type JournalEntry,
} from './storage';
import { createVoiceController, isVoiceInputSupported, type VoiceController } from './voice';

const DEFAULT_AMBIENT_LEFT = 'rgba(182, 168, 198, 0.22)';
const DEFAULT_AMBIENT_RIGHT = 'rgba(214, 196, 170, 0.20)';
const HOVER_EXIT_DEBOUNCE_MS = 75;

const COMPOSITION_LABELS: Readonly<Record<CompositionId, string>> = {
  horizon: 'Horizon',
  ascent: 'Ascent',
  descent: 'Descent',
  collision: 'Collision',
  embrace: 'Embrace',
  solitude: 'Solitude',
  eruption: 'Eruption',
  labyrinth: 'Labyrinth',
  passage: 'Passage',
  constellation: 'Constellation',
  fracture: 'Fracture',
  stillness: 'Stillness',
};

type ToneShift = NonNullable<ArtistCorrection['toneShift']>;

const TONE_SHIFT_CHOICES: ReadonlyArray<{ id: ToneShift; label: string }> = [
  { id: 'more-peaceful', label: 'More peaceful' },
  { id: 'more-intense', label: 'More intense' },
  { id: 'more-complicated', label: 'More complicated' },
];

interface FeelingOption {
  id: string;
  label: string;
  feeling?: ExperientialState;
  note?: string;
}

const MOMENT_FEELING_OPTIONS: ReadonlyArray<FeelingOption> = [
  { id: 'proud', label: 'Proud', feeling: 'pride' },
  { id: 'loved', label: 'Loved', feeling: 'tenderness' },
  { id: 'relieved', label: 'Relieved', feeling: 'relief' },
  { id: 'grieving', label: 'Grieving', feeling: 'grief' },
  { id: 'nostalgic', label: 'Nostalgic', note: 'nostalgic' },
  { id: 'angry', label: 'Angry', feeling: 'anger' },
  { id: 'anxious', label: 'Anxious', feeling: 'tension' },
  { id: 'steady', label: 'Quietly steady', feeling: 'contentment' },
];

const CLARIFIER_FEELING_OPTIONS: ReadonlyArray<FeelingOption> = [
  { id: 'ordinary', label: 'Quietly ordinary', feeling: 'contentment', note: 'quietly ordinary' },
  { id: 'heavy', label: 'Heavy underneath', feeling: 'overwhelm', note: 'something heavier underneath' },
  { id: 'proud', label: 'Proud', feeling: 'pride' },
  { id: 'tender', label: 'Tender', feeling: 'tenderness' },
  { id: 'relieved', label: 'Relieved', feeling: 'relief' },
  { id: 'restless', label: 'Restless', feeling: 'tension' },
];

const SHORT_LABEL_STOPWORDS = new Set([
  'of',
  'the',
  'and',
  'in',
  'at',
  'to',
  'for',
  'with',
  'a',
  'an',
  'on',
  'by',
  'after',
  'before',
  'through',
  'into',
  'from',
]);

const MOTIF_SHORT_LABELS: Readonly<Record<string, string>> = {
  'work-rhythm': 'Work',
  'family-warmth': 'Home',
  'reading-solitude': 'Pages',
  'missing-someone': 'Absence',
  'decision-fork': 'Choice',
  'love-intertwine': 'Closeness',
  'interrupted-effort': 'Friction',
  'recovery-return': 'Ease',
  'uncertainty-mist': 'Mist',
  'achievement-light': 'Pride',
};

const EXPERIENTIAL_STATE_LABELS: Readonly<Record<ExperientialState, string>> = {
  anger: 'Anger',
  shame: 'Shame',
  guilt: 'Guilt',
  pride: 'Pride',
  loneliness: 'Loneliness',
  boredom: 'Boredom',
  relief: 'Relief',
  tenderness: 'Tenderness',
  disappointment: 'Disappointment',
  envy: 'Envy',
  exasperation: 'Exasperation',
  contentment: 'Contentment',
  fatigue: 'Fatigue',
  ambivalence: 'Ambivalence',
  grief: 'Grief',
  anticipation: 'Anticipation',
  intimacy: 'Intimacy',
  focus: 'Focus',
  overwhelm: 'Overwhelm',
  awe: 'Awe',
  tension: 'Tension',
  stillness: 'Stillness',
};

const STATE_SHORT_LABELS: Readonly<Record<ExperientialState, string>> = {
  anger: 'Anger',
  shame: 'Shame',
  guilt: 'Guilt',
  pride: 'Pride',
  loneliness: 'Solitude',
  boredom: 'Drift',
  relief: 'Relief',
  tenderness: 'Warmth',
  disappointment: 'Letdown',
  envy: 'Envy',
  exasperation: 'Friction',
  contentment: 'Ease',
  fatigue: 'Rest',
  ambivalence: 'Tension',
  grief: 'Grief',
  anticipation: 'Spark',
  intimacy: 'Warmth',
  focus: 'Focus',
  overwhelm: 'Weight',
  awe: 'Wonder',
  tension: 'Tension',
  stillness: 'Stillness',
};

function getGreetingForHour(hour: number): string {
  if (hour < 12) {
    return 'Good morning.';
  }
  if (hour < 17) {
    return 'Good afternoon.';
  }
  return 'Good evening.';
}

function formatLongDate(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

function formatIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatArchiveDate(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  const now = new Date();
  const sameYear = parsed.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat(
    undefined,
    sameYear
      ? { month: 'long', day: 'numeric' }
      : { month: 'short', day: 'numeric', year: 'numeric' },
  ).format(parsed);
}

function formatPostcardDate(isoString: string): string {
  const parsed = new Date(isoString);
  const target = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  return new Intl.DateTimeFormat(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(target);
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function slugifyFilename(title: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'emotion-painting';
}

function toAmbientTint(color: string, alpha: number): string {
  const trimmed = color.trim();
  const hexMatch = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(trimmed);
  if (!hexMatch) {
    return trimmed;
  }
  let hex = hexMatch[1];
  if (hex.length === 3) {
    hex = hex
      .split('')
      .map((ch) => ch + ch)
      .join('');
  }
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function extractAmbientColors(analysis: EmotionAnalysis): [string, string] {
  const [leftHex, rightHex] = getEmotionAmbientColors(analysis);
  return [toAmbientTint(leftHex, 0.56), toAmbientTint(rightHex, 0.46)];
}

function getRegionAccentCssColor(emotion: EmotionId, pigmentId?: PigmentId): string {
  if (pigmentId) {
    const pigment = getPigment(pigmentId);
    if (pigment) {
      return `rgb(${pigment.previewRgb.r}, ${pigment.previewRgb.g}, ${pigment.previewRgb.b})`;
    }
  }
  return getEmotionSwatchColor(emotion);
}

function formatPrimaryFeelingLabel(analysis: EmotionAnalysis): string {
  if (analysis.primaryState && EXPERIENTIAL_STATE_LABELS[analysis.primaryState]) {
    return EXPERIENTIAL_STATE_LABELS[analysis.primaryState];
  }
  const firstState = analysis.states?.[0];
  if (firstState && EXPERIENTIAL_STATE_LABELS[firstState]) {
    return EXPERIENTIAL_STATE_LABELS[firstState];
  }
  return analysis.emotions[0]?.label ?? 'Reflection';
}

function makeShortGuideLabel(
  region: PaintedRegion,
  isReflectionLayer: boolean,
  usedLabels: Set<string>,
): string {
  const candidates: string[] = [];
  if (isReflectionLayer) {
    candidates.push('Reflection');
  }
  if (region.motif && MOTIF_SHORT_LABELS[region.motif]) {
    candidates.push(MOTIF_SHORT_LABELS[region.motif]);
  }
  const cleaned = region.headline.replace(/[,.:;!?]/g, ' ').replace(/\s+/g, ' ').trim();
  const words = cleaned
    .split(' ')
    .filter((word) => word.length > 2 && !SHORT_LABEL_STOPWORDS.has(word.toLowerCase()));
  if (words.length > 0) {
    const lastWord = words[words.length - 1];
    candidates.push(lastWord.charAt(0).toUpperCase() + lastWord.slice(1));
    const firstWord = words[0];
    candidates.push(firstWord.charAt(0).toUpperCase() + firstWord.slice(1));
  }
  if (STATE_SHORT_LABELS[region.state]) {
    candidates.push(STATE_SHORT_LABELS[region.state]);
  }
  for (const candidate of candidates) {
    if (candidate.length <= 10 && !usedLabels.has(candidate.toLowerCase())) {
      usedLabels.add(candidate.toLowerCase());
      return candidate;
    }
  }
  const fallback = candidates[0] ?? 'Moment';
  usedLabels.add(fallback.toLowerCase());
  return fallback;
}

function joinTranscript(base: string, finalBuf: string, interim: string): string {
  const parts = [base.trimEnd(), finalBuf.trim(), interim.trim()].filter(
    (part) => part.length > 0,
  );
  return parts.join(' ');
}

const PROTECTED_PERIOD = '\uE000';

function protectNonTerminalPeriods(text: string): string {
  return text
    .replace(/\b([ap])\.(m)\./gi, `$1${PROTECTED_PERIOD}$2${PROTECTED_PERIOD}`)
    .replace(/\b([a-z])\.([a-z])\./gi, `$1${PROTECTED_PERIOD}$2${PROTECTED_PERIOD}`)
    .replace(
      /\b(Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|approx|dept|est|fig|inc|ltd|no|vol)\./gi,
      `$1${PROTECTED_PERIOD}`,
    )
    .replace(/(\d)\.(\d)/g, `$1${PROTECTED_PERIOD}$2`);
}

function restoreProtectedPeriods(text: string): string {
  return text.replaceAll(PROTECTED_PERIOD, '.');
}

function extractUserSentences(text: string): string[] {
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  if (!cleaned) {
    return [];
  }
  const protectedText = protectNonTerminalPeriods(cleaned);
  const sentences = protectedText
    .split(/(?<=[.!?])\s+|\n+/)
    .map((part) => restoreProtectedPeriods(part).replace(/\s+/g, ' ').trim())
    .filter((part) => part.length > 0);
  if (sentences.length > 1) {
    return sentences.slice(0, 24);
  }
  const single = sentences[0] ?? cleaned.replace(/\s+/g, ' ').trim();
  const clauses = single
    .split(/;\s+|,\s+(?=(?:and|but|though|although|yet|so|while|then)\b)/i)
    .map((part) => part.trim())
    .filter((part) => part.length >= 8);
  return (clauses.length > 1 ? clauses : [single]).slice(0, 24);
}

function formatSnippetPreview(text: string, maxChars = 92): string {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  if (collapsed.length <= maxChars) {
    return collapsed;
  }
  const cut = collapsed.slice(0, maxChars).replace(/\s+\S*$/, '');
  return `${cut || collapsed.slice(0, maxChars)}...`;
}

function stripReflectionLayerMoments(analysis: EmotionAnalysis): EmotionAnalysis {
  const baseMoments = analysis.moments.filter((m) => !m.isReflectionLayer);
  if (baseMoments.length === analysis.moments.length || baseMoments.length === 0) {
    return analysis;
  }
  return {
    ...analysis,
    moments: baseMoments,
  };
}

function buildMicIcon(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const capsule = document.createElementNS(ns, 'rect');
  capsule.setAttribute('x', '9');
  capsule.setAttribute('y', '3');
  capsule.setAttribute('width', '6');
  capsule.setAttribute('height', '11');
  capsule.setAttribute('rx', '3');
  svg.appendChild(capsule);

  const arc = document.createElementNS(ns, 'path');
  arc.setAttribute('d', 'M6 11a6 6 0 0 0 12 0');
  svg.appendChild(arc);

  const stem = document.createElementNS(ns, 'path');
  stem.setAttribute('d', 'M12 17v4M9 21h6');
  svg.appendChild(stem);

  return svg;
}

function buildClearIcon(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.65');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const lineA = document.createElementNS(ns, 'path');
  lineA.setAttribute('d', 'M5.5 5.5L14.5 14.5');
  svg.appendChild(lineA);

  const lineB = document.createElementNS(ns, 'path');
  lineB.setAttribute('d', 'M14.5 5.5L5.5 14.5');
  svg.appendChild(lineB);

  return svg;
}

function buildPencilIcon(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(ns, 'path');
  path.setAttribute(
    'd',
    'M13.7 3.8a1.8 1.8 0 0 1 2.5 2.5L7.1 15.4 3.5 16.5l1.1-3.6 9.1-9.1z',
  );
  svg.appendChild(path);
  return svg;
}

interface HeardDisplayItem {
  regionId: string | null;
  emotion: EmotionId;
  headline: string;
  explanation: string;
  quote: string;
  pigmentId?: PigmentId;
  pigmentName?: string;
  visualRationale?: string;
  isReflectionLayer?: boolean;
}

interface JournalHistoryState {
  journalView: 'write' | 'painted';
  hasPainting?: boolean;
}

export function mountJournalApp(root: HTMLElement): () => void {
  const now = new Date();
  const greetingLine = getGreetingForHour(now.getHours());
  const dateDisplay = formatLongDate(now);
  const dateIso = formatIsoDate(now);

  root.replaceChildren();

  const ambientWash = document.createElement('div');
  ambientWash.className = 'ambient-wash';
  ambientWash.setAttribute('aria-hidden', 'true');
  root.appendChild(ambientWash);

  const main = document.createElement('main');
  main.className = 'journal-shell';
  root.appendChild(main);

  const column = document.createElement('div');
  column.className = 'journal-column';
  main.appendChild(column);

  // Header: italic date, greeting h1, concise prompt
  const header = document.createElement('header');
  header.className = 'journal-header';
  column.appendChild(header);

  const timeEl = document.createElement('time');
  timeEl.className = 'journal-date';
  timeEl.dateTime = dateIso;
  timeEl.textContent = dateDisplay;
  header.appendChild(timeEl);

  const h1 = document.createElement('h1');
  h1.className = 'journal-greeting';
  h1.id = 'journal-greeting';
  h1.append(
    document.createTextNode(greetingLine),
    document.createElement('br'),
    document.createTextNode('How was your day?'),
  );
  header.appendChild(h1);

  const promptEl = document.createElement('p');
  promptEl.className = 'journal-prompt';
  promptEl.id = 'journal-prompt';
  promptEl.textContent =
    "Ramble about it, the good parts and the messy parts. I'll listen for what you felt and paint it for you.";
  header.appendChild(promptEl);

  // Compact collapsed bar shown in immersive gallery view after painting
  const wordsSummaryBar = document.createElement('div');
  wordsSummaryBar.className = 'words-summary-bar';
  wordsSummaryBar.id = 'words-summary-bar';
  wordsSummaryBar.hidden = true;
  column.appendChild(wordsSummaryBar);

  const wordsPreview = document.createElement('p');
  wordsPreview.className = 'words-preview';
  wordsPreview.id = 'words-preview';
  wordsSummaryBar.appendChild(wordsPreview);

  const editWordsButton = document.createElement('button');
  editWordsButton.type = 'button';
  editWordsButton.id = 'edit-words-button';
  editWordsButton.className = 'quiet-action words-toggle-btn';
  editWordsButton.setAttribute('aria-expanded', 'false');
  editWordsButton.textContent = 'Edit your words';
  wordsSummaryBar.appendChild(editWordsButton);

  // Form & lined notebook textarea
  const form = document.createElement('form');
  form.className = 'journal-form';
  form.id = 'journal-form';
  form.noValidate = true;
  column.appendChild(form);

  const textareaLabel = document.createElement('label');
  textareaLabel.className = 'visually-hidden';
  textareaLabel.htmlFor = 'journal-entry';
  textareaLabel.textContent = 'Write about your day';
  form.appendChild(textareaLabel);

  const notebookWrap = document.createElement('div');
  notebookWrap.className = 'notebook-wrap';
  form.appendChild(notebookWrap);

  const textarea = document.createElement('textarea');
  textarea.id = 'journal-entry';
  textarea.name = 'entry';
  textarea.className = 'notebook-input';
  textarea.rows = 6;
  textarea.spellcheck = true;
  textarea.placeholder = 'Write whatever is on your mind today...';
  textarea.setAttribute('aria-describedby', 'journal-prompt form-hint');
  notebookWrap.appendChild(textarea);

  const clearTextButton = document.createElement('button');
  clearTextButton.type = 'button';
  clearTextButton.id = 'clear-text-button';
  clearTextButton.className = 'clear-text-button';
  clearTextButton.setAttribute('aria-label', 'Clear text');
  clearTextButton.title = 'Clear text';
  clearTextButton.tabIndex = -1;
  clearTextButton.setAttribute('aria-hidden', 'true');
  clearTextButton.appendChild(buildClearIcon());
  notebookWrap.appendChild(clearTextButton);

  const voiceButton = document.createElement('button');
  voiceButton.type = 'button';
  voiceButton.id = 'voice-button';
  voiceButton.className = 'voice-button';
  voiceButton.setAttribute('aria-pressed', 'false');
  voiceButton.setAttribute('aria-label', 'Dictate journal entry');
  voiceButton.hidden = true;
  voiceButton.appendChild(buildMicIcon());
  notebookWrap.appendChild(voiceButton);

  const clearUndoBar = document.createElement('div');
  clearUndoBar.id = 'clear-undo-bar';
  clearUndoBar.className = 'clear-undo-bar';
  clearUndoBar.hidden = true;
  form.appendChild(clearUndoBar);

  const clearUndoLabel = document.createElement('span');
  clearUndoLabel.className = 'clear-undo-label';
  clearUndoLabel.textContent = 'Text cleared \u00B7';
  clearUndoBar.appendChild(clearUndoLabel);

  const clearUndoButton = document.createElement('button');
  clearUndoButton.type = 'button';
  clearUndoButton.id = 'clear-undo-button';
  clearUndoButton.className = 'quiet-action clear-undo-btn';
  clearUndoButton.textContent = 'Undo';
  clearUndoBar.appendChild(clearUndoButton);

  const formHint = document.createElement('p');
  formHint.id = 'form-hint';
  formHint.className = 'form-hint';
  formHint.hidden = true;
  form.appendChild(formHint);

  const actionRow = document.createElement('div');
  actionRow.className = 'action-row';
  form.appendChild(actionRow);

  const paintButton = document.createElement('button');
  paintButton.type = 'submit';
  paintButton.id = 'paint-button';
  paintButton.className = 'plum-button';
  paintButton.textContent = 'Paint my day';
  actionRow.appendChild(paintButton);

  const exampleButton = document.createElement('button');
  exampleButton.type = 'button';
  exampleButton.id = 'example-button';
  exampleButton.className = 'quiet-action';
  exampleButton.textContent = 'or try an example day';
  actionRow.appendChild(exampleButton);

  // Gentle non-blocking Pre-Paint Clarifier panel (shown only when needsClarification === true)
  const clarifierPanel = document.createElement('section');
  clarifierPanel.className = 'clarifier-panel';
  clarifierPanel.id = 'prepaint-clarifier';
  clarifierPanel.setAttribute('aria-labelledby', 'clarifier-question');
  clarifierPanel.hidden = true;
  column.appendChild(clarifierPanel);

  const clarifierQuestion = document.createElement('p');
  clarifierQuestion.className = 'clarifier-question';
  clarifierQuestion.id = 'clarifier-question';
  clarifierPanel.appendChild(clarifierQuestion);

  const clarifierChoices = document.createElement('div');
  clarifierChoices.className = 'clarifier-choices';
  clarifierPanel.appendChild(clarifierChoices);

  for (const option of CLARIFIER_FEELING_OPTIONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'quiet-action clarifier-choice';
    btn.dataset.clarifierOption = option.id;
    btn.textContent = option.label;
    btn.addEventListener('click', () => {
      void finishClarification({
        emphasizedFeeling: option.feeling,
        clarificationNote: option.note,
      });
    });
    clarifierChoices.appendChild(btn);
  }

  const clarifierInputRow = document.createElement('div');
  clarifierInputRow.className = 'clarifier-input-row';
  clarifierPanel.appendChild(clarifierInputRow);

  const clarifierNoteInput = document.createElement('input');
  clarifierNoteInput.type = 'text';
  clarifierNoteInput.id = 'clarifier-note-input';
  clarifierNoteInput.className = 'inline-note-input';
  clarifierNoteInput.maxLength = 140;
  clarifierNoteInput.placeholder = 'Or add a few words...';
  clarifierNoteInput.setAttribute('aria-label', 'Optional note about what sat underneath today');
  clarifierInputRow.appendChild(clarifierNoteInput);

  const clarifierApplyBtn = document.createElement('button');
  clarifierApplyBtn.type = 'button';
  clarifierApplyBtn.id = 'clarifier-apply-btn';
  clarifierApplyBtn.className = 'quiet-action clarifier-apply-btn';
  clarifierApplyBtn.textContent = 'Paint with this';
  clarifierInputRow.appendChild(clarifierApplyBtn);

  const clarifierSkipBtn = document.createElement('button');
  clarifierSkipBtn.type = 'button';
  clarifierSkipBtn.id = 'clarifier-skip-btn';
  clarifierSkipBtn.className = 'quiet-action clarifier-skip-btn';
  clarifierSkipBtn.textContent = 'Paint as it is';
  clarifierInputRow.appendChild(clarifierSkipBtn);

  // Exhibit Stage: left watercolor canvas + right museum placard on desktop; stacked + guide on mobile
  const paintingStage = document.createElement('figure');
  paintingStage.className = 'painting-stage';
  paintingStage.id = 'painting-stage';
  column.appendChild(paintingStage);

  const exhibitGrid = document.createElement('div');
  exhibitGrid.className = 'exhibit-grid';
  exhibitGrid.id = 'exhibit-grid';
  paintingStage.appendChild(exhibitGrid);

  // Left pane: framed canvas + overlay hotspot pins + fixed-height status line + mobile Museum-Guide
  const artworkPane = document.createElement('div');
  artworkPane.className = 'artwork-pane';
  exhibitGrid.appendChild(artworkPane);

  const canvasFrame = document.createElement('div');
  canvasFrame.className = 'canvas-frame';
  canvasFrame.id = 'canvas-frame';
  canvasFrame.setAttribute('aria-busy', 'false');
  artworkPane.appendChild(canvasFrame);

  const canvas = document.createElement('canvas');
  canvas.id = 'painting-canvas';
  canvas.className = 'painting-canvas';
  canvas.width = 680;
  canvas.height = 510;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute(
    'aria-label',
    'Blank cold-press watercolor paper awaiting your journal entry',
  );
  canvasFrame.appendChild(canvas);

  // Lightweight HTML pin overlay (never part of canvas pixels or PNG exports)
  const canvasPinsLayer = document.createElement('div');
  canvasPinsLayer.className = 'canvas-pins';
  canvasPinsLayer.id = 'canvas-pins';
  canvasPinsLayer.hidden = true;
  canvasFrame.appendChild(canvasPinsLayer);

  // Fixed-height status & caption line below canvas (0px vertical shift across hover/pin states)
  const canvasStatusRow = document.createElement('div');
  canvasStatusRow.className = 'canvas-status-row';
  canvasStatusRow.id = 'canvas-status-row';
  canvasStatusRow.hidden = true;
  artworkPane.appendChild(canvasStatusRow);

  const canvasCaption = document.createElement('p');
  canvasCaption.className = 'canvas-caption';
  canvasCaption.id = 'canvas-caption';
  canvasStatusRow.appendChild(canvasCaption);

  const desktopClearPinButton = document.createElement('button');
  desktopClearPinButton.type = 'button';
  desktopClearPinButton.id = 'clear-spotlight-button';
  desktopClearPinButton.className = 'quiet-action canvas-clear-btn';
  desktopClearPinButton.textContent = 'Show full painting';
  desktopClearPinButton.tabIndex = -1;
  desktopClearPinButton.setAttribute('aria-hidden', 'true');
  canvasStatusRow.appendChild(desktopClearPinButton);

  // Mobile Museum-Guide Explorer (< 960px only via CSS): connected tab strip + active passage card
  const mobileGuide = document.createElement('div');
  mobileGuide.className = 'mobile-guide';
  mobileGuide.id = 'mobile-guide';
  mobileGuide.hidden = true;
  artworkPane.appendChild(mobileGuide);

  const mobileGuideTabs = document.createElement('div');
  mobileGuideTabs.className = 'guide-tabs';
  mobileGuideTabs.id = 'mobile-guide-tabs';
  mobileGuideTabs.setAttribute('role', 'tablist');
  mobileGuideTabs.setAttribute('aria-label', 'Explore painted regions');
  mobileGuide.appendChild(mobileGuideTabs);

  const mobileGuideCard = document.createElement('div');
  mobileGuideCard.className = 'mobile-guide-card';
  mobileGuideCard.id = 'mobile-guide-card';
  mobileGuideCard.setAttribute('role', 'region');
  mobileGuideCard.setAttribute('aria-label', 'Selected painting region');
  mobileGuideCard.hidden = true;
  mobileGuide.appendChild(mobileGuideCard);

  const mobileCardTop = document.createElement('div');
  mobileCardTop.className = 'mobile-guide-top';
  mobileGuideCard.appendChild(mobileCardTop);

  const mobileCardPigment = document.createElement('span');
  mobileCardPigment.className = 'mobile-guide-pigment';
  mobileCardTop.appendChild(mobileCardPigment);

  const mobileCardDot = document.createElement('span');
  mobileCardDot.className = 'pigment-dot';
  mobileCardDot.setAttribute('aria-hidden', 'true');
  mobileCardPigment.appendChild(mobileCardDot);

  const mobileCardPigmentName = document.createElement('span');
  mobileCardPigmentName.id = 'mobile-guide-pigment-name';
  mobileCardPigment.appendChild(mobileCardPigmentName);

  const mobileCardStep = document.createElement('span');
  mobileCardStep.className = 'mobile-guide-step';
  mobileCardStep.id = 'mobile-guide-step';
  mobileCardTop.appendChild(mobileCardStep);

  const mobileCardHeadline = document.createElement('p');
  mobileCardHeadline.className = 'mobile-guide-headline';
  mobileCardHeadline.id = 'mobile-guide-headline';
  mobileGuideCard.appendChild(mobileCardHeadline);

  const mobileCardQuote = document.createElement('p');
  mobileCardQuote.className = 'mobile-guide-quote';
  mobileCardQuote.id = 'mobile-guide-quote';
  mobileGuideCard.appendChild(mobileCardQuote);

  const mobileCardRationale = document.createElement('p');
  mobileCardRationale.className = 'mobile-guide-rationale';
  mobileCardRationale.id = 'mobile-guide-rationale';
  mobileGuideCard.appendChild(mobileCardRationale);

  const mobileCardNav = document.createElement('div');
  mobileCardNav.className = 'mobile-guide-nav';
  mobileGuideCard.appendChild(mobileCardNav);

  const mobileStepButtons = document.createElement('div');
  mobileStepButtons.className = 'mobile-guide-steps';
  mobileCardNav.appendChild(mobileStepButtons);

  const mobilePrevButton = document.createElement('button');
  mobilePrevButton.type = 'button';
  mobilePrevButton.id = 'mobile-guide-prev';
  mobilePrevButton.className = 'quiet-action mobile-guide-btn';
  mobilePrevButton.textContent = 'Previous';
  mobileStepButtons.appendChild(mobilePrevButton);

  const mobileNextButton = document.createElement('button');
  mobileNextButton.type = 'button';
  mobileNextButton.id = 'mobile-guide-next';
  mobileNextButton.className = 'quiet-action mobile-guide-btn';
  mobileNextButton.textContent = 'Next';
  mobileStepButtons.appendChild(mobileNextButton);

  const mobileFullViewButton = document.createElement('button');
  mobileFullViewButton.type = 'button';
  mobileFullViewButton.id = 'mobile-guide-full';
  mobileFullViewButton.className = 'quiet-action mobile-guide-btn';
  mobileFullViewButton.textContent = 'Full view';
  mobileCardNav.appendChild(mobileFullViewButton);

  // Right pane: Museum Placard (editable italic title, reflection, permanently mounted WHAT I HEARD)
  const placard = document.createElement('figcaption');
  placard.className = 'placard';
  placard.id = 'placard';
  placard.hidden = true;
  exhibitGrid.appendChild(placard);

  // Editable italic title
  const titleWrap = document.createElement('div');
  titleWrap.className = 'placard-title-wrap';
  placard.appendChild(titleWrap);

  const placardTitleHeading = document.createElement('h2');
  placardTitleHeading.className = 'placard-title';
  placardTitleHeading.id = 'placard-title';
  titleWrap.appendChild(placardTitleHeading);

  const titleEditButton = document.createElement('button');
  titleEditButton.type = 'button';
  titleEditButton.id = 'placard-title-btn';
  titleEditButton.className = 'placard-title-btn';
  placardTitleHeading.appendChild(titleEditButton);

  const titleTextSpan = document.createElement('span');
  titleTextSpan.id = 'placard-title-text';
  titleEditButton.appendChild(titleTextSpan);

  const titlePencilWrap = document.createElement('span');
  titlePencilWrap.className = 'placard-title-pencil';
  titlePencilWrap.setAttribute('aria-hidden', 'true');
  titlePencilWrap.appendChild(buildPencilIcon());
  titleEditButton.appendChild(titlePencilWrap);

  const titleInput = document.createElement('input');
  titleInput.type = 'text';
  titleInput.id = 'placard-title-input';
  titleInput.className = 'placard-title-input';
  titleInput.maxLength = 90;
  titleInput.setAttribute('aria-label', 'Edit painting title');
  titleInput.hidden = true;
  titleWrap.appendChild(titleInput);

  const placardReflection = document.createElement('p');
  placardReflection.className = 'placard-reflection';
  placardReflection.id = 'placard-reflection';
  placard.appendChild(placardReflection);

  const heardLabel = document.createElement('p');
  heardLabel.className = 'heard-label';
  heardLabel.id = 'heard-label';
  heardLabel.textContent = 'WHAT I HEARD';
  placard.appendChild(heardLabel);

  const heardList = document.createElement('ul');
  heardList.className = 'heard-list';
  heardList.id = 'heard-list';
  heardList.setAttribute('role', 'list');
  heardList.setAttribute('aria-labelledby', 'heard-label');
  placard.appendChild(heardList);

  // Unified lower exhibit footer below the 2-column stage
  const exhibitFooter = document.createElement('div');
  exhibitFooter.className = 'exhibit-footer';
  exhibitFooter.id = 'exhibit-footer';
  exhibitFooter.hidden = true;
  paintingStage.appendChild(exhibitFooter);

  // Quiet contemplative reflective question + dedicated response & layer composer
  const reflectionBlock = document.createElement('div');
  reflectionBlock.className = 'reflection-block';
  reflectionBlock.id = 'reflection-block';
  reflectionBlock.hidden = true;
  exhibitFooter.appendChild(reflectionBlock);

  const reflectiveQuestion = document.createElement('p');
  reflectiveQuestion.className = 'reflective-question';
  reflectiveQuestion.id = 'reflective-question';
  reflectionBlock.appendChild(reflectiveQuestion);

  const reflectionRespondBtn = document.createElement('button');
  reflectionRespondBtn.type = 'button';
  reflectionRespondBtn.id = 'reflection-respond-btn';
  reflectionRespondBtn.className = 'quiet-action reflection-respond-btn';
  reflectionRespondBtn.setAttribute('aria-expanded', 'false');
  reflectionRespondBtn.textContent = 'Respond to this question';
  reflectionBlock.appendChild(reflectionRespondBtn);

  const reflectionSavedView = document.createElement('div');
  reflectionSavedView.className = 'reflection-saved';
  reflectionSavedView.id = 'reflection-saved';
  reflectionSavedView.hidden = true;
  reflectionBlock.appendChild(reflectionSavedView);

  const reflectionSavedText = document.createElement('p');
  reflectionSavedText.className = 'reflection-saved-text';
  reflectionSavedText.id = 'reflection-saved-text';
  reflectionSavedView.appendChild(reflectionSavedText);

  const reflectionSavedActions = document.createElement('div');
  reflectionSavedActions.className = 'reflection-saved-actions';
  reflectionSavedView.appendChild(reflectionSavedActions);

  const reflectionLayeredNote = document.createElement('span');
  reflectionLayeredNote.className = 'reflection-layered-note';
  reflectionLayeredNote.id = 'reflection-layered-note';
  reflectionLayeredNote.textContent = 'Added as a watercolor layer';
  reflectionLayeredNote.hidden = true;
  reflectionSavedActions.appendChild(reflectionLayeredNote);

  const reflectionEditBtn = document.createElement('button');
  reflectionEditBtn.type = 'button';
  reflectionEditBtn.id = 'reflection-edit-btn';
  reflectionEditBtn.className = 'quiet-action';
  reflectionEditBtn.textContent = 'Edit response';
  reflectionSavedActions.appendChild(reflectionEditBtn);

  const reflectionUpgradeLayerBtn = document.createElement('button');
  reflectionUpgradeLayerBtn.type = 'button';
  reflectionUpgradeLayerBtn.id = 'reflection-upgrade-layer-btn';
  reflectionUpgradeLayerBtn.className = 'quiet-action reflection-layer-action';
  reflectionUpgradeLayerBtn.textContent = 'Add layer to painting';
  reflectionSavedActions.appendChild(reflectionUpgradeLayerBtn);

  const reflectionEditor = document.createElement('div');
  reflectionEditor.className = 'reflection-editor';
  reflectionEditor.id = 'reflection-editor';
  reflectionEditor.hidden = true;
  reflectionBlock.appendChild(reflectionEditor);

  const reflectionTextareaLabel = document.createElement('label');
  reflectionTextareaLabel.className = 'visually-hidden';
  reflectionTextareaLabel.htmlFor = 'reflection-answer-input';
  reflectionTextareaLabel.textContent = 'Your response to the reflection question';
  reflectionEditor.appendChild(reflectionTextareaLabel);

  const reflectionTextarea = document.createElement('textarea');
  reflectionTextarea.id = 'reflection-answer-input';
  reflectionTextarea.className = 'reflection-textarea';
  reflectionTextarea.rows = 3;
  reflectionTextarea.placeholder = 'Write a thought back to yourself...';
  reflectionEditor.appendChild(reflectionTextarea);

  const reflectionEditorHint = document.createElement('p');
  reflectionEditorHint.className = 'form-hint';
  reflectionEditorHint.id = 'reflection-editor-hint';
  reflectionEditorHint.hidden = true;
  reflectionEditor.appendChild(reflectionEditorHint);

  const reflectionEditorActions = document.createElement('div');
  reflectionEditorActions.className = 'reflection-editor-actions';
  reflectionEditor.appendChild(reflectionEditorActions);

  const reflectionSaveNoteBtn = document.createElement('button');
  reflectionSaveNoteBtn.type = 'button';
  reflectionSaveNoteBtn.id = 'reflection-save-btn';
  reflectionSaveNoteBtn.className = 'quiet-action reflection-primary-action';
  reflectionSaveNoteBtn.textContent = 'Save note';
  reflectionEditorActions.appendChild(reflectionSaveNoteBtn);

  const reflectionAddLayerBtn = document.createElement('button');
  reflectionAddLayerBtn.type = 'button';
  reflectionAddLayerBtn.id = 'reflection-layer-btn';
  reflectionAddLayerBtn.className = 'quiet-action reflection-layer-action';
  reflectionAddLayerBtn.textContent = 'Add layer to painting';
  reflectionEditorActions.appendChild(reflectionAddLayerBtn);

  const reflectionCancelBtn = document.createElement('button');
  reflectionCancelBtn.type = 'button';
  reflectionCancelBtn.id = 'reflection-cancel-btn';
  reflectionCancelBtn.className = 'quiet-action';
  reflectionCancelBtn.textContent = 'Cancel';
  reflectionEditorActions.appendChild(reflectionCancelBtn);

  // "Did I understand your day?" gentle artist correction
  const correctionSection = document.createElement('div');
  correctionSection.className = 'correction-section';
  correctionSection.id = 'correction-section';
  exhibitFooter.appendChild(correctionSection);

  const correctionRow = document.createElement('div');
  correctionRow.className = 'correction-row';
  correctionSection.appendChild(correctionRow);

  const correctionLabel = document.createElement('span');
  correctionLabel.className = 'correction-label';
  correctionLabel.textContent = 'Did I understand your day?';
  correctionRow.appendChild(correctionLabel);

  const correctionControls = document.createElement('div');
  correctionControls.className = 'correction-controls';
  correctionRow.appendChild(correctionControls);

  const yesRightButton = document.createElement('button');
  yesRightButton.type = 'button';
  yesRightButton.id = 'correction-yes';
  yesRightButton.className = 'quiet-action correction-choice';
  yesRightButton.setAttribute('aria-pressed', 'false');
  yesRightButton.textContent = 'Yes, this feels right';
  correctionControls.appendChild(yesRightButton);

  const toneButtons = new Map<ToneShift, HTMLButtonElement>();
  for (const choice of TONE_SHIFT_CHOICES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = `correction-${choice.id}`;
    btn.className = 'quiet-action correction-choice';
    btn.dataset.toneShift = choice.id;
    btn.setAttribute('aria-pressed', 'false');
    btn.textContent = choice.label;
    correctionControls.appendChild(btn);
    toneButtons.set(choice.id, btn);
  }

  const emphasizeToggleButton = document.createElement('button');
  emphasizeToggleButton.type = 'button';
  emphasizeToggleButton.id = 'correction-emphasize';
  emphasizeToggleButton.className = 'quiet-action correction-choice';
  emphasizeToggleButton.setAttribute('aria-expanded', 'false');
  emphasizeToggleButton.textContent = 'Emphasize a sentence';
  correctionControls.appendChild(emphasizeToggleButton);

  const resetCorrectionButton = document.createElement('button');
  resetCorrectionButton.type = 'button';
  resetCorrectionButton.id = 'correction-reset';
  resetCorrectionButton.className = 'quiet-action correction-reset';
  resetCorrectionButton.textContent = 'Reset lens';
  resetCorrectionButton.hidden = true;
  correctionControls.appendChild(resetCorrectionButton);

  const correctionAck = document.createElement('p');
  correctionAck.className = 'correction-ack';
  correctionAck.id = 'correction-ack';
  correctionAck.hidden = true;
  correctionSection.appendChild(correctionAck);

  const sentencePicker = document.createElement('ul');
  sentencePicker.className = 'sentence-picker';
  sentencePicker.id = 'sentence-picker';
  sentencePicker.setAttribute('role', 'list');
  sentencePicker.setAttribute('aria-label', 'Choose a sentence to emphasize');
  sentencePicker.hidden = true;
  correctionSection.appendChild(sentencePicker);

  // Step 2 after picking a sentence: "What did this moment make you feel?"
  const sentenceFeelingStep = document.createElement('div');
  sentenceFeelingStep.className = 'feeling-step';
  sentenceFeelingStep.id = 'sentence-feeling-step';
  sentenceFeelingStep.hidden = true;
  correctionSection.appendChild(sentenceFeelingStep);

  const feelingStepPrompt = document.createElement('p');
  feelingStepPrompt.className = 'feeling-step-prompt';
  feelingStepPrompt.textContent = 'What did this moment make you feel?';
  sentenceFeelingStep.appendChild(feelingStepPrompt);

  const feelingStepOptions = document.createElement('div');
  feelingStepOptions.className = 'feeling-step-options';
  sentenceFeelingStep.appendChild(feelingStepOptions);

  for (const option of MOMENT_FEELING_OPTIONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'quiet-action feeling-step-choice';
    btn.dataset.momentFeeling = option.id;
    btn.textContent = option.label;
    btn.addEventListener('click', () => {
      if (!pendingEmphasizedQuote) {
        return;
      }
      const chosenQuote = pendingEmphasizedQuote;
      isSentencePickerOpen = false;
      pendingEmphasizedQuote = null;
      void applyCorrection({
        toneShift: currentCorrection?.toneShift,
        emphasizedQuote: chosenQuote,
        emphasizedFeeling: option.feeling,
        clarificationNote: option.note,
      });
    });
    feelingStepOptions.appendChild(btn);
  }

  const feelingCustomRow = document.createElement('div');
  feelingCustomRow.className = 'feeling-custom-row';
  sentenceFeelingStep.appendChild(feelingCustomRow);

  const feelingCustomInput = document.createElement('input');
  feelingCustomInput.type = 'text';
  feelingCustomInput.id = 'feeling-custom-input';
  feelingCustomInput.className = 'inline-note-input';
  feelingCustomInput.maxLength = 120;
  feelingCustomInput.placeholder = 'Something else...';
  feelingCustomInput.setAttribute('aria-label', 'Describe what this moment made you feel');
  feelingCustomRow.appendChild(feelingCustomInput);

  const feelingCustomApplyBtn = document.createElement('button');
  feelingCustomApplyBtn.type = 'button';
  feelingCustomApplyBtn.id = 'feeling-custom-apply';
  feelingCustomApplyBtn.className = 'quiet-action feeling-custom-apply';
  feelingCustomApplyBtn.textContent = 'Repaint';
  feelingCustomRow.appendChild(feelingCustomApplyBtn);

  // Upgraded artwork action bar
  const placardActions = document.createElement('div');
  placardActions.className = 'placard-actions';
  exhibitFooter.appendChild(placardActions);

  const keepButton = document.createElement('button');
  keepButton.type = 'button';
  keepButton.id = 'keep-button';
  keepButton.className = 'plum-button';
  keepButton.setAttribute('aria-pressed', 'false');
  keepButton.textContent = 'Keep this day';
  placardActions.appendChild(keepButton);

  const secondaryActions = document.createElement('div');
  secondaryActions.className = 'placard-secondary-actions';
  placardActions.appendChild(secondaryActions);

  const downloadButton = document.createElement('button');
  downloadButton.type = 'button';
  downloadButton.id = 'download-button';
  downloadButton.className = 'quiet-action';
  downloadButton.textContent = 'download artwork';
  secondaryActions.appendChild(downloadButton);

  const postcardButton = document.createElement('button');
  postcardButton.type = 'button';
  postcardButton.id = 'postcard-button';
  postcardButton.className = 'quiet-action';
  postcardButton.textContent = 'dated postcard';
  secondaryActions.appendChild(postcardButton);

  const replayButton = document.createElement('button');
  replayButton.type = 'button';
  replayButton.id = 'replay-button';
  replayButton.className = 'quiet-action';
  replayButton.textContent = 'watch it paint again';
  secondaryActions.appendChild(replayButton);

  const anotherButton = document.createElement('button');
  anotherButton.type = 'button';
  anotherButton.id = 'another-button';
  anotherButton.className = 'quiet-action';
  anotherButton.textContent = 'write another day';
  secondaryActions.appendChild(anotherButton);

  // Lightweight inline confirmation bar before discarding an unkept painting
  const discardConfirm = document.createElement('div');
  discardConfirm.className = 'discard-confirm';
  discardConfirm.id = 'discard-confirm';
  discardConfirm.setAttribute('role', 'alertdialog');
  discardConfirm.setAttribute('aria-labelledby', 'discard-confirm-text');
  discardConfirm.hidden = true;
  exhibitFooter.appendChild(discardConfirm);

  const discardConfirmText = document.createElement('span');
  discardConfirmText.className = 'discard-confirm-text';
  discardConfirmText.id = 'discard-confirm-text';
  discardConfirmText.textContent = 'Discard this unkept painting?';
  discardConfirm.appendChild(discardConfirmText);

  const discardConfirmActions = document.createElement('div');
  discardConfirmActions.className = 'discard-confirm-actions';
  discardConfirm.appendChild(discardConfirmActions);

  const discardKeepButton = document.createElement('button');
  discardKeepButton.type = 'button';
  discardKeepButton.id = 'discard-keep-button';
  discardKeepButton.className = 'quiet-action discard-keep-btn';
  discardKeepButton.textContent = 'Keep it first';
  discardConfirmActions.appendChild(discardKeepButton);

  const discardProceedButton = document.createElement('button');
  discardProceedButton.type = 'button';
  discardProceedButton.id = 'discard-confirm-button';
  discardProceedButton.className = 'quiet-action discard-proceed-btn';
  discardProceedButton.textContent = 'Discard';
  discardConfirmActions.appendChild(discardProceedButton);

  const discardCancelButton = document.createElement('button');
  discardCancelButton.type = 'button';
  discardCancelButton.id = 'discard-cancel-button';
  discardCancelButton.className = 'quiet-action';
  discardCancelButton.textContent = 'Cancel';
  discardConfirmActions.appendChild(discardCancelButton);

  // Past Days archive below the fold: Gallery + Month calendar
  const gallerySection = document.createElement('section');
  gallerySection.className = 'gallery-section';
  gallerySection.id = 'gallery-section';
  gallerySection.hidden = true;
  main.appendChild(gallerySection);

  const galleryHeader = document.createElement('div');
  galleryHeader.className = 'gallery-header';
  gallerySection.appendChild(galleryHeader);

  const galleryHeading = document.createElement('h2');
  galleryHeading.className = 'gallery-heading';
  galleryHeading.id = 'gallery-heading';
  galleryHeading.textContent = 'Past days';
  galleryHeader.appendChild(galleryHeading);

  const tablist = document.createElement('div');
  tablist.className = 'segmented-tabs';
  tablist.setAttribute('role', 'tablist');
  tablist.setAttribute('aria-label', 'Past days view');
  galleryHeader.appendChild(tablist);

  const galleryTab = document.createElement('button');
  galleryTab.type = 'button';
  galleryTab.id = 'tab-gallery';
  galleryTab.className = 'segmented-tab';
  galleryTab.setAttribute('role', 'tab');
  galleryTab.setAttribute('aria-selected', 'true');
  galleryTab.tabIndex = 0;
  galleryTab.textContent = 'Gallery';
  tablist.appendChild(galleryTab);

  const calendarTab = document.createElement('button');
  calendarTab.type = 'button';
  calendarTab.id = 'tab-calendar';
  calendarTab.className = 'segmented-tab';
  calendarTab.setAttribute('role', 'tab');
  calendarTab.setAttribute('aria-selected', 'false');
  calendarTab.tabIndex = -1;
  calendarTab.textContent = 'Month calendar';
  tablist.appendChild(calendarTab);

  const galleryPanel = document.createElement('div');
  galleryPanel.id = 'panel-gallery';
  galleryPanel.setAttribute('role', 'tabpanel');
  galleryPanel.setAttribute('aria-labelledby', 'tab-gallery');
  gallerySection.appendChild(galleryPanel);

  const galleryGrid = document.createElement('ul');
  galleryGrid.className = 'gallery-grid';
  galleryGrid.id = 'gallery-grid';
  galleryGrid.setAttribute('role', 'list');
  galleryGrid.setAttribute('aria-labelledby', 'gallery-heading');
  galleryPanel.appendChild(galleryGrid);

  const calendarPanel = document.createElement('div');
  calendarPanel.id = 'panel-calendar';
  calendarPanel.setAttribute('role', 'tabpanel');
  calendarPanel.setAttribute('aria-labelledby', 'tab-calendar');
  calendarPanel.hidden = true;
  gallerySection.appendChild(calendarPanel);

  const calendarInner = document.createElement('div');
  calendarInner.className = 'calendar-wrap';
  calendarInner.id = 'calendar-wrap';
  calendarPanel.appendChild(calendarInner);

  // Understated Privacy, Backup & Opt-In Deeper AI Listening Footer
  const archiveFooter = document.createElement('footer');
  archiveFooter.className = 'archive-footer';
  archiveFooter.id = 'archive-footer';
  main.appendChild(archiveFooter);

  const archiveFooterRow = document.createElement('div');
  archiveFooterRow.className = 'archive-footer-row';
  archiveFooter.appendChild(archiveFooterRow);

  const privacyNote = document.createElement('p');
  privacyNote.className = 'privacy-note';
  privacyNote.id = 'privacy-note';
  archiveFooterRow.appendChild(privacyNote);

  const backupActions = document.createElement('div');
  backupActions.className = 'backup-actions';
  archiveFooterRow.appendChild(backupActions);

  const exportBackupButton = document.createElement('button');
  exportBackupButton.type = 'button';
  exportBackupButton.id = 'export-backup-button';
  exportBackupButton.className = 'quiet-action';
  exportBackupButton.textContent = 'Export backup (JSON)';
  backupActions.appendChild(exportBackupButton);

  const importBackupButton = document.createElement('button');
  importBackupButton.type = 'button';
  importBackupButton.id = 'import-backup-button';
  importBackupButton.className = 'quiet-action';
  importBackupButton.textContent = 'Import backup';
  backupActions.appendChild(importBackupButton);

  const aiSettingsToggle = document.createElement('button');
  aiSettingsToggle.type = 'button';
  aiSettingsToggle.id = 'ai-settings-toggle';
  aiSettingsToggle.className = 'quiet-action';
  aiSettingsToggle.setAttribute('aria-expanded', 'false');
  aiSettingsToggle.textContent = 'Deeper AI listening (off)';
  backupActions.appendChild(aiSettingsToggle);

  const importFileInput = document.createElement('input');
  importFileInput.type = 'file';
  importFileInput.id = 'import-backup-input';
  importFileInput.accept = 'application/json,.json';
  importFileInput.className = 'visually-hidden';
  importFileInput.setAttribute('aria-label', 'Import journal JSON backup');
  backupActions.appendChild(importFileInput);

  const backupStatus = document.createElement('p');
  backupStatus.className = 'backup-status';
  backupStatus.id = 'backup-status';
  backupStatus.hidden = true;
  archiveFooter.appendChild(backupStatus);

  // Expandable Opt-In Gemini AI Listening Drawer (strictly OFF by default)
  const aiDrawer = document.createElement('div');
  aiDrawer.className = 'ai-settings-drawer';
  aiDrawer.id = 'ai-settings-drawer';
  aiDrawer.hidden = true;
  archiveFooter.appendChild(aiDrawer);

  const aiToggleRow = document.createElement('div');
  aiToggleRow.className = 'ai-toggle-row';
  aiDrawer.appendChild(aiToggleRow);

  const aiEnabledCheckbox = document.createElement('input');
  aiEnabledCheckbox.type = 'checkbox';
  aiEnabledCheckbox.id = 'ai-enabled-checkbox';
  aiEnabledCheckbox.className = 'ai-checkbox';
  aiToggleRow.appendChild(aiEnabledCheckbox);

  const aiEnabledLabel = document.createElement('label');
  aiEnabledLabel.htmlFor = 'ai-enabled-checkbox';
  aiEnabledLabel.className = 'ai-checkbox-label';
  aiEnabledLabel.textContent = 'Use Gemini AI for deeper implicit reading (optional)';
  aiToggleRow.appendChild(aiEnabledLabel);

  const aiKeyField = document.createElement('div');
  aiKeyField.className = 'ai-key-field';
  aiDrawer.appendChild(aiKeyField);

  const aiKeyLabel = document.createElement('label');
  aiKeyLabel.htmlFor = 'ai-key-input';
  aiKeyLabel.className = 'ai-key-label';
  aiKeyLabel.textContent = 'Your Gemini API key (saved only in this browser)';
  aiKeyField.appendChild(aiKeyLabel);

  const aiKeyControls = document.createElement('div');
  aiKeyControls.className = 'ai-key-controls';
  aiKeyField.appendChild(aiKeyControls);

  const aiKeyInput = document.createElement('input');
  aiKeyInput.type = 'password';
  aiKeyInput.id = 'ai-key-input';
  aiKeyInput.className = 'inline-note-input ai-key-input';
  aiKeyInput.autocomplete = 'off';
  aiKeyInput.spellcheck = false;
  aiKeyInput.placeholder = 'Paste your Gemini API key...';
  aiKeyControls.appendChild(aiKeyInput);

  const aiSaveButton = document.createElement('button');
  aiSaveButton.type = 'button';
  aiSaveButton.id = 'ai-save-button';
  aiSaveButton.className = 'quiet-action ai-save-btn';
  aiSaveButton.textContent = 'Save';
  aiKeyControls.appendChild(aiSaveButton);

  const aiClearButton = document.createElement('button');
  aiClearButton.type = 'button';
  aiClearButton.id = 'ai-clear-button';
  aiClearButton.className = 'quiet-action';
  aiClearButton.textContent = 'Clear key';
  aiKeyControls.appendChild(aiClearButton);

  const aiDrawerHint = document.createElement('p');
  aiDrawerHint.className = 'ai-drawer-hint';
  aiDrawerHint.id = 'ai-drawer-hint';
  aiDrawerHint.textContent =
    'Off by default. When enabled, your journal text is sent directly from your browser to Google Gemini using your own key, with automatic local fallback if offline.';
  aiDrawer.appendChild(aiDrawerHint);

  // Single centralized polite live region
  const liveStatus = document.createElement('div');
  liveStatus.id = 'live-status';
  liveStatus.className = 'visually-hidden';
  liveStatus.setAttribute('aria-live', 'polite');
  liveStatus.setAttribute('aria-atomic', 'true');
  root.appendChild(liveStatus);

  // State
  let entries: JournalEntry[] = loadEntries();
  let aiSettings: AiListeningSettings = loadAiSettings();
  let isAiDrawerOpen = false;
  let activeRequestSeq = 0;

  let currentText = '';
  let currentAnalysis: EmotionAnalysis | null = null;
  let baseAnalysisBeforeReflection: EmotionAnalysis | null = null;
  let currentTextureSeedOffset = 0;
  let currentCustomTitle: string | undefined;
  let currentCorrection: ArtistCorrection | undefined;
  let currentReflectionAnswer: string | undefined;
  let currentReflectionLayered = false;
  let isEditingReflection = false;
  let currentEntryDateIso = new Date().toISOString();
  let activeEntryId: string | null = null;
  let isKept = false;
  let isPainting = false;
  let isListeningRemotely = false;
  let isImmersive = false;
  let isEditorExpanded = true;
  let isEditingTitle = false;
  let isSentencePickerOpen = false;
  let pendingEmphasizedQuote: string | null = null;
  let hasAcknowledgedUnderstanding = false;

  // Pre-paint clarifier state
  let pendingClarifyText: string | null = null;
  let pendingClarifyAnalysis: EmotionAnalysis | null = null;
  let clarifiedText: string | null = null;

  let currentPaintHandle: PaintHandle | null = null;
  let currentRegions: readonly PaintedRegion[] = [];
  let pinnedRegionId: string | null = null;
  let hoveredRegionId: string | null = null;
  let lastRenderedSpotlightId: string | null = null;
  let hoverClearTimer: number | null = null;

  let activeArchiveTab: 'gallery' | 'calendar' = 'gallery';
  const initialCalDate =
    entries.length > 0 && !Number.isNaN(Date.parse(entries[0].createdAt))
      ? new Date(entries[0].createdAt)
      : new Date();
  let calendarYear = initialCalDate.getFullYear();
  let calendarMonth = initialCalDate.getMonth();
  let calendarSelectedDateKey: string | null = null;

  let exampleCursor = 0;
  let announceTimer: number | null = null;
  let draftSaveTimer: number | null = null;
  let clearUndoTimer: number | null = null;
  let lastClearedText: string | null = null;
  let lastCanvasWidth = 0;

  let voiceBaseText = '';
  let voiceFinalBuffer = '';
  let voiceController: VoiceController | null = null;

  const isAiListeningActive = (): boolean =>
    Boolean(aiSettings.enabled && aiSettings.apiKey.trim().length > 0);

  const getCurrentHistoryView = (): JournalHistoryState | null => {
    const raw = window.history.state as Partial<JournalHistoryState> | null;
    if (raw && (raw.journalView === 'write' || raw.journalView === 'painted')) {
      return { journalView: raw.journalView, hasPainting: Boolean(raw.hasPainting) };
    }
    return null;
  };

  const pushHistoryView = (view: 'write' | 'painted', hasPainting: boolean): void => {
    try {
      const current = getCurrentHistoryView();
      if (current && current.journalView === view && Boolean(current.hasPainting) === hasPainting) {
        return;
      }
      window.history.pushState({ journalView: view, hasPainting } satisfies JournalHistoryState, '');
    } catch {
      // Ignore history restrictions in sandboxed environments.
    }
  };

  const replaceHistoryView = (view: 'write' | 'painted', hasPainting: boolean): void => {
    try {
      window.history.replaceState(
        { journalView: view, hasPainting } satisfies JournalHistoryState,
        '',
      );
    } catch {
      // Ignore history restrictions in sandboxed environments.
    }
  };

  const flushDraftSave = (): void => {
    if (draftSaveTimer !== null) {
      window.clearTimeout(draftSaveTimer);
      draftSaveTimer = null;
    }
    if (textarea.value.trim().length > 0) {
      saveDraft(textarea.value);
    } else {
      clearDraft();
    }
  };

  const scheduleDraftSave = (): void => {
    if (draftSaveTimer !== null) {
      window.clearTimeout(draftSaveTimer);
    }
    draftSaveTimer = window.setTimeout(() => {
      draftSaveTimer = null;
      if (textarea.value.trim().length > 0) {
        saveDraft(textarea.value);
      } else {
        clearDraft();
      }
    }, 120);
  };

  const hideDiscardConfirm = (): void => {
    discardConfirm.hidden = true;
  };

  const syncClearTextButton = (): void => {
    const hasText = textarea.value.length > 0;
    clearTextButton.classList.toggle('is-visible', hasText);
    clearTextButton.tabIndex = hasText ? 0 : -1;
    clearTextButton.setAttribute('aria-hidden', hasText ? 'false' : 'true');
  };

  const hideClearUndo = (): void => {
    if (clearUndoTimer !== null) {
      window.clearTimeout(clearUndoTimer);
      clearUndoTimer = null;
    }
    lastClearedText = null;
    clearUndoBar.hidden = true;
  };

  const hideClarifier = (): void => {
    pendingClarifyText = null;
    pendingClarifyAnalysis = null;
    clarifierPanel.hidden = true;
    clarifierNoteInput.value = '';
  };

  const getDisplayTitle = (): string => {
    if (currentCustomTitle && currentCustomTitle.trim().length > 0) {
      return currentCustomTitle.trim();
    }
    return currentAnalysis?.title ?? 'Untitled Day';
  };

  const announce = (message: string): void => {
    if (announceTimer !== null) {
      window.clearTimeout(announceTimer);
    }
    liveStatus.textContent = '';
    announceTimer = window.setTimeout(() => {
      liveStatus.textContent = message;
      announceTimer = null;
    }, 60);
  };

  const cancelHoverClearTimer = (): void => {
    if (hoverClearTimer !== null) {
      window.clearTimeout(hoverClearTimer);
      hoverClearTimer = null;
    }
  };

  const setFormHint = (message: string | null): void => {
    if (message) {
      formHint.textContent = message;
      formHint.hidden = false;
    } else {
      formHint.textContent = '';
      formHint.hidden = true;
    }
  };

  const setBackupStatus = (message: string | null): void => {
    if (message) {
      backupStatus.textContent = message;
      backupStatus.hidden = false;
    } else {
      backupStatus.textContent = '';
      backupStatus.hidden = true;
    }
  };

  const syncPrivacyAndAiUi = (): void => {
    const active = isAiListeningActive();
    privacyNote.textContent = active
      ? 'Optional Gemini AI listening is on; entries are sent directly to Google Gemini using your own API key.'
      : 'Stored privately in your browser only. Nothing leaves your device.';
    aiSettingsToggle.textContent = active
      ? 'Deeper AI listening (on)'
      : 'Deeper AI listening (off)';
    aiSettingsToggle.setAttribute('aria-expanded', isAiDrawerOpen ? 'true' : 'false');
    aiSettingsToggle.classList.toggle('is-active', active || isAiDrawerOpen);
    aiDrawer.hidden = !isAiDrawerOpen;
    aiEnabledCheckbox.checked = aiSettings.enabled;
    aiKeyInput.value = aiSettings.apiKey;
    exportBackupButton.hidden = entries.length === 0;
  };

  const setAmbientForAnalysis = (analysis: EmotionAnalysis | null): void => {
    if (!analysis) {
      document.documentElement.style.setProperty('--ambient-left', DEFAULT_AMBIENT_LEFT);
      document.documentElement.style.setProperty('--ambient-right', DEFAULT_AMBIENT_RIGHT);
      ambientWash.classList.remove('is-painted');
      return;
    }
    const [left, right] = extractAmbientColors(analysis);
    document.documentElement.style.setProperty('--ambient-left', left);
    document.documentElement.style.setProperty('--ambient-right', right);
    ambientWash.classList.add('is-painted');
  };

  const syncImmersiveLayout = (): void => {
    column.classList.toggle('is-immersive', isImmersive);
    if (!isImmersive) {
      wordsSummaryBar.hidden = true;
      form.hidden = false;
      promptEl.hidden = false;
      return;
    }

    wordsSummaryBar.hidden = false;
    wordsPreview.textContent = `\u201C${formatSnippetPreview(currentText)}\u201D`;
    form.hidden = !isEditorExpanded;
    promptEl.hidden = !isEditorExpanded;
    editWordsButton.setAttribute('aria-expanded', isEditorExpanded ? 'true' : 'false');
    editWordsButton.textContent = isEditorExpanded ? 'Hide words' : 'Edit your words';
  };

  const updateKeepButtonUi = (): void => {
    if (isKept) {
      keepButton.textContent = 'Kept in your journal';
      keepButton.classList.add('is-kept');
      keepButton.setAttribute('aria-pressed', 'true');
    } else {
      keepButton.textContent = 'Keep this day';
      keepButton.classList.remove('is-kept');
      keepButton.setAttribute('aria-pressed', 'false');
    }
  };

  const updateTitleDisplay = (): void => {
    const title = getDisplayTitle();
    titleTextSpan.textContent = title;
    titleEditButton.setAttribute('aria-label', `Edit painting title: ${title}`);
    titleInput.value = title;
  };

  const updateReflectionResponseUi = (): void => {
    const questionText = currentAnalysis?.reflectiveQuestion?.trim() ?? '';
    if (!questionText) {
      reflectionBlock.hidden = true;
      return;
    }

    reflectionBlock.hidden = false;
    reflectiveQuestion.textContent = questionText;

    const hasSaved = Boolean(currentReflectionAnswer && currentReflectionAnswer.trim().length > 0);

    if (isEditingReflection) {
      reflectionRespondBtn.hidden = true;
      reflectionRespondBtn.setAttribute('aria-expanded', 'true');
      reflectionSavedView.hidden = true;
      reflectionEditor.hidden = false;
      reflectionEditorHint.hidden = true;
      reflectionAddLayerBtn.textContent = currentReflectionLayered
        ? 'Update painting layer'
        : 'Add layer to painting';
      return;
    }

    reflectionEditor.hidden = true;
    reflectionEditorHint.hidden = true;

    if (hasSaved && currentReflectionAnswer) {
      reflectionRespondBtn.hidden = true;
      reflectionRespondBtn.setAttribute('aria-expanded', 'false');
      reflectionSavedView.hidden = false;
      reflectionSavedText.textContent = `\u201C${currentReflectionAnswer}\u201D`;
      reflectionLayeredNote.hidden = !currentReflectionLayered;
      reflectionUpgradeLayerBtn.hidden = currentReflectionLayered;
    } else {
      reflectionRespondBtn.hidden = false;
      reflectionRespondBtn.setAttribute('aria-expanded', 'false');
      reflectionSavedView.hidden = true;
    }
  };

  const updateCorrectionUi = (): void => {
    const activeTone = currentCorrection?.toneShift;
    for (const [tone, btn] of toneButtons.entries()) {
      const active = activeTone === tone;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.classList.toggle('is-active', active);
    }

    yesRightButton.setAttribute('aria-pressed', hasAcknowledgedUnderstanding ? 'true' : 'false');
    yesRightButton.classList.toggle('is-active', hasAcknowledgedUnderstanding);

    const hasCorrection = Boolean(
      currentCorrection?.toneShift ||
        currentCorrection?.emphasizedQuote ||
        currentCorrection?.emphasizedFeeling ||
        currentCorrection?.clarificationNote,
    );
    resetCorrectionButton.hidden = !hasCorrection;

    emphasizeToggleButton.setAttribute(
      'aria-expanded',
      isSentencePickerOpen ? 'true' : 'false',
    );
    emphasizeToggleButton.classList.toggle(
      'is-active',
      Boolean(currentCorrection?.emphasizedQuote),
    );

    if (hasAcknowledgedUnderstanding) {
      correctionAck.textContent = 'Glad it resonated with your day.';
      correctionAck.hidden = false;
    } else if (currentCorrection?.emphasizedQuote) {
      const feelingNote = currentCorrection.emphasizedFeeling
        ? ` as ${EXPERIENTIAL_STATE_LABELS[currentCorrection.emphasizedFeeling].toLowerCase()}`
        : currentCorrection.clarificationNote
          ? ` as ${currentCorrection.clarificationNote}`
          : '';
      correctionAck.textContent = `Centering \u201C${formatSnippetPreview(currentCorrection.emphasizedQuote, 64)}\u201D${feelingNote}.`;
      correctionAck.hidden = false;
    } else if (currentCorrection?.emphasizedFeeling || currentCorrection?.clarificationNote) {
      const label = currentCorrection.emphasizedFeeling
        ? EXPERIENTIAL_STATE_LABELS[currentCorrection.emphasizedFeeling].toLowerCase()
        : currentCorrection.clarificationNote;
      correctionAck.textContent = `Listening closer for ${label}.`;
      correctionAck.hidden = false;
    } else {
      correctionAck.textContent = '';
      correctionAck.hidden = true;
    }

    if (!isSentencePickerOpen || !currentText) {
      sentencePicker.hidden = true;
      sentencePicker.replaceChildren();
      sentenceFeelingStep.hidden = true;
      pendingEmphasizedQuote = null;
      return;
    }

    const sentences = extractUserSentences(currentText);
    sentencePicker.replaceChildren();
    sentencePicker.hidden = sentences.length === 0;

    for (const sentence of sentences) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sentence-option';
      const selected =
        pendingEmphasizedQuote === sentence ||
        (pendingEmphasizedQuote === null && currentCorrection?.emphasizedQuote === sentence);
      btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
      btn.classList.toggle('is-selected', selected);
      btn.textContent = `\u201C${sentence}\u201D`;
      btn.addEventListener('click', () => {
        pendingEmphasizedQuote = pendingEmphasizedQuote === sentence ? null : sentence;
        feelingCustomInput.value = '';
        updateCorrectionUi();
        if (pendingEmphasizedQuote) {
          const firstFeeling =
            sentenceFeelingStep.querySelector<HTMLButtonElement>('.feeling-step-choice');
          firstFeeling?.focus();
        }
      });
      li.appendChild(btn);
      sentencePicker.appendChild(li);
    }

    sentenceFeelingStep.hidden = !pendingEmphasizedQuote;
  };

  const syncRegionSpotlightUi = (): void => {
    const effectiveId = pinnedRegionId ?? hoveredRegionId;

    if (currentPaintHandle && !isPainting && effectiveId !== lastRenderedSpotlightId) {
      lastRenderedSpotlightId = effectiveId;
      currentPaintHandle.setSpotlightRegion(effectiveId);
    }

    const activeIndex =
      effectiveId !== null
        ? currentRegions.findIndex((region) => region.id === effectiveId)
        : -1;
    const activeRegion = activeIndex >= 0 ? currentRegions[activeIndex] : null;

    const pinnedIndex =
      pinnedRegionId !== null
        ? currentRegions.findIndex((region) => region.id === pinnedRegionId)
        : -1;
    const pinnedRegion = pinnedIndex >= 0 ? currentRegions[pinnedIndex] : null;

    // 1. Update right-side WHAT I HEARD rows purely visually (0px layout shift!)
    heardList.classList.toggle('has-spotlight', effectiveId !== null && !isPainting);
    const triggerButtons = heardList.querySelectorAll<HTMLButtonElement>('.heard-trigger');
    triggerButtons.forEach((btn) => {
      const id = btn.dataset.regionId || null;
      const isActive = id !== null && id === effectiveId && !isPainting;
      const isPinned = id !== null && id === pinnedRegionId;
      btn.classList.toggle('is-spotlighted', isActive);
      btn.setAttribute('aria-pressed', isPinned ? 'true' : 'false');
    });

    // 2. Update canvas overlay hotspot pins
    canvasFrame.classList.toggle('has-pin-selection', pinnedRegionId !== null);
    const pinButtons = canvasPinsLayer.querySelectorAll<HTMLButtonElement>('.canvas-pin');
    pinButtons.forEach((pin) => {
      const id = pin.dataset.regionId || null;
      const isActive = id !== null && id === effectiveId && !isPainting;
      const isPinned = id !== null && id === pinnedRegionId;
      pin.classList.toggle('is-active', isActive);
      pin.classList.toggle('is-pinned', isPinned);
      pin.setAttribute('aria-pressed', isPinned ? 'true' : 'false');
    });

    // 3. Update fixed-height caption row beneath canvas (never changes height!)
    if (!isPainting && currentRegions.length > 0) {
      canvasStatusRow.hidden = false;
      canvasCaption.classList.remove('is-live-quote');
      if (pinnedRegion) {
        canvasCaption.textContent = `Pinned \u00B7 ${pinnedRegion.headline}`;
      } else if (activeRegion) {
        canvasCaption.textContent = `${activeRegion.headline} \u00B7 click to pin`;
      } else {
        canvasCaption.textContent = 'Hover or click a painted region to explore';
      }

      const showClear = pinnedRegionId !== null;
      desktopClearPinButton.classList.toggle('is-visible', showClear);
      desktopClearPinButton.tabIndex = showClear ? 0 : -1;
      desktopClearPinButton.setAttribute('aria-hidden', showClear ? 'false' : 'true');
    }

    // 4. Sync mobile Museum-Guide tab strip and active passage guide card
    const guideTabButtons = mobileGuideTabs.querySelectorAll<HTMLButtonElement>('.guide-tab');
    guideTabButtons.forEach((tab) => {
      const tabRegionId = tab.dataset.regionId || null;
      const selected = tabRegionId === pinnedRegionId;
      tab.setAttribute('aria-selected', selected ? 'true' : 'false');
      tab.tabIndex = selected ? 0 : -1;
    });

    if (pinnedRegion && !isPainting) {
      mobileCardDot.style.backgroundColor = getRegionAccentCssColor(
        pinnedRegion.emotion,
        pinnedRegion.pigmentId,
      );
      mobileCardPigmentName.textContent = pinnedRegion.pigmentName;
      mobileCardStep.textContent = `${pinnedIndex + 1} of ${currentRegions.length}`;
      mobileCardHeadline.textContent = pinnedRegion.headline;
      mobileCardQuote.textContent = pinnedRegion.quote
        ? `\u201C${pinnedRegion.quote}\u201D`
        : '';
      mobileCardQuote.hidden = !pinnedRegion.quote;
      mobileCardRationale.textContent = pinnedRegion.visualRationale;
      mobilePrevButton.hidden = currentRegions.length <= 1;
      mobileNextButton.hidden = currentRegions.length <= 1;
      mobileGuideCard.hidden = false;
    } else {
      mobileGuideCard.hidden = true;
    }
  };

  const setHoveredRegion = (nextId: string | null): void => {
    if (isPainting || pinnedRegionId !== null) {
      return;
    }
    if (nextId !== null) {
      cancelHoverClearTimer();
      if (hoveredRegionId !== nextId) {
        hoveredRegionId = nextId;
        syncRegionSpotlightUi();
      }
      return;
    }

    if (hoveredRegionId === null || hoverClearTimer !== null) {
      return;
    }
    hoverClearTimer = window.setTimeout(() => {
      hoverClearTimer = null;
      if (pinnedRegionId === null && hoveredRegionId !== null) {
        hoveredRegionId = null;
        syncRegionSpotlightUi();
      }
    }, HOVER_EXIT_DEBOUNCE_MS);
  };

  const clearSpotlight = (announceChange = false): void => {
    cancelHoverClearTimer();
    if (pinnedRegionId === null && hoveredRegionId === null) {
      return;
    }
    pinnedRegionId = null;
    hoveredRegionId = null;
    syncRegionSpotlightUi();
    if (announceChange) {
      announce('Showing full painting.');
    }
  };

  const selectPinnedRegion = (region: PaintedRegion | null, announceChange = true): void => {
    cancelHoverClearTimer();
    if (isPainting && currentPaintHandle) {
      currentPaintHandle.finishNow();
    }
    hoveredRegionId = null;
    pinnedRegionId = region ? region.id : null;
    syncRegionSpotlightUi();

    if (announceChange) {
      if (region) {
        announce(`Spotlighting ${region.headline}. ${region.visualRationale}`);
      } else {
        announce('Showing full painting.');
      }
    }
  };

  const toggleRegionPin = (region: PaintedRegion): void => {
    if (pinnedRegionId === region.id) {
      selectPinnedRegion(null, true);
    } else {
      selectPinnedRegion(region, true);
    }
  };

  const renderCanvasPinsAndMobileGuide = (
    analysis: EmotionAnalysis,
    regions: readonly PaintedRegion[],
  ): void => {
    canvasPinsLayer.replaceChildren();
    mobileGuideTabs.replaceChildren();

    if (regions.length === 0) {
      canvasPinsLayer.hidden = true;
      mobileGuide.hidden = true;
      mobileGuideCard.hidden = true;
      return;
    }

    canvasPinsLayer.hidden = false;
    mobileGuide.hidden = false;

    // Full view tab in mobile Museum-Guide
    const fullTab = document.createElement('button');
    fullTab.type = 'button';
    fullTab.className = 'guide-tab';
    fullTab.id = 'guide-tab-full';
    fullTab.setAttribute('role', 'tab');
    fullTab.setAttribute('aria-selected', 'true');
    fullTab.tabIndex = 0;
    fullTab.dataset.regionId = '';
    fullTab.textContent = 'Full view';
    fullTab.addEventListener('click', () => {
      selectPinnedRegion(null, true);
    });
    mobileGuideTabs.appendChild(fullTab);

    const usedLabels = new Set<string>();
    const reflectionMomentIds = new Set(
      analysis.moments.filter((m) => m.isReflectionLayer).map((m) => m.id),
    );

    // Deterministic gentle de-overlap pass so concentric regions (e.g. embrace) never stack pins
    const pinCoords = regions.map((region) => ({
      x: Math.max(10, Math.min(90, region.bounds.cx * 100)),
      y: Math.max(12, Math.min(88, region.bounds.cy * 100)),
    }));
    const minDist = 11.5;
    for (let iter = 0; iter < 12; iter += 1) {
      let moved = false;
      for (let i = 0; i < pinCoords.length; i += 1) {
        for (let j = i + 1; j < pinCoords.length; j += 1) {
          const dx = pinCoords[j].x - pinCoords[i].x;
          const dy = (pinCoords[j].y - pinCoords[i].y) * 0.75;
          const dist = Math.hypot(dx, dy);
          if (dist < minDist) {
            const angle =
              dist > 0.25
                ? Math.atan2(dy, dx)
                : ((i + j) * 2.09439510239 - Math.PI / 2);
            const push = (minDist - dist) * 0.55;
            const px = Math.cos(angle) * push;
            const py = (Math.sin(angle) * push) / 0.75;
            pinCoords[i].x = Math.max(10, Math.min(90, pinCoords[i].x - px));
            pinCoords[i].y = Math.max(12, Math.min(88, pinCoords[i].y - py));
            pinCoords[j].x = Math.max(10, Math.min(90, pinCoords[j].x + px));
            pinCoords[j].y = Math.max(12, Math.min(88, pinCoords[j].y + py));
            moved = true;
          }
        }
      }
      if (!moved) {
        break;
      }
    }

    regions.forEach((region, index) => {
      const accentColor = getRegionAccentCssColor(region.emotion, region.pigmentId);
      const stepNum = index + 1;
      const isReflection = reflectionMomentIds.has(region.momentId);

      // Subtle HTML overlay pin positioned over the region's visual center
      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'canvas-pin';
      pin.dataset.regionId = region.id;
      pin.setAttribute('aria-pressed', 'false');
      pin.setAttribute('aria-label', `Explore region ${stepNum}: ${region.headline}`);
      const coord = pinCoords[index];
      pin.style.left = `${coord.x.toFixed(1)}%`;
      pin.style.top = `${coord.y.toFixed(1)}%`;
      pin.style.setProperty('--pin-color', accentColor);

      const pinRing = document.createElement('span');
      pinRing.className = 'canvas-pin-ring';
      pinRing.setAttribute('aria-hidden', 'true');
      pinRing.textContent = String(stepNum);
      pin.appendChild(pinRing);

      pin.addEventListener('click', (event) => {
        event.stopPropagation();
        toggleRegionPin(region);
      });
      pin.addEventListener('pointerenter', (event) => {
        if (event.pointerType === 'mouse') {
          setHoveredRegion(region.id);
        }
      });
      pin.addEventListener('focus', () => {
        if (pinnedRegionId === null) {
          setHoveredRegion(region.id);
        }
      });
      pin.addEventListener('blur', () => {
        if (pinnedRegionId === null) {
          setHoveredRegion(null);
        }
      });
      canvasPinsLayer.appendChild(pin);

      // Mobile Museum-Guide region tab
      const regionTab = document.createElement('button');
      regionTab.type = 'button';
      regionTab.className = 'guide-tab';
      regionTab.id = `guide-tab-${stepNum}`;
      regionTab.setAttribute('role', 'tab');
      regionTab.setAttribute('aria-selected', 'false');
      regionTab.tabIndex = -1;
      regionTab.dataset.regionId = region.id;

      const dot = document.createElement('span');
      dot.className = 'pigment-dot';
      dot.setAttribute('aria-hidden', 'true');
      dot.style.backgroundColor = accentColor;
      regionTab.appendChild(dot);

      const labelSpan = document.createElement('span');
      labelSpan.textContent = `${stepNum} \u00B7 ${makeShortGuideLabel(region, isReflection, usedLabels)}`;
      regionTab.appendChild(labelSpan);

      regionTab.addEventListener('click', () => {
        selectPinnedRegion(region, true);
      });
      mobileGuideTabs.appendChild(regionTab);
    });
  };

  const buildHeardDisplayItems = (
    analysis: EmotionAnalysis,
    regions: readonly PaintedRegion[],
  ): HeardDisplayItem[] => {
    const reflectionMomentIds = new Set(
      analysis.moments.filter((m) => m.isReflectionLayer).map((m) => m.id),
    );
    if (regions.length > 0) {
      return regions.map((region) => ({
        regionId: region.id,
        emotion: region.emotion,
        headline: region.headline,
        explanation: region.explanation,
        quote: region.quote,
        pigmentId: region.pigmentId,
        pigmentName: region.pigmentName,
        visualRationale: region.visualRationale,
        isReflectionLayer: reflectionMomentIds.has(region.momentId),
      }));
    }
    if (analysis.moments && analysis.moments.length > 0) {
      return analysis.moments.map((moment) => ({
        regionId: null,
        emotion: moment.emotion,
        headline: moment.headline,
        explanation: moment.explanation,
        quote: moment.quote,
        isReflectionLayer: Boolean(moment.isReflectionLayer),
      }));
    }
    return analysis.emotions.map((score) => ({
      regionId: null,
      emotion: score.id,
      headline: score.headline || score.label,
      explanation: score.explanation,
      quote: score.quote ?? '',
    }));
  };

  const renderHeardItems = (
    analysis: EmotionAnalysis,
    regions: readonly PaintedRegion[],
    textureSeedOffset: number,
  ): void => {
    heardList.replaceChildren();
    const items = buildHeardDisplayItems(analysis, regions);

    items.forEach((item, index) => {
      const accentColor = getRegionAccentCssColor(item.emotion, item.pigmentId);

      const li = document.createElement('li');
      li.className = 'heard-item';

      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'heard-trigger';
      trigger.style.setProperty('--row-pigment', accentColor);
      if (item.regionId) {
        trigger.dataset.regionId = item.regionId;
      }
      if (item.isReflectionLayer) {
        trigger.dataset.reflectionLayer = 'true';
      }
      trigger.setAttribute('aria-pressed', 'false');
      li.appendChild(trigger);

      const swatchCanvas = document.createElement('canvas');
      swatchCanvas.className = 'heard-swatch';
      swatchCanvas.width = 44;
      swatchCanvas.height = 44;
      swatchCanvas.setAttribute('aria-hidden', 'true');
      trigger.appendChild(swatchCanvas);

      const copy = document.createElement('span');
      copy.className = 'heard-copy';

      const headline = document.createElement('span');
      headline.className = 'heard-headline';
      headline.textContent = item.headline;
      copy.appendChild(headline);

      if (item.isReflectionLayer) {
        const layerNote = document.createElement('span');
        layerNote.className = 'heard-layer-origin';
        layerNote.textContent = 'Added from your reflection';
        copy.appendChild(layerNote);
      }

      if (item.explanation) {
        const explanation = document.createElement('span');
        explanation.className = 'heard-explanation';
        explanation.textContent = item.explanation;
        copy.appendChild(explanation);
      }

      const trimmedQuote = item.quote.trim();
      if (trimmedQuote) {
        const quote = document.createElement('span');
        quote.className = 'heard-quote';
        quote.textContent = `\u201C${trimmedQuote}\u201D`;
        copy.appendChild(quote);
      }

      if (item.pigmentName || item.visualRationale) {
        const rationaleRow = document.createElement('span');
        rationaleRow.className = 'heard-rationale';

        if (item.pigmentName) {
          const pigmentNameSpan = document.createElement('span');
          pigmentNameSpan.className = 'heard-pigment-name';
          pigmentNameSpan.textContent = item.pigmentName;
          rationaleRow.appendChild(pigmentNameSpan);
        }

        if (item.pigmentName && item.visualRationale) {
          rationaleRow.appendChild(document.createTextNode(' \u00B7 '));
        }

        if (item.visualRationale) {
          const rationaleText = document.createElement('span');
          rationaleText.textContent = item.visualRationale;
          rationaleRow.appendChild(rationaleText);
        }

        copy.appendChild(rationaleRow);
      }

      trigger.appendChild(copy);
      heardList.appendChild(li);

      renderEmotionSwatch(
        swatchCanvas,
        item.emotion,
        analysis.seed + textureSeedOffset,
        index,
        item.pigmentId,
      );

      if (item.regionId) {
        const matchedRegion = regions.find((r) => r.id === item.regionId) ?? null;
        if (matchedRegion) {
          trigger.addEventListener('click', () => {
            const wasPinned = pinnedRegionId === matchedRegion.id;
            toggleRegionPin(matchedRegion);
            if (!wasPinned && window.innerWidth < 960) {
              paintingStage.scrollIntoView({
                behavior: prefersReducedMotion() ? 'auto' : 'smooth',
                block: 'start',
              });
            }
          });
          trigger.addEventListener('pointerenter', (ev) => {
            if (ev.pointerType === 'mouse') {
              setHoveredRegion(matchedRegion.id);
            }
          });
          trigger.addEventListener('pointerleave', (ev) => {
            if (ev.pointerType === 'mouse') {
              setHoveredRegion(null);
            }
          });
          trigger.addEventListener('focus', () => {
            if (pinnedRegionId === null) {
              setHoveredRegion(matchedRegion.id);
            }
          });
          trigger.addEventListener('blur', () => {
            if (pinnedRegionId === null) {
              setHoveredRegion(null);
            }
          });
        }
      }
    });
  };

  const updatePlacard = (
    analysis: EmotionAnalysis,
    regions: readonly PaintedRegion[],
    textureSeedOffset: number,
    animateReveal: boolean,
  ): void => {
    updateTitleDisplay();
    placardReflection.textContent = analysis.reflection;
    updateKeepButtonUi();
    updateReflectionResponseUi();
    updateCorrectionUi();

    placard.hidden = false;
    exhibitFooter.hidden = false;
    placard.classList.remove('is-entering');
    renderCanvasPinsAndMobileGuide(analysis, regions);
    renderHeardItems(analysis, regions, textureSeedOffset);

    if (animateReveal) {
      void placard.offsetWidth;
      placard.classList.add('is-entering');
    }
  };

  const setPaintingBusy = (busy: boolean, label?: string): void => {
    isPainting = busy;
    paintButton.textContent = label ?? (busy ? 'Painting...' : 'Paint my day');
    paintButton.classList.toggle('is-painting', busy || isListeningRemotely);
    canvasFrame.setAttribute('aria-busy', busy || isListeningRemotely ? 'true' : 'false');
    canvasFrame.classList.toggle('is-painting', busy);
  };

  const resolveAnalysis = async (
    text: string,
    correction?: ArtistCorrection,
  ): Promise<{ analysis: EmotionAnalysis; fellBackFromAi: boolean }> => {
    if (!isAiListeningActive()) {
      return { analysis: analyzeJournal(text, correction), fellBackFromAi: false };
    }

    const requestId = ++activeRequestSeq;
    isListeningRemotely = true;
    paintButton.textContent = 'Listening closely...';
    paintButton.classList.add('is-painting');
    canvasFrame.setAttribute('aria-busy', 'true');

    try {
      const remote = await analyzeJournalWithGemini(text, aiSettings.apiKey, correction);
      if (requestId === activeRequestSeq) {
        isListeningRemotely = false;
      }
      return { analysis: remote, fellBackFromAi: false };
    } catch {
      if (requestId === activeRequestSeq) {
        isListeningRemotely = false;
      }
      return { analysis: analyzeJournal(text, correction), fellBackFromAi: true };
    }
  };

  const paintOnMainCanvas = (
    text: string,
    analysis: EmotionAnalysis,
    textureSeedOffset: number,
    options: {
      animate: boolean;
      kept: boolean;
      revealPlacardAnimation?: boolean;
      collapseEditor?: boolean;
      pushHistory?: boolean;
      preserveBaseAnalysis?: boolean;
    },
  ): void => {
    cancelHoverClearTimer();
    hideDiscardConfirm();
    hideClarifier();
    if (currentPaintHandle) {
      currentPaintHandle.cancel();
      currentPaintHandle = null;
    }

    currentText = text;
    currentAnalysis = analysis;
    if (!options.preserveBaseAnalysis) {
      baseAnalysisBeforeReflection = stripReflectionLayerMoments(analysis);
    }
    currentTextureSeedOffset = textureSeedOffset;
    isKept = options.kept;
    pinnedRegionId = null;
    hoveredRegionId = null;
    lastRenderedSpotlightId = null;

    isImmersive = true;
    if (options.collapseEditor !== false) {
      isEditorExpanded = false;
    }
    syncImmersiveLayout();
    setAmbientForAnalysis(analysis);

    if (options.pushHistory !== false) {
      pushHistoryView('painted', true);
    }

    const feelingSummary = formatPrimaryFeelingLabel(analysis).toLowerCase();
    canvas.setAttribute(
      'aria-label',
      `Watercolor painting titled ${getDisplayTitle()}, expressing ${feelingSummary}.`,
    );

    // Ensure exhibit layout is applied before measuring canvas width for crisp DPI rendering
    placard.hidden = false;
    exhibitFooter.hidden = false;
    lastCanvasWidth = canvas.getBoundingClientRect().width || 620;

    const shouldAnimate = options.animate && !prefersReducedMotion();

    if (shouldAnimate) {
      setPaintingBusy(true);
      canvasStatusRow.hidden = false;
      canvasCaption.classList.add('is-live-quote');
      canvasCaption.textContent = 'Listening to your words...';
      desktopClearPinButton.classList.remove('is-visible');
      desktopClearPinButton.tabIndex = -1;
      desktopClearPinButton.setAttribute('aria-hidden', 'true');

      currentPaintHandle = paintEmotion(canvas, analysis, {
        compositionSeed: analysis.seed,
        textureSeedOffset,
        animate: true,
        durationMs: 2600,
        onActiveRegionChange: (region) => {
          if (!isPainting) {
            return;
          }
          if (region && region.quote) {
            canvasStatusRow.hidden = false;
            canvasCaption.classList.add('is-live-quote');
            canvasCaption.textContent = `\u201C${region.quote}\u201D`;
          } else if (region) {
            canvasStatusRow.hidden = false;
            canvasCaption.classList.add('is-live-quote');
            canvasCaption.textContent = region.headline;
          }
        },
        onComplete: () => {
          setPaintingBusy(false);
          lastRenderedSpotlightId = null;
          syncRegionSpotlightUi();
          announce(`Painted ${getDisplayTitle()}.`);
        },
      });
    } else {
      setPaintingBusy(false);
      currentPaintHandle = paintEmotion(canvas, analysis, {
        compositionSeed: analysis.seed,
        textureSeedOffset,
        animate: false,
      });
      announce(`Displayed ${getDisplayTitle()}.`);
    }

    currentRegions = currentPaintHandle.getRegions();
    updatePlacard(
      analysis,
      currentRegions,
      textureSeedOffset,
      options.revealPlacardAnimation ?? true,
    );

    if (!shouldAnimate) {
      syncRegionSpotlightUi();
    }
  };

  const applyCorrection = async (next: ArtistCorrection): Promise<void> => {
    if (!currentText) {
      return;
    }
    const cleaned: ArtistCorrection = {};
    if (next.toneShift) {
      cleaned.toneShift = next.toneShift;
    }
    if (next.emphasizedQuote && next.emphasizedQuote.trim().length > 0) {
      cleaned.emphasizedQuote = next.emphasizedQuote.trim();
    }
    if (next.emphasizedFeeling) {
      cleaned.emphasizedFeeling = next.emphasizedFeeling;
    }
    if (next.clarificationNote && next.clarificationNote.trim().length > 0) {
      cleaned.clarificationNote = next.clarificationNote.trim();
    }
    currentCorrection =
      cleaned.toneShift ||
      cleaned.emphasizedQuote ||
      cleaned.emphasizedFeeling ||
      cleaned.clarificationNote
        ? cleaned
        : undefined;
    hasAcknowledgedUnderstanding = false;

    const reqSeq = activeRequestSeq + 1;
    const { analysis: resolved, fellBackFromAi } = await resolveAnalysis(
      currentText,
      currentCorrection,
    );
    if (isAiListeningActive() && reqSeq !== activeRequestSeq) {
      return;
    }

    const updatedAnalysis =
      currentReflectionLayered && currentReflectionAnswer
        ? appendReflectionLayer(resolved, currentReflectionAnswer)
        : resolved;
    baseAnalysisBeforeReflection = resolved;

    if (fellBackFromAi) {
      setFormHint('Gemini AI was unavailable; painted using local listening instead.');
    }

    paintOnMainCanvas(currentText, updatedAnalysis, currentTextureSeedOffset, {
      animate: true,
      kept: false,
      revealPlacardAnimation: false,
      collapseEditor: true,
      pushHistory: false,
      preserveBaseAnalysis: true,
    });
    renderArchive();
  };

  const finishClarification = async (override: {
    emphasizedFeeling?: ExperientialState;
    clarificationNote?: string;
    skip?: boolean;
  }): Promise<void> => {
    if (!pendingClarifyText) {
      return;
    }
    const textToPaint = pendingClarifyText;
    const cachedBase = pendingClarifyAnalysis;
    clarifiedText = textToPaint;
    hideClarifier();

    activeEntryId = null;
    currentCustomTitle = undefined;
    currentReflectionAnswer = undefined;
    currentReflectionLayered = false;
    isEditingReflection = false;
    currentEntryDateIso = new Date().toISOString();
    isSentencePickerOpen = false;
    pendingEmphasizedQuote = null;
    hasAcknowledgedUnderstanding = false;

    if (override.skip && cachedBase) {
      currentCorrection = undefined;
      paintOnMainCanvas(textToPaint, cachedBase, 0, {
        animate: true,
        kept: false,
        revealPlacardAnimation: true,
        collapseEditor: true,
        pushHistory: true,
      });
      renderArchive();
      return;
    }

    const correction: ArtistCorrection = {};
    if (override.emphasizedFeeling) {
      correction.emphasizedFeeling = override.emphasizedFeeling;
    }
    if (override.clarificationNote && override.clarificationNote.trim().length > 0) {
      correction.clarificationNote = override.clarificationNote.trim();
    }
    currentCorrection =
      correction.emphasizedFeeling || correction.clarificationNote ? correction : undefined;

    const updatedAnalysis = analyzeJournal(textToPaint, currentCorrection);
    paintOnMainCanvas(textToPaint, updatedAnalysis, 0, {
      animate: true,
      kept: false,
      revealPlacardAnimation: true,
      collapseEditor: true,
      pushHistory: true,
    });
    renderArchive();
  };

  const drawBlankPaper = (): void => {
    cancelHoverClearTimer();
    if (currentPaintHandle) {
      currentPaintHandle.cancel();
      currentPaintHandle = null;
    }
    currentRegions = [];
    pinnedRegionId = null;
    hoveredRegionId = null;
    lastRenderedSpotlightId = null;
    canvasPinsLayer.replaceChildren();
    canvasPinsLayer.hidden = true;
    canvasStatusRow.hidden = true;
    mobileGuide.hidden = true;
    mobileGuideCard.hidden = true;
    canvas.style.cursor = 'default';
    lastCanvasWidth = canvas.getBoundingClientRect().width || 680;
    renderEmptyPaper(canvas, 17);
    canvas.setAttribute(
      'aria-label',
      'Blank cold-press watercolor paper awaiting your journal entry',
    );
  };

  const openSavedEntry = (entry: JournalEntry): void => {
    clearDraft();
    hideClarifier();
    hideClearUndo();
    textarea.value = entry.text;
    syncClearTextButton();
    textarea.removeAttribute('aria-invalid');
    setFormHint(null);
    activeEntryId = entry.id;
    currentCustomTitle = entry.customTitle;
    currentCorrection = entry.correction;
    currentReflectionAnswer = entry.reflectionAnswer;
    currentReflectionLayered = Boolean(entry.reflectionLayered && entry.reflectionAnswer);
    isEditingReflection = false;
    currentEntryDateIso = entry.createdAt;
    isSentencePickerOpen = false;
    pendingEmphasizedQuote = null;
    hasAcknowledgedUnderstanding = false;

    paintOnMainCanvas(entry.text, entry.analysis, entry.textureSeedOffset, {
      animate: false,
      kept: true,
      revealPlacardAnimation: true,
      collapseEditor: true,
      pushHistory: true,
    });

    renderArchive();

    paintingStage.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  const renderGalleryGrid = (): void => {
    galleryGrid.replaceChildren();

    entries.forEach((entry, index) => {
      const li = document.createElement('li');
      li.className = 'gallery-item';

      const article = document.createElement('article');
      article.className = 'gallery-entry';
      if (entry.id === activeEntryId) {
        article.classList.add('is-active');
      }
      li.appendChild(article);

      const displayTitle = entry.customTitle || entry.analysis.title;

      const thumbBtn = document.createElement('button');
      thumbBtn.type = 'button';
      thumbBtn.className = 'gallery-thumb-btn';
      thumbBtn.setAttribute('aria-label', `Open ${displayTitle}`);
      thumbBtn.addEventListener('click', () => openSavedEntry(entry));

      const thumbCanvas = document.createElement('canvas');
      thumbCanvas.className = 'gallery-thumb';
      thumbCanvas.width = 360;
      thumbCanvas.height = 270;
      thumbCanvas.setAttribute('aria-hidden', 'true');
      thumbBtn.appendChild(thumbCanvas);
      article.appendChild(thumbBtn);

      const meta = document.createElement('div');
      meta.className = 'gallery-meta';
      article.appendChild(meta);

      const metaRow = document.createElement('div');
      metaRow.className = 'gallery-meta-row';
      meta.appendChild(metaRow);

      const dateAndComp = document.createElement('span');
      dateAndComp.className = 'gallery-date-group';

      const dateEl = document.createElement('time');
      dateEl.className = 'gallery-date';
      dateEl.dateTime = entry.createdAt;
      dateEl.textContent = formatArchiveDate(entry.createdAt);
      dateAndComp.appendChild(dateEl);

      const compLabel = COMPOSITION_LABELS[entry.analysis.suggestedComposition];
      if (compLabel) {
        const compSpan = document.createElement('span');
        compSpan.className = 'gallery-composition';
        compSpan.textContent = ` \u00B7 ${compLabel}`;
        dateAndComp.appendChild(compSpan);
      }
      metaRow.appendChild(dateAndComp);

      const primaryScore = entry.analysis.emotions[0];
      if (primaryScore) {
        const emotionWrap = document.createElement('span');
        emotionWrap.className = 'gallery-emotion';

        const dot = document.createElement('span');
        dot.className = 'pigment-dot';
        dot.setAttribute('aria-hidden', 'true');
        dot.style.backgroundColor = getEmotionSwatchColor(primaryScore.id);
        emotionWrap.appendChild(dot);

        const labelText = document.createElement('span');
        labelText.textContent = formatPrimaryFeelingLabel(entry.analysis);
        emotionWrap.appendChild(labelText);

        metaRow.appendChild(emotionWrap);
      }

      const titleHeading = document.createElement('h3');
      titleHeading.className = 'gallery-title';

      const titleBtn = document.createElement('button');
      titleBtn.type = 'button';
      titleBtn.className = 'gallery-title-btn';
      titleBtn.textContent = displayTitle;
      if (entry.id === activeEntryId) {
        titleBtn.setAttribute('aria-current', 'true');
      }
      titleBtn.addEventListener('click', () => openSavedEntry(entry));
      titleHeading.appendChild(titleBtn);
      meta.appendChild(titleHeading);

      const snippet = document.createElement('p');
      snippet.className = 'gallery-snippet';
      snippet.textContent = entry.text;
      meta.appendChild(snippet);

      const footer = document.createElement('div');
      footer.className = 'gallery-footer';
      meta.appendChild(footer);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'gallery-remove';
      removeBtn.textContent = 'Remove';
      removeBtn.setAttribute('aria-label', `Remove ${displayTitle}`);
      removeBtn.addEventListener('click', () => {
        entries = removeJournalEntry(entry.id);
        if (activeEntryId === entry.id) {
          activeEntryId = null;
          isKept = false;
          updateKeepButtonUi();
        }
        renderArchive();
        announce(`Removed ${displayTitle} from past days.`);

        const nextButtons = galleryGrid.querySelectorAll<HTMLButtonElement>('.gallery-title-btn');
        if (nextButtons.length > 0) {
          const targetIndex = Math.min(index, nextButtons.length - 1);
          nextButtons[targetIndex]?.focus();
        } else {
          textarea.focus();
        }
      });
      footer.appendChild(removeBtn);

      galleryGrid.appendChild(li);

      paintEmotion(thumbCanvas, entry.analysis, {
        compositionSeed: entry.analysis.seed,
        textureSeedOffset: entry.textureSeedOffset,
        animate: false,
      });
    });
  };

  const renderCalendarPanel = (): void => {
    renderMonthCalendar({
      container: calendarInner,
      entries,
      activeEntryId,
      year: calendarYear,
      month: calendarMonth,
      selectedDateKey: calendarSelectedDateKey,
      formatFeelingLabel: formatPrimaryFeelingLabel,
      onMonthChange: (nextYear, nextMonth) => {
        calendarYear = nextYear;
        calendarMonth = nextMonth;
        calendarSelectedDateKey = null;
        renderCalendarPanel();
      },
      onSelectDateKey: (nextKey) => {
        calendarSelectedDateKey = nextKey;
        renderCalendarPanel();
      },
      onSelectEntry: openSavedEntry,
    });
  };

  const setArchiveTab = (tab: 'gallery' | 'calendar', focusTab = false): void => {
    activeArchiveTab = tab;
    const isGallery = tab === 'gallery';

    galleryTab.setAttribute('aria-selected', isGallery ? 'true' : 'false');
    galleryTab.tabIndex = isGallery ? 0 : -1;
    calendarTab.setAttribute('aria-selected', !isGallery ? 'true' : 'false');
    calendarTab.tabIndex = !isGallery ? 0 : -1;

    galleryPanel.hidden = !isGallery;
    calendarPanel.hidden = isGallery;

    if (entries.length > 0) {
      if (isGallery) {
        renderGalleryGrid();
      } else {
        renderCalendarPanel();
      }
    }

    if (focusTab) {
      (isGallery ? galleryTab : calendarTab).focus();
    }
  };

  const renderArchive = (): void => {
    syncPrivacyAndAiUi();
    if (entries.length === 0) {
      gallerySection.hidden = true;
      galleryGrid.replaceChildren();
      calendarInner.replaceChildren();
      calendarSelectedDateKey = null;
      return;
    }

    gallerySection.hidden = false;
    if (activeArchiveTab === 'gallery') {
      galleryPanel.hidden = false;
      calendarPanel.hidden = true;
      renderGalleryGrid();
    } else {
      galleryPanel.hidden = true;
      calendarPanel.hidden = false;
      renderCalendarPanel();
    }
  };

  // Segmented tabs interaction (Past days Gallery / Month calendar)
  galleryTab.addEventListener('click', () => setArchiveTab('gallery'));
  calendarTab.addEventListener('click', () => setArchiveTab('calendar'));
  tablist.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      setArchiveTab(activeArchiveTab === 'gallery' ? 'calendar' : 'gallery', true);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setArchiveTab('gallery', true);
    } else if (event.key === 'End') {
      event.preventDefault();
      setArchiveTab('calendar', true);
    }
  });

  // Mobile Museum-Guide keyboard & Previous/Next stepping
  mobileGuideTabs.addEventListener('keydown', (event) => {
    const tabs = Array.from(mobileGuideTabs.querySelectorAll<HTMLButtonElement>('.guide-tab'));
    if (tabs.length <= 1) {
      return;
    }
    const currentIndex = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
    let nextIndex = currentIndex;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1 + tabs.length) % tabs.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = tabs.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    const targetTab = tabs[nextIndex];
    if (!targetTab) {
      return;
    }
    const targetRegionId = targetTab.dataset.regionId || null;
    const region = targetRegionId
      ? currentRegions.find((item) => item.id === targetRegionId) ?? null
      : null;
    selectPinnedRegion(region, true);
    targetTab.focus();
  });

  mobilePrevButton.addEventListener('click', () => {
    if (currentRegions.length === 0) {
      return;
    }
    const idx = currentRegions.findIndex((r) => r.id === pinnedRegionId);
    const nextIdx = idx <= 0 ? currentRegions.length - 1 : idx - 1;
    selectPinnedRegion(currentRegions[nextIdx] ?? null, true);
  });

  mobileNextButton.addEventListener('click', () => {
    if (currentRegions.length === 0) {
      return;
    }
    const idx = currentRegions.findIndex((r) => r.id === pinnedRegionId);
    const nextIdx = idx < 0 || idx >= currentRegions.length - 1 ? 0 : idx + 1;
    selectPinnedRegion(currentRegions[nextIdx] ?? null, true);
  });

  mobileFullViewButton.addEventListener('click', () => {
    selectPinnedRegion(null, true);
  });

  // Pre-paint clarifier controls
  clarifierApplyBtn.addEventListener('click', () => {
    const note = clarifierNoteInput.value.trim();
    if (!note) {
      void finishClarification({ skip: true });
      return;
    }
    void finishClarification({ clarificationNote: note });
  });

  clarifierNoteInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      if (event.isComposing || event.keyCode === 229) {
        return;
      }
      event.preventDefault();
      clarifierApplyBtn.click();
    }
  });

  clarifierSkipBtn.addEventListener('click', () => {
    void finishClarification({ skip: true });
  });

  // Reflection question response & "Add layer to painting"
  const openReflectionEditor = (): void => {
    isEditingReflection = true;
    reflectionTextarea.value = currentReflectionAnswer ?? '';
    updateReflectionResponseUi();
    reflectionTextarea.focus();
    reflectionTextarea.setSelectionRange(
      reflectionTextarea.value.length,
      reflectionTextarea.value.length,
    );
  };

  reflectionRespondBtn.addEventListener('click', openReflectionEditor);
  reflectionEditBtn.addEventListener('click', openReflectionEditor);

  reflectionCancelBtn.addEventListener('click', () => {
    isEditingReflection = false;
    updateReflectionResponseUi();
    if (currentReflectionAnswer) {
      reflectionEditBtn.focus();
    } else {
      reflectionRespondBtn.focus();
    }
  });

  reflectionSaveNoteBtn.addEventListener('click', () => {
    const trimmed = reflectionTextarea.value.trim();
    if (!trimmed) {
      reflectionEditorHint.textContent = 'Write a brief thought first, or choose Cancel.';
      reflectionEditorHint.hidden = false;
      reflectionTextarea.focus();
      return;
    }
    reflectionEditorHint.hidden = true;
    currentReflectionAnswer = trimmed;
    isEditingReflection = false;

    if (activeEntryId && isKept) {
      entries = updateEntryReflection(
        activeEntryId,
        currentReflectionAnswer,
        currentReflectionLayered,
        currentAnalysis ?? undefined,
      );
      renderArchive();
    }

    updateReflectionResponseUi();
    announce('Saved your reflection note.');
  });

  const applyReflectionLayerToPainting = (answerText: string): void => {
    if (!currentAnalysis || !currentText) {
      return;
    }
    const base = baseAnalysisBeforeReflection ?? stripReflectionLayerMoments(currentAnalysis);
    const layered = appendReflectionLayer(base, answerText);

    currentReflectionAnswer = answerText;
    currentReflectionLayered = true;
    isEditingReflection = false;
    baseAnalysisBeforeReflection = base;

    if (activeEntryId && isKept) {
      entries = updateEntryReflection(activeEntryId, answerText, true, layered);
    }

    paintOnMainCanvas(currentText, layered, currentTextureSeedOffset, {
      animate: true,
      kept: isKept,
      revealPlacardAnimation: false,
      collapseEditor: true,
      pushHistory: false,
      preserveBaseAnalysis: true,
    });
    renderArchive();
    announce('Added your reflection as a new watercolor layer.');
  };

  reflectionAddLayerBtn.addEventListener('click', () => {
    const trimmed = reflectionTextarea.value.trim();
    if (!trimmed) {
      reflectionEditorHint.textContent = 'Write a brief thought to add as a layer.';
      reflectionEditorHint.hidden = false;
      reflectionTextarea.focus();
      return;
    }
    reflectionEditorHint.hidden = true;
    applyReflectionLayerToPainting(trimmed);
  });

  reflectionUpgradeLayerBtn.addEventListener('click', () => {
    if (!currentReflectionAnswer) {
      return;
    }
    applyReflectionLayerToPainting(currentReflectionAnswer);
  });

  reflectionTextarea.addEventListener('input', () => {
    if (!reflectionEditorHint.hidden && reflectionTextarea.value.trim().length > 0) {
      reflectionEditorHint.hidden = true;
    }
  });

  // Inline editable title interactions
  const startEditingTitle = (): void => {
    if (!currentAnalysis || isEditingTitle) {
      return;
    }
    isEditingTitle = true;
    placardTitleHeading.hidden = true;
    titleInput.value = getDisplayTitle();
    titleInput.hidden = false;
    titleInput.focus();
    titleInput.select();
  };

  const finishEditingTitle = (save: boolean, returnFocus = false): void => {
    if (!isEditingTitle) {
      return;
    }
    isEditingTitle = false;

    if (save && currentAnalysis) {
      const next = titleInput.value.trim();
      const previous = getDisplayTitle();
      if (!next || next === currentAnalysis.title) {
        currentCustomTitle = undefined;
      } else {
        currentCustomTitle = next;
      }

      if (activeEntryId) {
        entries = updateEntryTitle(activeEntryId, currentCustomTitle);
        renderArchive();
      }

      const updated = getDisplayTitle();
      if (updated !== previous) {
        announce(`Title updated to ${updated}.`);
      }
    }

    updateTitleDisplay();
    titleInput.hidden = true;
    placardTitleHeading.hidden = false;
    if (returnFocus) {
      titleEditButton.focus();
    }
  };

  titleEditButton.addEventListener('click', startEditingTitle);
  titleInput.addEventListener('blur', () => finishEditingTitle(true, false));
  titleInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      if (event.isComposing || event.keyCode === 229) {
        return;
      }
      event.preventDefault();
      finishEditingTitle(true, true);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      finishEditingTitle(false, true);
    }
  });

  // Canvas pointer exploration (debounced hover preview + click-to-pin)
  const getNormalizedPoint = (event: PointerEvent | MouseEvent): [number, number] | null => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return null;
    }
    const nx = (event.clientX - rect.left) / rect.width;
    const ny = (event.clientY - rect.top) / rect.height;
    return [nx, ny];
  };

  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || isPainting || !currentPaintHandle) {
      return;
    }
    const pt = getNormalizedPoint(event);
    if (!pt) {
      return;
    }
    const hit = currentPaintHandle.hitTestRegion(pt[0], pt[1]);
    canvas.style.cursor = hit ? 'pointer' : 'default';
    setHoveredRegion(hit ? hit.id : null);
  });

  canvasFrame.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse') {
      canvas.style.cursor = 'default';
      setHoveredRegion(null);
    }
  });

  canvas.addEventListener('click', (event) => {
    if (!currentPaintHandle || currentRegions.length === 0) {
      return;
    }
    if (isPainting) {
      currentPaintHandle.finishNow();
    }
    const pt = getNormalizedPoint(event);
    if (!pt) {
      return;
    }
    const hit = currentPaintHandle.hitTestRegion(pt[0], pt[1]);
    if (hit) {
      toggleRegionPin(hit);
    } else {
      clearSpotlight(true);
    }
  });

  desktopClearPinButton.addEventListener('click', () => clearSpotlight(true));

  const onDocumentKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && !isEditingTitle) {
      if (!discardConfirm.hidden) {
        hideDiscardConfirm();
        anotherButton.focus();
      } else if (isEditingReflection) {
        isEditingReflection = false;
        updateReflectionResponseUi();
      } else if (pinnedRegionId !== null) {
        clearSpotlight(true);
      }
    }
  };
  document.addEventListener('keydown', onDocumentKeydown);

  // Browser Back / Forward navigation between write view and painted view
  const onPopState = (event: PopStateEvent): void => {
    const state = event.state as Partial<JournalHistoryState> | null;
    const targetView = state?.journalView === 'painted' ? 'painted' : 'write';

    if (targetView === 'painted' && currentAnalysis) {
      hideDiscardConfirm();
      hideClarifier();
      isImmersive = true;
      isEditorExpanded = false;
      syncImmersiveLayout();
      placard.hidden = false;
      exhibitFooter.hidden = false;
      setAmbientForAnalysis(currentAnalysis);

      lastCanvasWidth = canvas.getBoundingClientRect().width || 620;
      currentPaintHandle = paintEmotion(canvas, currentAnalysis, {
        compositionSeed: currentAnalysis.seed,
        textureSeedOffset: currentTextureSeedOffset,
        animate: false,
      });
      currentRegions = currentPaintHandle.getRegions();
      lastRenderedSpotlightId = null;
      updatePlacard(currentAnalysis, currentRegions, currentTextureSeedOffset, false);
      syncRegionSpotlightUi();
      return;
    }

    // Return to writing view without leaving the app or losing typed words
    cancelHoverClearTimer();
    hideDiscardConfirm();
    hideClarifier();
    if (currentPaintHandle) {
      currentPaintHandle.cancel();
      currentPaintHandle = null;
    }
    setPaintingBusy(false);

    if (state?.hasPainting && currentAnalysis) {
      isImmersive = true;
      isEditorExpanded = true;
      syncImmersiveLayout();
      textarea.focus();
      return;
    }

    isImmersive = false;
    isEditorExpanded = true;
    syncImmersiveLayout();
    placard.hidden = true;
    exhibitFooter.hidden = true;
    canvasPinsLayer.hidden = true;
    canvasStatusRow.hidden = true;
    mobileGuide.hidden = true;
    mobileGuideCard.hidden = true;
    setAmbientForAnalysis(null);
    lastCanvasWidth = canvas.getBoundingClientRect().width || 680;
    renderEmptyPaper(canvas, 17);
  };
  window.addEventListener('popstate', onPopState);

  const onBeforeUnload = (event: BeforeUnloadEvent): void => {
    flushDraftSave();
    // Only warn when an unkept painting would be lost (allow normal draft reloads cleanly)
    if (currentAnalysis !== null && !isKept) {
      event.preventDefault();
      event.returnValue = '';
    }
  };
  window.addEventListener('beforeunload', onBeforeUnload);

  const onVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') {
      flushDraftSave();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  // Edit your words toggle
  editWordsButton.addEventListener('click', () => {
    hideDiscardConfirm();
    isEditorExpanded = !isEditorExpanded;
    syncImmersiveLayout();
    if (isEditorExpanded) {
      pushHistoryView('write', true);
      textarea.focus();
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    } else {
      replaceHistoryView('painted', true);
    }
  });

  // Gentle artist correction controls
  yesRightButton.addEventListener('click', () => {
    hasAcknowledgedUnderstanding = true;
    isSentencePickerOpen = false;
    pendingEmphasizedQuote = null;
    updateCorrectionUi();
    announce('Glad it resonated with your day.');
  });

  for (const [tone, btn] of toneButtons.entries()) {
    btn.addEventListener('click', () => {
      const nextTone = currentCorrection?.toneShift === tone ? undefined : tone;
      void applyCorrection({
        toneShift: nextTone,
        emphasizedQuote: currentCorrection?.emphasizedQuote,
        emphasizedFeeling: currentCorrection?.emphasizedFeeling,
        clarificationNote: currentCorrection?.clarificationNote,
      });
    });
  }

  emphasizeToggleButton.addEventListener('click', () => {
    isSentencePickerOpen = !isSentencePickerOpen;
    if (!isSentencePickerOpen) {
      pendingEmphasizedQuote = null;
    }
    updateCorrectionUi();
  });

  feelingCustomApplyBtn.addEventListener('click', () => {
    if (!pendingEmphasizedQuote) {
      return;
    }
    const chosenQuote = pendingEmphasizedQuote;
    const customNote = feelingCustomInput.value.trim() || undefined;
    isSentencePickerOpen = false;
    pendingEmphasizedQuote = null;
    feelingCustomInput.value = '';
    void applyCorrection({
      toneShift: currentCorrection?.toneShift,
      emphasizedQuote: chosenQuote,
      clarificationNote: customNote,
    });
  });

  feelingCustomInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      if (event.isComposing || event.keyCode === 229) {
        return;
      }
      event.preventDefault();
      feelingCustomApplyBtn.click();
    }
  });

  resetCorrectionButton.addEventListener('click', () => {
    isSentencePickerOpen = false;
    pendingEmphasizedQuote = null;
    void applyCorrection({});
  });

  // Voice dictation setup (strictly progressive enhancement)
  if (isVoiceInputSupported()) {
    notebookWrap.classList.add('has-voice');
    voiceButton.hidden = false;

    voiceController = createVoiceController({
      onListeningChange: (listening) => {
        voiceButton.setAttribute('aria-pressed', listening ? 'true' : 'false');
        voiceButton.setAttribute(
          'aria-label',
          listening ? 'Stop dictating journal entry' : 'Dictate journal entry',
        );
        if (listening) {
          voiceBaseText = textarea.value;
          voiceFinalBuffer = '';
          setFormHint('Listening... speak freely and press the microphone again when done.');
          announce('Voice dictation started.');
        } else {
          if (formHint.textContent?.startsWith('Listening')) {
            setFormHint(null);
          }
          announce('Voice dictation stopped.');
        }
      },
      onTranscript: (finalText, interimText) => {
        if (finalText) {
          voiceFinalBuffer = voiceFinalBuffer
            ? `${voiceFinalBuffer.trimEnd()} ${finalText.trim()}`
            : finalText.trim();
        }
        textarea.value = joinTranscript(voiceBaseText, voiceFinalBuffer, interimText);
        textarea.removeAttribute('aria-invalid');
        hideClearUndo();
        syncClearTextButton();
        scheduleDraftSave();
      },
      onError: (message) => {
        setFormHint(message);
        announce(message);
      },
    });

    voiceButton.addEventListener('click', () => {
      voiceController?.toggle();
    });
  }

  // Clear-text cross button & undo recovery
  clearTextButton.addEventListener('click', () => {
    const previous = textarea.value;
    if (!previous) {
      return;
    }
    voiceController?.stop();
    if (draftSaveTimer !== null) {
      window.clearTimeout(draftSaveTimer);
      draftSaveTimer = null;
    }
    textarea.value = '';
    clearDraft();
    textarea.removeAttribute('aria-invalid');
    setFormHint(null);
    clarifiedText = null;
    hideClarifier();
    syncClearTextButton();

    if (previous.trim().length >= 20) {
      hideClearUndo();
      lastClearedText = previous;
      clearUndoBar.hidden = false;
      clearUndoTimer = window.setTimeout(() => {
        hideClearUndo();
      }, 8000);
      announce('Text cleared. Choose Undo to restore your draft.');
    } else {
      hideClearUndo();
      announce('Text cleared.');
    }

    textarea.focus();
  });

  clearUndoButton.addEventListener('click', () => {
    if (!lastClearedText) {
      return;
    }
    const restored = lastClearedText;
    hideClearUndo();
    textarea.value = restored;
    textarea.removeAttribute('aria-invalid');
    setFormHint(null);
    saveDraft(restored);
    syncClearTextButton();
    textarea.focus();
    textarea.setSelectionRange(restored.length, restored.length);
    announce('Restored cleared text.');
  });

  // Form submit -> Paint my day
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    voiceController?.stop();
    hideClearUndo();

    const trimmed = textarea.value.trim();
    if (!trimmed) {
      textarea.setAttribute('aria-invalid', 'true');
      setFormHint('Write a few words about your day first, or try an example day.');
      announce('Write a few words about your day first.');
      textarea.focus();
      return;
    }

    textarea.removeAttribute('aria-invalid');
    setFormHint(null);

    const sameAsCurrent = currentAnalysis !== null && trimmed === currentText;
    const preserveKept = sameAsCurrent && isKept && activeEntryId !== null;

    if (sameAsCurrent && currentAnalysis) {
      const nextTextureOffset = currentTextureSeedOffset + 1;
      if (preserveKept && activeEntryId) {
        entries = updateEntryTextureSeed(activeEntryId, nextTextureOffset);
      }
      paintOnMainCanvas(trimmed, currentAnalysis, nextTextureOffset, {
        animate: true,
        kept: preserveKept,
        revealPlacardAnimation: false,
        collapseEditor: true,
        pushHistory: true,
        preserveBaseAnalysis: true,
      });
      renderArchive();
      return;
    }

    void (async () => {
      const reqSeq = activeRequestSeq + 1;
      const { analysis, fellBackFromAi } = await resolveAnalysis(trimmed, undefined);
      if (isAiListeningActive() && reqSeq !== activeRequestSeq) {
        return;
      }

      if (fellBackFromAi) {
        setFormHint('Gemini AI was unavailable; painted using local listening instead.');
      }

      // Show gentle non-blocking pre-paint clarifier only when genuinely uncertain in local mode
      if (
        !isAiListeningActive() &&
        analysis.needsClarification &&
        clarifiedText !== trimmed
      ) {
        pendingClarifyText = trimmed;
        pendingClarifyAnalysis = analysis;
        clarifierQuestion.textContent =
          analysis.clarificationPrompt?.trim() ||
          'Was today quietly ordinary, or was something heavier sitting underneath it?';
        clarifierNoteInput.value = '';
        clarifierPanel.hidden = false;
        clarifierSkipBtn.focus();
        announce(clarifierQuestion.textContent);
        return;
      }

      activeEntryId = null;
      currentCustomTitle = undefined;
      currentCorrection = undefined;
      currentReflectionAnswer = undefined;
      currentReflectionLayered = false;
      isEditingReflection = false;
      currentEntryDateIso = new Date().toISOString();
      isSentencePickerOpen = false;
      pendingEmphasizedQuote = null;
      hasAcknowledgedUnderstanding = false;

      paintOnMainCanvas(trimmed, analysis, 0, {
        animate: true,
        kept: false,
        revealPlacardAnimation: true,
        collapseEditor: true,
        pushHistory: true,
      });
      renderArchive();
    })();
  });

  // Clear inline validation state and autosave draft as the user types
  textarea.addEventListener('input', () => {
    hideClearUndo();
    syncClearTextButton();
    if (textarea.getAttribute('aria-invalid') === 'true' && textarea.value.trim().length > 0) {
      textarea.removeAttribute('aria-invalid');
      setFormHint(null);
    }
    if (clarifiedText !== null && textarea.value.trim() !== clarifiedText) {
      clarifiedText = null;
    }
    if (!clarifierPanel.hidden && textarea.value.trim() !== pendingClarifyText) {
      hideClarifier();
    }
    if (voiceController?.isListening()) {
      voiceBaseText = textarea.value;
      voiceFinalBuffer = '';
    }
    scheduleDraftSave();
  });

  // IME-safe Cmd/Ctrl + Enter shortcut to paint
  textarea.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      if (event.isComposing || event.keyCode === 229) {
        return;
      }
      event.preventDefault();
      form.requestSubmit();
    }
  });

  // Cycle through curated example days
  exampleButton.addEventListener('click', () => {
    if (EXAMPLE_DAYS.length === 0) {
      return;
    }
    voiceController?.stop();
    hideClarifier();

    const currentTrimmed = textarea.value.trim();
    let chosen = EXAMPLE_DAYS[exampleCursor % EXAMPLE_DAYS.length];
    exampleCursor = (exampleCursor + 1) % EXAMPLE_DAYS.length;

    if (chosen.text.trim() === currentTrimmed && EXAMPLE_DAYS.length > 1) {
      chosen = EXAMPLE_DAYS[exampleCursor % EXAMPLE_DAYS.length];
      exampleCursor = (exampleCursor + 1) % EXAMPLE_DAYS.length;
    }

    textarea.value = chosen.text;
    hideClearUndo();
    syncClearTextButton();
    textarea.removeAttribute('aria-invalid');
    setFormHint(null);
    activeEntryId = null;
    currentCustomTitle = undefined;
    currentCorrection = undefined;
    currentReflectionAnswer = undefined;
    currentReflectionLayered = false;
    isEditingReflection = false;
    currentEntryDateIso = new Date().toISOString();
    isSentencePickerOpen = false;
    pendingEmphasizedQuote = null;
    hasAcknowledgedUnderstanding = false;

    const analysis = analyzeJournal(chosen.text);
    paintOnMainCanvas(chosen.text, analysis, 0, {
      animate: true,
      kept: false,
      revealPlacardAnimation: true,
      collapseEditor: true,
      pushHistory: true,
    });
    renderArchive();
  });

  // Keep this day -> persist to localStorage Past Days archive
  const keepCurrentDay = (): void => {
    if (!currentAnalysis || !currentText) {
      return;
    }

    hideDiscardConfirm();
    const result = saveJournalEntry(currentText, currentAnalysis, {
      textureSeedOffset: currentTextureSeedOffset,
      customTitle: currentCustomTitle,
      correction: currentCorrection,
      reflectionAnswer: currentReflectionAnswer,
      reflectionLayered: currentReflectionLayered,
      existingId: activeEntryId,
    });
    entries = result.entries;
    activeEntryId = result.entry.id;
    currentEntryDateIso = result.entry.createdAt;
    isKept = true;
    clearDraft();

    const savedDate = new Date(result.entry.createdAt);
    if (!Number.isNaN(savedDate.getTime())) {
      calendarYear = savedDate.getFullYear();
      calendarMonth = savedDate.getMonth();
    }

    updateKeepButtonUi();
    renderArchive();
    announce(`Kept ${getDisplayTitle()} in your journal.`);
  };

  keepButton.addEventListener('click', keepCurrentDay);

  // Download artwork PNG (pure canvas only, print-grade 2400x1800 default; never includes HTML pins)
  downloadButton.addEventListener('click', () => {
    if (!currentAnalysis) {
      return;
    }
    const dataUrl = exportPaintingDataUrl(currentAnalysis, currentTextureSeedOffset);
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${slugifyFilename(getDisplayTitle())}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    announce(`Downloaded ${getDisplayTitle()} as PNG.`);
  });

  // Dated archival gallery postcard (print-grade 2400x3000 JPEG < 5MB default; never includes HTML pins)
  postcardButton.addEventListener('click', () => {
    if (!currentAnalysis) {
      return;
    }
    const title = getDisplayTitle();
    const dataUrl = exportPostcardDataUrl(currentAnalysis, {
      title,
      dateLabel: formatPostcardDate(currentEntryDateIso),
      compositionSeed: currentAnalysis.seed,
      textureSeedOffset: currentTextureSeedOffset,
    });
    const extension = dataUrl.startsWith('data:image/jpeg') ? 'jpg' : 'png';
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${slugifyFilename(title)}-postcard.${extension}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    announce(`Downloaded dated postcard for ${title}.`);
  });

  // Watch it paint again (same composition & water flow, live synced captions)
  replayButton.addEventListener('click', () => {
    if (!currentAnalysis || !currentText) {
      return;
    }
    paintingStage.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'nearest',
    });
    paintOnMainCanvas(currentText, currentAnalysis, currentTextureSeedOffset, {
      animate: true,
      kept: isKept,
      revealPlacardAnimation: false,
      collapseEditor: true,
      pushHistory: false,
      preserveBaseAnalysis: true,
    });
  });

  const resetWorkspaceForNewDay = (): void => {
    cancelHoverClearTimer();
    hideDiscardConfirm();
    hideClarifier();
    if (currentPaintHandle) {
      currentPaintHandle.cancel();
      currentPaintHandle = null;
    }
    voiceController?.stop();
    setPaintingBusy(false);

    if (isEditingTitle) {
      finishEditingTitle(false, false);
    }

    clearDraft();
    hideClearUndo();
    clarifiedText = null;
    textarea.value = '';
    syncClearTextButton();
    textarea.removeAttribute('aria-invalid');
    setFormHint(null);

    currentText = '';
    currentAnalysis = null;
    baseAnalysisBeforeReflection = null;
    currentTextureSeedOffset = 0;
    currentCustomTitle = undefined;
    currentCorrection = undefined;
    currentReflectionAnswer = undefined;
    currentReflectionLayered = false;
    isEditingReflection = false;
    currentEntryDateIso = new Date().toISOString();
    activeEntryId = null;
    isKept = false;
    isImmersive = false;
    isEditorExpanded = true;
    isSentencePickerOpen = false;
    pendingEmphasizedQuote = null;
    hasAcknowledgedUnderstanding = false;

    syncImmersiveLayout();
    placard.hidden = true;
    exhibitFooter.hidden = true;
    placard.classList.remove('is-entering');
    setAmbientForAnalysis(null);
    drawBlankPaper();
    renderArchive();
    pushHistoryView('write', false);

    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
    textarea.focus();
    announce('Cleared workspace for a new day.');
  };

  // Write another day -> confirm before discarding an unkept painting
  anotherButton.addEventListener('click', () => {
    if (currentAnalysis !== null && !isKept) {
      discardConfirm.hidden = false;
      discardKeepButton.focus();
      announce('Discard this unkept painting? Choose Keep it first, Discard, or Cancel.');
      return;
    }
    resetWorkspaceForNewDay();
  });

  discardKeepButton.addEventListener('click', () => {
    keepCurrentDay();
  });

  discardProceedButton.addEventListener('click', () => {
    resetWorkspaceForNewDay();
  });

  discardCancelButton.addEventListener('click', () => {
    hideDiscardConfirm();
    anotherButton.focus();
  });

  // Opt-in Gemini AI Listening drawer controls
  aiSettingsToggle.addEventListener('click', () => {
    isAiDrawerOpen = !isAiDrawerOpen;
    syncPrivacyAndAiUi();
    if (isAiDrawerOpen) {
      aiEnabledCheckbox.focus();
    }
  });

  aiSaveButton.addEventListener('click', () => {
    const enteredKey = aiKeyInput.value.trim();
    const wantsEnabled = aiEnabledCheckbox.checked;
    if (wantsEnabled && !enteredKey) {
      setBackupStatus('Paste a Gemini API key to turn on AI listening, or uncheck to stay local.');
      aiKeyInput.focus();
      return;
    }
    aiSettings = saveAiSettings({ enabled: wantsEnabled, apiKey: enteredKey });
    syncPrivacyAndAiUi();
    const msg = isAiListeningActive()
      ? 'Saved. Deeper AI listening is now on.'
      : 'Saved. Deeper AI listening is off.';
    setBackupStatus(msg);
    announce(msg);
  });

  aiEnabledCheckbox.addEventListener('change', () => {
    const enteredKey = aiKeyInput.value.trim();
    if (!aiEnabledCheckbox.checked) {
      aiSettings = saveAiSettings({ enabled: false, apiKey: enteredKey });
      syncPrivacyAndAiUi();
      setBackupStatus('Deeper AI listening is off. Everything stays on your device.');
      announce('Deeper AI listening turned off.');
    } else if (enteredKey) {
      aiSettings = saveAiSettings({ enabled: true, apiKey: enteredKey });
      syncPrivacyAndAiUi();
      setBackupStatus('Deeper AI listening is on.');
      announce('Deeper AI listening turned on.');
    } else {
      aiKeyInput.focus();
    }
  });

  aiClearButton.addEventListener('click', () => {
    aiSettings = clearAiApiKey();
    syncPrivacyAndAiUi();
    setBackupStatus('Cleared saved Gemini API key. Listening is local only.');
    announce('Cleared Gemini API key.');
  });

  // JSON backup export & import
  exportBackupButton.addEventListener('click', () => {
    const json = exportEntriesBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `emotion-journal-backup-${formatIsoDate(new Date())}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setBackupStatus(
      `Exported ${entries.length} kept ${entries.length === 1 ? 'day' : 'days'} as JSON.`,
    );
    announce('Exported journal backup as JSON.');
  });

  importBackupButton.addEventListener('click', () => {
    importFileInput.value = '';
    importFileInput.click();
  });

  importFileInput.addEventListener('change', () => {
    const file = importFileInput.files?.[0];
    if (!file) {
      return;
    }
    file
      .text()
      .then((contents) => {
        const result = importEntriesBackupJson(contents);
        entries = result.entries;
        renderArchive();
        const msg =
          result.importedCount > 0
            ? `Imported ${result.importedCount} ${result.importedCount === 1 ? 'day' : 'days'} into your journal.`
            : 'All days in that backup were already in your journal.';
        setBackupStatus(msg);
        announce(msg);
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : 'Could not import that backup file.';
        setBackupStatus(msg);
        announce(msg);
      });
  });

  // Initial render: restore saved draft, blank cotton paper + archive, initialize history state
  const restoredDraft = loadDraft();
  if (restoredDraft) {
    textarea.value = restoredDraft;
  }
  syncClearTextButton();
  replaceHistoryView('write', false);
  syncImmersiveLayout();
  drawBlankPaper();
  renderArchive();

  // Keep canvas crisp on viewport width resize without disrupting active animation
  let resizeTimer: number | null = null;
  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      const nextWidth = canvas.getBoundingClientRect().width;
      if (Math.abs(nextWidth - lastCanvasWidth) < 4) {
        return;
      }
      if (resizeTimer !== null) {
        window.clearTimeout(resizeTimer);
      }
      resizeTimer = window.setTimeout(() => {
        resizeTimer = null;
        if (isPainting) {
          return;
        }
        if (currentAnalysis) {
          lastCanvasWidth = canvas.getBoundingClientRect().width || 680;
          currentPaintHandle = paintEmotion(canvas, currentAnalysis, {
            compositionSeed: currentAnalysis.seed,
            textureSeedOffset: currentTextureSeedOffset,
            animate: false,
          });
          currentRegions = currentPaintHandle.getRegions();
          lastRenderedSpotlightId = null;
          syncRegionSpotlightUi();
        } else {
          drawBlankPaper();
        }
      }, 140);
    });
    resizeObserver.observe(canvasFrame);
  }

  return () => {
    cancelHoverClearTimer();
    if (draftSaveTimer !== null) {
      window.clearTimeout(draftSaveTimer);
    }
    if (clearUndoTimer !== null) {
      window.clearTimeout(clearUndoTimer);
    }
    if (currentPaintHandle) {
      currentPaintHandle.cancel();
    }
    if (announceTimer !== null) {
      window.clearTimeout(announceTimer);
    }
    if (resizeTimer !== null) {
      window.clearTimeout(resizeTimer);
    }
    document.removeEventListener('keydown', onDocumentKeydown);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('popstate', onPopState);
    window.removeEventListener('beforeunload', onBeforeUnload);
    resizeObserver?.disconnect();
    voiceController?.destroy();
  };
}
