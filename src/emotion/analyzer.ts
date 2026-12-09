import type { ArcPoint, ArtistCorrection, EmotionAnalysis, EmotionId, EmotionScore } from './types';
import {
  COMMON_ACRONYMS,
  CONTEXT_THEME_WORDS,
  CONTRASTIVE_CONJUNCTIONS,
  DIMINISHERS,
  EMOTION_COPY_BANK,
  EMOTION_IDS,
  EMOTION_LABELS,
  EMOTION_PROFILES,
  IDIOM_LEXICON,
  INTENSIFIERS,
  NEGATION_REDIRECT,
  NEGATION_STOPPERS,
  NEGATION_WORDS,
  STEM_LEXICON,
  WORD_LEXICON,
  type ContextTheme,
  type EmotionWeights,
  type IdiomEntry,
} from './lexicon';
import { buildExperienceLayer, truncateQuoteCleanly, type ClauseSummary } from './experience';
import {
  EMOTION_VAD,
  IMPLICIT_IMAGERY_PATTERNS,
  LITERARY_LEMMA_LEXICON,
  applyPlutchikDyads,
  computeVadResonance,
  detectEntrySarcasm,
  extractPsycholinguisticProfile,
  lemmatizeCandidates,
  weightsToVad,
  type VadVector,
} from './psycholinguistics';

export { EMOTION_LABELS };

interface Token {
  raw: string;
  lower: string;
  start: number;
  end: number;
  isAllCaps: boolean;
  isElongated: boolean;
}

interface ClauseSegment {
  text: string;
  start: number;
  end: number;
  sentenceIndex: number;
  clauseIndexInSentence: number;
  startsWithContrastive: boolean;
  followsConcessive: boolean;
  tokens: Token[];
}

interface EvidenceSpan {
  emotion: EmotionId;
  score: number;
  clauseIndex: number;
  matchStart: number;
  matchEnd: number;
  fromNegation: boolean;
}

interface ClauseAnalysis {
  segment: ClauseSegment;
  scores: Record<EmotionId, number>;
  suppressed: Set<EmotionId>;
  arousalDelta: number;
  vad: VadVector;
  vadWeight: number;
  evidence: EvidenceSpan[];
  weightMultiplier: number;
}

interface IndexedPhrase {
  entry: IdiomEntry;
  words: string[];
  vad?: VadVector;
  sarcasticOnly?: boolean;
}

const SARCASTIC_PRAISE_ENTRIES: readonly IndexedPhrase[] = [
  'oh great',
  'just great',
  'just wonderful',
  'just fantastic',
  'just awesome',
  'just what i needed',
  'how lovely',
  'how wonderful',
  'how fantastic',
  'love it when',
  'nothing better than',
  'thrilled to spend',
  'absolutely thrilled',
  'so glad another',
  'another perfect day',
  'another wonderful day',
  'another fantastic day',
  'another great day',
  'everything went exactly as planned',
  'went exactly as planned',
  'best day ever',
  'living the dream',
  'just my luck',
  'love that for me',
].map((phrase) => ({
  entry: {
    phrase,
    weights: { frustration: 1.55 },
    arousalDelta: 0.06,
    selfContainedNegation: true,
  },
  words: phrase.split(' '),
  vad: { valence: -0.68, arousal: 0.64, dominance: 0.58 },
  sarcasticOnly: true,
}));

const IDIOM_INDEX: Map<string, IndexedPhrase[]> = buildIdiomIndex();

function buildIdiomIndex(): Map<string, IndexedPhrase[]> {
  const index = new Map<string, IndexedPhrase[]>();
  const addItem = (item: IndexedPhrase) => {
    const first = item.words[0];
    const bucket = index.get(first) ?? [];
    bucket.push(item);
    index.set(first, bucket);
  };

  for (const item of SARCASTIC_PRAISE_ENTRIES) {
    addItem(item);
  }
  for (const entry of IDIOM_LEXICON) {
    addItem({ entry, words: entry.phrase.toLowerCase().split(' ') });
  }
  for (const img of IMPLICIT_IMAGERY_PATTERNS) {
    addItem({
      entry: {
        phrase: img.phrase,
        weights: img.weights,
        selfContainedNegation: img.selfContainedNegation,
      },
      words: img.phrase.toLowerCase().split(' '),
      vad: img.vad,
    });
  }

  for (const bucket of index.values()) {
    bucket.sort((a, b) => {
      if (b.words.length !== a.words.length) return b.words.length - a.words.length;
      return (b.sarcasticOnly ? 1 : 0) - (a.sarcasticOnly ? 1 : 0);
    });
  }
  return index;
}

function createZeroScores(): Record<EmotionId, number> {
  return {
    joy: 0,
    excitement: 0,
    calm: 0,
    gratitude: 0,
    hope: 0,
    nostalgia: 0,
    melancholy: 0,
    anxiety: 0,
    frustration: 0,
    wonder: 0,
  };
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function roundTo(value: number, digits = 4): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/**
 * Deterministic positive 32-bit FNV-1a integer hash derived from normalized text.
 */
function computeSeed(text: string): number {
  const normalized = text.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalized) return 104729;
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const positive = (hash >>> 0) % 2147483646;
  return positive + 1;
}

/**
 * Normalize curly quotes 1-to-1 so character offsets stay identical to originalText.
 */
function normalizeQuotesKeepOffsets(text: string): string {
  return text.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');
}

function tokenizeSlice(originalText: string, normText: string, sliceStart: number, sliceEnd: number): Token[] {
  const tokens: Token[] = [];
  const slice = normText.slice(sliceStart, sliceEnd);
  const regex = /(?:\d+[A-Za-z]+|[A-Za-z]+(?:'[A-Za-z]+)?)/g;
  let match: RegExpExecArray | null = regex.exec(slice);
  while (match !== null) {
    const start = sliceStart + match.index;
    const end = start + match[0].length;
    const raw = originalText.slice(start, end);
    const lower = match[0].toLowerCase();
    const isAllCaps =
      raw.length >= 3 &&
      raw === raw.toUpperCase() &&
      /[A-Z]/.test(raw) &&
      !COMMON_ACRONYMS.has(raw);
    const isElongated = /(.)\1{2,}/i.test(lower);
    tokens.push({ raw, lower, start, end, isAllCaps, isElongated });
    match = regex.exec(slice);
  }
  return tokens;
}

const CLAUSE_SPLIT_CONJUNCTIONS = new Set<string>([
  'but',
  'however',
  'yet',
  'though',
  'although',
  'until',
  'instead',
  'nonetheless',
  'nevertheless',
  'while',
  'whereas',
]);

const SUBJECT_STARTERS = new Set<string>([
  'i',
  "i'm",
  "i've",
  "i'd",
  "i'll",
  'we',
  "we're",
  "we've",
  'it',
  "it's",
  'my',
  'they',
  "they're",
  'she',
  'he',
  'everything',
  'everyone',
  'nothing',
  'when',
  'then',
]);

const LAUGH_VERBS = new Set<string>([
  'laugh',
  'laughed',
  'laughing',
  'smile',
  'smiled',
  'smiling',
  'grin',
  'grinned',
  'grinning',
  'giggle',
  'giggled',
  'giggling',
  'chuckle',
  'chuckled',
]);

const CONCESSIVE_STARTERS = new Set<string>(['although', 'though', 'while']);

/**
 * Protect abbreviations ("a.m.", "p.m.", "Mr.", "Mrs.", "Ms.", "Dr.", "Prof.", "Sr.", "Jr.",
 * "St.", "vs.", "etc.", "e.g.", "i.e."), decimal numbers ("9.5"), and clock colons ("9:00")
 * 1-to-1 so sentence/clause boundary regexes never split inside times, decimals, or honorifics.
 */
function maskNonBoundaryPunctuation(text: string): string {
  return text
    .replace(/\b([ap])\.m\./gi, (_, ap: string) => `${ap}_m_`)
    .replace(/\b([ei])\.([ge])\./gi, (_, a: string, b: string) => `${a}_${b}_`)
    .replace(/\b(Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc)\./gi, (_, abbr: string) => `${abbr}_`)
    .replace(/(\d)\.(\d)/g, '$1_$2')
    .replace(/(\d):(\d{2})/g, '$1_$2');
}

/**
 * Shared abbreviation-safe sentence splitter (protects a.m., p.m., Mr., Dr., decimals, etc.).
 */
export function splitSentences(text: string): string[] {
  const safe = typeof text === 'string' ? text : '';
  const norm = normalizeQuotesKeepOffsets(safe);
  const masked = maskNonBoundaryPunctuation(norm);
  const out: string[] = [];
  const sentenceRegex = /[^.!?\n\u2026]+(?:[.!?\u2026]+|$)/g;
  let m: RegExpExecArray | null = sentenceRegex.exec(masked);
  while (m !== null) {
    const rawSeg = m[0];
    const leadTrim = rawSeg.length - rawSeg.trimStart().length;
    const trailTrim = rawSeg.length - rawSeg.trimEnd().length;
    const start = m.index + leadTrim;
    const end = m.index + rawSeg.length - trailTrim;
    if (end > start) {
      const segment = safe.slice(start, end);
      if (/[A-Za-z0-9]/.test(segment)) {
        out.push(segment);
      }
    }
    m = sentenceRegex.exec(masked);
  }
  return out;
}

/**
 * Split text into sentences and then clauses while preserving exact original character indices.
 */
function segmentText(originalText: string, normText: string): {
  sentences: Array<{ text: string; start: number; end: number }>;
  clauses: ClauseSegment[];
} {
  const sentences: Array<{ text: string; start: number; end: number }> = [];
  const maskedText = maskNonBoundaryPunctuation(normText);
  const sentenceRegex = /[^.!?\n\u2026]+(?:[.!?\u2026]+|$)/g;
  let sMatch: RegExpExecArray | null = sentenceRegex.exec(maskedText);

  while (sMatch !== null) {
    const rawSeg = sMatch[0];
    const leadTrim = rawSeg.length - rawSeg.trimStart().length;
    const trailTrim = rawSeg.length - rawSeg.trimEnd().length;
    const start = sMatch.index + leadTrim;
    const end = sMatch.index + rawSeg.length - trailTrim;
    if (end > start) {
      const text = originalText.slice(start, end);
      if (/[A-Za-z0-9]/.test(text)) {
        sentences.push({ text, start, end });
      }
    }
    sMatch = sentenceRegex.exec(maskedText);
  }

  const clauses: ClauseSegment[] = [];

  sentences.forEach((sentence, sentenceIndex) => {
    // First split on strong clause punctuation (; : — – -- or comma) using maskedText so 9:00 stays intact
    const roughRanges: Array<{ start: number; end: number }> = [];
    const punctRegex = /[^,;:\u2014\u2013]+/g;
    const slice = maskedText.slice(sentence.start, sentence.end);
    let pMatch: RegExpExecArray | null = punctRegex.exec(slice);
    while (pMatch !== null) {
      const part = pMatch[0];
      // Also split on double-hyphen "--"
      const subParts = part.split('--');
      let offset = pMatch.index;
      for (const sub of subParts) {
        const lTrim = sub.length - sub.trimStart().length;
        const rTrim = sub.length - sub.trimEnd().length;
        const absStart = sentence.start + offset + lTrim;
        const absEnd = sentence.start + offset + sub.length - rTrim;
        if (absEnd > absStart) {
          roughRanges.push({ start: absStart, end: absEnd });
        }
        offset += sub.length + 2;
      }
      pMatch = punctRegex.exec(slice);
    }

    // Merge tiny comma fragments (1 word unless it carries emotional meaning like "exhausted" or "relieved")
    const mergedRanges: Array<{ start: number; end: number }> = [];
    for (const range of roughRanges) {
      const toks = tokenizeSlice(originalText, normText, range.start, range.end);
      if (toks.length === 0) continue;
      if (
        mergedRanges.length > 0 &&
        toks.length === 1 &&
        !lookupWordWeights(toks[0].lower) &&
        !NEGATION_WORDS.has(toks[0].lower)
      ) {
        mergedRanges[mergedRanges.length - 1].end = range.end;
      } else {
        mergedRanges.push({ ...range });
      }
    }

    // Further split long compound clauses on inline contrastive markers or "and <subject>"
    const finalRanges: Array<{ start: number; end: number }> = [];
    for (const range of mergedRanges) {
      const toks = tokenizeSlice(originalText, normText, range.start, range.end);
      let currentStart = range.start;
      let wordsSinceSplit = 0;

      for (let i = 0; i < toks.length; i += 1) {
        const w = toks[i].lower;
        const remaining = toks.length - i;

        const isLaughUntil =
          w === 'until' &&
          toks.slice(Math.max(0, i - 4), i).some((t) => LAUGH_VERBS.has(t.lower));

        const isInlineContrast =
          wordsSinceSplit >= 2 &&
          remaining >= 2 &&
          CLAUSE_SPLIT_CONJUNCTIONS.has(w) &&
          !isLaughUntil &&
          !(w === 'still' && i > 0 && (toks[i - 1].lower === 'am' || toks[i - 1].lower === 'is' || toks[i - 1].lower === 'was'));

        const isThenPivot =
          wordsSinceSplit >= 3 &&
          remaining >= 3 &&
          (w === 'then' || w === 'finally' || w === 'eventually');

        const isCompoundAndSubject =
          wordsSinceSplit >= 3 &&
          remaining >= 4 &&
          w === 'and' &&
          SUBJECT_STARTERS.has(toks[i + 1].lower);

        if (isInlineContrast || isThenPivot || isCompoundAndSubject) {
          const prevEnd = toks[i - 1].end;
          if (prevEnd > currentStart) {
            finalRanges.push({ start: currentStart, end: prevEnd });
          }
          currentStart = toks[i].start;
          wordsSinceSplit = 1;
        } else {
          wordsSinceSplit += 1;
        }
      }

      if (range.end > currentStart) {
        finalRanges.push({ start: currentStart, end: range.end });
      }
    }

    let previousWasConcessive = false;
    finalRanges.forEach((range, clauseIndexInSentence) => {
      const tokens = tokenizeSlice(originalText, normText, range.start, range.end);
      if (tokens.length === 0) return;
      const firstWord = tokens[0].lower;
      const secondWord = tokens[1]?.lower ?? '';
      const startsWithContrastive =
        CONTRASTIVE_CONJUNCTIONS.has(firstWord) ||
        (firstWord === 'and' && CONTRASTIVE_CONJUNCTIONS.has(secondWord)) ||
        (firstWord === 'then' && (secondWord === 'finally' || clauseIndexInSentence > 0));
      const isConcessive =
        CONCESSIVE_STARTERS.has(firstWord) ||
        (firstWord === 'even' && secondWord === 'though');

      clauses.push({
        text: originalText.slice(range.start, range.end),
        start: range.start,
        end: range.end,
        sentenceIndex,
        clauseIndexInSentence,
        startsWithContrastive,
        followsConcessive: previousWasConcessive,
        tokens,
      });

      previousWasConcessive = isConcessive;
    });
  });

  return { sentences, clauses };
}

function collapseElongation(word: string): string[] {
  const forms: string[] = [];
  if (/(.)\1{2,}/.test(word)) {
    const doubleCollapsed = word.replace(/(.)\1{2,}/g, '$1$1');
    const singleCollapsed = word.replace(/(.)\1{2,}/g, '$1');
    if (doubleCollapsed !== word) forms.push(doubleCollapsed);
    if (singleCollapsed !== word && singleCollapsed !== doubleCollapsed) forms.push(singleCollapsed);
  }
  return forms;
}

function generateInflectionCandidates(word: string): string[] {
  const candidates: string[] = [];
  if (word.length <= 3) return candidates;

  if (word.endsWith('ies') && word.length > 4) {
    candidates.push(`${word.slice(0, -3)}y`);
  }
  if (word.endsWith('ied') && word.length > 4) {
    candidates.push(`${word.slice(0, -3)}y`);
  }
  if (word.endsWith('ing') && word.length > 5) {
    const base = word.slice(0, -3);
    candidates.push(base, `${base}e`);
    if (base.length >= 3 && base[base.length - 1] === base[base.length - 2]) {
      candidates.push(base.slice(0, -1));
    }
    if (base.endsWith('ck')) {
      candidates.push(base.slice(0, -1));
    }
  }
  if (word.endsWith('ed') && word.length > 4) {
    const base = word.slice(0, -2);
    candidates.push(base, `${base}e`);
    if (base.length >= 3 && base[base.length - 1] === base[base.length - 2]) {
      candidates.push(base.slice(0, -1));
    }
  }
  if (word.endsWith('ly') && word.length > 4) {
    const base = word.slice(0, -2);
    candidates.push(base);
    if (base.endsWith('i')) {
      candidates.push(`${base.slice(0, -1)}y`);
    }
  }
  if (word.endsWith('ness') && word.length > 6) {
    const base = word.slice(0, -4);
    candidates.push(base);
    if (base.endsWith('i')) {
      candidates.push(`${base.slice(0, -1)}y`);
    }
  }
  if (word.endsWith('est') && word.length > 5) {
    const base = word.slice(0, -3);
    candidates.push(base, `${base}e`);
    if (base.endsWith('i')) {
      candidates.push(`${base.slice(0, -1)}y`);
    }
  }
  if (word.endsWith('er') && word.length > 4) {
    const base = word.slice(0, -2);
    candidates.push(base, `${base}e`);
    if (base.endsWith('i')) {
      candidates.push(`${base.slice(0, -1)}y`);
    }
  }
  if (word.endsWith('es') && word.length > 4) {
    candidates.push(word.slice(0, -2), word.slice(0, -1));
  } else if (word.endsWith('s') && !word.endsWith('ss') && word.length > 3) {
    candidates.push(word.slice(0, -1));
  }

  return candidates;
}

function lookupWordWeights(word: string): EmotionWeights | null {
  if (WORD_LEXICON[word]) return WORD_LEXICON[word];
  if (LITERARY_LEMMA_LEXICON[word]) return LITERARY_LEMMA_LEXICON[word];

  for (const collapsed of collapseElongation(word)) {
    if (WORD_LEXICON[collapsed]) return WORD_LEXICON[collapsed];
    if (LITERARY_LEMMA_LEXICON[collapsed]) return LITERARY_LEMMA_LEXICON[collapsed];
  }

  for (const candidate of lemmatizeCandidates(word)) {
    if (WORD_LEXICON[candidate]) return WORD_LEXICON[candidate];
    if (LITERARY_LEMMA_LEXICON[candidate]) return LITERARY_LEMMA_LEXICON[candidate];
  }

  for (const candidate of generateInflectionCandidates(word)) {
    if (WORD_LEXICON[candidate]) return WORD_LEXICON[candidate];
    if (LITERARY_LEMMA_LEXICON[candidate]) return LITERARY_LEMMA_LEXICON[candidate];
  }

  if (word.length >= 6) {
    for (const stem of STEM_LEXICON) {
      if (word.startsWith(stem.prefix)) {
        return stem.weights;
      }
    }
  }

  return null;
}

/**
 * Inspect preceding tokens inside the same clause for negation, intensifiers, and diminishers.
 */
function inspectPrecedingModifiers(
  tokens: Token[],
  targetIndex: number,
  nonNegatingIndices: Set<number>,
  hyperboleBoostIndices: Map<number, number>
): { negated: boolean; strongNegation: boolean; multiplier: number } {
  let negated = false;
  let strongNegation = false;
  let multiplier = 1.0;

  // Check for "not ... at all" after target word too
  const next1 = tokens[targetIndex + 1]?.lower;
  const next2 = tokens[targetIndex + 2]?.lower;
  const hasTrailingAtAll = next1 === 'at' && next2 === 'all';

  const lookbackStart = Math.max(0, targetIndex - 4);
  for (let k = targetIndex - 1; k >= lookbackStart; k -= 1) {
    const rawWord = tokens[k].lower;
    const collapsed = collapseElongation(rawWord)[0] ?? rawWord;

    // Stop negation and modifier search if a clause stopper sits between k and targetIndex
    if (NEGATION_STOPPERS.has(rawWord)) {
      break;
    }

    // Check hyperbolic boost (e.g. "never felt so <happy>")
    const hyperBoost = hyperboleBoostIndices.get(k);
    if (hyperBoost) {
      multiplier *= hyperBoost;
      continue;
    }

    // Check "at all" right before target (e.g. "not at all anxious")
    if (rawWord === 'all' && k > 0 && tokens[k - 1].lower === 'at') {
      strongNegation = true;
      continue;
    }

    // Check "a little" / "a bit" / "kind of" / "sort of"
    if (targetIndex - k <= 3) {
      if ((rawWord === 'little' || rawWord === 'bit') && k > 0 && tokens[k - 1].lower === 'a') {
        multiplier *= 0.6;
        continue;
      }
      if (rawWord === 'of' && k > 0 && (tokens[k - 1].lower === 'kind' || tokens[k - 1].lower === 'sort')) {
        multiplier *= 0.68;
        continue;
      }
    }

    // Intensifiers and diminishers within 2 words (or 3 if separated by "a"/"of")
    if (targetIndex - k <= 2) {
      if (INTENSIFIERS[rawWord] !== undefined) {
        multiplier *= INTENSIFIERS[rawWord];
        if (tokens[k].isElongated) multiplier *= 1.12;
        continue;
      }
      if (INTENSIFIERS[collapsed] !== undefined) {
        multiplier *= INTENSIFIERS[collapsed] * 1.1;
        continue;
      }
      if (
        DIMINISHERS[rawWord] !== undefined &&
        rawWord !== 'kind' &&
        rawWord !== 'sort' &&
        rawWord !== 'little' &&
        rawWord !== 'bit'
      ) {
        multiplier *= DIMINISHERS[rawWord];
        continue;
      }
    }

    // Negation words
    if (NEGATION_WORDS.has(rawWord) && !nonNegatingIndices.has(k)) {
      // Special check: "free" only negates as "free of/from <X>"
      if (rawWord === 'free') {
        const afterFree = tokens[k + 1]?.lower;
        if (afterFree !== 'of' && afterFree !== 'from') continue;
      }
      // Special check: "barely" / "hardly" before an emotion word dampens/negates
      negated = true;
      if (hasTrailingAtAll || rawWord === 'never' || rawWord === 'without') {
        strongNegation = true;
      }
      break;
    }
  }

  return {
    negated,
    strongNegation: negated && (strongNegation || hasTrailingAtAll),
    multiplier: clamp(multiplier, 0.42, 2.0),
  };
}

const SARCASTIC_POSITIVE_WORDS = new Set([
  'great', 'perfect', 'wonderful', 'fantastic', 'awesome', 'lovely', 'thrilled', 'glad',
  'delighted', 'amazing', 'excited', 'brilliant', 'splendid', 'best',
]);

const UNFULFILLED_LOSS_PATTERNS = [
  ' did not get ',
  " didn't get ",
  ' never got ',
  ' failed to get ',
  ' could not get ',
  " couldn't get ",
  ' fell through ',
  ' turned down ',
  ' rejected ',
  ' letdown ',
  ' missed out ',
  ' did not work out ',
  " didn't work out ",
  ' lost out ',
  ' not what ',
];

function analyzeClause(
  segment: ClauseSegment,
  clauseIndex: number,
  sentenceIsSarcastic: boolean,
  sentenceHasUnfulfilledLoss = false,
  entryNegatesLoneliness = false
): ClauseAnalysis {
  const scores = createZeroScores();
  const suppressed = new Set<EmotionId>();
  if (sentenceIsSarcastic) {
    // Strictly prevent deadpan/sarcastic hyperbole from leaking into joy or excitement
    suppressed.add('joy');
    suppressed.add('excitement');
  }
  const evidence: EvidenceSpan[] = [];
  let arousalDelta = 0;
  let vadSumV = 0;
  let vadSumA = 0;
  let vadSumD = 0;
  let vadWeight = 0;

  const accumulateVad = (vad: VadVector, weight: number, negated: boolean) => {
    if (weight <= 0) return;
    const v = negated ? -vad.valence * 0.55 : vad.valence;
    const d = negated ? 1 - vad.dominance : vad.dominance;
    vadSumV += v * weight;
    vadSumA += vad.arousal * weight;
    vadSumD += d * weight;
    vadWeight += weight;
  };

  const { tokens } = segment;
  const consumed = new Set<number>();
  const nonNegatingIndices = new Set<number>();
  const hyperboleBoostIndices = new Map<number, number>();

  // Step 1: Identify hyperbolic superlative patterns so "never" / "couldn't" intensify rather than negate
  for (let i = 0; i < tokens.length; i += 1) {
    const w0 = tokens[i].lower;
    const w1 = tokens[i + 1]?.lower;
    const w2 = tokens[i + 2]?.lower;
    const w3 = tokens[i + 3]?.lower;

    if (
      w0 === 'never' &&
      (w1 === 'felt' || w1 === 'been') &&
      (w2 === 'so' || w2 === 'more' || w2 === 'this' || w2 === 'as')
    ) {
      nonNegatingIndices.add(i);
      hyperboleBoostIndices.set(i + 2, 1.48);
    }
    if (
      (w0 === "couldn't" || w0 === "can't" || w0 === 'cannot') &&
      (w1 === 'be' || w1 === 'feel') &&
      (w2 === 'more' || (w2 === 'any' && w3 === 'more'))
    ) {
      nonNegatingIndices.add(i);
      hyperboleBoostIndices.set(w2 === 'any' ? i + 3 : i + 2, 1.48);
    }
    if (w0 === 'not' && w1 === 'only') {
      nonNegatingIndices.add(i);
    }
  }

  // Step 2: Longest-match multi-word idioms, embodied/sensory imagery, and ironic praise frames
  for (let i = 0; i < tokens.length; i += 1) {
    if (consumed.has(i)) continue;
    const bucket = IDIOM_INDEX.get(tokens[i].lower);
    if (!bucket) continue;

    for (const candidate of bucket) {
      if (candidate.sarcasticOnly && !sentenceIsSarcastic) continue;
      const len = candidate.words.length;
      if (i + len > tokens.length) continue;

      let matched = true;
      for (let j = 0; j < len; j += 1) {
        if (consumed.has(i + j) || tokens[i + j].lower !== candidate.words[j]) {
          matched = false;
          break;
        }
      }
      if (!matched) continue;

      for (let j = 0; j < len; j += 1) {
        consumed.add(i + j);
        // Prevent negators inside a consumed idiom (e.g. "can't" in "can't wait")
        // from leaking out to negate later cues in the same clause.
        nonNegatingIndices.add(i + j);
      }

      const mods = candidate.entry.selfContainedNegation
        ? { negated: false, strongNegation: false, multiplier: 1.0 }
        : inspectPrecedingModifiers(tokens, i, nonNegatingIndices, hyperboleBoostIndices);

      const spanStart = tokens[i].start;
      const spanEnd = tokens[i + len - 1].end;

      if (candidate.entry.arousalDelta) {
        arousalDelta += mods.negated
          ? -candidate.entry.arousalDelta * 0.6
          : candidate.entry.arousalDelta;
      }

      const cueVad = candidate.vad ?? weightsToVad(candidate.entry.weights);
      const cueMass = Object.values(candidate.entry.weights).reduce((s, v) => s + (v ?? 0), 0);
      accumulateVad(cueVad, cueMass * mods.multiplier, mods.negated);

      applyCueWeights(
        candidate.entry.weights,
        mods,
        scores,
        suppressed,
        evidence,
        clauseIndex,
        spanStart,
        spanEnd
      );
      break;
    }
  }

  // Step 3: Single-word, lemmatized literary, inflection, and stem matching
  const clauseHasLaughter = tokens.some(
    (t) => LAUGH_VERBS.has(t.lower) || t.lower === 'laughter'
  );
  const laughHurtWords = new Set(['hurt', 'hurts', 'hurting', 'ache', 'ached', 'aching', 'sore', 'cried', 'crying', 'tears']);
  const clauseHasRupture = tokens.some((t) =>
    [
      'betrayal', 'betrayed', 'betray', 'split', 'shattered', 'severed', 'fractured',
      'broke', 'broken', 'ruined', 'destroyed', 'abandoned', 'deceived',
      'argued', 'argument', 'fought', 'fight', 'yelled', 'screamed', 'slammed',
    ].includes(t.lower)
  );
  const warmSocialWords = new Set(['friendship', 'friends', 'family', 'trust', 'love', 'loved', 'together', 'bond', 'company']);
  const heavySettlingNouns = new Set([
    'grief', 'sorrow', 'sadness', 'heaviness', 'heavy', 'gloom', 'dread', 'despair',
    'loneliness', 'emptiness', 'melancholy', 'fog', 'darkness', 'shadow', 'ache', 'silence',
  ]);
  const clauseHasHeavySettler = tokens.some((t) => heavySettlingNouns.has(t.lower));
  const clausePaddedText = ` ${tokens.map((t) => t.lower).join(' ')} `;
  const clauseHasUnfulfilledLoss =
    UNFULFILLED_LOSS_PATTERNS.some((pat) => clausePaddedText.includes(pat)) ||
    (sentenceHasUnfulfilledLoss &&
      (clausePaddedText.includes(' were ') ||
        clausePaddedText.includes(' was ') ||
        clausePaddedText.includes(' had ') ||
        clausePaddedText.includes(' hoped ') ||
        clausePaddedText.includes(' expected ') ||
        clausePaddedText.includes(' wished ')));
  const unfulfilledHopeWords = new Set([
    'hope', 'hoped', 'hoping', 'expected', 'expecting', 'dreamed', 'pictured', 'picturing', 'wished',
  ]);

  for (let i = 0; i < tokens.length; i += 1) {
    if (consumed.has(i)) continue;
    const tok = tokens[i];
    const w = tok.lower;

    // Suppress positive hope/anticipation when the clause describes an unfulfilled hope or loss ("did not get ... hoped for")
    if (clauseHasUnfulfilledLoss && unfulfilledHopeWords.has(w)) {
      suppressed.add('hope');
      accumulateVad(EMOTION_VAD.melancholy, 0.45, false);
      applyCueWeights(
        { melancholy: 0.45 },
        { negated: false, strongNegation: false, multiplier: 1.0 },
        scores,
        suppressed,
        evidence,
        clauseIndex,
        tok.start,
        tok.end
      );
      continue;
    }

    // Suppress warm social gratitude/joy when the clause describes betrayal or relational rupture
    if (clauseHasRupture && warmSocialWords.has(w)) {
      continue;
    }

    // Chosen solitude guard: "alone" inside a content/peaceful clause or after "not lonely" is calm solitude, NOT melancholy
    if (w === 'alone') {
      const hasPositiveSolitude =
        entryNegatesLoneliness ||
        tokens.some((t) =>
          ['content', 'contented', 'peaceful', 'relaxed', 'happy', 'glad', 'enjoy', 'enjoyed', 'comfortable', 'perfectly', 'fine', 'calm', 'good'].includes(
            t.lower
          )
        );
      if (hasPositiveSolitude) {
        accumulateVad(EMOTION_VAD.calm, 0.45, false);
        applyCueWeights(
          { calm: 0.45 },
          { negated: false, strongNegation: false, multiplier: 1.0 },
          scores,
          suppressed,
          evidence,
          clauseIndex,
          tok.start,
          tok.end
        );
        continue;
      }
    }

    // Do not read "settled" as peaceful calm when grief/sorrow/heaviness is what settled over the writer
    if ((w === 'settled' || w === 'settling') && (clauseHasHeavySettler || scores.melancholy >= 0.7 || scores.anxiety >= 0.7)) {
      accumulateVad(EMOTION_VAD.melancholy, 0.4, false);
      applyCueWeights(
        { melancholy: 0.4 },
        { negated: false, strongNegation: false, multiplier: 1.0 },
        scores,
        suppressed,
        evidence,
        clauseIndex,
        tok.start,
        tok.end
      );
      continue;
    }

    // Flip sarcastic praise words in deadpan/friction-laden sarcastic sentences ("Great.", "Absolutely thrilled...")
    if (sentenceIsSarcastic && SARCASTIC_POSITIVE_WORDS.has(w)) {
      const sarcasticWeights: EmotionWeights = { frustration: 1.25 };
      accumulateVad({ valence: -0.68, arousal: 0.64, dominance: 0.58 }, 1.25, false);
      applyCueWeights(
        sarcasticWeights,
        { negated: false, strongNegation: false, multiplier: 1.0 },
        scores,
        suppressed,
        evidence,
        clauseIndex,
        tok.start,
        tok.end
      );
      continue;
    }

    // General laughter-exertion guard (e.g. "laughed until my jaw hurt", "laughed till tears ran")
    if (clauseHasLaughter && laughHurtWords.has(w)) {
      const lookback = tokens.slice(Math.max(0, i - 5), i).map((t) => t.lower);
      if (
        lookback.some((lw) => LAUGH_VERBS.has(lw) || lw === 'until' || lw === 'till' || lw === 'hard')
      ) {
        accumulateVad(EMOTION_VAD.joy, 0.75, false);
        applyCueWeights(
          { joy: 0.75 },
          { negated: false, strongNegation: false, multiplier: 1.0 },
          scores,
          suppressed,
          evidence,
          clauseIndex,
          tok.start,
          tok.end
        );
        continue;
      }
    }

    // Skip "kind" / "sort" when part of "kind of" / "sort of" diminisher
    if ((w === 'kind' || w === 'sort') && tokens[i + 1]?.lower === 'of') {
      continue;
    }
    // Skip "still" when acting as temporal adverb rather than stillness ("still waiting", "still trying")
    if (w === 'still' && i < tokens.length - 1) {
      const prev = tokens[i - 1]?.lower;
      if (prev !== 'stood' && prev !== 'sat' && prev !== 'felt' && prev !== 'was' && prev !== 'so' && prev !== 'completely') {
        continue;
      }
    }
    // Skip "well" unless paired in idioms (already matched above)
    if (w === 'well' || NEGATION_WORDS.has(w) || INTENSIFIERS[w] !== undefined) {
      continue;
    }

    const weights = lookupWordWeights(w);
    if (!weights) continue;

    const mods = inspectPrecedingModifiers(tokens, i, nonNegatingIndices, hyperboleBoostIndices);
    let styleMult = 1.0;
    if (tok.isAllCaps) {
      styleMult *= 1.3;
      arousalDelta += 0.06;
    }
    if (tok.isElongated) {
      styleMult *= 1.18;
      arousalDelta += 0.04;
    }

    const finalMult = clamp(mods.multiplier * styleMult, 0.4, 2.2);
    const cueMass = Object.values(weights).reduce((s, v) => s + (v ?? 0), 0);
    accumulateVad(weightsToVad(weights), cueMass * finalMult, mods.negated);

    applyCueWeights(
      weights,
      {
        negated: mods.negated,
        strongNegation: mods.strongNegation,
        multiplier: finalMult,
      },
      scores,
      suppressed,
      evidence,
      clauseIndex,
      tok.start,
      tok.end
    );
  }

  // Step 4: Clause-level LIWC & Scherer appraisal shifts to 3D VAD
  const clauseProfile = extractPsycholinguisticProfile(tokens.map((t) => t.lower));
  const baseVad: VadVector =
    vadWeight > 0
      ? {
          valence: clamp(vadSumV / vadWeight + clauseProfile.appraisalValenceHint, -1, 1),
          arousal: clamp(vadSumA / vadWeight + clauseProfile.appraisalArousalShift, 0, 1),
          dominance: clamp(vadSumD / vadWeight + clauseProfile.appraisalDominanceShift, 0, 1),
        }
      : { valence: 0, arousal: 0.25, dominance: 0.5 };

  // Ensure suppressed (negated) emotions inside this clause stay cleanly at 0
  for (const emotion of suppressed) {
    scores[emotion] = 0;
  }

  // Contrastive & concessive clause weights
  let weightMultiplier = 1.0;
  if (segment.startsWithContrastive) {
    weightMultiplier *= 1.3;
  }
  if (segment.followsConcessive) {
    weightMultiplier *= 1.25;
  }

  return {
    segment,
    scores,
    suppressed,
    arousalDelta: arousalDelta + clauseProfile.appraisalArousalShift,
    vad: baseVad,
    vadWeight,
    evidence,
    weightMultiplier,
  };
}

function applyCueWeights(
  weights: EmotionWeights,
  mods: { negated: boolean; strongNegation: boolean; multiplier: number },
  scores: Record<EmotionId, number>,
  suppressed: Set<EmotionId>,
  evidence: EvidenceSpan[],
  clauseIndex: number,
  matchStart: number,
  matchEnd: number
): void {
  const entries = Object.entries(weights) as Array<[EmotionId, number]>;
  if (entries.length === 0) return;

  if (mods.negated) {
    const redirectFactor = mods.strongNegation ? 0.55 : 0.42;
    for (const [emotion, baseWeight] of entries) {
      if (baseWeight >= 0.45) {
        suppressed.add(emotion);
      }
      scores[emotion] = Math.max(0, scores[emotion] - baseWeight * 1.2);
      const redirects = NEGATION_REDIRECT[emotion];
      for (const [targetEmotion, targetWeight] of Object.entries(redirects) as Array<[EmotionId, number]>) {
        if (suppressed.has(targetEmotion)) continue;
        const contribution = baseWeight * targetWeight * redirectFactor * Math.min(mods.multiplier, 1.35);
        scores[targetEmotion] += contribution;
        if (contribution >= 0.18) {
          evidence.push({
            emotion: targetEmotion,
            score: contribution,
            clauseIndex,
            matchStart,
            matchEnd,
            fromNegation: true,
          });
        }
      }
    }
    return;
  }

  for (const [emotion, baseWeight] of entries) {
    if (suppressed.has(emotion)) continue;
    const contribution = baseWeight * mods.multiplier;
    scores[emotion] += contribution;
    if (baseWeight >= 0.35) {
      evidence.push({
        emotion,
        score: contribution,
        clauseIndex,
        matchStart,
        matchEnd,
        fromNegation: false,
      });
    }
  }
}

function dominantEmotionOfScores(scores: Record<EmotionId, number>): { id: EmotionId; value: number } | null {
  let bestId: EmotionId | null = null;
  let bestVal = 0;
  for (const id of EMOTION_IDS) {
    if (scores[id] > bestVal) {
      bestVal = scores[id];
      bestId = id;
    }
  }
  if (!bestId || bestVal < 0.16) return null;
  return { id: bestId, value: bestVal };
}

function computeStylisticCues(
  text: string,
  sentences: Array<{ text: string; start: number; end: number }>,
  wordCount: number
): { arousalShift: number; excitementHint: number; anxietyHint: number; pensiveHint: number } {
  const exclamations = (text.match(/!/g) ?? []).length;
  const ellipses = (text.match(/\.{3,}|\u2026/g) ?? []).length;
  const questions = (text.match(/\?/g) ?? []).length;

  let arousalShift = 0;
  arousalShift += Math.min(exclamations * 0.085, 0.24);
  arousalShift -= Math.min(ellipses * 0.065, 0.16);
  if (questions >= 2) {
    arousalShift += Math.min((questions - 1) * 0.04, 0.1);
  }

  // Sentence rhythm pacing
  if (sentences.length >= 3 && wordCount > 0) {
    const avgWords = wordCount / sentences.length;
    if (avgWords <= 6.5) {
      arousalShift += 0.05;
    } else if (avgWords >= 19) {
      arousalShift -= 0.045;
    }
  }

  return {
    arousalShift,
    excitementHint: exclamations >= 2 ? Math.min(exclamations * 0.12, 0.3) : 0,
    anxietyHint: questions >= 2 ? Math.min(questions * 0.1, 0.22) : 0,
    pensiveHint: ellipses >= 1 ? Math.min(ellipses * 0.08, 0.18) : 0,
  };
}

function detectThemes(tokens: Token[]): ContextTheme[] {
  const counts: Partial<Record<ContextTheme, number>> = {};
  const wordSet = new Set(tokens.map((t) => t.lower));

  for (const [theme, keywords] of Object.entries(CONTEXT_THEME_WORDS) as Array<[ContextTheme, readonly string[]]>) {
    let hits = 0;
    for (const kw of keywords) {
      if (wordSet.has(kw)) hits += 1;
    }
    if (hits > 0) {
      counts[theme] = hits;
    }
  }

  return (Object.entries(counts) as Array<[ContextTheme, number]>)
    .sort((a, b) => b[1] - a[1])
    .map(([theme]) => theme);
}

const LEADING_SKIP_WORDS = new Set([
  'and', 'but', 'though', 'although', 'yet', 'so', 'then', 'while', 'however', 'just', 'or', 'because', 'as',
]);

const DANGLE_START_WORDS = new Set([
  'of', 'in', 'at', 'to', 'for', 'from', 'with', 'by', 'on', 'into', 'onto', 'about', 'over',
  'under', 'through', 'until', 'before', 'after', 'since', 'during', 'without', 'between', 'among',
  'up', 'down', 'out', 'off', 'away', 'back', 'alongside',
  'than', 'that', 'which', 'who', 'whom', 'whose', 'me', 'him', 'her', 'them', 'us',
  'and', 'or', 'but', 'nor', 'yet', 'so', 'though', 'although', 'while', 'however', 'because', 'as', 'just', 'only', 'then',
]);

const PULLBACK_DETERMINERS = new Set([
  'my', 'our', 'your', 'his', 'her', 'their', 'the', 'a', 'an', 'this', 'that', 'these', 'those',
  'part', 'some', 'one', 'every', 'i', 'we',
]);

const DANGLE_END_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'so', 'yet', 'for', 'of', 'to', 'in', 'on', 'at', 'by',
  'from', 'with', 'about', 'into', 'onto', 'over', 'under', 'through', 'around', 'between',
  'before', 'after', 'until', 'since', 'during', 'without', 'because', 'although', 'though',
  'while', 'where', 'when', 'if', 'unless', 'whether', 'as', 'that', 'this', 'these', 'those',
  'my', 'your', 'our', 'their', 'his', 'her', 'its', 'who', 'which', 'whom',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
  'will', 'would', 'could', 'should', 'can', 'may', 'might', 'must', 'shall',
  'bring', 'make', 'made', 'get', 'got', 'take', 'took', 'give', 'gave', 'keep', 'kept',
  'feel', 'felt', 'sat', 'stood', 'went', 'tried', 'saw', 'told', 'said',
  'very', 'really', 'too', 'quite', 'rather', 'just', 'only', 'even', 'still',
  'not', 'no', 'never', 'almost', 'nearly', 'how', 'fast', 'much', 'many',
  'some', 'any', 'every', 'all', 'both', 'each', 'big', 'small', 'crowded', 'old', 'new', 'next', 'last', 'first',
]);

interface ClauseCandidate {
  clauseIndex: number;
  total: number;
  spans: EvidenceSpan[];
  hasDirect: boolean;
}

/**
 * Slice a grammatically natural verbatim quote for `emotion` from a chosen clause.
 */
function sliceQuoteFromClause(
  originalText: string,
  clauseAnalysis: ClauseAnalysis,
  spans: EvidenceSpan[],
  preferCompact: boolean
): string | undefined {
  const { tokens } = clauseAnalysis.segment;
  if (tokens.length === 0) return undefined;

  let startTokenIdx = 0;
  if (
    tokens.length >= 3 &&
    LEADING_SKIP_WORDS.has(tokens[0].lower) &&
    !spans.some((s) => s.matchStart === tokens[0].start)
  ) {
    startTokenIdx = 1;
  }

  let winStart = startTokenIdx;
  let winEnd = tokens.length - 1;

  const fullClauseChars = tokens[winEnd].end - tokens[winStart].start;
  const shouldNarrow = fullClauseChars > 86 || (preferCompact && fullClauseChars > 40);

  if (shouldNarrow) {
    const directSpans = spans.filter((s) => !s.fromNegation);
    const activeSpans = directSpans.length > 0 ? directSpans : spans;
    const sortedByPos = [...activeSpans].sort((a, b) => a.matchStart - b.matchStart);
    const strongest = [...activeSpans].sort((a, b) => b.score - a.score)[0];

    const firstStart = sortedByPos[0].matchStart;
    const lastEnd = sortedByPos[sortedByPos.length - 1].matchEnd;
    const combinedFits = !preferCompact && lastEnd - firstStart <= 68;

    const anchorStart = combinedFits ? firstStart : strongest.matchStart;
    const anchorEnd = combinedFits ? lastEnd : strongest.matchEnd;

    let matchStartIdx = tokens.findIndex((t) => t.start >= anchorStart);
    if (matchStartIdx < 0) matchStartIdx = 0;
    let matchEndIdx = tokens.findIndex((t) => t.end >= anchorEnd);
    if (matchEndIdx < matchStartIdx) matchEndIdx = matchStartIdx;

    const pad = preferCompact ? 1 : 2;
    winStart = Math.max(startTokenIdx, matchStartIdx - pad);
    winEnd = Math.min(tokens.length - 1, matchEndIdx + pad);

    // Pull in a preceding possessive/determiner/subject (e.g. "my chest", "a huge weight", "part of me")
    if (winStart > startTokenIdx && PULLBACK_DETERMINERS.has(tokens[winStart - 1].lower)) {
      const twoBack = winStart >= 2 ? tokens[winStart - 2].lower : '';
      if (twoBack !== 'at' && twoBack !== 'in' && twoBack !== 'on' && twoBack !== 'by') {
        winStart -= 1;
      }
    }
    if (
      winStart > startTokenIdx &&
      tokens[winStart].lower === 'of' &&
      PULLBACK_DETERMINERS.has(tokens[winStart - 1].lower)
    ) {
      winStart -= 1;
    }

    // If very close to clause boundaries and NOT compacting a shared clause, snap cleanly to clause edges
    if (!preferCompact && winStart - startTokenIdx <= 2 && tokens[winEnd].end - tokens[startTokenIdx].start <= 76) {
      winStart = startTokenIdx;
    }
    if (!preferCompact && tokens.length - 1 - winEnd <= 2 && tokens[tokens.length - 1].end - tokens[winStart].start <= 82) {
      winEnd = tokens.length - 1;
    }

    // Trim down if still over 82 chars while preserving anchor span
    while (tokens[winEnd].end - tokens[winStart].start > 82) {
      if (winEnd > matchEndIdx) {
        winEnd -= 1;
      } else if (winStart < matchStartIdx) {
        winStart += 1;
      } else {
        break;
      }
    }

    // Never begin on an orphaned prepositional noun like "end" or "the porch" from "on the porch"
    if (
      winStart < matchStartIdx &&
      winStart > 0 &&
      (tokens[winStart].lower === 'end' || tokens[winStart].lower === 'way' || tokens[winStart].lower === 'time') &&
      (tokens[winStart - 1].lower === 'the' || tokens[winStart - 1].lower === 'this' || tokens[winStart - 1].lower === 'that')
    ) {
      winStart += 1;
    }
    if (
      winStart < matchStartIdx &&
      winStart >= 2 &&
      tokens[winStart - 1].lower === 'the' &&
      (tokens[winStart - 2].lower === 'on' || tokens[winStart - 2].lower === 'in' || tokens[winStart - 2].lower === 'at')
    ) {
      winStart = Math.min(matchStartIdx, winStart + 1);
    }

    // Advance past any dangling opening fragments (e.g. "of", "in", "at", "before", "because")
    while (winStart < matchStartIdx && DANGLE_START_WORDS.has(tokens[winStart].lower)) {
      // Allow "part of me" if we can pull back "part"
      if (
        tokens[winStart].lower === 'of' &&
        winStart > startTokenIdx &&
        PULLBACK_DETERMINERS.has(tokens[winStart - 1].lower)
      ) {
        winStart -= 1;
        break;
      }
      winStart += 1;
    }

    // Re-check possessive/determiner right before winStart after advancing
    if (
      winStart > startTokenIdx &&
      !DANGLE_START_WORDS.has(tokens[winStart].lower) &&
      (tokens[winStart - 1].lower === 'my' ||
        tokens[winStart - 1].lower === 'our' ||
        tokens[winStart - 1].lower === 'a' ||
        tokens[winStart - 1].lower === 'an' ||
        tokens[winStart - 1].lower === 'the') &&
      tokens[winEnd].end - tokens[winStart - 1].start <= 82
    ) {
      // Only pull back "a"/"the"/"my" if it wasn't part of a severed prepositional phrase like "at the"
      const twoBack = winStart >= 2 ? tokens[winStart - 2].lower : '';
      if (twoBack !== 'at' && twoBack !== 'in' && twoBack !== 'on' && twoBack !== 'by') {
        winStart -= 1;
      }
    }

    // Step backward from any dangling trailing words (e.g. "before", "will", "bring", "from")
    while (winEnd > matchEndIdx && DANGLE_END_WORDS.has(tokens[winEnd].lower)) {
      winEnd -= 1;
    }
  }

  const sliceStart = tokens[winStart].start;
  const sliceEnd = tokens[winEnd].end;

  let quote = originalText.slice(sliceStart, sliceEnd).trim();
  quote = quote
    .replace(/^["'\u201C\u201D\u2018\u2019,;:]+/, '')
    .replace(/["'\u201C\u201D\u2018\u2019,;:]+$/, '')
    .trim();

  if (quote.length > 130) {
    quote = truncateQuoteCleanly(quote, 130);
  }

  const baseCheck = quote.endsWith('...') ? quote.slice(0, -3) : quote;
  if (baseCheck.length < 3 || !originalText.includes(baseCheck)) {
    return undefined;
  }
  return quote;
}

/**
 * Assign distinct, natural verbatim quotes across the top 1..4 emotions using
 * most-constrained-first clause matching so no emotion steals another's only strong clause.
 */
function assignQuotesForEmotions(
  originalText: string,
  selectedIds: EmotionId[],
  clauseAnalyses: ClauseAnalysis[]
): Map<EmotionId, { quote: string; clauseIndex: number }> {
  const candidatesByEmotion = new Map<EmotionId, ClauseCandidate[]>();

  for (const emotion of selectedIds) {
    const byClause = new Map<number, ClauseCandidate>();
    for (const ca of clauseAnalyses) {
      for (const ev of ca.evidence) {
        if (ev.emotion !== emotion) continue;
        const entry = byClause.get(ev.clauseIndex) ?? {
          clauseIndex: ev.clauseIndex,
          total: 0,
          spans: [],
          hasDirect: false,
        };
        entry.total += ev.score;
        entry.spans.push(ev);
        if (!ev.fromNegation) entry.hasDirect = true;
        byClause.set(ev.clauseIndex, entry);
      }
    }
    const list = Array.from(byClause.values()).sort((a, b) => {
      if (a.hasDirect !== b.hasDirect) return a.hasDirect ? -1 : 1;
      return b.total - a.total;
    });
    candidatesByEmotion.set(emotion, list);
  }

  // Sort emotions by fewest strong candidate clauses first (most-constrained-first),
  // breaking ties by original emotion ranking.
  const order = [...selectedIds].sort((a, b) => {
    const aList = candidatesByEmotion.get(a) ?? [];
    const bList = candidatesByEmotion.get(b) ?? [];
    const aMax = aList[0]?.total ?? 0;
    const bMax = bList[0]?.total ?? 0;
    const aStrong = aList.filter((c) => c.total >= Math.max(0.45, aMax * 0.38)).length;
    const bStrong = bList.filter((c) => c.total >= Math.max(0.45, bMax * 0.38)).length;
    if (aStrong !== bStrong) return aStrong - bStrong;
    return selectedIds.indexOf(a) - selectedIds.indexOf(b);
  });

  const assigned = new Map<EmotionId, { quote: string; clauseIndex: number }>();
  const usedClauses = new Set<number>();
  const usedQuotes = new Set<string>();

  for (const emotion of order) {
    const list = candidatesByEmotion.get(emotion) ?? [];
    if (list.length === 0) continue;

    const maxTotal = list[0].total;
    const substantialThreshold = Math.max(0.4, maxTotal * 0.36);

    // Prefer unused substantial clause -> any unused direct clause -> best clause (compact if shared)
    const ranked = [
      ...list.filter((c) => !usedClauses.has(c.clauseIndex) && c.total >= substantialThreshold),
      ...list.filter((c) => !usedClauses.has(c.clauseIndex) && c.total < substantialThreshold && c.hasDirect && c.total >= 0.35),
      ...list.filter((c) => usedClauses.has(c.clauseIndex)),
    ];

    for (const candidate of ranked) {
      const isSharedClause = usedClauses.has(candidate.clauseIndex);
      const quote = sliceQuoteFromClause(
        originalText,
        clauseAnalyses[candidate.clauseIndex],
        candidate.spans,
        isSharedClause
      );
      if (!quote) continue;
      if (usedQuotes.has(quote.toLowerCase())) {
        const compactQuote = sliceQuoteFromClause(
          originalText,
          clauseAnalyses[candidate.clauseIndex],
          candidate.spans,
          true
        );
        if (compactQuote && !usedQuotes.has(compactQuote.toLowerCase())) {
          assigned.set(emotion, { quote: compactQuote, clauseIndex: candidate.clauseIndex });
          usedClauses.add(candidate.clauseIndex);
          usedQuotes.add(compactQuote.toLowerCase());
          break;
        }
        continue;
      }
      assigned.set(emotion, { quote, clauseIndex: candidate.clauseIndex });
      usedClauses.add(candidate.clauseIndex);
      usedQuotes.add(quote.toLowerCase());
      break;
    }

    // Fallback if every candidate produced an already-used identical quote
    if (!assigned.has(emotion)) {
      const fallback = list[0];
      const quote = sliceQuoteFromClause(
        originalText,
        clauseAnalyses[fallback.clauseIndex],
        fallback.spans,
        true
      );
      if (quote && !usedQuotes.has(quote.toLowerCase())) {
        assigned.set(emotion, { quote, clauseIndex: fallback.clauseIndex });
        usedQuotes.add(quote.toLowerCase());
      }
    }
  }

  return assigned;
}

function chooseEmotionCopy(
  emotion: EmotionId,
  intensity: number,
  allTokens: Token[],
  clauseAnalyses: ClauseAnalysis[],
  overallThemes: ContextTheme[],
  hasPriorAnxietyRelief: boolean,
  usedHeadlines: Set<string>,
  primaryClauseIndex?: number
): { headline: string; explanation: string } {
  const bank = EMOTION_COPY_BANK[emotion];
  const wordSet = new Set(allTokens.map((t) => t.lower));

  // Prefer the theme of the specific clause assigned to this emotion first,
  // then other clauses carrying this emotion, then overall entry themes.
  const quoteClauseThemes =
    primaryClauseIndex !== undefined && clauseAnalyses[primaryClauseIndex]
      ? detectThemes(clauseAnalyses[primaryClauseIndex].segment.tokens)
      : [];
  const relevantTokens: Token[] = [];
  for (const ca of clauseAnalyses) {
    if (ca.scores[emotion] >= 0.25) {
      relevantTokens.push(...ca.segment.tokens);
    }
  }
  const localThemes = detectThemes(relevantTokens);
  const candidateThemes = [...quoteClauseThemes, ...localThemes, ...overallThemes];

  // Special nuanced cases matching rich human journal voice
  if (emotion === 'calm' && hasPriorAnxietyRelief) {
    const headline = 'Hard-won relief';
    if (!usedHeadlines.has(headline)) {
      usedHeadlines.add(headline);
      return {
        headline,
        explanation:
          'After carrying real tension earlier, your words exhale into steadier ground and genuine ease.',
      };
    }
  }

  if (emotion === 'anxiety' && candidateThemes.includes('performance')) {
    let headline = 'Pre-moment jitters';
    if (wordSet.has('demo')) headline = 'Pre-demo jitters';
    else if (wordSet.has('presentation') || wordSet.has('pitch') || wordSet.has('talk') || wordSet.has('slides')) {
      headline = 'Pre-talk jitters';
    } else if (wordSet.has('interview')) {
      headline = 'Pre-interview jitters';
    }
    if (!usedHeadlines.has(headline)) {
      usedHeadlines.add(headline);
      return {
        headline,
        explanation:
          'There is a flutter of nerves under the surface, the very human kind that comes when something matters to you.',
      };
    }
  }

  if (emotion === 'calm' && (wordSet.has('prepped') || wordSet.has('prepared') || wordSet.has('rehearsed'))) {
    const headline = 'Earned preparedness';
    if (!usedHeadlines.has(headline)) {
      usedHeadlines.add(headline);
      return {
        headline,
        explanation:
          'You put in real care and groundwork, and that steady preparation shows in how grounded you sound.',
      };
    }
  }

  if (emotion === 'melancholy' && (wordSet.has('rain') || wordSet.has('drizzle') || wordSet.has('rainy'))) {
    const headline = 'Rainy quietness';
    if (!usedHeadlines.has(headline)) {
      usedHeadlines.add(headline);
      return {
        headline,
        explanation:
          'A soft, overcast blue hangs gently over the afternoon, inviting stillness rather than forcing cheer.',
      };
    }
  }

  for (const theme of candidateThemes) {
    const themed = bank.themes[theme];
    if (themed && !usedHeadlines.has(themed.headline)) {
      usedHeadlines.add(themed.headline);
      return { ...themed };
    }
  }

  const chosen = intensity >= 0.56 ? bank.strong : bank.mild;
  if (!usedHeadlines.has(chosen.headline)) {
    usedHeadlines.add(chosen.headline);
    return { ...chosen };
  }

  const alternate = intensity >= 0.56 ? bank.mild : bank.strong;
  usedHeadlines.add(alternate.headline);
  return { ...alternate };
}

function sanitizeNoDashes(text: string): string {
  return text
    .replace(/\s*[\u2014\u2013]\s*/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function buildArc(clauseAnalyses: ClauseAnalysis[], fallbackPrimary: EmotionId, baseArousalShift: number): ArcPoint[] {
  if (clauseAnalyses.length === 0) {
    const profile = EMOTION_PROFILES[fallbackPrimary];
    return [
      {
        position: 0.5,
        emotion: fallbackPrimary,
        valence: roundTo(clamp(profile.valence * 0.25, -1, 1)),
        arousal: roundTo(clamp(profile.arousal, 0, 1)),
      },
    ];
  }

  // Group into at most 8 segments: use clause-level when <= 8, otherwise group by sentence
  let grouped: Array<{ scores: Record<EmotionId, number>; arousalDelta: number }> = [];
  if (clauseAnalyses.length <= 8) {
    grouped = clauseAnalyses.map((c) => ({ scores: c.scores, arousalDelta: c.arousalDelta }));
  } else {
    const bySentence = new Map<number, { scores: Record<EmotionId, number>; arousalDelta: number }>();
    for (const c of clauseAnalyses) {
      const bucket = bySentence.get(c.segment.sentenceIndex) ?? {
        scores: createZeroScores(),
        arousalDelta: 0,
      };
      for (const id of EMOTION_IDS) {
        bucket.scores[id] += c.scores[id] * c.weightMultiplier;
      }
      bucket.arousalDelta += c.arousalDelta;
      bySentence.set(c.segment.sentenceIndex, bucket);
    }
    const allSentences = Array.from(bySentence.values());
    if (allSentences.length <= 8) {
      grouped = allSentences;
    } else {
      // Sample 8 sentences evenly across start -> middle -> end so long entries never drop their ending
      grouped = [];
      for (let i = 0; i < 8; i += 1) {
        const idx = Math.round((i * (allSentences.length - 1)) / 7);
        grouped.push(allSentences[idx]);
      }
    }
  }

  const rawPoints: Array<{ emotion: EmotionId | null; valence: number; arousal: number; hasSignal: boolean }> =
    grouped.map((g) => {
    const dom = dominantEmotionOfScores(g.scores);
    if (!dom || dom.value < 0.42) {
      return { emotion: null, valence: 0, arousal: 0.25, hasSignal: false };
    }
      let sum = 0;
      let valSum = 0;
      let aroSum = 0;
      for (const id of EMOTION_IDS) {
        const s = g.scores[id];
        if (s > 0) {
          sum += s;
          valSum += EMOTION_PROFILES[id].valence * s;
          aroSum += EMOTION_PROFILES[id].arousal * s;
        }
      }
      const val = sum > 0 ? valSum / sum : EMOTION_PROFILES[dom.id].valence;
      const aro = sum > 0 ? aroSum / sum : EMOTION_PROFILES[dom.id].arousal;
      return {
        emotion: dom.id,
        valence: clamp(val, -1, 1),
        arousal: clamp(aro + g.arousalDelta + baseArousalShift * 0.4, 0, 1),
        hasSignal: true,
      };
    });

  // Fill neutral segments smoothly from nearest signaled neighbor
  for (let i = 0; i < rawPoints.length; i += 1) {
    if (rawPoints[i].hasSignal) continue;
    let nearest: (typeof rawPoints)[number] | null = null;
    for (let dist = 1; dist < rawPoints.length; dist += 1) {
      if (i - dist >= 0 && rawPoints[i - dist].hasSignal) {
        nearest = rawPoints[i - dist];
        break;
      }
      if (i + dist < rawPoints.length && rawPoints[i + dist].hasSignal) {
        nearest = rawPoints[i + dist];
        break;
      }
    }
    if (nearest && nearest.emotion) {
      rawPoints[i] = {
        emotion: nearest.emotion,
        valence: nearest.valence * 0.7,
        arousal: clamp(nearest.arousal * 0.8, 0.1, 0.9),
        hasSignal: false,
      };
    } else {
      const p = EMOTION_PROFILES[fallbackPrimary];
      rawPoints[i] = {
        emotion: fallbackPrimary,
        valence: p.valence * 0.35,
        arousal: p.arousal,
        hasSignal: false,
      };
    }
  }

  return rawPoints.map((pt, idx) => ({
    position: rawPoints.length === 1 ? 0.5 : roundTo(idx / (rawPoints.length - 1), 4),
    emotion: pt.emotion ?? fallbackPrimary,
    valence: roundTo(clamp(pt.valence, -1, 1), 4),
    arousal: roundTo(clamp(pt.arousal, 0, 1), 4),
  }));
}

export function analyzeJournal(text: string, correction?: ArtistCorrection): EmotionAnalysis {
  const safeText = typeof text === 'string' ? text : '';
  const trimmed = safeText.trim();
  const seed = computeSeed(safeText);
  const wordMatches = trimmed ? trimmed.match(/[A-Za-z0-9]+(?:['\u2019-][A-Za-z0-9]+)*/g) : null;
  const wordCount = wordMatches ? wordMatches.length : 0;

  if (!trimmed || wordCount === 0) {
    const emptyEmotions: EmotionScore[] = [
      {
        id: 'calm',
        label: EMOTION_LABELS.calm,
        weight: 1,
        intensity: 0.18,
        headline: 'Unmarked page',
        explanation: 'With no words on the page yet, there is no emotional cue to read into.',
      },
    ];
    const emptyArc: ArcPoint[] = [{ position: 0.5, emotion: 'calm', valence: -0.02, arousal: 0.18 }];
    const emptyExp = buildExperienceLayer({
      originalText: '',
      clauses: [],
      emotions: emptyEmotions,
      arc: emptyArc,
      valence: -0.02,
      arousal: 0.18,
      complexity: 0,
      entryVad: { valence: -0.02, arousal: 0.18, dominance: 0.5 },
      profile: extractPsycholinguisticProfile([]),
      themes: [],
      hasPriorAnxietyRelief: false,
      seed,
      isNeutral: true,
      sarcasmDetected: false,
      rawConfidence: 0.25,
      correction,
    });
    return {
      primary: 'calm',
      emotions: emptyEmotions,
      valence: -0.02,
      arousal: emptyExp.adjustedArousal ?? 0.18,
      complexity: emptyExp.adjustedComplexity ?? 0,
      arc: emptyArc,
      title: emptyExp.title,
      reflection: emptyExp.reflection,
      seed,
      wordCount: 0,
      dimensions: emptyExp.dimensions,
      states: emptyExp.states,
      motifs: emptyExp.motifs,
      relationship: emptyExp.relationship,
      suggestedComposition: emptyExp.suggestedComposition,
      moments: emptyExp.moments,
      confidence: emptyExp.confidence,
      primaryState: emptyExp.primaryState,
      sarcasmDetected: false,
      interpretationSource: 'local',
      ...(emptyExp.emotionalCenter ? { emotionalCenter: emptyExp.emotionalCenter } : {}),
      ...(emptyExp.needsClarification ? { needsClarification: emptyExp.needsClarification } : {}),
      ...(emptyExp.clarificationPrompt ? { clarificationPrompt: emptyExp.clarificationPrompt } : {}),
      ...(emptyExp.reflectiveQuestion ? { reflectiveQuestion: emptyExp.reflectiveQuestion } : {}),
    };
  }

  const normText = normalizeQuotesKeepOffsets(safeText);
  const { sentences, clauses } = segmentText(safeText, normText);

  // 2-stage intra-clause + cross-sentence sarcasm / deadpan irony detection (Riloff et al. 2013)
  const { sentenceFlags: sentenceSarcasmFlags, anySarcasm: sarcasmDetected } = detectEntrySarcasm(
    sentences.map((s) => ({
      text: s.text,
      lowerWords: tokenizeSlice(safeText, normText, s.start, s.end).map((t) => t.lower),
    }))
  );

  const sentenceUnfulfilledLossFlags = sentences.map((s) => {
    const padded = ` ${tokenizeSlice(safeText, normText, s.start, s.end)
      .map((t) => t.lower)
      .join(' ')} `;
    return UNFULFILLED_LOSS_PATTERNS.some((pat) => padded.includes(pat));
  });

  const entryNegatesLoneliness =
    /\b(?:not|never|no longer|hardly|wasn't|isn't|aren't|don't feel|didn't feel)\s+(?:feeling\s+)?(?:lonely|sad|depressed|miserable)\b/i.test(
      normText
    );

  const clauseAnalyses = clauses.map((seg, idx) =>
    analyzeClause(
      seg,
      idx,
      sentenceSarcasmFlags[seg.sentenceIndex] ?? false,
      sentenceUnfulfilledLossFlags[seg.sentenceIndex] ?? false,
      entryNegatesLoneliness
    )
  );
  const allTokens = clauses.flatMap((c) => c.tokens);
  const overallThemes = detectThemes(allTokens);
  const styleCues = computeStylisticCues(safeText, sentences, wordCount);
  const entryProfile = extractPsycholinguisticProfile(allTokens.map((t) => t.lower));

  // Aggregate clause scores + 3D VAD centroid with progression (0.95 -> 1.15) & contrastive multipliers
  const totalScores = createZeroScores();
  const clauseDominantEmotions = new Set<EmotionId>();
  const everSuppressed = new Set<EmotionId>();
  const everDirectPositive = new Set<EmotionId>();
  let totalClauseArousalDelta = 0;
  let entryVadV = 0;
  let entryVadA = 0;
  let entryVadD = 0;
  let entryVadW = 0;

  clauseAnalyses.forEach((ca, idx) => {
    const progression =
      clauseAnalyses.length <= 1 ? 1.0 : 0.95 + (0.2 * idx) / (clauseAnalyses.length - 1);
    const factor = ca.weightMultiplier * progression;
    const dom = dominantEmotionOfScores(ca.scores);
    if (dom && dom.value >= 0.45) {
      clauseDominantEmotions.add(dom.id);
    }
    for (const sup of ca.suppressed) {
      everSuppressed.add(sup);
    }
    for (const ev of ca.evidence) {
      if (!ev.fromNegation && ev.score >= 0.3) {
        everDirectPositive.add(ev.emotion);
      }
    }
    for (const id of EMOTION_IDS) {
      totalScores[id] += ca.scores[id] * factor;
    }
    if (ca.vadWeight > 0) {
      const vw = ca.vadWeight * factor;
      entryVadV += ca.vad.valence * vw;
      entryVadA += ca.vad.arousal * vw;
      entryVadD += ca.vad.dominance * vw;
      entryVadW += vw;
    }
    totalClauseArousalDelta += ca.arousalDelta;
  });

  // Emotions explicitly negated without contradicting direct affirmation elsewhere remain strictly suppressed
  const globallySuppressed = new Set<EmotionId>();
  for (const sup of everSuppressed) {
    if (!everDirectPositive.has(sup)) {
      globallySuppressed.add(sup);
      totalScores[sup] = 0;
    }
  }

  // Give explicitly voiced clause-dominant emotions a gentle salience boost so they
  // are never crowded out of the top 4 by incidental secondary spillover.
  for (const id of clauseDominantEmotions) {
    if (totalScores[id] > 0 && !globallySuppressed.has(id)) {
      totalScores[id] += 0.45;
    }
  }

  // 3D VAD Manifold Disambiguation (separates high-dominance frustration from low-dominance anxiety/melancholy,
  // and low-dominance vast wonder from high-dominance joy/excitement).
  let entryVad: VadVector = { valence: 0.1, arousal: 0.22, dominance: 0.6 };
  if (entryVadW > 0) {
    entryVad = {
      valence: clamp(entryVadV / entryVadW + entryProfile.appraisalValenceHint, -1, 1),
      arousal: clamp(
        entryVadA / entryVadW + entryProfile.appraisalArousalShift + styleCues.arousalShift * 0.5,
        0,
        1
      ),
      dominance: clamp(entryVadD / entryVadW + entryProfile.appraisalDominanceShift, 0, 1),
    };
    const vadResonance = computeVadResonance(entryVad);
    for (const id of EMOTION_IDS) {
      if (totalScores[id] > 0 && !globallySuppressed.has(id)) {
        totalScores[id] *= 0.88 + 0.34 * vadResonance[id];
      }
    }
  }

  // Plutchik Emotion Dyads + LIWC/Appraisal compound refinement
  applyPlutchikDyads(totalScores, entryProfile, globallySuppressed);

  // Subtle stylistic nudges only when there is already emotional signal
  const rawMaxBeforeStyle = Math.max(...EMOTION_IDS.map((id) => totalScores[id]));
  if (rawMaxBeforeStyle >= 0.25) {
    if (styleCues.excitementHint > 0 && !globallySuppressed.has('excitement') && (totalScores.excitement > 0 || totalScores.joy > 0)) {
      totalScores.excitement += styleCues.excitementHint;
    }
    if (styleCues.anxietyHint > 0 && !globallySuppressed.has('anxiety') && (totalScores.anxiety > 0 || totalScores.frustration > 0)) {
      totalScores.anxiety += styleCues.anxietyHint;
    }
    if (styleCues.pensiveHint > 0) {
      if (totalScores.melancholy > 0 && !globallySuppressed.has('melancholy')) totalScores.melancholy += styleCues.pensiveHint;
      else if (totalScores.nostalgia > 0 && !globallySuppressed.has('nostalgia')) totalScores.nostalgia += styleCues.pensiveHint;
    }
  }

  const ranked = [...EMOTION_IDS]
    .map((id) => ({ id, score: totalScores[id] }))
    .sort((a, b) => b.score - a.score);

  const topScore = ranked[0].score;
  const isNeutral = topScore < 0.2;

  const clauseSummaries: ClauseSummary[] = clauseAnalyses.map((ca, idx) => {
    const dom = dominantEmotionOfScores(ca.scores);
    return {
      index: idx,
      text: ca.segment.text,
      lowerWords: ca.segment.tokens.map((t) => t.lower),
      scores: ca.scores,
      dominantEmotion: dom?.id ?? null,
      dominantScore: dom?.value ?? 0,
      valence: ca.vad.valence,
      arousal: ca.vad.arousal,
      dominance: ca.vad.dominance,
      startsWithContrastive: ca.segment.startsWithContrastive,
    };
  });

  // Calibrated overall reading confidence (0..1) based on evidence density, entry length, and signal clarity
  const directCueCount = clauseAnalyses.reduce(
    (sum, ca) => sum + ca.evidence.filter((ev) => !ev.fromNegation && ev.score >= 0.4).length,
    0
  );
  const rawConfidence = isNeutral
    ? 0.28
    : roundTo(
        clamp(
          0.32 +
            Math.min(0.28, topScore * 0.11) +
            Math.min(0.18, directCueCount * 0.055) +
            Math.min(0.14, (wordCount / 22) * 0.14) -
            (wordCount < 7 ? 0.18 : wordCount < 11 ? 0.08 : 0) +
            (sarcasmDetected ? 0.06 : 0),
          0.26,
          0.95
        ),
        4
      );

  // If user answered a clarifier or gave a freeform note alongside their correction,
  // analyze that short clarification note locally so experience.ts can honor it cleanly.
  const clarificationParsed =
    correction?.clarificationNote && correction.clarificationNote.trim().length >= 2
      ? analyzeJournal(correction.clarificationNote.trim())
      : undefined;

  if (isNeutral) {
    const neutralEmotions: EmotionScore[] = [
      {
        id: 'calm',
        label: EMOTION_LABELS.calm,
        weight: 1,
        intensity: 0.22,
        headline: 'Understated, open note',
        explanation: 'A brief phrase like this carries too little explicit emotional signal on its own, leaving the meaning deliberately open.',
      },
    ];
    const neutralArousal = roundTo(clamp(0.22 + styleCues.arousalShift, 0.1, 0.48), 4);
    const neutralArc: ArcPoint[] = [{ position: 0.5, emotion: 'calm', valence: -0.02, arousal: 0.22 }];
    const neutralExp = buildExperienceLayer({
      originalText: safeText,
      clauses: clauseSummaries,
      emotions: neutralEmotions,
      arc: neutralArc,
      valence: -0.02,
      arousal: neutralArousal,
      complexity: 0,
      entryVad,
      profile: entryProfile,
      themes: overallThemes,
      hasPriorAnxietyRelief: false,
      seed,
      isNeutral: true,
      sarcasmDetected: false,
      rawConfidence,
      correction,
      clarificationAnalysis: clarificationParsed,
    });
    return {
      primary: neutralExp.adjustedPrimary ?? 'calm',
      emotions: neutralExp.adjustedEmotions ?? neutralEmotions,
      valence: neutralExp.adjustedValence ?? -0.02,
      arousal: neutralExp.adjustedArousal ?? neutralArousal,
      complexity: neutralExp.adjustedComplexity ?? 0,
      arc: neutralArc,
      title: neutralExp.title,
      reflection: neutralExp.reflection,
      seed,
      wordCount,
      dimensions: neutralExp.dimensions,
      states: neutralExp.states,
      motifs: neutralExp.motifs,
      relationship: neutralExp.relationship,
      suggestedComposition: neutralExp.suggestedComposition,
      moments: neutralExp.moments,
      confidence: neutralExp.confidence,
      primaryState: neutralExp.primaryState,
      sarcasmDetected: false,
      interpretationSource: 'local',
      ...(neutralExp.emotionalCenter ? { emotionalCenter: neutralExp.emotionalCenter } : {}),
      ...(neutralExp.needsClarification !== undefined ? { needsClarification: neutralExp.needsClarification } : {}),
      ...(neutralExp.clarificationPrompt ? { clarificationPrompt: neutralExp.clarificationPrompt } : {}),
      ...(neutralExp.reflectiveQuestion ? { reflectiveQuestion: neutralExp.reflectiveQuestion } : {}),
    };
  }

  // Keep 1 to 4 meaningful emotions
  const selectedRaw = ranked
    .filter((item, idx) => idx === 0 || (item.score >= 0.22 && item.score >= topScore * 0.14))
    .slice(0, 4);

  const scoreSum = selectedRaw.reduce((acc, item) => acc + item.score, 0);

  // Build arc first so copy generation knows if anxiety evolved into relief
  const arc = buildArc(clauseAnalyses, selectedRaw[0].id, styleCues.arousalShift);
  const hasPriorAnxietyRelief =
    arc.length >= 2 &&
    arc.slice(0, Math.ceil(arc.length / 2)).some((p) => p.emotion === 'anxiety') &&
    (arc[arc.length - 1].emotion === 'calm' || arc[arc.length - 1].emotion === 'joy');

  const quoteAssignments = assignQuotesForEmotions(
    safeText,
    selectedRaw.map((item) => item.id),
    clauseAnalyses
  );
  const usedHeadlines = new Set<string>();

  // Compute weights summing strictly to 1
  const rawWeights = selectedRaw.map((item) => item.score / scoreSum);
  const roundedWeights = rawWeights.map((w) => roundTo(w, 4));
  const weightRemainder = roundTo(1 - roundedWeights.reduce((a, b) => a + b, 0), 4);
  roundedWeights[0] = roundTo(roundedWeights[0] + weightRemainder, 4);

  const emotions: EmotionScore[] = selectedRaw.map((item, idx) => {
    const intensity = roundTo(clamp(1 - Math.exp(-item.score / 2.2), 0.16, 0.99), 4);
    const assignedQuote = quoteAssignments.get(item.id);
    const copy = chooseEmotionCopy(
      item.id,
      intensity,
      allTokens,
      clauseAnalyses,
      overallThemes,
      hasPriorAnxietyRelief,
      usedHeadlines,
      assignedQuote?.clauseIndex
    );

    const scoreObj: EmotionScore = {
      id: item.id,
      label: EMOTION_LABELS[item.id],
      weight: roundedWeights[idx],
      intensity,
      headline: sanitizeNoDashes(copy.headline),
      explanation: sanitizeNoDashes(copy.explanation),
    };
    if (assignedQuote?.quote) {
      scoreObj.quote = assignedQuote.quote;
    }
    return scoreObj;
  });

  const primary = emotions[0].id;
  const primaryIntensity = emotions[0].intensity;

  // Valence (-1..1)
  const rawValence = emotions.reduce((sum, e) => sum + EMOTION_PROFILES[e.id].valence * e.weight, 0);
  const valence = roundTo(clamp(rawValence * (0.58 + 0.42 * primaryIntensity), -1, 1), 4);

  // Arousal (0..1)
  const rawArousal = emotions.reduce((sum, e) => sum + EMOTION_PROFILES[e.id].arousal * e.weight, 0);
  const avgClauseArousal = clamp(totalClauseArousalDelta / Math.max(1, clauseAnalyses.length), -0.18, 0.22);
  const intensityArousalPull = (primaryIntensity - 0.5) * 0.14;
  const arousal = roundTo(
    clamp(rawArousal + avgClauseArousal + styleCues.arousalShift + intensityArousalPull, 0.05, 0.98),
    4
  );

  // Complexity (0..1) based on Shannon entropy + arc shift bonus
  let entropy = 0;
  if (emotions.length > 1) {
    for (const e of emotions) {
      if (e.weight > 0) {
        entropy -= e.weight * Math.log(e.weight);
      }
    }
    entropy /= Math.log(4);
  }
  const arcShiftBonus =
    arc.length >= 2 && arc[0].emotion !== arc[arc.length - 1].emotion
      ? clamp(Math.abs(arc[arc.length - 1].valence - arc[0].valence) * 0.22 + 0.08, 0.08, 0.24)
      : 0;
  const complexity = roundTo(clamp(entropy + arcShiftBonus, 0, 1), 4);

  const exp = buildExperienceLayer({
    originalText: safeText,
    clauses: clauseSummaries,
    emotions,
    arc,
    valence,
    arousal,
    complexity,
    entryVad,
    profile: entryProfile,
    themes: overallThemes,
    hasPriorAnxietyRelief,
    seed,
    isNeutral: false,
    sarcasmDetected,
    rawConfidence,
    correction,
    clarificationAnalysis: clarificationParsed,
  });

  const finalEmotions = exp.adjustedEmotions ?? emotions;
  const finalPrimary = exp.adjustedPrimary ?? primary;
  const finalValence = exp.adjustedValence ?? valence;
  const finalArousal = exp.adjustedArousal ?? arousal;
  const finalComplexity = exp.adjustedComplexity ?? complexity;

  return {
    primary: finalPrimary,
    emotions: finalEmotions,
    valence: finalValence,
    arousal: finalArousal,
    complexity: finalComplexity,
    arc,
    title: exp.title,
    reflection: exp.reflection,
    seed,
    wordCount,
    dimensions: exp.dimensions,
    states: exp.states,
    motifs: exp.motifs,
    relationship: exp.relationship,
    suggestedComposition: exp.suggestedComposition,
    moments: exp.moments,
    confidence: exp.confidence,
    primaryState: exp.primaryState,
    sarcasmDetected,
    interpretationSource: 'local',
    ...(exp.emotionalCenter ? { emotionalCenter: exp.emotionalCenter } : {}),
    ...(exp.needsClarification !== undefined ? { needsClarification: exp.needsClarification } : {}),
    ...(exp.clarificationPrompt ? { clarificationPrompt: exp.clarificationPrompt } : {}),
    ...(exp.reflectiveQuestion ? { reflectiveQuestion: exp.reflectiveQuestion } : {}),
  };
}

/**
 * Evolve an existing painting with a follow-up answer to the closing reflection question (#101).
 * Preserves `baseAnalysis.seed` and original moments intact while glazing a new translucent
 * `isReflectionLayer: true` moment over the painting.
 */
export function appendReflectionLayer(
  baseAnalysis: EmotionAnalysis,
  reflectionAnswer: string
): EmotionAnalysis {
  const trimmed = typeof reflectionAnswer === 'string' ? reflectionAnswer.trim() : '';
  if (!trimmed) {
    return baseAnalysis;
  }

  const reflAnalysis = analyzeJournal(trimmed);
  const reflDom = reflAnalysis.moments[0];
  const reflEmotion: EmotionId = reflAnalysis.primary;
  const reflState = reflAnalysis.primaryState ?? reflDom?.state ?? 'contentment';
  const reflQuote = truncateQuoteCleanly(trimmed, 130);

  // Preserve original non-reflection moments (replacing any previous reflection layer cleanly)
  const originalMoments = baseAnalysis.moments
    .filter((m) => !m.isReflectionLayer && m.id !== 'moment-reflection')
    .slice(0, 3);

  const origSum = originalMoments.reduce((s, m) => s + Math.max(0.05, m.weight), 0) || 1;
  const reflWeight = 0.24;
  const origScale = 1 - reflWeight;

  const preservedMoments = originalMoments.map((m) => ({
    ...m,
    weight: roundTo((Math.max(0.05, m.weight) / origSum) * origScale, 4),
  }));

  const existingHeadlines = new Set(preservedMoments.map((m) => m.headline.toLowerCase()));
  const baseHeadline = sanitizeNoDashes(reflDom?.headline ?? 'Follow-up reflection');
  const reflHeadline = existingHeadlines.has(baseHeadline.toLowerCase())
    ? `Reflecting back: ${baseHeadline.charAt(0).toLowerCase()}${baseHeadline.slice(1)}`
    : baseHeadline;

  const existingExplanations = new Set([
    baseAnalysis.reflection.toLowerCase(),
    ...preservedMoments.map((m) => m.explanation.toLowerCase()),
  ]);
  let reflExplanation = sanitizeNoDashes(
    reflDom?.explanation && !existingExplanations.has(reflDom.explanation.toLowerCase())
      ? reflDom.explanation
      : `Looking back on your day, this added note brings a translucent layer of ${reflDom?.landingTone ?? reflState} into view.`
  );
  if (existingExplanations.has(reflExplanation.toLowerCase())) {
    reflExplanation = sanitizeNoDashes(
      `Your follow-up reflection adds a fresh contemplative layer centered on ${reflDom?.landingTone ?? reflState}.`
    );
  }

  const reflectionMoment = {
    id: 'moment-reflection',
    role: 'accent' as const,
    position: 0.96,
    emotion: reflEmotion,
    state: reflState,
    ...(reflDom?.motif ? { motif: reflDom.motif } : {}),
    weight: reflWeight,
    intensity: roundTo(clamp(Math.max(0.48, reflAnalysis.emotions[0]?.intensity ?? 0.56), 0.35, 0.95), 4),
    headline: reflHeadline,
    explanation: reflExplanation,
    quote: reflQuote,
    confidence: reflAnalysis.confidence ?? 0.65,
    eventSummary: reflDom?.eventSummary ?? 'a follow-up reflection on the day',
    landingTone: reflDom?.landingTone ?? reflState,
    source: reflDom?.source ?? ('explicit' as const),
    isReflectionLayer: true,
  };

  const nextMoments = [...preservedMoments, reflectionMoment];
  const weightRem = roundTo(1 - nextMoments.reduce((s, m) => s + m.weight, 0), 4);
  if (nextMoments.length > 0) {
    nextMoments[0].weight = roundTo(nextMoments[0].weight + weightRem, 4);
  }

  // Gently fold reflection nuance into states & emotions without erasing the original day
  const nextStates = baseAnalysis.states.includes(reflState)
    ? [...baseAnalysis.states]
    : [...baseAnalysis.states.slice(0, 3), reflState];

  let nextEmotions = baseAnalysis.emotions.map((e) => ({ ...e }));
  const hasReflEmo = nextEmotions.some((e) => e.id === reflEmotion);
  if (!hasReflEmo && nextEmotions.length < 4 && reflAnalysis.confidence && reflAnalysis.confidence > 0.34) {
    const addedWeight = 0.14;
    const emoSum = nextEmotions.reduce((s, e) => s + e.weight, 0) || 1;
    nextEmotions = nextEmotions.map((e) => ({
      ...e,
      weight: roundTo((e.weight / emoSum) * (1 - addedWeight), 4),
    }));
    nextEmotions.push({
      id: reflEmotion,
      label: EMOTION_LABELS[reflEmotion],
      weight: addedWeight,
      intensity: reflectionMoment.intensity,
      headline: reflHeadline,
      explanation: reflExplanation,
      quote: reflQuote,
    });
    const emoRem = roundTo(1 - nextEmotions.reduce((s, e) => s + e.weight, 0), 4);
    nextEmotions[0].weight = roundTo(nextEmotions[0].weight + emoRem, 4);
  }

  return {
    ...baseAnalysis,
    emotions: nextEmotions,
    states: nextStates,
    moments: nextMoments,
    complexity: roundTo(clamp(baseAnalysis.complexity + 0.08, 0, 1), 4),
    dimensions: {
      ...baseAnalysis.dimensions,
      clarity: roundTo(clamp(baseAnalysis.dimensions.clarity + 0.08, 0, 1), 4),
      resolution: roundTo(
        clamp(
          baseAnalysis.dimensions.resolution + (reflAnalysis.valence >= 0 ? 0.1 : -0.04),
          0,
          1
        ),
        4
      ),
    },
  };
}
