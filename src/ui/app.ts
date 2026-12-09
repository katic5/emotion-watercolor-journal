import type { EmotionAnalysis, EmotionScore } from '../emotion/types';
import { analyzeJournal } from '../emotion/analyzer';
import { EXAMPLE_DAYS } from '../emotion/examples';
import {
  exportPaintingDataUrl,
  getEmotionAmbientColors,
  getEmotionSwatchColor,
  paintEmotion,
  renderEmotionSwatch,
  renderEmptyPaper,
  type PaintHandle,
} from '../painter/index';
import {
  loadEntries,
  removeJournalEntry,
  saveJournalEntry,
  type JournalEntry,
} from './storage';
import { createVoiceController, isVoiceInputSupported, type VoiceController } from './voice';

const DEFAULT_AMBIENT_LEFT = 'rgba(182, 168, 198, 0.22)';
const DEFAULT_AMBIENT_RIGHT = 'rgba(214, 196, 170, 0.20)';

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

function joinTranscript(base: string, finalBuf: string, interim: string): string {
  const parts = [base.trimEnd(), finalBuf.trim(), interim.trim()].filter(
    (part) => part.length > 0,
  );
  return parts.join(' ');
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

  // Framed watercolor canvas & below-the-painting "WHAT I HEARD" reflection
  const paintingStage = document.createElement('figure');
  paintingStage.className = 'painting-stage';
  paintingStage.id = 'painting-stage';
  column.appendChild(paintingStage);

  const canvasFrame = document.createElement('div');
  canvasFrame.className = 'canvas-frame';
  canvasFrame.id = 'canvas-frame';
  canvasFrame.setAttribute('aria-busy', 'false');
  paintingStage.appendChild(canvasFrame);

  const canvas = document.createElement('canvas');
  canvas.id = 'painting-canvas';
  canvas.className = 'painting-canvas';
  canvas.width = 660;
  canvas.height = 495;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute(
    'aria-label',
    'Blank cold-press watercolor paper awaiting your journal entry',
  );
  canvasFrame.appendChild(canvas);

  const placard = document.createElement('figcaption');
  placard.className = 'placard';
  placard.id = 'placard';
  placard.hidden = true;
  paintingStage.appendChild(placard);

  const placardTitle = document.createElement('h2');
  placardTitle.className = 'placard-title';
  placardTitle.id = 'placard-title';
  placard.appendChild(placardTitle);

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

  const placardActions = document.createElement('div');
  placardActions.className = 'placard-actions';
  placard.appendChild(placardActions);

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
  downloadButton.textContent = 'download it';
  secondaryActions.appendChild(downloadButton);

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

  // Past Days gallery section below the fold
  const gallerySection = document.createElement('section');
  gallerySection.className = 'gallery-section';
  gallerySection.id = 'gallery-section';
  gallerySection.hidden = true;
  main.appendChild(gallerySection);

  const galleryHeading = document.createElement('h2');
  galleryHeading.className = 'gallery-heading';
  galleryHeading.id = 'gallery-heading';
  galleryHeading.textContent = 'Past days';
  gallerySection.appendChild(galleryHeading);

  const galleryGrid = document.createElement('ul');
  galleryGrid.className = 'gallery-grid';
  galleryGrid.id = 'gallery-grid';
  galleryGrid.setAttribute('role', 'list');
  galleryGrid.setAttribute('aria-labelledby', 'gallery-heading');
  gallerySection.appendChild(galleryGrid);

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
  let currentSeedOffset = 0;
  let activeEntryId: string | null = null;
  let isKept = false;
  let isPainting = false;
  let activeHandle: PaintHandle | null = null;
  let exampleCursor = 0;
  let announceTimer: number | null = null;
  let lastCanvasWidth = 0;

  let voiceBaseText = '';
  let voiceFinalBuffer = '';
  let voiceController: VoiceController | null = null;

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

  const setFormHint = (message: string | null): void => {
    if (message) {
      formHint.textContent = message;
      formHint.hidden = false;
    } else {
      formHint.textContent = '';
      formHint.hidden = true;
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

  const renderHeardItems = (analysis: EmotionAnalysis, seedOffset: number): void => {
    heardList.replaceChildren();

    analysis.emotions.forEach((score: EmotionScore, index: number) => {
      const li = document.createElement('li');
      li.className = 'heard-item';

      const swatchCanvas = document.createElement('canvas');
      swatchCanvas.className = 'heard-swatch';
      swatchCanvas.width = 44;
      swatchCanvas.height = 44;
      swatchCanvas.setAttribute('aria-hidden', 'true');
      li.appendChild(swatchCanvas);

      const copy = document.createElement('div');
      copy.className = 'heard-copy';

      const headline = document.createElement('p');
      headline.className = 'heard-headline';
      headline.textContent = score.headline || score.label;
      copy.appendChild(headline);

      if (score.explanation) {
        const explanation = document.createElement('p');
        explanation.className = 'heard-explanation';
        explanation.textContent = score.explanation;
        copy.appendChild(explanation);
      }

      const trimmedQuote = score.quote?.trim();
      if (trimmedQuote) {
        const quote = document.createElement('p');
        quote.className = 'heard-quote';
        quote.textContent = `\u201C${trimmedQuote}\u201D`;
        copy.appendChild(quote);
      }

      li.appendChild(copy);
      heardList.appendChild(li);

      renderEmotionSwatch(swatchCanvas, score.id, analysis.seed + seedOffset, index);
    });
  };

  const updatePlacard = (
    analysis: EmotionAnalysis,
    seedOffset: number,
    animateReveal: boolean,
  ): void => {
    placardTitle.textContent = analysis.title;
    placardReflection.textContent = analysis.reflection;
    updateKeepButtonUi();

    placard.hidden = false;
    placard.classList.remove('is-entering');
    renderHeardItems(analysis, seedOffset);
    if (animateReveal) {
      // Trigger CSS entrance animation cleanly on new reveal
      void placard.offsetWidth;
      placard.classList.add('is-entering');
    }
  };

  const setPaintingBusy = (busy: boolean): void => {
    isPainting = busy;
    paintButton.textContent = busy ? 'Painting...' : 'Paint my day';
    paintButton.classList.toggle('is-painting', busy);
    canvasFrame.setAttribute('aria-busy', busy ? 'true' : 'false');
  };

  const paintOnMainCanvas = (
    text: string,
    analysis: EmotionAnalysis,
    seedOffset: number,
    options: { animate: boolean; kept: boolean; revealPlacardAnimation?: boolean },
  ): void => {
    if (activeHandle) {
      activeHandle.cancel();
      activeHandle = null;
    }

    currentText = text;
    currentAnalysis = analysis;
    currentSeedOffset = seedOffset;
    isKept = options.kept;

    setAmbientForAnalysis(analysis);
    updatePlacard(analysis, seedOffset, options.revealPlacardAnimation ?? true);

    const emotionSummary = analysis.emotions.map((item) => item.label.toLowerCase()).join(', ');
    canvas.setAttribute(
      'aria-label',
      `Watercolor painting titled ${analysis.title}, expressing ${emotionSummary}.`,
    );

    lastCanvasWidth = canvas.getBoundingClientRect().width || 660;

    const shouldAnimate = options.animate && !prefersReducedMotion();

    if (shouldAnimate) {
      setPaintingBusy(true);
      activeHandle = paintEmotion(canvas, analysis, {
        seedOffset,
        animate: true,
        durationMs: 2600,
        onComplete: () => {
          activeHandle = null;
          setPaintingBusy(false);
          announce(`Painted ${analysis.title}.`);
        },
      });
    } else {
      setPaintingBusy(false);
      activeHandle = paintEmotion(canvas, analysis, {
        seedOffset,
        animate: false,
      });
      activeHandle = null;
      announce(`Displayed ${analysis.title}.`);
    }
  };

  const drawBlankPaper = (): void => {
    lastCanvasWidth = canvas.getBoundingClientRect().width || 660;
    renderEmptyPaper(canvas, 17);
    canvas.setAttribute(
      'aria-label',
      'Blank cold-press watercolor paper awaiting your journal entry',
    );
  };

  const openSavedEntry = (entry: JournalEntry): void => {
    textarea.value = entry.text;
    textarea.removeAttribute('aria-invalid');
    setFormHint(null);
    activeEntryId = entry.id;

    paintOnMainCanvas(entry.text, entry.analysis, entry.seedOffset, {
      animate: false,
      kept: true,
      revealPlacardAnimation: true,
    });

    renderGallery();

    paintingStage.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  const renderGallery = (): void => {
    galleryGrid.replaceChildren();

    if (entries.length === 0) {
      gallerySection.hidden = true;
      return;
    }

    gallerySection.hidden = false;

    entries.forEach((entry, index) => {
      const li = document.createElement('li');
      li.className = 'gallery-item';

      const article = document.createElement('article');
      article.className = 'gallery-entry';
      if (entry.id === activeEntryId) {
        article.classList.add('is-active');
      }
      li.appendChild(article);

      const thumbBtn = document.createElement('button');
      thumbBtn.type = 'button';
      thumbBtn.className = 'gallery-thumb-btn';
      thumbBtn.setAttribute('aria-label', `Open ${entry.analysis.title}`);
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

      const dateEl = document.createElement('time');
      dateEl.className = 'gallery-date';
      dateEl.dateTime = entry.createdAt;
      dateEl.textContent = formatArchiveDate(entry.createdAt);
      metaRow.appendChild(dateEl);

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
        labelText.textContent = primaryScore.label;
        emotionWrap.appendChild(labelText);

        metaRow.appendChild(emotionWrap);
      }

      const titleHeading = document.createElement('h3');
      titleHeading.className = 'gallery-title';

      const titleBtn = document.createElement('button');
      titleBtn.type = 'button';
      titleBtn.className = 'gallery-title-btn';
      titleBtn.textContent = entry.analysis.title;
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
      removeBtn.setAttribute('aria-label', `Remove ${entry.analysis.title}`);
      removeBtn.addEventListener('click', () => {
        const removedTitle = entry.analysis.title;
        entries = removeJournalEntry(entry.id);
        if (activeEntryId === entry.id) {
          activeEntryId = null;
          isKept = false;
          updateKeepButtonUi();
        }
        renderGallery();
        announce(`Removed ${removedTitle} from past days.`);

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
        seedOffset: entry.seedOffset,
        animate: false,
      });
    });
  };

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
    const analysis = sameAsCurrent && currentAnalysis ? currentAnalysis : analyzeJournal(trimmed);
    const nextSeedOffset = sameAsCurrent ? currentSeedOffset + 1 : 0;

    if (!sameAsCurrent) {
      activeEntryId = null;
    }

    paintOnMainCanvas(trimmed, analysis, nextSeedOffset, {
      animate: true,
      kept: false,
      revealPlacardAnimation: !sameAsCurrent,
    });
    renderGallery();
  });

  // Clear inline validation state as soon as the user types
  textarea.addEventListener('input', () => {
    if (textarea.getAttribute('aria-invalid') === 'true' && textarea.value.trim().length > 0) {
      textarea.removeAttribute('aria-invalid');
      setFormHint(null);
    }
    if (voiceController?.isListening()) {
      voiceBaseText = textarea.value;
      voiceFinalBuffer = '';
    }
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

    const analysis = analyzeJournal(chosen.text);
    paintOnMainCanvas(chosen.text, analysis, 0, {
      animate: true,
      kept: false,
      revealPlacardAnimation: true,
    });
    renderGallery();
  });

  // Keep this day -> persist to localStorage Past Days archive
  keepButton.addEventListener('click', () => {
    if (!currentAnalysis || !currentText) {
      return;
    }

    const result = saveJournalEntry(currentText, currentAnalysis, currentSeedOffset);
    entries = result.entries;
    activeEntryId = result.entry.id;
    isKept = true;

    updateKeepButtonUi();
    renderGallery();
    announce(`Kept ${currentAnalysis.title} in your journal.`);
  });

  // Download PNG
  downloadButton.addEventListener('click', () => {
    if (!currentAnalysis) {
      return;
    }
    const dataUrl = exportPaintingDataUrl(currentAnalysis, currentSeedOffset, 1600, 1200);
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${slugifyFilename(currentAnalysis.title)}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    announce(`Downloaded ${currentAnalysis.title} as PNG.`);
  });

  // Watch it paint again
  replayButton.addEventListener('click', () => {
    if (!currentAnalysis || !currentText) {
      return;
    }
    paintingStage.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'nearest',
    });
    paintOnMainCanvas(currentText, currentAnalysis, currentSeedOffset, {
      animate: true,
      kept: isKept,
      revealPlacardAnimation: false,
    });
  });

  // Write another day
  anotherButton.addEventListener('click', () => {
    if (activeHandle) {
      activeHandle.cancel();
      activeHandle = null;
    }
    voiceController?.stop();
    setPaintingBusy(false);

    textarea.value = '';
    textarea.removeAttribute('aria-invalid');
    setFormHint(null);

    currentText = '';
    currentAnalysis = null;
    currentSeedOffset = 0;
    activeEntryId = null;
    isKept = false;

    placard.hidden = true;
    placard.classList.remove('is-entering');
    setAmbientForAnalysis(null);
    drawBlankPaper();
    renderGallery();

    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
    textarea.focus();
    announce('Cleared workspace for a new day.');
  });

  // Initial paint of blank cotton watercolor paper and saved archive
  drawBlankPaper();
  renderGallery();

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
          lastCanvasWidth = canvas.getBoundingClientRect().width || 660;
          paintEmotion(canvas, currentAnalysis, {
            seedOffset: currentSeedOffset,
            animate: false,
          });
        } else {
          drawBlankPaper();
        }
      }, 140);
    });
    resizeObserver.observe(canvasFrame);
  }

  return () => {
    if (activeHandle) {
      activeHandle.cancel();
    }
    if (announceTimer !== null) {
      window.clearTimeout(announceTimer);
    }
    if (resizeTimer !== null) {
      window.clearTimeout(resizeTimer);
    }
    resizeObserver?.disconnect();
    voiceController?.destroy();
  };
}
