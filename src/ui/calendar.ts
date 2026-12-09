import type { EmotionAnalysis } from '../emotion/types';
import { getEmotionSwatchColor, paintEmotion } from '../painter/index';
import type { JournalEntry } from './storage';

export interface CalendarViewOptions {
  container: HTMLElement;
  entries: JournalEntry[];
  activeEntryId: string | null;
  year: number;
  month: number; // 0..11
  selectedDateKey: string | null;
  formatFeelingLabel: (analysis: EmotionAnalysis) => string;
  onMonthChange: (year: number, month: number) => void;
  onSelectDateKey: (dateKey: string | null) => void;
  onSelectEntry: (entry: JournalEntry) => void;
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatMonthHeading(year: number, month: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month, 1));
}

function formatDayAriaDate(year: number, month: number, day: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(year, month, day));
}

function formatTrayDateHeading(dateKey: string): string {
  const parts = dateKey.split('-').map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return dateKey;
  }
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'long',
  }).format(new Date(parts[0], parts[1] - 1, parts[2]));
}

function formatEntryTime(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed);
}

function buildArrowIcon(direction: 'prev' | 'next'): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.6');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(ns, 'path');
  path.setAttribute(
    'd',
    direction === 'prev' ? 'M12.5 5L7.5 10L12.5 15' : 'M7.5 5L12.5 10L7.5 15',
  );
  svg.appendChild(path);
  return svg;
}

export function renderMonthCalendar(options: CalendarViewOptions): void {
  const {
    container,
    entries,
    activeEntryId,
    year,
    month,
    selectedDateKey,
    formatFeelingLabel,
    onMonthChange,
    onSelectDateKey,
    onSelectEntry,
  } = options;
  container.replaceChildren();

  const entriesByDate = new Map<string, JournalEntry[]>();
  for (const entry of entries) {
    const parsed = new Date(entry.createdAt);
    if (Number.isNaN(parsed.getTime())) {
      continue;
    }
    const key = toLocalDateKey(parsed);
    const list = entriesByDate.get(key) ?? [];
    list.push(entry);
    entriesByDate.set(key, list);
  }

  // Month header bar
  const nav = document.createElement('div');
  nav.className = 'calendar-nav';
  container.appendChild(nav);

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'calendar-nav-btn';
  prevBtn.setAttribute('aria-label', 'Previous month');
  prevBtn.appendChild(buildArrowIcon('prev'));
  prevBtn.addEventListener('click', () => {
    const prevDate = new Date(year, month - 1, 1);
    onMonthChange(prevDate.getFullYear(), prevDate.getMonth());
  });
  nav.appendChild(prevBtn);

  const monthTitle = document.createElement('h3');
  monthTitle.className = 'calendar-month-title';
  monthTitle.textContent = formatMonthHeading(year, month);
  nav.appendChild(monthTitle);

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'calendar-nav-btn';
  nextBtn.setAttribute('aria-label', 'Next month');
  nextBtn.appendChild(buildArrowIcon('next'));
  nextBtn.addEventListener('click', () => {
    const nextDate = new Date(year, month + 1, 1);
    onMonthChange(nextDate.getFullYear(), nextDate.getMonth());
  });
  nav.appendChild(nextBtn);

  // Weekday labels
  const weekdaysRow = document.createElement('div');
  weekdaysRow.className = 'calendar-weekdays';
  weekdaysRow.setAttribute('aria-hidden', 'true');
  for (const dayName of WEEKDAY_LABELS) {
    const label = document.createElement('span');
    label.className = 'calendar-weekday';
    label.textContent = dayName;
    weekdaysRow.appendChild(label);
  }
  container.appendChild(weekdaysRow);

  // Calendar grid
  const grid = document.createElement('div');
  grid.className = 'calendar-grid';
  grid.setAttribute('role', 'list');
  grid.setAttribute('aria-label', `Painted days in ${formatMonthHeading(year, month)}`);
  container.appendChild(grid);

  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayKey = toLocalDateKey(new Date());

  for (let blank = 0; blank < firstDayOfWeek; blank += 1) {
    const spacer = document.createElement('div');
    spacer.className = 'calendar-cell is-outside';
    spacer.setAttribute('aria-hidden', 'true');
    grid.appendChild(spacer);
  }

  const canvasesToPaint: Array<{ canvas: HTMLCanvasElement; entry: JournalEntry }> = [];

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateObj = new Date(year, month, day);
    const key = toLocalDateKey(dateObj);
    const dayEntries = entriesByDate.get(key) ?? [];
    const primaryEntry = dayEntries[0] ?? null;

    const cell = document.createElement('div');
    cell.className = 'calendar-cell';
    cell.setAttribute('role', 'listitem');
    if (key === todayKey) {
      cell.classList.add('is-today');
    }

    if (primaryEntry) {
      cell.classList.add('has-painting');
      const isSelectedMulti = selectedDateKey === key && dayEntries.length >= 2;
      if (isSelectedMulti || dayEntries.some((item) => item.id === activeEntryId)) {
        cell.classList.add('is-active');
      }
      if (isSelectedMulti) {
        cell.classList.add('is-selected-day');
      }

      const displayTitle = primaryEntry.customTitle || primaryEntry.analysis.title;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'calendar-day-btn';
      btn.dataset.dateKey = key;
      if (dayEntries.length >= 2) {
        btn.setAttribute('aria-expanded', isSelectedMulti ? 'true' : 'false');
        btn.setAttribute(
          'aria-label',
          `View ${dayEntries.length} paintings from ${formatDayAriaDate(year, month, day)}`,
        );
        btn.addEventListener('click', () => {
          onSelectDateKey(selectedDateKey === key ? null : key);
        });
      } else {
        btn.setAttribute(
          'aria-label',
          `Open ${formatDayAriaDate(year, month, day)}: ${displayTitle}`,
        );
        btn.addEventListener('click', () => {
          onSelectDateKey(null);
          onSelectEntry(primaryEntry);
        });
      }

      const miniCanvas = document.createElement('canvas');
      miniCanvas.className = 'calendar-thumb';
      miniCanvas.width = 160;
      miniCanvas.height = 120;
      miniCanvas.setAttribute('aria-hidden', 'true');
      btn.appendChild(miniCanvas);

      const num = document.createElement('span');
      num.className = 'calendar-day-num';
      num.textContent = String(day);
      btn.appendChild(num);

      if (dayEntries.length > 1) {
        const extra = document.createElement('span');
        extra.className = 'calendar-extra-count';
        extra.textContent = `+${dayEntries.length - 1}`;
        btn.appendChild(extra);
      }

      cell.appendChild(btn);
      canvasesToPaint.push({ canvas: miniCanvas, entry: primaryEntry });
    } else {
      const emptyDay = document.createElement('span');
      emptyDay.className = 'calendar-empty-day';
      emptyDay.textContent = String(day);
      cell.appendChild(emptyDay);
    }

    grid.appendChild(cell);
  }

  // Inline Multi-Entry Day Gallery Tray when a date with 2+ paintings is selected
  const selectedEntries = selectedDateKey ? entriesByDate.get(selectedDateKey) ?? [] : [];
  if (selectedDateKey && selectedEntries.length >= 2) {
    const tray = document.createElement('div');
    tray.className = 'calendar-day-tray';
    tray.id = 'calendar-day-tray';
    tray.setAttribute('role', 'region');
    tray.setAttribute(
      'aria-label',
      `Paintings from ${formatTrayDateHeading(selectedDateKey)}`,
    );

    const trayHeader = document.createElement('div');
    trayHeader.className = 'calendar-tray-header';
    tray.appendChild(trayHeader);

    const trayTitle = document.createElement('p');
    trayTitle.className = 'calendar-tray-title';
    trayTitle.textContent = `${formatTrayDateHeading(selectedDateKey)} \u00B7 ${selectedEntries.length} paintings`;
    trayHeader.appendChild(trayTitle);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'calendar-tray-close';
    closeBtn.className = 'quiet-action calendar-tray-close';
    closeBtn.textContent = 'Close';
    closeBtn.addEventListener('click', () => onSelectDateKey(null));
    trayHeader.appendChild(closeBtn);

    const trayList = document.createElement('ul');
    trayList.className = 'calendar-tray-grid';
    trayList.setAttribute('role', 'list');
    tray.appendChild(trayList);

    for (const entry of selectedEntries) {
      const li = document.createElement('li');
      li.className = 'calendar-tray-item';

      const cardBtn = document.createElement('button');
      cardBtn.type = 'button';
      cardBtn.className = 'calendar-tray-card';
      if (entry.id === activeEntryId) {
        cardBtn.classList.add('is-active');
      }
      const displayTitle = entry.customTitle || entry.analysis.title;
      cardBtn.setAttribute('aria-label', `Open ${displayTitle}`);
      cardBtn.addEventListener('click', () => onSelectEntry(entry));

      const cardCanvas = document.createElement('canvas');
      cardCanvas.className = 'calendar-tray-thumb';
      cardCanvas.width = 240;
      cardCanvas.height = 180;
      cardCanvas.setAttribute('aria-hidden', 'true');
      cardBtn.appendChild(cardCanvas);

      const cardMeta = document.createElement('span');
      cardMeta.className = 'calendar-tray-meta';

      const metaTop = document.createElement('span');
      metaTop.className = 'calendar-tray-meta-top';

      const timeSpan = document.createElement('span');
      timeSpan.className = 'calendar-tray-time';
      timeSpan.textContent = formatEntryTime(entry.createdAt);
      metaTop.appendChild(timeSpan);

      const primaryScore = entry.analysis.emotions[0];
      if (primaryScore) {
        const feelingSpan = document.createElement('span');
        feelingSpan.className = 'calendar-tray-feeling';

        const dot = document.createElement('span');
        dot.className = 'pigment-dot';
        dot.setAttribute('aria-hidden', 'true');
        dot.style.backgroundColor = getEmotionSwatchColor(primaryScore.id);
        feelingSpan.appendChild(dot);

        const textSpan = document.createElement('span');
        textSpan.textContent = formatFeelingLabel(entry.analysis);
        feelingSpan.appendChild(textSpan);

        metaTop.appendChild(feelingSpan);
      }
      cardMeta.appendChild(metaTop);

      const titleSpan = document.createElement('span');
      titleSpan.className = 'calendar-tray-entry-title';
      titleSpan.textContent = displayTitle;
      cardMeta.appendChild(titleSpan);

      const snippetSpan = document.createElement('span');
      snippetSpan.className = 'calendar-tray-snippet';
      snippetSpan.textContent = entry.text;
      cardMeta.appendChild(snippetSpan);

      cardBtn.appendChild(cardMeta);
      li.appendChild(cardBtn);
      trayList.appendChild(li);

      canvasesToPaint.push({ canvas: cardCanvas, entry });
    }

    container.appendChild(tray);
  }

  for (const { canvas, entry } of canvasesToPaint) {
    paintEmotion(canvas, entry.analysis, {
      compositionSeed: entry.analysis.seed,
      textureSeedOffset: entry.textureSeedOffset,
      animate: false,
    });
  }
}
