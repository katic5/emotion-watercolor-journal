import type {
  ArtistCorrection,
  CompositionId,
  EmotionAnalysis,
  EmotionId,
  ExperientialState,
} from '../emotion/types';
import { analyzeJournal } from '../emotion/analyzer';
import { EXAMPLE_DAYS } from '../emotion/examples';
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
  clearDraft,
  exportEntriesBackupJson,
  importEntriesBackupJson,
  loadDraft,
  loadEntries,
  removeJournalEntry,
  saveDraft,
  saveJournalEntry,
  updateEntryTextureSeed,
  updateEntryTitle,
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
  if (Number.isNaN(parsed.getTime())) {
    return formatLongDate(new Date());
  }
  return new Intl.DateTimeFormat(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(parsed);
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

function makeShortGuideLabel(region: PaintedRegion, usedLabels: Set<string>): string {
  const candidates: string[] = [];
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

  const voiceButton = document.createElement('button');
  voiceButton.type = 'button';
  voiceButton.id = 'voice-button';
  voiceButton.className = 'voice-button';
  voiceButton.setAttribute('aria-pressed', 'false');
  voiceButton.setAttribute('aria-label', 'Dictate journal entry');
  voiceButton.hidden = true;
  voiceButton.appendChild(buildMicIcon());
  notebookWrap.appendChild(voiceButton);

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

  // Quiet contemplative reflective question
  const reflectiveQuestion = document.createElement('p');
  reflectiveQuestion.className = 'reflective-question';
  reflectiveQuestion.id = 'reflective-question';
  reflectiveQuestion.hidden = true;
  exhibitFooter.appendChild(reflectiveQuestion);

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

  // Past Days archive below the fold: Gallery + Month calendar + Privacy/JSON backup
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

  // Quiet privacy & JSON backup footer inside Past days
  const archiveFooter = document.createElement('footer');
  archiveFooter.className = 'archive-footer';
  gallerySection.appendChild(archiveFooter);

  const privacyNote = document.createElement('p');
  privacyNote.className = 'privacy-note';
  privacyNote.textContent =
    'Stored privately in your browser only. Nothing leaves your device.';
  archiveFooter.appendChild(privacyNote);

  const backupActions = document.createElement('div');
  backupActions.className = 'backup-actions';
  archiveFooter.appendChild(backupActions);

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

  // Single centralized polite live region
  const liveStatus = document.createElement('div');
  liveStatus.id = 'live-status';
  liveStatus.className = 'visually-hidden';
  liveStatus.setAttribute('aria-live', 'polite');
  liveStatus.setAttribute('aria-atomic', 'true');
  root.appendChild(liveStatus);

  // State
  let entries: JournalEntry[] = loadEntries();
  let currentText = '';
  let currentAnalysis: EmotionAnalysis | null = null;
  let currentTextureSeedOffset = 0;
  let currentCustomTitle: string | undefined;
  let currentCorrection: ArtistCorrection | undefined;
  let currentEntryDateIso = new Date().toISOString();
  let activeEntryId: string | null = null;
  let isKept = false;
  let isPainting = false;
  let isImmersive = false;
  let isEditorExpanded = true;
  let isEditingTitle = false;
  let isSentencePickerOpen = false;
  let hasAcknowledgedUnderstanding = false;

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

  let exampleCursor = 0;
  let announceTimer: number | null = null;
  let draftSaveTimer: number | null = null;
  let lastCanvasWidth = 0;

  interface JournalHistoryState {
    journalView: 'write' | 'painted';
    hasPainting?: boolean;
  }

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
      window.history.replaceState({ journalView: view, hasPainting } satisfies JournalHistoryState, '');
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

  let voiceBaseText = '';
  let voiceFinalBuffer = '';
  let voiceController: VoiceController | null = null;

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
      currentCorrection?.toneShift || currentCorrection?.emphasizedQuote,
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
      correctionAck.textContent = `Emphasizing \u201C${formatSnippetPreview(currentCorrection.emphasizedQuote, 72)}\u201D.`;
      correctionAck.hidden = false;
    } else {
      correctionAck.textContent = '';
      correctionAck.hidden = true;
    }

    if (!isSentencePickerOpen || !currentText) {
      sentencePicker.hidden = true;
      sentencePicker.replaceChildren();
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
      const selected = currentCorrection?.emphasizedQuote === sentence;
      btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
      btn.classList.toggle('is-selected', selected);
      btn.textContent = `\u201C${sentence}\u201D`;
      btn.addEventListener('click', () => {
        const nextQuote =
          currentCorrection?.emphasizedQuote === sentence ? undefined : sentence;
        applyCorrection({
          toneShift: currentCorrection?.toneShift,
          emphasizedQuote: nextQuote,
        });
      });
      li.appendChild(btn);
      sentencePicker.appendChild(li);
    }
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

  const renderCanvasPinsAndMobileGuide = (regions: readonly PaintedRegion[]): void => {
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

    regions.forEach((region, index) => {
      const accentColor = getRegionAccentCssColor(region.emotion, region.pigmentId);
      const stepNum = index + 1;

      // Subtle HTML overlay pin positioned over the region's visual center
      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'canvas-pin';
      pin.dataset.regionId = region.id;
      pin.setAttribute('aria-pressed', 'false');
      pin.setAttribute('aria-label', `Explore region ${stepNum}: ${region.headline}`);
      const leftPct = Math.max(8, Math.min(92, region.bounds.cx * 100));
      const topPct = Math.max(10, Math.min(90, region.bounds.cy * 100));
      pin.style.left = `${leftPct.toFixed(1)}%`;
      pin.style.top = `${topPct.toFixed(1)}%`;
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
      labelSpan.textContent = `${stepNum} \u00B7 ${makeShortGuideLabel(region, usedLabels)}`;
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
      }));
    }
    if (analysis.moments && analysis.moments.length > 0) {
      return analysis.moments.map((moment) => ({
        regionId: null,
        emotion: moment.emotion,
        headline: moment.headline,
        explanation: moment.explanation,
        quote: moment.quote,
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

    if (analysis.reflectiveQuestion && analysis.reflectiveQuestion.trim().length > 0) {
      reflectiveQuestion.textContent = analysis.reflectiveQuestion.trim();
      reflectiveQuestion.hidden = false;
    } else {
      reflectiveQuestion.textContent = '';
      reflectiveQuestion.hidden = true;
    }

    updateCorrectionUi();

    placard.hidden = false;
    exhibitFooter.hidden = false;
    placard.classList.remove('is-entering');
    renderCanvasPinsAndMobileGuide(regions);
    renderHeardItems(analysis, regions, textureSeedOffset);

    if (animateReveal) {
      void placard.offsetWidth;
      placard.classList.add('is-entering');
    }
  };

  const setPaintingBusy = (busy: boolean): void => {
    isPainting = busy;
    paintButton.textContent = busy ? 'Painting...' : 'Paint my day';
    paintButton.classList.toggle('is-painting', busy);
    canvasFrame.setAttribute('aria-busy', busy ? 'true' : 'false');
    canvasFrame.classList.toggle('is-painting', busy);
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
    },
  ): void => {
    cancelHoverClearTimer();
    hideDiscardConfirm();
    if (currentPaintHandle) {
      currentPaintHandle.cancel();
      currentPaintHandle = null;
    }

    currentText = text;
    currentAnalysis = analysis;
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

  const applyCorrection = (next: ArtistCorrection): void => {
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
    currentCorrection = cleaned.toneShift || cleaned.emphasizedQuote ? cleaned : undefined;
    hasAcknowledgedUnderstanding = false;

    const updatedAnalysis = analyzeJournal(currentText, currentCorrection);
    paintOnMainCanvas(currentText, updatedAnalysis, currentTextureSeedOffset, {
      animate: true,
      kept: false,
      revealPlacardAnimation: false,
      collapseEditor: true,
      pushHistory: false,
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
    textarea.value = entry.text;
    textarea.removeAttribute('aria-invalid');
    setFormHint(null);
    activeEntryId = entry.id;
    currentCustomTitle = entry.customTitle;
    currentCorrection = entry.correction;
    currentEntryDateIso = entry.createdAt;
    isSentencePickerOpen = false;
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
      onMonthChange: (nextYear, nextMonth) => {
        calendarYear = nextYear;
        calendarMonth = nextMonth;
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
    if (entries.length === 0) {
      gallerySection.hidden = true;
      galleryGrid.replaceChildren();
      calendarInner.replaceChildren();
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
    updateCorrectionUi();
    announce('Glad it resonated with your day.');
  });

  for (const [tone, btn] of toneButtons.entries()) {
    btn.addEventListener('click', () => {
      const nextTone = currentCorrection?.toneShift === tone ? undefined : tone;
      applyCorrection({
        toneShift: nextTone,
        emphasizedQuote: currentCorrection?.emphasizedQuote,
      });
    });
  }

  emphasizeToggleButton.addEventListener('click', () => {
    isSentencePickerOpen = !isSentencePickerOpen;
    updateCorrectionUi();
  });

  resetCorrectionButton.addEventListener('click', () => {
    isSentencePickerOpen = false;
    applyCorrection({});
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

  // Form submit -> Paint my day
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    voiceController?.stop();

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
    if (!sameAsCurrent) {
      activeEntryId = null;
      currentCustomTitle = undefined;
      currentCorrection = undefined;
      currentEntryDateIso = new Date().toISOString();
      isSentencePickerOpen = false;
      hasAcknowledgedUnderstanding = false;
    }

    const analysis =
      sameAsCurrent && currentAnalysis
        ? currentAnalysis
        : analyzeJournal(trimmed, currentCorrection);
    const nextTextureOffset = sameAsCurrent ? currentTextureSeedOffset + 1 : 0;

    if (preserveKept && activeEntryId) {
      entries = updateEntryTextureSeed(activeEntryId, nextTextureOffset);
    }

    paintOnMainCanvas(trimmed, analysis, nextTextureOffset, {
      animate: true,
      kept: preserveKept,
      revealPlacardAnimation: !sameAsCurrent,
      collapseEditor: true,
      pushHistory: true,
    });
    renderArchive();
  });

  // Clear inline validation state and autosave draft as the user types
  textarea.addEventListener('input', () => {
    if (textarea.getAttribute('aria-invalid') === 'true' && textarea.value.trim().length > 0) {
      textarea.removeAttribute('aria-invalid');
      setFormHint(null);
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

    const currentTrimmed = textarea.value.trim();
    let chosen = EXAMPLE_DAYS[exampleCursor % EXAMPLE_DAYS.length];
    exampleCursor = (exampleCursor + 1) % EXAMPLE_DAYS.length;

    if (chosen.text.trim() === currentTrimmed && EXAMPLE_DAYS.length > 1) {
      chosen = EXAMPLE_DAYS[exampleCursor % EXAMPLE_DAYS.length];
      exampleCursor = (exampleCursor + 1) % EXAMPLE_DAYS.length;
    }

    textarea.value = chosen.text;
    textarea.removeAttribute('aria-invalid');
    setFormHint(null);
    activeEntryId = null;
    currentCustomTitle = undefined;
    currentCorrection = undefined;
    currentEntryDateIso = new Date().toISOString();
    isSentencePickerOpen = false;
    hasAcknowledgedUnderstanding = false;

    const analysis = analyzeJournal(chosen.text);
    paintOnMainCanvas(chosen.text, analysis, 0, {
      animate: true,
      kept: false,
      revealPlacardAnimation: true,
      collapseEditor: true,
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

  // Download artwork PNG (pure canvas only; never includes HTML pins)
  downloadButton.addEventListener('click', () => {
    if (!currentAnalysis) {
      return;
    }
    const dataUrl = exportPaintingDataUrl(
      currentAnalysis,
      currentTextureSeedOffset,
      1600,
      1200,
    );
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${slugifyFilename(getDisplayTitle())}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    announce(`Downloaded ${getDisplayTitle()} as PNG.`);
  });

  // Dated archival gallery postcard PNG (portrait 4:5 mat; never includes HTML pins)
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
      width: 1400,
      height: 1750,
    });
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${slugifyFilename(title)}-postcard.png`;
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
    });
  });

  const resetWorkspaceForNewDay = (): void => {
    cancelHoverClearTimer();
    hideDiscardConfirm();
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
    textarea.value = '';
    textarea.removeAttribute('aria-invalid');
    setFormHint(null);

    currentText = '';
    currentAnalysis = null;
    currentTextureSeedOffset = 0;
    currentCustomTitle = undefined;
    currentCorrection = undefined;
    currentEntryDateIso = new Date().toISOString();
    activeEntryId = null;
    isKept = false;
    isImmersive = false;
    isEditorExpanded = true;
    isSentencePickerOpen = false;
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
