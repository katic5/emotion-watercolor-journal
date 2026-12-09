import type {
  ArcPoint,
  ArtistCorrection,
  CompositionId,
  EmotionId,
  EmotionScore,
  EmotionalRelationship,
  ExperienceDimensions,
  ExperienceMoment,
  ExperientialState,
  LifeMotifId,
} from './types';
import {
  EMOTION_LABELS,
  EMOTION_PROFILES,
  NEUTRAL_REFLECTIONS,
  NEUTRAL_TITLES,
  PAIR_REFLECTIONS,
  PAIR_TITLES,
  SINGLE_REFLECTIONS,
  SINGLE_TITLES,
  TITLE_ADJECTIVES,
  TITLE_NOUNS,
  type ContextTheme,
} from './lexicon';
import type { PsycholinguisticProfile, VadVector } from './psycholinguistics';

export interface ClauseSummary {
  index: number;
  text: string;
  lowerWords: string[];
  scores: Record<EmotionId, number>;
  dominantEmotion: EmotionId | null;
  dominantScore: number;
  valence: number;
  arousal: number;
  dominance: number;
  startsWithContrastive: boolean;
}

export interface MotifHit {
  id: LifeMotifId;
  clauseIndex: number;
  score: number;
}

export interface ExperienceOutput {
  dimensions: ExperienceDimensions;
  states: ExperientialState[];
  primaryState: ExperientialState;
  confidence: number;
  motifs: LifeMotifId[];
  relationship: EmotionalRelationship;
  suggestedComposition: CompositionId;
  moments: ExperienceMoment[];
  title: string;
  reflection: string;
  reflectiveQuestion?: string;
  /** Optional overridden emotion/valence/arousal adjustments when ArtistCorrection is applied. */
  adjustedPrimary?: EmotionId;
  adjustedEmotions?: EmotionScore[];
  adjustedArousal?: number;
  adjustedComplexity?: number;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function sanitizeNoDashes(text: string): string {
  return text
    .replace(/\s*[\u2014\u2013]\s*/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function normalizeForPhraseMatch(text: string): string {
  return ` ${text.toLowerCase().replace(/[^a-z0-9':]+/g, ' ').replace(/\s+/g, ' ').trim()} `;
}

const DANGLE_QUOTE_END_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'so', 'yet', 'for', 'of', 'to', 'in', 'on', 'at', 'by',
  'from', 'with', 'about', 'into', 'onto', 'over', 'under', 'through', 'around', 'between',
  'before', 'after', 'until', 'since', 'during', 'without', 'because', 'although', 'though',
  'while', 'where', 'when', 'if', 'unless', 'whether', 'as', 'that', 'this', 'these', 'those',
  'my', 'your', 'our', 'their', 'his', 'her', 'its', 'who', 'which', 'whom',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
  'will', 'would', 'could', 'should', 'can', 'may', 'might', 'must', 'shall',
  'sat', 'stood', 'went', 'felt', 'tried', 'got', 'kept', 'made', 'saw', 'told', 'said',
  'very', 'really', 'too', 'quite', 'rather', 'just', 'only', 'even', 'still', 'not', 'no',
]);

/**
 * Single shared clean quote truncation utility used across `analyzer.ts` and `experience.ts`.
 * Cuts strictly on clause or word boundary, strips dangling trailing connectors/fragments,
 * NEVER cuts mid-word, and appends `...` whenever truncated.
 */
export function truncateQuoteCleanly(raw: string, maxChars = 135): string {
  const cleaned = raw
    .trim()
    .replace(/^["'\u201C\u201D\u2018\u2019,;:]+/, '')
    .replace(/^(?:and|but|though|although|yet|so|while)\s+/i, '')
    .replace(/["'\u201C\u201D\u2018\u2019,;:.]+$/, '')
    .trim();

  if (cleaned.length <= maxChars) {
    return cleaned;
  }

  const budget = Math.max(24, maxChars - 3);
  const windowStr = cleaned.slice(0, budget + 1);

  // 1. Prefer a natural sentence/clause boundary inside [45%..100%] of budget
  const minClauseCut = Math.floor(budget * 0.45);
  let cutIdx = -1;
  for (let i = Math.min(budget, windowStr.length - 1); i >= minClauseCut; i -= 1) {
    const ch = windowStr[i];
    if (ch === '.' || ch === '!' || ch === '?' || ch === ';' || ch === ',') {
      cutIdx = i;
      break;
    }
  }

  // 2. Otherwise cut strictly on the last whitespace boundary <= budget (never mid-word!)
  if (cutIdx < minClauseCut) {
    const lastSpace = windowStr.lastIndexOf(' ', budget);
    if (lastSpace >= 10) {
      cutIdx = lastSpace;
    } else {
      // Single ultra-long unspaced token fallback
      cutIdx = budget;
    }
  }

  let base = cleaned.slice(0, cutIdx).replace(/[,;:\s]+$/, '').trim();

  // 3. Strip dangling trailing connectors/articles/fragments while preserving >= 3 words
  const words = base.split(/\s+/).filter(Boolean);
  while (words.length > 3) {
    const lastWord = words[words.length - 1].toLowerCase().replace(/[^a-z']/g, '');
    if (DANGLE_QUOTE_END_WORDS.has(lastWord)) {
      words.pop();
    } else {
      break;
    }
  }

  // Slice back using exact original character indices so `base` remains a verbatim substring
  if (words.length > 0) {
    const rebuilt = words.join(' ').replace(/[,;:\s]+$/, '').trim();
    if (rebuilt.length >= 3) {
      base = rebuilt;
    }
  }

  return `${base}...`;
}

const ACUTE_DISTRESS_OVERWHELM_PHRASES = [
  'fix me',
  'help me',
  'save me',
  'too much',
  'all too much',
  'falling apart',
  'fall apart',
  "can't do this",
  'cant do this',
  'cannot do this',
  "can't take this",
  'cant take this',
  'make it stop',
  'losing it',
  'barely holding on',
  'hanging by a thread',
  'at my breaking point',
  'breaking down',
  "can't breathe",
  'cant breathe',
  'done with today',
];

const ACUTE_DISTRESS_HEAVY_PHRASES = [
  "i'm broken",
  'im broken',
  'i am broken',
  'feel broken',
  'feeling broken',
  'so broken',
  'not okay',
  "i'm not okay",
  'im not okay',
  'i am not okay',
  'not ok',
  "i'm not ok",
  'im not ok',
  'empty inside',
  'feel empty',
  'feeling empty',
  'feel numb',
  'feeling numb',
  'numb',
  'nothing feels right',
];

const BLEAK_WASTE_PHRASES = [
  'all a waste',
  'complete waste',
  'waste of a day',
  'wasted day',
  'a waste',
  'waste of time',
  'nothing good happened',
  'nothing good',
  'wanted to quit',
  'want to quit',
  'ready to quit',
  'quit for good',
];

function detectAcuteDistressKind(fullLower: string): 'overwhelm' | 'grief' | null {
  if (hasAnyPhrase(fullLower, ACUTE_DISTRESS_OVERWHELM_PHRASES)) return 'overwhelm';
  if (hasAnyPhrase(fullLower, ACUTE_DISTRESS_HEAVY_PHRASES)) return 'grief';
  return null;
}

function hasAnyPhrase(paddedNorm: string, phrases: readonly string[]): boolean {
  for (const p of phrases) {
    if (paddedNorm.includes(` ${p} `)) return true;
  }
  return false;
}

function countWordHits(wordSet: Set<string>, words: readonly string[]): number {
  let c = 0;
  for (const w of words) {
    if (wordSet.has(w)) c += 1;
  }
  return c;
}

/**
 * Strictly directional chronological titles (`start>end`) so reversing
 * "Anxious morning, peaceful evening" vs "Peaceful morning, anxious evening"
 * ALWAYS produces directionally faithful titles.
 * All 2 to 5 words, zero em-dashes or en-dashes.
 */
export const DIRECTIONAL_TITLES: Record<string, readonly string[]> = {
  'anxiety>calm': [
    'Storm Clearing Into Stillness',
    'After the Tight Breath',
    'Slate Clouds Breaking Open',
  ],
  'calm>anxiety': [
    'Stillness Gathering Into Storm',
    'Quiet Giving Way to Tension',
    'Calm Clouding Into Slate',
  ],
  'anxiety>joy': [
    'Sunlight After the Tremor',
    'Gold Breaking Through Slate',
    'Relief Blooming in Warmth',
  ],
  'joy>anxiety': [
    'Bright Day Turning Restless',
    'Warm Light Clouding Over',
    'Gold Yielding to Tension',
  ],
  'anxiety>hope': [
    'Silver Horizon Turning Bright',
    'Quiet Dawn Past the Storm',
    'Steady Light Through Mist',
  ],
  'hope>anxiety': [
    'Clear Morning Turning Restless',
    'Open Sky Gathering Slate',
    'Pale Hope Meeting Tension',
  ],
  'frustration>calm': [
    'Cool Water Over Rough Stone',
    'Setting the Heavy Brush Down',
    'After the Sharp Friction',
  ],
  'calm>frustration': [
    'Still Water Turning Rough',
    'Quiet Broken by Friction',
    'Calm Meeting Hard Stone',
  ],
  'frustration>joy': [
    'Warm Light Past the Stone',
    'Breakthrough After the Friction',
    'Gold Clearing the Smoke',
  ],
  'joy>frustration': [
    'Bright Morning Meeting Stone',
    'Warmth Halted by Friction',
    'Easy Light Turning Sharp',
  ],
  'melancholy>hope': [
    'Pale Dawn Through Blue Mist',
    'First Gold on Wet Indigo',
    'Tender Light After Sorrow',
  ],
  'hope>melancholy': [
    'Morning Light Fading to Indigo',
    'Open Sky Turning Overcast',
    'Pale Hope Settling Into Blue',
  ],
  'melancholy>calm': [
    'Rain Softening Into Stillness',
    'Quiet Blue Settling at Rest',
    'Heavy Sky Finding Ease',
  ],
  'calm>melancholy': [
    'Still Light Settling Into Blue',
    'Quiet Afternoon Turning Heavy',
    'Soft Calm Fading Into Dusk',
  ],
  'melancholy>joy': [
    'Gold Returning After Rain',
    'Indigo Lifting Into Sunlight',
    'Warmth Breaking the Grey',
  ],
  'joy>melancholy': [
    'Warmth Fading Into Blue Dusk',
    'Sunlit Hours Growing Quiet',
    'Bright Day Turning Indigo',
  ],
  'frustration>hope': [
    'Clearing Smoke Toward Dawn',
    'Rough Stone Finding Light',
    'Steadier Ground Ahead',
  ],
  'hope>frustration': [
    'Open Road Meeting Resistance',
    'Morning Plans Turning Sharp',
    'Clear Sky Meeting Friction',
  ],
  'excitement>calm': [
    'Bright Sparks Settling Gently',
    'Warm Glow After the Rush',
    'High Pulse Finding Rest',
  ],
  'calm>excitement': [
    'Still Morning Breaking Alive',
    'Quiet Air Catching Fire',
    'Slow Start Turning Electric',
  ],
};

const MOTIF_PATTERNS: Record<LifeMotifId, readonly string[]> = {
  'work-rhythm': [
    'working',
    'at work',
    'since morning',
    '9:00',
    '9am',
    '8am',
    'at my desk',
    'straight through',
    'project',
    'meetings',
    'laptop',
    'final draft',
    'deadline',
    'deadlines',
    'office',
    'presentation',
    'slides',
    'demo',
    'emails',
    'code',
    'build',
    'shift',
    'hours of',
  ],
  'family-warmth': [
    'family',
    'newborn',
    'daughter',
    'son',
    'baby',
    'holding my',
    'head home',
    'heading home',
    'spend time with family',
    'mother',
    'mom',
    'dad',
    'sister',
    'brother',
    'dinner',
    'crowded table',
    'around the table',
    'porch',
    'close friends',
    'home with',
  ],
  'reading-solitude': [
    'reading a book',
    'read a book',
    'reading',
    'book',
    'novel',
    'pages',
    'and read',
    'to read',
    'journal',
    'library',
  ],
  'missing-someone': [
    'had been alive',
    'were still alive',
    'was still alive',
    'alive to see',
    'wish he were here',
    'wish she were here',
    'wish they were here',
    'wish my father',
    'wish my mother',
    'wish my dad',
    'wish my mom',
    'passed away',
    'died',
    'funeral',
    'empty chair',
    'missed them',
    'miss them',
    'miss her',
    'miss him',
    'miss you',
    'missing those',
    'moved away',
    'since everyone left',
    'since they left',
  ],
  'decision-fork': [
    'decide',
    'decision',
    'crossroads',
    'torn between',
    'whether to',
    "don't know which",
    'two paths',
    'stay or leave',
    'choice',
    'choosing between',
    'weighing',
    'hard choice',
  ],
  'love-intertwine': [
    'partner',
    'husband',
    'wife',
    'boyfriend',
    'girlfriend',
    'hand in hand',
    'holding my newborn',
    'holding her',
    'holding him',
    'embrace',
    'hugged',
    'kissed',
    'falling in love',
    'anniversary',
    'wedding',
    'in my arms',
    'held close',
  ],
  'interrupted-effort': [
    'wiped out',
    'kept breaking',
    'broke my trust',
    'shattered',
    'torn apart',
    'stopped speaking',
    'fell apart',
    'cut short',
    'interrupted',
    'moved the goalposts',
    'changed the entire scope',
    'changed the scope',
    'threw me under the bus',
    'thrown under the bus',
    'got nothing done',
    'getting nothing done',
    'get nothing done',
    'went nowhere',
    'slammed the door',
    'cancelled',
    'canceled',
    'clean rift',
    'betrayed',
    'betrayal',
    'split our friendship',
    'split in two',
    'clean in two',
    'sharp break',
    'nothing could bridge',
    'pulled the plug',
  ],
  'recovery-return': [
    'weight lifted',
    'weight off my shoulders',
    'breathing easy',
    'unclenched',
    'shoulders dropped',
    'exhaled',
    'healing',
    'getting better',
    'turning a corner',
    'turned a corner',
    'fresh start',
    'no longer stressed',
    'no longer anxious',
    'thaw',
    'feeling like myself again',
    'leaned back',
  ],
  'uncertainty-mist': [
    'what if',
    'not sure',
    'uncertain',
    'uncertainty',
    "don't know",
    'unravels',
    'spiraling',
    'spinning',
    'who knows',
    'limbo',
    'fog',
    'blurred',
    'second guessing',
    'unresolved',
  ],
  'achievement-light': [
    'graduated',
    'graduation',
    'degree',
    'promoted',
    'got accepted',
    'got the offer',
    'residency',
    'published',
    'saved the final draft',
    'submitted the final',
    'hit publish',
    'pulled it off',
    'applauded',
    'everything finally clicked',
    'finally clicked',
    'proud of myself',
    'milestone',
    'breakthrough',
  ],
};

const CLAUSE_STALL_FAILURE_PHRASES = [
  'got nothing done',
  'getting nothing done',
  'get nothing done',
  'nothing done',
  'went nowhere',
  "couldn't focus",
  "couldn't concentrate",
  'wasted',
  'wasted hours',
  'stuck',
  'failed',
  'failing',
  'nothing worked',
  'nothing went right',
  'stared at',
  "didn't finish",
  'never finished',
  'pointless',
  'wiped out',
  'kept breaking',
  'crashed',
  'ruined',
];

const CLAUSE_ANGER_CONFLICT_PHRASES = [
  'argued',
  'argument',
  'fought',
  'fight',
  'yelled',
  'screamed',
  'slammed',
  'slamming',
  'furious',
  'angry',
  'mad',
  'irritated',
  'frustrated',
  'fed up',
  'hate',
  'hated',
  'resent',
  'resentment',
  'betrayal',
  'betrayed',
  'split our friendship',
  'split in two',
  'broke my trust',
  'stopped speaking',
  'refused to listen',
  'talked over me',
  'threw me under the bus',
  'thrown under the bus',
  'changed the entire scope',
  'changed the scope',
  'moved the goalposts',
  'snapped',
  'dismissed',
  'ignored',
];

const CLAUSE_NEGATION_ACHIEVEMENT_PHRASES = [
  "didn't",
  'did not',
  'never',
  'not proud',
  'failed',
  'nothing done',
  'nothing worked',
  'lost',
];

function inspectClauseAffect(clause: ClauseSummary): {
  norm: string;
  hasStallOrFailure: boolean;
  hasAngerOrConflict: boolean;
  hasNegatedAchievement: boolean;
} {
  const norm = normalizeForPhraseMatch(clause.text);
  return {
    norm,
    hasStallOrFailure: hasAnyPhrase(norm, CLAUSE_STALL_FAILURE_PHRASES),
    hasAngerOrConflict:
      hasAnyPhrase(norm, CLAUSE_ANGER_CONFLICT_PHRASES) ||
      clause.scores.frustration >= 0.7,
    hasNegatedAchievement: hasAnyPhrase(norm, CLAUSE_NEGATION_ACHIEVEMENT_PHRASES),
  };
}

/**
 * Affect-gated motif detection: evaluates every motif keyword against the local affect,
 * valence, stall/failure, and conflict cues of the clause where it appeared so a stalled
 * library session maps to `interrupted-effort` (never `reading-solitude`) and a family
 * argument never tags `family-warmth`.
 */
function detectMotifs(clauses: ClauseSummary[], fullLower: string): MotifHit[] {
  const bestByMotif = new Map<LifeMotifId, MotifHit>();
  // Performance guard for ultra-long (e.g. 30k-char) entries: sample evenly across full arc
  const workingClauses =
    clauses.length <= 120
      ? clauses
      : Array.from({ length: 120 }, (_, i) => clauses[Math.round((i * (clauses.length - 1)) / 119)]);
  const clauseAffects = workingClauses.map((c) => inspectClauseAffect(c));

  const recordHit = (motifId: LifeMotifId, clauseIndex: number, score: number) => {
    const prev = bestByMotif.get(motifId);
    if (!prev || score > prev.score) {
      bestByMotif.set(motifId, { id: motifId, clauseIndex, score });
    }
  };

  for (const [motifId, patterns] of Object.entries(MOTIF_PATTERNS) as Array<[LifeMotifId, readonly string[]]>) {
    for (let idx = 0; idx < workingClauses.length; idx += 1) {
      const clause = workingClauses[idx];
      const affect = clauseAffects[idx];
      let hits = 0;
      for (const pat of patterns) {
        if (pat.includes(':')) {
          if (clause.text.toLowerCase().includes(pat)) hits += 1.2;
        } else if (affect.norm.includes(` ${pat} `)) {
          hits += pat.includes(' ') ? 1.5 : 1.0;
        }
      }
      if (hits < 1.0) continue;

      // Local clause affect-gating per motif
      if (motifId === 'reading-solitude') {
        // Publishing or writing a book is an achievement, NOT solitary leisure reading
        if (hasAnyPhrase(affect.norm, ['published', 'publish', 'wrote a book', 'writing a book', 'first book'])) {
          continue;
        }
        const isStalledOrNegative =
          affect.hasStallOrFailure ||
          affect.hasAngerOrConflict ||
          clause.scores.frustration >= 0.45 ||
          clause.valence < -0.2;
        if (isStalledOrNegative) {
          // Stalled library / frustrated reading is interrupted effort, NEVER serene reading-solitude
          recordHit('interrupted-effort', clause.index, hits + 0.5);
          continue;
        }
        // Require leisure/book context if whole entry is heavily frustrated/angry
        const entryIsAngry = hasAnyPhrase(fullLower, ['furious', 'angry', 'threw me under the bus', 'got nothing done', 'getting nothing done', 'slammed the door']);
        if (entryIsAngry && !hasAnyPhrase(affect.norm, ['reading a book', 'read a book', 'quiet pages', 'and read'])) {
          recordHit('interrupted-effort', clause.index, hits + 0.4);
          continue;
        }
      }

      if (motifId === 'family-warmth') {
        if (affect.hasAngerOrConflict || clause.scores.frustration >= 0.45) {
          recordHit('interrupted-effort', clause.index, hits);
          continue;
        }
        if (clause.valence < -0.25) {
          continue;
        }
      }

      if (motifId === 'love-intertwine') {
        if (affect.hasAngerOrConflict || clause.valence < -0.15) {
          continue;
        }
      }

      if (motifId === 'work-rhythm') {
        if (affect.hasStallOrFailure || affect.hasAngerOrConflict || clause.scores.frustration >= 0.7) {
          recordHit('interrupted-effort', clause.index, hits + 0.3);
          continue;
        }
      }

      if (motifId === 'achievement-light') {
        if (affect.hasStallOrFailure || affect.hasNegatedAchievement) {
          continue;
        }
      }

      recordHit(motifId, clause.index, hits);
    }

    // Full-text multi-word fallback ONLY for non-positive-gated motifs (or when whole entry has no anger/stall)
    if (!bestByMotif.has(motifId)) {
      const entryHasConflict = hasAnyPhrase(fullLower, CLAUSE_ANGER_CONFLICT_PHRASES);
      const entryHasStall = hasAnyPhrase(fullLower, CLAUSE_STALL_FAILURE_PHRASES);
      const blockedByEntryTone =
        (motifId === 'reading-solitude' && (entryHasConflict || entryHasStall)) ||
        ((motifId === 'family-warmth' || motifId === 'love-intertwine') && entryHasConflict) ||
        (motifId === 'work-rhythm' && (entryHasConflict || entryHasStall)) ||
        (motifId === 'achievement-light' && entryHasStall);

      if (!blockedByEntryTone) {
        for (const pat of patterns) {
          if (pat.includes(' ') && fullLower.includes(` ${pat} `)) {
            recordHit(motifId, 0, 1.2);
            break;
          }
        }
      }
    }
  }

  return Array.from(bestByMotif.values()).sort((a, b) => b.score - a.score);
}

function detectStates(
  fullLower: string,
  wordSet: Set<string>,
  emotions: EmotionScore[],
  motifs: LifeMotifId[],
  dimensionsPreview: { connection: number; conflict: number; intensity: number },
  sarcasmDetected: boolean
): ExperientialState[] {
  const scored: Array<{ state: ExperientialState; score: number }> = [];
  const primary = emotions[0]?.id ?? 'calm';
  const emotionSet = new Set(emotions.map((e) => e.id));

  const add = (state: ExperientialState, score: number) => {
    if (score > 0.35) scored.push({ state, score });
  };

  const distressKind = detectAcuteDistressKind(fullLower);
  const isBleakWaste = hasAnyPhrase(fullLower, BLEAK_WASTE_PHRASES);

  // Acute short distress / cry-for-help ("fix me", "i'm broken", "not okay", "falling apart")
  if (distressKind === 'overwhelm') {
    add('overwhelm', 2.65);
    add('tension', 1.5);
  } else if (distressKind === 'grief') {
    add('grief', 2.65);
    add('overwhelm', 1.45);
  }

  // Exasperation (dry, grinding, sarcastic, or stalled frustration — distinct from hot anger)
  let exasperationScore = 0;
  if (sarcasmDetected) {
    exasperationScore += 2.45;
  }
  if (
    hasAnyPhrase(fullLower, [
      'exasperated',
      'exasperation',
      'fed up',
      'could have been an email',
      'third meeting',
      'circular meetings',
      'endless meetings',
      'got nothing done',
      'getting nothing done',
      'get nothing done',
      'went nowhere',
      'kept breaking',
      'broken build',
      'stuck in traffic',
      'pointless',
      'wasted hours',
      'wasted',
      'annoyed',
      'annoying',
      'irritated',
      'irritating',
      'frustrated',
      'frustrating',
      'frustration',
      'going in circles',
      'nothing worked',
      'nothing went right',
      'changed the entire scope',
      'changed the scope',
      'moved the goalposts',
      'wiped out',
      'careless mistake',
    ])
  ) {
    exasperationScore += 1.85;
  }
  if (primary === 'frustration' && exasperationScore > 0) {
    exasperationScore += 0.3;
  }
  add('exasperation', exasperationScore);

  // Anger (hot, high-arousal violation, rage, confrontation, betrayal)
  let angerScore = 0;
  const hotAngerHits = hasAnyPhrase(fullLower, [
    'furious',
    'furious argument',
    'rage',
    'enraged',
    'livid',
    'seething',
    'fuming',
    'boiling',
    'angry',
    'anger',
    'outraged',
    'outrage',
    'yelled',
    'screamed',
    'slammed the door',
    'slamming the door',
    'argued',
    'argument',
    'fought',
    'threw me under the bus',
    'thrown under the bus',
    'shaking with anger',
    'infuriating',
    'infuriated',
    'snapped',
  ]);
  const moderateAngerHits = hasAnyPhrase(fullLower, [
    'hate',
    'hated',
    'resent',
    'resentment',
    'jaw clenched',
    'clenched my jaw',
    'gritted my teeth',
    'walked out',
    'talked over me',
    'refused to listen',
    'betrayed',
    'betrayal',
    'broke my trust',
  ]);
  if (hotAngerHits) {
    angerScore += 2.25;
  } else if (moderateAngerHits) {
    angerScore += 1.65;
  }
  if (primary === 'frustration' && !sarcasmDetected && angerScore > 0 && dimensionsPreview.intensity >= 0.5) {
    angerScore += 0.35;
  }
  add('anger', angerScore);

  // Shame (exposed, embarrassed, wanting to shrink/disappear)
  let shameScore = 0;
  if (
    hasAnyPhrase(fullLower, [
      'ashamed',
      'shame',
      'shameful',
      'humiliated',
      'humiliation',
      'mortified',
      'embarrassed',
      'embarrassing',
      'embarrassment',
      'cringed',
      'cringe',
      'wanted to disappear',
      'sink through the floor',
      'face burned',
      'flushed with shame',
      'foolish',
      'pathetic',
      'self-conscious',
      'hide my face',
    ])
  ) {
    shameScore += 2.25;
  }
  add('shame', shameScore);

  // Guilt (remorse, fault, letting someone down, owing an apology)
  let guiltScore = 0;
  if (
    hasAnyPhrase(fullLower, [
      'guilty',
      'guilt',
      'remorse',
      'remorseful',
      'regret',
      'regretted',
      'regretting',
      'my fault',
      'all my fault',
      'should have known better',
      'should have been there',
      'let them down',
      'let her down',
      'let him down',
      'owe an apology',
      'owe them an apology',
      'beat myself up',
      'beating myself up',
      'blame myself',
      'blaming myself',
      'felt awful for',
      'feel awful for',
    ])
  ) {
    guiltScore += 2.25;
  }
  add('guilt', guiltScore);

  // Disappointment (let down, deflated, rejected, unfulfilled hope)
  let disappointmentScore = 0;
  if (
    hasAnyPhrase(fullLower, [
      'disappointed',
      'disappointing',
      'disappointment',
      'letdown',
      'quiet letdown',
      'big letdown',
      'felt let down',
      'let me down',
      'so let down',
      'really let down',
      'deflated',
      'underwhelmed',
      'fell flat',
      'fell through',
      'turned down',
      'rejected',
      'rejection',
      'did not get',
      "didn't get",
      'never got',
      'did not work out',
      "didn't work out",
      'missed out',
      'lost out',
      "didn't make the cut",
      'not what i hoped',
      'hoped for more',
      'fell short',
      'passed over',
      'nothing good happened',
      'nothing good',
      'all a waste',
      'complete waste',
      'waste of a day',
      'wasted day',
      'a waste',
      'wanted to quit',
      'want to quit',
      'ready to quit',
      'quit for good',
    ])
  ) {
    disappointmentScore += 2.25;
  }
  add('disappointment', disappointmentScore);

  // Envy (painful comparison, wanting what someone else received)
  let envyScore = 0;
  if (
    hasAnyPhrase(fullLower, [
      'envious',
      'envy',
      'jealous',
      'jealousy',
      'green with envy',
      'wish i had',
      'wished i had',
      'compared myself',
      'comparing myself',
      'left behind while',
      'resented their',
      'resenting their',
      'coveted',
      'everyone else seems',
      'everyone else is getting',
      'why not me',
      'hard not to compare',
      'got the promotion i wanted',
      'got what i wanted',
    ])
  ) {
    envyScore += 2.25;
  }
  add('envy', envyScore);

  // Boredom (flat, monotonous, disengaged low-valence hours — never outranks high-friction exasperation on "dragged on" alone)
  let boredomScore = 0;
  if (
    hasAnyPhrase(fullLower, [
      'bored',
      'boredom',
      'boring',
      'disengaged',
      'monotonous',
      'monotony',
      'staring at the clock',
      'watched the clock',
      'watching the clock',
      'waiting for the clock',
      'clock to move',
      'stared at the ceiling',
      'staring at the ceiling',
      'nothing happened',
      'nothing to do',
      'nothing interesting',
      'going through the motions',
      'uninspired',
      'uneventful',
      'same old routine',
      'same routine',
      'mind numbing',
      'listless',
    ])
  ) {
    boredomScore += 2.25;
  } else if (hasAnyPhrase(fullLower, ['tedious', 'dull', 'checked the clock', 'dragged on', 'dragged by'])) {
    boredomScore += 1.3;
  }
  add('boredom', boredomScore);

  // Tenderness (gentle affection, caring touch, tucking in)
  let tendernessScore = 0;
  if (
    hasAnyPhrase(fullLower, [
      'tender',
      'tenderness',
      'affection',
      'affectionate',
      'held her hand',
      'held his hand',
      'held their hand',
      'held her little hand',
      'tucked them in',
      'tucked her in',
      'tucked him in',
      'tucked my daughter in',
      'tucked my son in',
      'softly kissed',
      'gently kissed',
      'cradled',
      'fond',
      'fondness',
      'gentle touch',
      'sleeping on my chest',
      'asleep on my chest',
      'head on my shoulder',
      'cherished',
      'warmly held',
      'so soft and small',
    ])
  ) {
    tendernessScore += 2.4;
  } else if (hasAnyPhrase(fullLower, ['holding my newborn'])) {
    tendernessScore += 1.6;
  }
  add('tenderness', tendernessScore);

  // Fatigue (physical/mental tiredness — NEVER hallucinated as anger/frustration)
  let fatigueScore = 0;
  if (hasAnyPhrase(fullLower, ['exhausted', 'tired', 'fatigued', 'drained', 'weary', 'worn out', 'sleepy', 'running on empty', 'late nights', 'out of gas'])) {
    fatigueScore += 1.65;
  }
  if (motifs.includes('work-rhythm') && hasAnyPhrase(fullLower, ['since morning', 'straight through', 'all day', '9:00', '9am', 'hours'])) {
    fatigueScore += 0.6;
  }
  add('fatigue', fatigueScore);

  // Contentment (suppressed when boredom, sarcasm, acute distress, or bleak waste dominates)
  let contentScore = 0;
  if (
    !sarcasmDetected &&
    !distressKind &&
    !isBleakWaste &&
    boredomScore < 1.5 &&
    (hasAnyPhrase(fullLower, ['relaxed', 'content', 'at ease', 'peaceful', 'cozy', 'comfortable', 'warmth', 'porch', 'last slice of pie']) ||
      (primary !== 'melancholy' && !emotionSet.has('melancholy') && hasAnyPhrase(fullLower, ['settled'])))
  ) {
    contentScore += 1.35;
  }
  if (!sarcasmDetected && !distressKind && !isBleakWaste && boredomScore < 1.5 && (primary === 'calm' || primary === 'gratitude')) {
    contentScore += 0.5;
  }
  add('contentment', contentScore);

  // Relief
  let reliefScore = 0;
  if (
    hasAnyPhrase(fullLower, [
      'relieved',
      'relief',
      'weight lifted',
      'weight off my shoulders',
      'breathing easy',
      'exhaled',
      'shoulders dropped',
      'unclenched',
      'no longer stressed',
      'no longer anxious',
      'finally clicked',
      'sigh of relief',
      'came back clear',
      'dodged a bullet',
    ])
  ) {
    reliefScore += 2.05;
  }
  add('relief', reliefScore);

  // Pride
  let prideScore = 0;
  if (
    hasAnyPhrase(fullLower, [
      'proud',
      'proud of myself',
      'pride',
      'graduated',
      'graduation',
      'accomplished',
      'pulled it off',
      'saved the final draft',
      'promoted',
      'earned',
      'applauded',
      'got accepted',
      'published',
      'nailed it',
      'stood tall',
    ])
  ) {
    prideScore += 2.0;
  }
  add('pride', prideScore);

  // Grief
  let griefScore = 0;
  if (
    hasAnyPhrase(fullLower, [
      'grief',
      'grieving',
      'mourn',
      'had been alive',
      'were still alive',
      'passed away',
      'died',
      'funeral',
      'heartbroken',
      'heartbreak',
      'empty chair',
      'wish he were here',
      'wish she were here',
      'shattered',
      'torn apart',
      'broke my trust',
      'betrayal',
      'betrayed',
      'split our friendship',
      'sharp break',
    ])
  ) {
    griefScore += 2.0;
  }
  if (motifs.includes('missing-someone') && emotionSet.has('melancholy')) {
    griefScore += 0.9;
  }
  add('grief', griefScore);

  // Loneliness
  let lonelyScore = 0;
  if (
    hasAnyPhrase(fullLower, [
      'lonely',
      'loneliness',
      'felt so alone',
      'feel so alone',
      'so alone',
      'all alone',
      'nobody noticed',
      'no one called',
      'no one texted',
      'everyone moved away',
      'empty apartment',
      'empty house',
      'house stayed empty',
      'tea went cold',
      'dark room',
      'isolated',
      'isolation',
      'nobody to talk to',
      'no one to talk to',
    ])
  ) {
    lonelyScore += 1.95;
  }
  add('loneliness', lonelyScore);

  // Intimacy
  let intimacyScore = 0;
  if (
    !hasAnyPhrase(fullLower, ['argued', 'argument', 'slammed the door', 'furious argument', 'betrayed', 'betrayal']) &&
    hasAnyPhrase(fullLower, [
      'holding my newborn',
      'newborn',
      'daughter',
      'son',
      'baby',
      'holding her',
      'holding him',
      'hugged',
      'hand in hand',
      'in my arms',
      'spend time with family',
      'close friends',
      'crowded table',
      'partner',
    ])
  ) {
    intimacyScore += 1.75;
  }
  if (dimensionsPreview.connection >= 0.72 && (emotionSet.has('gratitude') || emotionSet.has('calm'))) {
    intimacyScore += 0.5;
  }
  add('intimacy', intimacyScore);

  // Stillness (blocked on boredom, sarcasm, acute distress, or bleak waste)
  let stillnessScore = 0;
  if (
    !sarcasmDetected &&
    !distressKind &&
    !isBleakWaste &&
    boredomScore < 1.5 &&
    hasAnyPhrase(fullLower, [
      'stillness',
      'still',
      'quiet room',
      'breathing slowly',
      'deep rest',
      'nowhere to be',
      'unhurried',
      'reading a book',
      'by myself',
      'meditated',
      'silent',
      'hushed',
      'slow saturday',
    ])
  ) {
    stillnessScore += 1.5;
  }
  if (!sarcasmDetected && !distressKind && !isBleakWaste && boredomScore < 1.5 && primary === 'calm' && dimensionsPreview.intensity < 0.5 && dimensionsPreview.conflict < 0.2) {
    stillnessScore += 0.6;
  }
  add('stillness', stillnessScore);

  // Focus
  let focusScore = 0;
  if (
    !sarcasmDetected &&
    (motifs.includes('work-rhythm') ||
      hasAnyPhrase(fullLower, ['working', 'concentrated', 'focused', 'prepped', 'prepared', 'rehearsed', 'reading a book', 'studying', 'draft']))
  ) {
    focusScore += 1.15;
  }
  add('focus', focusScore);

  // Anticipation (blocked on sarcasm and unfulfilled-hope disappointment!)
  let anticScore = 0;
  if (
    !sarcasmDetected &&
    disappointmentScore < 1.5 &&
    hasAnyPhrase(fullLower, [
      "can't wait",
      'looking forward',
      'head home',
      'heading home',
      'will probably',
      'tomorrow',
      'buzzing',
      'anticipation',
      'new chapter',
      'upcoming',
      'opportunity',
      'next season',
    ])
  ) {
    anticScore += 1.35;
  }
  if (!sarcasmDetected && disappointmentScore < 1.5 && (emotionSet.has('excitement') || emotionSet.has('hope'))) anticScore += 0.45;
  add('anticipation', anticScore);

  // Ambivalence
  let ambivScore = 0;
  if (
    hasAnyPhrase(fullLower, ['at the same time', 'as well', 'mixed feelings', 'torn between', 'part of me', 'crossroads', 'and yet', 'both']) &&
    (dimensionsPreview.conflict >= 0.35 || (fatigueScore > 0.8 && contentScore > 0.8))
  ) {
    ambivScore += 1.4;
  }
  if (motifs.includes('decision-fork')) ambivScore += 1.2;
  add('ambivalence', ambivScore);

  // Overwhelm
  let overwhelmScore = 0;
  if (
    hasAnyPhrase(fullLower, [
      'overwhelmed',
      'overwhelming',
      'too much on my plate',
      'spinning',
      'spiraling',
      'drowning',
      'paralyzed',
      '11pm',
      'panic',
      'racing thoughts',
    ])
  ) {
    overwhelmScore += 1.6;
  }
  add('overwhelm', overwhelmScore);

  // Tension (braced anxiety/unease — lower priority than explicit anger/exasperation)
  let tensionScore = 0;
  if (
    hasAnyPhrase(fullLower, [
      'knots',
      'tight chest',
      'chest was tight',
      'clenched',
      'nervous',
      'anxious',
      'dread',
      'on edge',
      'tense',
      'uneasy',
      'palms sweating',
      'hands were shaking',
    ])
  ) {
    tensionScore += 1.65;
  }
  if (wordSet.has('anxious') || wordSet.has('nervous') || wordSet.has('worried')) {
    tensionScore += 0.4;
  }
  add('tension', tensionScore);

  // Awe
  let aweScore = 0;
  if (
    hasAnyPhrase(fullLower, [
      'awe',
      'breathtaking',
      'wonder',
      'stars',
      'night sky',
      'aurora',
      'fireflies',
      'rose gold',
      'mesmerized',
      'speechless',
      'vast',
      'miracle',
      'constellations',
    ])
  ) {
    aweScore += 1.75;
  }
  if (primary === 'wonder') aweScore += 0.7;
  add('awe', aweScore);

  if (scored.length === 0) {
    return [defaultStateForEmotion(primary, [], undefined, sarcasmDetected)];
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((s) => s.state);
}

function estimateConnection(fullLower: string, wordSet: Set<string>, profile: PsycholinguisticProfile, motifs: LifeMotifId[]): number {
  let conn = 0.42;

  // Explicit solitude anchors push connection sharply down
  const solitaryPhrases = ['by myself', 'alone', 'all alone', 'solitude', 'nobody', 'no one called', 'empty apartment', 'empty house', 'house stayed empty', 'empty room', 'quiet room', 'in my own company'];
  let solitaryHits = 0;
  for (const p of solitaryPhrases) {
    if (fullLower.includes(` ${p} `)) solitaryHits += 1;
  }
  if (solitaryHits > 0) {
    conn -= Math.min(0.36, solitaryHits * 0.22);
  }
  if (motifs.includes('reading-solitude') && !motifs.includes('family-warmth')) {
    conn -= 0.16;
  }

  // Explicit intimate / communal anchors push connection sharply up (ONLY when not an angry/betrayal conflict)
  const hasInterpersonalConflict = hasAnyPhrase(fullLower, [
    'argued with',
    'furious argument',
    'slammed the door',
    'betrayal',
    'betrayed',
    'split our friendship',
    'stopped speaking',
    'broke my trust',
  ]);
  const intimatePhrases = [
    'holding my newborn',
    'newborn',
    'daughter',
    'son',
    'baby',
    'in my arms',
    'holding her',
    'holding him',
    'hugged',
    'hand in hand',
    'partner',
    'spend time with family',
    'with family',
    'close friends',
    'best friend',
    'crowded table',
    'around the table',
    'passing around',
    'together',
  ];
  let intimateHits = 0;
  if (!hasInterpersonalConflict) {
    for (const p of intimatePhrases) {
      if (fullLower.includes(` ${p} `)) intimateHits += 1;
    }
  }
  if (intimateHits > 0) {
    conn += Math.min(0.54, intimateHits * 0.26);
  }
  if (motifs.includes('family-warmth') || motifs.includes('love-intertwine')) {
    conn += 0.22;
  }
  if (profile.firstPersonPluralRate >= 0.04) {
    conn += 0.16;
  }
  if (motifs.includes('missing-someone') && (wordSet.has('father') || wordSet.has('mother') || wordSet.has('dad') || wordSet.has('mom'))) {
    conn = Math.max(conn, 0.58);
  }

  return round4(clamp01(conn));
}

function computeDimensions(
  fullLower: string,
  wordSet: Set<string>,
  emotions: EmotionScore[],
  arc: ArcPoint[],
  arousal: number,
  entryVad: VadVector,
  profile: PsycholinguisticProfile,
  motifs: LifeMotifId[],
  states: ExperientialState[],
  connection: number,
  relationship: EmotionalRelationship
): ExperienceDimensions {
  const primary = emotions[0]?.id ?? 'calm';
  const primaryIntensity = emotions[0]?.intensity ?? 0.2;

  // 1. Energy (vitality / activation — fatigue & boredom drop energy sharply; hot anger lifts it)
  let energy = arousal * 0.72 + (primary === 'excitement' || primary === 'joy' ? 0.18 : 0);
  if (states.includes('fatigue')) energy -= 0.28;
  if (states.includes('stillness')) energy -= 0.18;
  if (states.includes('boredom')) energy -= 0.24;
  if (states.includes('shame') || states.includes('guilt') || states.includes('disappointment')) energy -= 0.14;
  if (primary === 'melancholy') energy -= 0.14;
  if (primary === 'excitement' || states.includes('anger')) energy += 0.14;

  // 2. Intensity (emotional depth & magnitude)
  let intensity = primaryIntensity * 0.75 + Math.min(0.22, profile.absolutistCount * 0.06);
  if (states.includes('grief') || states.includes('awe') || states.includes('overwhelm') || states.includes('anger') || states.includes('shame')) intensity += 0.18;
  if (states.includes('boredom')) intensity = Math.min(intensity, 0.46);
  if (states.includes('stillness') && emotions.length === 1 && !hasAnyPhrase(fullLower, ['deeply', 'complete', 'overwhelmingly'])) {
    intensity = Math.min(intensity, 0.42);
  }

  // 3. Control (3D VAD Dominance + coping agency)
  let control = entryVad.dominance;
  if (states.includes('focus') || states.includes('pride') || states.includes('relief')) control += 0.12;
  if (states.includes('overwhelm') || states.includes('grief') || states.includes('shame') || states.includes('guilt') || motifs.includes('uncertainty-mist')) control -= 0.18;

  // 4. Clarity (lucidity vs foggy uncertainty)
  let clarity = 0.62 + profile.insightCount * 0.1 - profile.tentativeCount * 0.1;
  if (motifs.includes('uncertainty-mist') || motifs.includes('decision-fork')) clarity -= 0.28;
  if (states.includes('overwhelm') || states.includes('ambivalence')) clarity -= 0.16;
  if (motifs.includes('achievement-light') || states.includes('stillness') || states.includes('focus')) clarity += 0.14;

  // 5. Conflict (internal ambivalence or external clash)
  let conflict = 0.08;
  if (relationship === 'coexisting-tension') conflict += 0.52;
  if (primary === 'frustration') conflict += 0.56;
  if (states.includes('anger')) conflict += 0.34;
  if (states.includes('exasperation')) conflict += 0.26;
  if (states.includes('envy')) conflict += 0.3;
  if (states.includes('tension')) conflict += 0.28;
  if (states.includes('ambivalence')) conflict += 0.25;
  if (motifs.includes('interrupted-effort') || motifs.includes('decision-fork')) conflict += 0.34;
  if (hasAnyPhrase(fullLower, ['argument', 'furious', 'angry', 'betrayed', 'broke my trust', 'refused to listen', 'talked over me'])) {
    conflict += 0.32;
  }
  if (emotions.some((e) => e.id === 'joy') && emotions.some((e) => e.id === 'melancholy')) {
    conflict = Math.max(conflict, 0.78);
  }
  // Gentle tired-relaxed coexistence has moderate soft duality, not harsh conflict
  if (states.includes('fatigue') && states.includes('contentment') && !states.includes('tension') && !states.includes('grief') && !states.includes('anger') && !states.includes('exasperation')) {
    conflict = Math.min(conflict, 0.42);
  }

  // 6. Pace (hurried/kinetic vs slow/unhurried)
  let pace = arousal * 0.7;
  if (hasAnyPhrase(fullLower, ['slow', 'unhurried', 'reading', 'porch', 'tea', 'quiet', 'stillness', 'relaxed', 'evening'])) {
    pace -= 0.22;
  }
  if (hasAnyPhrase(fullLower, ['racing', 'rushed', 'straight through', 'deadlines', '11pm', 'pacing', 'frantic', 'furious'])) {
    pace += 0.24;
  }

  // 7. Resolution (settled/released closing vs open/unresolved)
  const lastArc = arc[arc.length - 1];
  let resolution = 0.5;
  if (lastArc) {
    if (lastArc.emotion === 'calm' || lastArc.emotion === 'gratitude' || lastArc.emotion === 'joy') {
      resolution += 0.26;
    } else if (lastArc.emotion === 'anxiety' || lastArc.emotion === 'frustration' || lastArc.emotion === 'melancholy') {
      resolution -= 0.28;
    }
  }
  if (states.includes('relief') || motifs.includes('recovery-return')) resolution += 0.22;
  if (states.includes('grief') || motifs.includes('decision-fork') || motifs.includes('uncertainty-mist')) resolution -= 0.25;

  // 8. Significance (life milestone / profound meaning vs ordinary day)
  let significance = 0.35 + primaryIntensity * 0.22;
  const milestoneHits = countWordHits(wordSet, [
    'graduated', 'graduation', 'newborn', 'daughter', 'son', 'father', 'mother', 'dad', 'mom',
    'died', 'funeral', 'wedding', 'residency', 'promoted', 'betrayal', 'trust', 'aurora', 'miracle',
  ]);
  if (milestoneHits > 0) significance += Math.min(0.45, milestoneHits * 0.24);
  if (motifs.includes('achievement-light') || motifs.includes('missing-someone') || states.includes('grief') || states.includes('intimacy')) {
    significance += 0.24;
  }
  if (states.includes('boredom')) significance -= 0.18;

  return {
    energy: round4(clamp01(energy)),
    intensity: round4(clamp01(intensity)),
    control: round4(clamp01(control)),
    connection,
    clarity: round4(clamp01(clarity)),
    conflict: round4(clamp01(conflict)),
    pace: round4(clamp01(pace)),
    resolution: round4(clamp01(resolution)),
    significance: round4(clamp01(significance)),
  };
}

function classifyRelationship(
  fullLower: string,
  emotions: EmotionScore[],
  arc: ArcPoint[],
  motifs: LifeMotifId[],
  states: ExperientialState[]
): EmotionalRelationship {
  const hasTemporalProgression = hasAnyPhrase(fullLower, [
    'since morning',
    'anxious morning',
    'peaceful morning',
    'calm morning',
    'this morning',
    'woke up',
    'then halfway',
    'halfway through',
    'by evening',
    'later',
    'afterward',
    'eventually',
    'finally',
    'head home now',
    'heading home',
    'until evening',
    'peaceful evening',
    'anxious evening',
    'calm evening',
    'at first',
    'after three weeks',
  ]);

  const hasSimultaneityCue = hasAnyPhrase(fullLower, [
    'at the same time',
    'side by side',
    'while also',
    'had been alive',
    'were still alive',
    'wish he were here',
    'wish she were here',
    'mixed feelings',
    'torn between',
    'bittersweet',
  ]);

  // Multi-stage effort -> rest -> home journey ("Evening After Effort") is a chronological passage
  if (
    motifs.includes('work-rhythm') &&
    hasTemporalProgression &&
    (motifs.includes('family-warmth') || motifs.includes('reading-solitude') || motifs.includes('recovery-return') || states.includes('relief'))
  ) {
    return 'chronological-shift';
  }

  // Simultaneous opposite-valence or fatigue+relaxed tension
  const hasPos = emotions.some((e) => EMOTION_PROFILES[e.id].valence >= 0.45 && e.weight >= 0.16);
  const hasNeg = emotions.some((e) => EMOTION_PROFILES[e.id].valence <= -0.45 && e.weight >= 0.16);

  if (hasSimultaneityCue && ((hasPos && hasNeg) || (states.includes('fatigue') && states.includes('contentment')))) {
    return 'coexisting-tension';
  }

  // Chronological shift between distinct opening & closing arc emotions
  if (arc.length >= 2) {
    const first = arc[0];
    const last = arc[arc.length - 1];
    if (
      first.emotion !== last.emotion &&
      (hasTemporalProgression || Math.abs(last.valence - first.valence) >= 0.55)
    ) {
      // Distinguish graduation + wish father alive (2 clauses in same present moment, no time progression)
      if (hasPos && hasNeg && !hasTemporalProgression && (motifs.includes('missing-someone') || motifs.includes('achievement-light'))) {
        return 'coexisting-tension';
      }
      return 'chronological-shift';
    }
  }

  if (hasPos && hasNeg) {
    return 'coexisting-tension';
  }

  if (emotions.length <= 1 || (emotions[0].weight >= 0.78 && motifs.length <= 1)) {
    return 'singular-focus';
  }

  return 'harmonic-resonance';
}

function chooseComposition(
  fullLower: string,
  primary: EmotionId,
  valence: number,
  dimensions: ExperienceDimensions,
  states: ExperientialState[],
  primaryState: ExperientialState,
  motifs: LifeMotifId[],
  relationship: EmotionalRelationship,
  isNeutral: boolean,
  wordCount = 10
): CompositionId {
  if (isNeutral) {
    return wordCount <= 4 ? 'solitude' : 'horizon';
  }

  const distressKind = detectAcuteDistressKind(fullLower);
  if (distressKind) {
    return distressKind === 'overwhelm' || primary === 'anxiety' ? 'labyrinth' : 'descent';
  }

  // 1. Clean rupture / fracture (betrayal, heartbreak, shattered trust, abrupt interruption)
  const hasFractureCue = hasAnyPhrase(fullLower, [
    'shattered',
    'betrayed',
    'betrayal',
    'broke my trust',
    'split our friendship',
    'split in two',
    'clean in two',
    'sharp break',
    'nothing could bridge',
    'torn apart',
    'fell apart',
    'stopped speaking',
    'clean rift',
    'cut short',
    'heartbroken',
    'heartbreak',
    'rupture',
    'fracture',
  ]);
  if (hasFractureCue || (motifs.includes('interrupted-effort') && dimensions.conflict >= 0.55 && dimensions.resolution < 0.35 && primary !== 'frustration')) {
    return 'fracture';
  }

  // 2. Boredom: flat muted low-arousal horizon (NOT lush calm stillness or angry collision)
  if (primaryState === 'boredom' && dimensions.conflict < 0.6) {
    return 'horizon';
  }

  // 3. Furious / forceful collision (high-energy conflict / anger / sharp envy / heavy exasperation)
  if (
    (primary === 'frustration' && dimensions.conflict >= 0.48 && (dimensions.energy >= 0.45 || primaryState === 'anger' || primaryState === 'exasperation')) ||
    primaryState === 'envy'
  ) {
    return 'collision';
  }

  // 4. Radical minimalist stillness (deep rest, quiet breathing, whisper-low intensity)
  const hasExplicitStillness = hasAnyPhrase(fullLower, [
    'deep rest',
    'breathing slowly',
    'completely still',
    'just breathing',
    'quiet room',
    'pure stillness',
    'quietly resting',
    'resting quietly',
    'nothing to do',
    'silent pause',
  ]);
  if (
    primary === 'calm' &&
    relationship === 'singular-focus' &&
    dimensions.connection < 0.48 &&
    !motifs.includes('reading-solitude') &&
    (hasExplicitStillness || (dimensions.intensity < 0.45 && dimensions.energy < 0.3 && dimensions.conflict < 0.18))
  ) {
    return 'stillness';
  }

  // 5. Passage: chronological transitions, Evening After Effort, or decision-fork journeys
  if (
    relationship === 'chronological-shift' ||
    motifs.includes('decision-fork') ||
    (motifs.includes('work-rhythm') && (motifs.includes('family-warmth') || motifs.includes('reading-solitude') || states.includes('fatigue')))
  ) {
    return 'passage';
  }

  // 6. Labyrinth: entangled anxious/overwhelmed mind (not a chronological resolution)
  if (
    (primary === 'anxiety' || (states.includes('overwhelm') && dimensions.clarity < 0.45)) &&
    dimensions.control < 0.5
  ) {
    return 'labyrinth';
  }

  // 7. Embrace: high-connection intimate warmth or tender affection (holding newborn, family dinner, close love)
  if (
    valence > 0.08 &&
    dimensions.conflict < 0.42 &&
    (primaryState === 'tenderness' ||
      (dimensions.connection >= 0.62 &&
        (motifs.includes('family-warmth') || motifs.includes('love-intertwine') || states.includes('intimacy') || primary === 'gratitude')))
  ) {
    return 'embrace';
  }

  // 8. Solitude: peaceful reading alone, solitary interiority (not angry, not high connection)
  if (
    (motifs.includes('reading-solitude') && dimensions.connection < 0.48) ||
    (primary === 'calm' && dimensions.connection < 0.28) ||
    (states.includes('loneliness') && motifs.includes('missing-someone') && relationship !== 'coexisting-tension')
  ) {
    return 'solitude';
  }

  // 9. Constellation: wonder, stargazing, luminous awe, or wistful glowing memories
  if (
    primary === 'wonder' ||
    states.includes('awe') ||
    (primary === 'nostalgia' && valence >= -0.15)
  ) {
    return 'constellation';
  }

  // 10. Eruption: electric excitement or high-energy joyful burst
  if (
    (primary === 'excitement' || (primary === 'joy' && dimensions.energy >= 0.68 && dimensions.pace >= 0.55)) &&
    valence > 0.35 &&
    relationship !== 'coexisting-tension'
  ) {
    return 'eruption';
  }

  // 11. Descent: heavy sorrow, sinking grief, shame, guilt, disappointment, depletion
  if (
    primaryState === 'shame' ||
    primaryState === 'guilt' ||
    primaryState === 'disappointment' ||
    (primary === 'melancholy' && states.includes('grief') && !motifs.includes('achievement-light')) ||
    (valence <= -0.22 && dimensions.energy < 0.48 && relationship !== 'coexisting-tension')
  ) {
    return 'descent';
  }

  // 12. Ascent: rising hope, achievement light, graduation pride (including coexisting pride+grief)
  if (
    primary === 'hope' ||
    motifs.includes('achievement-light') ||
    (primary === 'joy' && dimensions.energy >= 0.42)
  ) {
    return 'ascent';
  }

  // 13. Horizon: serene wide calm acceptance & grounded low-arousal ease
  return 'horizon';
}

function defaultStateForEmotion(
  emotion: EmotionId,
  states: ExperientialState[],
  motif?: LifeMotifId,
  sarcasmDetected = false
): ExperientialState {
  if (sarcasmDetected && emotion === 'frustration') return 'exasperation';
  if (motif === 'achievement-light') return 'pride';
  if (motif === 'missing-someone') return 'grief';
  if (motif === 'work-rhythm') return 'focus';
  if (motif === 'family-warmth' || motif === 'love-intertwine') {
    return states.includes('tenderness') ? 'tenderness' : 'intimacy';
  }
  if (motif === 'reading-solitude') return 'stillness';
  if (motif === 'recovery-return') return 'relief';
  if (motif === 'decision-fork') return 'ambivalence';
  if (motif === 'uncertainty-mist') return 'tension';

  switch (emotion) {
    case 'joy':
      return states.includes('pride') ? 'pride' : 'contentment';
    case 'excitement':
      return 'anticipation';
    case 'calm':
      if (states.includes('relief')) return 'relief';
      if (states.includes('stillness')) return 'stillness';
      if (states.includes('boredom')) return 'boredom';
      return 'contentment';
    case 'gratitude':
      if (states.includes('tenderness')) return 'tenderness';
      return states.includes('intimacy') ? 'intimacy' : 'contentment';
    case 'hope':
      return 'anticipation';
    case 'nostalgia':
      return states.includes('loneliness') ? 'loneliness' : 'ambivalence';
    case 'melancholy':
      if (states.includes('shame')) return 'shame';
      if (states.includes('guilt')) return 'guilt';
      if (states.includes('grief')) return 'grief';
      if (states.includes('disappointment')) return 'disappointment';
      if (states.includes('boredom')) return 'boredom';
      if (states.includes('fatigue')) return 'fatigue';
      if (states.includes('loneliness')) return 'loneliness';
      return 'disappointment';
    case 'anxiety':
      return states.includes('overwhelm') ? 'overwhelm' : 'tension';
    case 'frustration':
      if (states.includes('envy')) return 'envy';
      if (states.includes('exasperation') && !states.includes('anger')) return 'exasperation';
      if (states.includes('anger')) return 'anger';
      return 'exasperation';
    case 'wonder':
      return 'awe';
  }
}

function describeLandingTone(state: ExperientialState, sarcasmDetected: boolean): string {
  switch (state) {
    case 'exasperation':
      return sarcasmDetected ? 'sarcastic exasperation' : 'grinding exasperation';
    case 'anger':
      return 'hot anger';
    case 'shame':
      return 'sharp shame';
    case 'guilt':
      return 'heavy guilt';
    case 'disappointment':
      return 'deflated disappointment';
    case 'boredom':
      return 'flat boredom';
    case 'tenderness':
      return 'quiet tenderness';
    case 'envy':
      return 'stinging envy';
    case 'grief':
      return 'sinking grief';
    case 'loneliness':
      return 'hollow loneliness';
    case 'fatigue':
      return 'honest fatigue';
    case 'overwhelm':
      return 'crowded overwhelm';
    case 'tension':
      return 'braced tension';
    case 'ambivalence':
      return 'layered ambivalence';
    case 'pride':
      return 'grounded pride';
    case 'relief':
      return 'exhaled relief';
    case 'contentment':
      return 'settled contentment';
    case 'intimacy':
      return 'warm closeness';
    case 'anticipation':
      return 'eager anticipation';
    case 'focus':
      return 'steady focus';
    case 'awe':
      return 'hushed awe';
    case 'stillness':
      return 'unhurried stillness';
  }
}

/**
 * Extract a plain, non-interpretive "what happened" summary directly from a clause
 * so event context stays strictly separate from how it landed emotionally.
 */
function extractEventSummary(clauseText: string, motif?: LifeMotifId): string {
  const norm = normalizeForPhraseMatch(clauseText);
  if (hasAnyPhrase(norm, ['could have been an email'])) {
    return 'sitting through a meeting that could have been an email';
  }
  if (hasAnyPhrase(norm, ['another perfect day', 'exactly as planned'])) {
    return 'a day going sideways off script';
  }
  if (hasAnyPhrase(norm, ['threw me under the bus', 'thrown under the bus'])) {
    return 'being blamed in front of others';
  }
  if (hasAnyPhrase(norm, ['changed the entire scope', 'changed the scope', 'moved the goalposts'])) {
    return 'a sudden last-minute scope change';
  }
  if (hasAnyPhrase(norm, ['library']) && hasAnyPhrase(norm, ['got nothing done', 'getting nothing done', 'get nothing done', 'four hours'])) {
    return 'hours in the library without progress';
  }
  if (hasAnyPhrase(norm, ['sat in the library', 'in the library'])) {
    return 'spending hours trying to focus in the library';
  }
  if (hasAnyPhrase(norm, ['slammed the door', 'slamming the door'])) {
    return 'walking out and slamming the door';
  }
  if (hasAnyPhrase(norm, ['argued', 'argument', 'fought']) && hasAnyPhrase(norm, ['family'])) {
    return 'an argument with family';
  }
  if (hasAnyPhrase(norm, ['argued', 'argument', 'fought'])) {
    return 'a heated argument';
  }
  if (hasAnyPhrase(norm, ['betrayal', 'betrayed', 'broke my trust', 'split our friendship'])) {
    return 'a sharp break in trust';
  }
  if (hasAnyPhrase(norm, ['wiped out', 'careless mistake'])) {
    return 'careful work being wiped out';
  }
  if (hasAnyPhrase(norm, ['broken build', 'kept breaking', 'crashed'])) {
    return 'repeated technical breakdowns';
  }
  if (hasAnyPhrase(norm, ['traffic', 'commute'])) {
    return 'a stalled commute in traffic';
  }
  if (hasAnyPhrase(norm, ['11pm', 'midnight']) && hasAnyPhrase(norm, ['email', 'emails'])) {
    return 'late-night emails demanding answers';
  }
  if (hasAnyPhrase(norm, ['graduated', 'graduation'])) {
    return 'reaching graduation day';
  }
  if (hasAnyPhrase(norm, ['holding my newborn', 'newborn'])) {
    return 'holding a newborn in the evening';
  }
  if (hasAnyPhrase(norm, ['reading a book', 'read a book'])) {
    return 'reading quietly alone';
  }
  if (hasAnyPhrase(norm, ['working', 'since morning', '9:00', '9am'])) {
    return 'a long stretch of work since morning';
  }
  if (hasAnyPhrase(norm, ['head home', 'heading home'])) {
    return 'heading home to unwind';
  }
  if (hasAnyPhrase(norm, ['porch', 'last slice of pie'])) {
    return 'sharing pie on the porch';
  }
  if (hasAnyPhrase(norm, ['night sky', 'stars', 'aurora'])) {
    return 'standing under the night sky';
  }
  if (motif === 'missing-someone') {
    return 'thinking of someone who is missing';
  }

  const trimmed = cleanSnippet(clauseText);
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'a quiet pause on the page';
  if (words.length <= 9) return trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
  return `${words.slice(0, 8).join(' ').replace(/[,;:]+$/, '')}`;
}

function cleanSnippet(text: string): string {
  return text
    .trim()
    .replace(/^["'\u201C\u201D\u2018\u2019,;:]+/, '')
    .replace(/^(?:and|but|though|although|yet|so|while)\s+/i, '')
    .replace(/["'\u201C\u201D\u2018\u2019,;:.]+$/, '')
    .trim();
}

interface FacetDescriptor {
  state: ExperientialState;
  motif?: LifeMotifId;
  headline: string;
  explanation: string;
  salience: number;
  eventSummary?: string;
}

/**
 * Describe the concrete experiential facet inside a single clause of a heavy/difficult
 * or multi-beat entry so distinct moments never collapse into one generic emotion label.
 */
function describeClauseFacet(
  clause: ClauseSummary,
  fallbackEmotion: EmotionId,
  states: ExperientialState[],
  motifHits: MotifHit[],
  usedHeadlines: Set<string>,
  beatIndex: number,
  totalBeats: number,
  sarcasmDetected: boolean
): FacetDescriptor {
  const norm = normalizeForPhraseMatch(clause.text);
  const localMotif = motifHits.find((m) => m.clauseIndex === clause.index)?.id;

  const pickUnique = (
    candidates: Array<{
      headline: string;
      explanation: string;
      state: ExperientialState;
      motif?: LifeMotifId;
      salience: number;
      eventSummary?: string;
    }>
  ): FacetDescriptor => {
    for (const c of candidates) {
      if (!usedHeadlines.has(c.headline)) {
        usedHeadlines.add(c.headline);
        return c;
      }
    }
    const base = candidates[0];
    const fallbackTitles = [
      'Lingering weight of the day',
      'What stayed sharpest afterward',
      'Another layer of the strain',
      'A distinct beat in the day',
    ];
    for (const ft of fallbackTitles) {
      if (!usedHeadlines.has(ft)) {
        usedHeadlines.add(ft);
        return { ...base, headline: ft };
      }
    }
    return base;
  };

  // 0. Sarcasm / deadpan irony clauses (always land as exasperation, never joy/anticipation)
  if (sarcasmDetected) {
    if (hasAnyPhrase(norm, ['could have been an email', 'third meeting', 'another meeting', 'endless meetings', 'circular meetings'])) {
      return pickUnique([
        {
          state: 'exasperation',
          motif: 'interrupted-effort',
          headline: 'Pointless meeting drudgery',
          explanation: 'The dry sarcasm around a meeting that could have been an email points to genuine exasperation with wasted time.',
          eventSummary: 'a meeting that could have been an email',
          salience: 1.75,
        },
      ]);
    }
    if (hasAnyPhrase(norm, ['another perfect day', 'exactly as planned', 'just what i needed', 'how lovely', 'wonderful', 'fantastic', 'thrilled'])) {
      return pickUnique([
        {
          state: 'exasperation',
          motif: 'interrupted-effort',
          headline: 'Dry sarcastic weariness',
          explanation: 'Calling it a perfect day in that deadpan tone signals how thoroughly things ran off script.',
          eventSummary: 'a day going sideways off script',
          salience: 1.65,
        },
        {
          state: 'exasperation',
          motif: 'interrupted-effort',
          headline: 'Wry exasperation at friction',
          explanation: 'Beneath the ironic phrasing sits real fatigue with unnecessary friction piling up.',
          salience: 1.45,
        },
      ]);
    }
  }

  // 1. Stalled focus / blocked effort (e.g. "sat in the library for four hours getting nothing done")
  if (hasAnyPhrase(norm, ['got nothing done', 'getting nothing done', 'get nothing done', 'went nowhere', "couldn't focus", "couldn't concentrate", 'stared at the screen', 'stared at a blank page', 'wasted hours'])) {
    const inLibrary = hasAnyPhrase(norm, ['library', 'study', 'desk']);
    return pickUnique([
      {
        state: 'exasperation',
        motif: 'interrupted-effort',
        headline: inLibrary ? 'Stalled hours in the library' : 'Stalled, unmoving effort',
        explanation: inLibrary
          ? 'Spending hours trying to focus only to come away empty-handed makes the exasperation settle even deeper.'
          : 'Putting in hours without forward movement leaves a heavy, hollow kind of exasperation behind.',
        eventSummary: inLibrary ? 'hours in the library without progress' : 'hours spent with no forward progress',
        salience: 1.5,
      },
      {
        state: 'fatigue',
        motif: 'interrupted-effort',
        headline: 'Time spent with nothing to show',
        explanation: 'Being stuck in place while the clock keeps moving drains your patience faster than steady work ever does.',
        salience: 1.35,
      },
    ]);
  }

  // 1b. Long stretch sitting in library / desk before stalling
  if (hasAnyPhrase(norm, ['sat in the library', 'in the library', 'at my desk for'])) {
    return pickUnique([
      {
        state: 'exasperation',
        motif: localMotif ?? 'interrupted-effort',
        headline: 'Hours spent trying to focus',
        explanation: 'You showed up and put in the hours at the table, even though momentum refused to cooperate.',
        eventSummary: 'hours trying to focus in the library',
        salience: 1.25,
      },
    ]);
  }

  // 2. Public betrayal / thrown under the bus / talked over / being unheard
  if (hasAnyPhrase(norm, ['threw me under the bus', 'thrown under the bus', 'in front of everyone', 'talked over me', 'refused to listen', 'nobody listened', 'dismissed', 'ignored', 'blamed'])) {
    const thrown = hasAnyPhrase(norm, ['threw me under the bus', 'thrown under the bus']);
    const talkedOver = hasAnyPhrase(norm, ['talked over me', 'refused to listen', 'nobody listened']);
    return pickUnique([
      {
        state: 'anger',
        motif: 'interrupted-effort',
        headline: thrown
          ? 'Sting of being hung out to dry'
          : talkedOver
            ? 'Sting of being talked over'
            : 'Sharp sense of being brushed aside',
        explanation: thrown
          ? 'Having someone shift blame onto you in front of others cuts far deeper than an ordinary work snag.'
          : 'Being talked over or unheard in a room leaves a sharp, lingering resentment that does not fade quickly.',
        eventSummary: thrown ? 'being blamed in front of others' : 'being talked over without being heard',
        salience: 1.65,
      },
      {
        state: 'anger',
        motif: 'interrupted-effort',
        headline: 'Unfair friction with others',
        explanation: 'Carrying the brunt of someone else failing to listen or back you up rubs raw quickly.',
        salience: 1.4,
      },
    ]);
  }

  // 3. Scope ambush / moving goalposts / sudden change
  if (hasAnyPhrase(norm, ['changed the entire scope', 'changed the scope', 'moved the goalposts', 'ten minutes before', 'last minute'])) {
    return pickUnique([
      {
        state: 'exasperation',
        motif: 'interrupted-effort',
        headline: 'Sudden shift of the ground',
        explanation: 'Having the rules or scope rewritten right before you need to deliver jolts the whole day off balance.',
        eventSummary: 'a sudden last-minute scope change',
        salience: 1.55,
      },
      {
        state: 'exasperation',
        motif: 'interrupted-effort',
        headline: 'Moving goalposts',
        explanation: 'Trying to hit a target that keeps shifting mid-stride wears down trust and patience fast.',
        salience: 1.4,
      },
    ]);
  }

  // 4. Heated interpersonal clash / argument / slamming door
  if (hasAnyPhrase(norm, ['furious argument', 'argued with', 'argued', 'argument', 'fought', 'yelled', 'screamed', 'slammed the door', 'slamming the door'])) {
    const slammed = hasAnyPhrase(norm, ['slammed the door', 'slamming the door']);
    return pickUnique([
      {
        state: 'anger',
        motif: 'interrupted-effort',
        headline: slammed ? 'Boiling point and abrupt exit' : 'Heated clash',
        explanation: slammed
          ? 'Walking away and slamming the door captures the moment the heat crossed past what words could hold.'
          : 'Being pulled into a sharp argument floods the moment with high-voltage friction and defensiveness.',
        eventSummary: slammed ? 'walking out and slamming the door' : 'a heated argument',
        salience: 1.6,
      },
      {
        state: 'anger',
        motif: 'interrupted-effort',
        headline: 'Sharp collision in the room',
        explanation: 'The clash left sharp edges behind that do not simply smooth out the minute the voices stop.',
        salience: 1.4,
      },
    ]);
  }

  // 5. Betrayal / broken trust / split friendship
  if (hasAnyPhrase(norm, ['betrayal', 'betrayed', 'broke my trust', 'split our friendship', 'split in two', 'sharp break', 'nothing could bridge', 'stopped speaking', 'shattered'])) {
    return pickUnique([
      {
        state: 'grief',
        motif: 'interrupted-effort',
        headline: 'Sharp break in trust',
        explanation: 'A clean rupture in a relationship leaves both shock and a quiet ache where closeness used to sit.',
        salience: 1.65,
      },
      {
        state: 'anger',
        motif: 'interrupted-effort',
        headline: 'Distance that cannot be bridged',
        explanation: 'Recognizing how cleanly something broke carries a heavy, sobering finality.',
        salience: 1.45,
      },
    ]);
  }

  // 5b. Shame / humiliation / embarrassment
  if (hasAnyPhrase(norm, ['ashamed', 'shame', 'humiliated', 'mortified', 'embarrassed', 'cringed', 'wanted to disappear', 'sink through the floor', 'face burned', 'foolish'])) {
    return pickUnique([
      {
        state: 'shame',
        motif: localMotif,
        headline: 'Sting of feeling exposed',
        explanation: 'That hot wave of embarrassment makes you want to shrink back and replay every second of the moment.',
        salience: 1.6,
      },
    ]);
  }

  // 5c. Guilt / remorse / regret
  if (hasAnyPhrase(norm, ['guilty', 'guilt', 'remorse', 'regret', 'my fault', 'let them down', 'let her down', 'let him down', 'owe an apology', 'beat myself up', 'blame myself'])) {
    return pickUnique([
      {
        state: 'guilt',
        motif: localMotif,
        headline: 'Weight of remorse',
        explanation: 'Carrying regret over how something unfolded pulls your thoughts back toward what you wish you could redo.',
        salience: 1.6,
      },
    ]);
  }

  // 5d. Disappointment / rejection / letdown / unfulfilled hope
  if (
    hasAnyPhrase(norm, [
      'disappointed',
      'disappointment',
      'letdown',
      'quiet letdown',
      'deflated',
      'underwhelmed',
      'turned down',
      'rejected',
      'fell flat',
      'fell through',
      'fell short',
      'passed over',
      'did not get',
      "didn't get",
      'did not work out',
      "didn't work out",
      'missed out',
      'not what i hoped',
      'nothing good happened',
    ]) ||
    (states.includes('disappointment') && hasAnyPhrase(norm, ['picturing', 'imagined', 'hoped for', 'counting on']))
  ) {
    const pictured = hasAnyPhrase(norm, ['picturing', 'imagined', 'letdown', 'quiet letdown']);
    return pickUnique([
      {
        state: 'disappointment',
        motif: localMotif,
        headline: pictured ? 'Hollow drop of letdown' : 'Hopes meeting a dead end',
        explanation: pictured
          ? 'Letting go of something you had already started picturing leaves a plain, honest deflation behind.'
          : 'Coming up short of what you had been hoping for leaves a flat, honest deflation behind.',
        salience: 1.6,
      },
      {
        state: 'disappointment',
        motif: localMotif,
        headline: 'Hopes left unrealized',
        explanation: 'Watching a hoped-for plan slip out of reach softens the energy out of the whole day.',
        salience: 1.45,
      },
    ]);
  }

  // 5e. Envy / painful comparison
  if (hasAnyPhrase(norm, ['envious', 'envy', 'jealous', 'jealousy', 'wish i had', 'compared myself', 'comparing myself', 'left behind while', 'resented their', 'why not me'])) {
    return pickUnique([
      {
        state: 'envy',
        motif: localMotif,
        headline: 'Sharp edge of comparison',
        explanation: 'Watching someone else receive what you wanted stirs up a tight, uncomfortable sting that is hard to brush off.',
        salience: 1.55,
      },
    ]);
  }

  // 5f. Boredom / flat monotony (zero melancholy "ache" phrasing!)
  if (
    hasAnyPhrase(norm, [
      'bored',
      'boredom',
      'boring',
      'disengaged',
      'monotonous',
      'tedious',
      'staring at the clock',
      'watched the clock',
      'waiting for the clock',
      'clock to move',
      'stared at the ceiling',
      'staring at the ceiling',
      'nothing happened',
      'going through the motions',
      'same routine',
      'nothing to do',
      'uneventful',
      'listless',
    ])
  ) {
    const waitingClock = hasAnyPhrase(norm, ['clock', 'ceiling', 'bored', 'disengaged', 'monotonous', 'tedious']);
    return pickUnique([
      {
        state: 'boredom',
        motif: localMotif,
        headline: waitingClock ? 'Clock-watching flatness' : 'Blank, uneventful stretch',
        explanation: waitingClock
          ? 'Waiting for slow hours to move with nothing engaging to pull your focus leaves a dry, disengaged flatness.'
          : 'With nothing shifting or asking for your attention, the afternoon stretched out pale and unmoving.',
        salience: 1.55,
      },
      {
        state: 'boredom',
        motif: localMotif,
        headline: 'Flat, stretching hours',
        explanation: 'Moving through dull routine with nothing engaging to hold your interest drains the color out of the day.',
        salience: 1.45,
      },
      {
        state: 'boredom',
        motif: localMotif,
        headline: 'Restless monotony',
        explanation: 'Nothing actively hurt, yet the lack of spark or movement left the hours feeling thin and dragging.',
        salience: 1.35,
      },
    ]);
  }

  // 6. Hard work undone / relentless pile-up / technical breakdowns
  if (hasAnyPhrase(norm, ['wiped out', 'careless mistake', 'kept breaking', 'circular meetings', 'endless', 'nothing worked', 'nothing went right', 'crashed', 'broken build', 'stuck in traffic', 'delayed'])) {
    const undone = hasAnyPhrase(norm, ['wiped out', 'careless mistake']);
    return pickUnique([
      {
        state: 'exasperation',
        motif: 'interrupted-effort',
        headline: undone ? 'Careful effort undone' : 'Relentless pile-up',
        explanation: undone
          ? 'Watching hours of steady work vanish from a single setback hits with an immediate, hollow exasperation.'
          : 'One snag kept stacking onto the next, forcing you to spend all your patience just pushing through friction.',
        salience: 1.5,
      },
      {
        state: 'exasperation',
        motif: localMotif,
        headline: 'Stubborn obstacles piling up',
        explanation: 'Repeated resistance across the day keeps chipping away at your footing until little cushion remains.',
        salience: 1.35,
      },
    ]);
  }

  // 7. Embodied anger / jaw clenched / walked out / exasperation aftermath
  if (hasAnyPhrase(norm, ['jaw clenched', 'clenched my jaw', 'walked out', 'fed up', 'irritated', 'furious', 'angry', 'shaking with anger', 'had enough', 'lost my patience', 'boiling', 'gritted my teeth'])) {
    const bodily = hasAnyPhrase(norm, ['jaw clenched', 'clenched my jaw', 'walked out', 'shaking', 'gritted']);
    const isHotAnger = hasAnyPhrase(norm, ['furious', 'angry', 'shaking with anger', 'boiling', 'walked out', 'jaw clenched', 'gritted my teeth']);
    return pickUnique([
      {
        state: isHotAnger ? 'anger' : 'exasperation',
        motif: localMotif,
        headline: bodily ? 'Carried physical tension' : 'Worn-down exasperation',
        explanation: bodily
          ? 'Even after stepping out of the room, the tightness stayed locked right in your jaw and shoulders.'
          : 'Reaching the end of your patience is an honest signal of how much friction you absorbed today.',
        salience: 1.45,
      },
      {
        state: isHotAnger ? 'anger' : 'exasperation',
        motif: localMotif,
        headline: 'Lingering edge of anger',
        explanation: 'The irritation did not vanish on cue, leaving a sharp current still humming underneath.',
        salience: 1.3,
      },
    ]);
  }

  // 8. Somatic anxiety alarm (knots, tight chest, palms sweating, shaking, sleepless)
  if (hasAnyPhrase(norm, ['knots in my stomach', 'knot in my stomach', 'tight chest', 'chest was tight', 'palms sweating', 'palms were sweating', 'hands were shaking', 'heart pounding', 'shallow breaths', "couldn't sleep", 'barely slept', 'wide awake'])) {
    return pickUnique([
      {
        state: 'tension',
        motif: localMotif,
        headline: 'Body on high alert',
        explanation: 'Your body stayed physically braced and keyed up, carrying the alarm long before anything resolved.',
        salience: 1.55,
      },
      {
        state: 'overwhelm',
        motif: localMotif,
        headline: 'Restless physical strain',
        explanation: 'That tight, keyed-up feeling makes it hard to catch a full breath or settle into the moment.',
        salience: 1.35,
      },
    ]);
  }

  // 9. Anxious spiraling / uncertainty / rehearsing worst case
  if (hasAnyPhrase(norm, ['spiraling', 'spinning', 'racing thoughts', 'what if', 'rehearsing', 'second guessing', 'uncertainty', 'paralyzed', 'unravels', "mind wouldn't stop", 'might go wrong'])) {
    return pickUnique([
      {
        state: 'overwhelm',
        motif: 'uncertainty-mist',
        headline: 'Looping worst-case thoughts',
        explanation: 'Your mind kept running ahead to rehearse every possible setback in an effort to stay braced.',
        salience: 1.55,
      },
      {
        state: 'tension',
        motif: 'uncertainty-mist',
        headline: 'Caught in uncertainty',
        explanation: 'Without clear footing ahead, every unanswered question seemed to pull for your attention at once.',
        salience: 1.35,
      },
    ]);
  }

  // 10. Crowded demands / late emails / deadline pressure
  if (hasAnyPhrase(norm, ['11pm', 'midnight', 'deadline', 'deadlines', 'every email', 'emails landed', 'too much on my plate', 'urgent', 'under pressure', 'overwhelmed'])) {
    return pickUnique([
      {
        state: 'overwhelm',
        motif: localMotif ?? 'work-rhythm',
        headline: 'Crowded, urgent demands',
        explanation: 'External pressure kept pressing in from multiple angles without leaving room to reset.',
        salience: 1.45,
      },
      {
        state: 'tension',
        motif: localMotif,
        headline: 'Pressure closing in',
        explanation: 'When everything feels urgent at once, even small tasks start carrying real weight.',
        salience: 1.3,
      },
    ]);
  }

  // 11. Absence / empty rooms / loneliness / missing someone (relational absence, never "missed messages" or "missed the bus")
  if (
    hasAnyPhrase(norm, [
      'house stayed empty',
      'empty house',
      'empty apartment',
      'empty room',
      'empty chair',
      'moved away',
      'nobody noticed',
      'no one called',
      'felt so alone',
      'lonely',
      'loneliness',
      'missing them',
      'missing her',
      'missing him',
      'missing you',
      'missing those',
      'missing my',
      'missed them',
      'missed her',
      'missed him',
      'missed you',
    ])
  ) {
    return pickUnique([
      {
        state: 'loneliness',
        motif: localMotif ?? (hasAnyPhrase(norm, ['missing', 'missed', 'moved away', 'empty chair']) ? 'missing-someone' : undefined),
        headline: 'Hollowness of an empty space',
        explanation: 'The quiet around you sharpened the absence of warmth and familiar company.',
        salience: 1.55,
      },
      {
        state: 'grief',
        motif: localMotif,
        headline: 'Quiet ache of distance',
        explanation: 'Sitting with that emptiness asks a lot of a tired heart and deserves unhurried gentleness.',
        salience: 1.35,
      },
    ]);
  }

  // 12. Heavy grief / sinking sorrow / tears / cold imagery
  if (hasAnyPhrase(norm, ['heavy grief', 'grief settled', 'heavy sorrow', 'sinking down', 'cold soil', 'tea went cold', 'coffee went cold', 'shoulders slumped', 'dark room', 'stared at the wall', 'heart sank', 'tears', 'crying', 'hollow inside', 'ache in my chest'])) {
    return pickUnique([
      {
        state: 'grief',
        motif: localMotif,
        headline: 'Quiet, sinking heaviness',
        explanation: 'A deep, unhurried sorrow settled in today, heavier than anything a quick distraction could lift.',
        salience: 1.55,
      },
      {
        state: 'loneliness',
        motif: localMotif,
        headline: 'Energy pulled inward',
        explanation: 'Everything slowed into quiet withdrawal, leaving very little strength to spare for the outside world.',
        salience: 1.35,
      },
    ]);
  }

  // 13. Fatigue / depletion / running on empty (ONLY when drain/fatigue words actually appear in this clause!)
  if (hasAnyPhrase(norm, ['running on empty', 'worn down', 'worn out', 'drained', 'exhausted', 'tired', 'fatigued', 'burnt out', 'burned out', 'commute home dragged', 'out of gas'])) {
    return pickUnique([
      {
        state: 'fatigue',
        motif: localMotif,
        headline: 'Running on empty',
        explanation: 'Pushing through so much resistance left your reserves nearly spent by the time the day wound down.',
        salience: 1.4,
      },
      {
        state: 'fatigue',
        motif: localMotif,
        headline: 'End-of-day depletion',
        explanation: 'There is an honest physical weariness here after carrying more than your share of strain.',
        salience: 1.25,
      },
    ]);
  }

  // 13b. Acute short distress / bleak waste / wanting to quit for good
  const clauseDistress = detectAcuteDistressKind(norm);
  if (clauseDistress) {
    return pickUnique([
      {
        state: clauseDistress,
        motif: localMotif,
        headline: clauseDistress === 'overwhelm' ? 'Unvarnished signal of strain' : 'Heavy, stretched-thin weight',
        explanation:
          clauseDistress === 'overwhelm'
            ? 'Those direct words point straight to carrying more weight than feels manageable right now.'
            : 'Putting it that bluntly signals real heaviness sitting right at the surface.',
        salience: 1.7,
      },
    ]);
  }
  if (hasAnyPhrase(norm, BLEAK_WASTE_PHRASES)) {
    const quitHit = hasAnyPhrase(norm, ['wanted to quit', 'want to quit', 'ready to quit', 'quit for good']);
    return pickUnique([
      {
        state: quitHit ? 'exasperation' : 'disappointment',
        motif: 'interrupted-effort',
        headline: quitHit ? 'Drained to the point of quitting' : 'Bleak sense of wasted hours',
        explanation: quitHit
          ? 'Feeling worn down enough to walk away points to real, hollow exhaustion with how this went.'
          : 'Looking back on the day as a waste points to flat disappointment without a silver lining.',
        salience: 1.65,
      },
      {
        state: 'disappointment',
        motif: 'interrupted-effort',
        headline: 'Flat, draining letdown',
        explanation: 'Ending the day feeling nothing worthwhile landed drains motivation fast.',
        salience: 1.45,
      },
    ]);
  }

  // 13c. Positive / pivot / multi-sentence arc beats (relief, friend reconnection, walk pause, gratitude, rushed start, work pushback)
  if (hasAnyPhrase(norm, ['pushed back', 'pushback', 'flared up'])) {
    return pickUnique([
      {
        state: 'anger',
        motif: 'interrupted-effort',
        headline: 'Sharp pushback mid-day',
        explanation: 'Running into hard pushback over work you cared about flared frustration right into the middle of the day.',
        salience: 1.55,
      },
    ]);
  }
  if (hasAnyPhrase(norm, ['woke up late', 'rushed', 'chaotic', 'missed messages', 'running late'])) {
    return pickUnique([
      {
        state: 'tension',
        motif: localMotif,
        headline: 'Rushed, anxious start',
        explanation: 'Starting behind schedule put the morning on edge before the day had even found its footing.',
        salience: 1.55,
      },
    ]);
  }
  if (hasAnyPhrase(norm, ['got approved', 'finally approved', 'approved', 'wave of relief', 'sigh of relief', 'weight lifted', 'finally clicked', 'came back clear', 'relieved'])) {
    return pickUnique([
      {
        state: 'relief',
        motif: 'recovery-return',
        headline: 'Wave of genuine relief',
        explanation: 'Having that uncertainty finally resolve lifts real tension off your shoulders.',
        salience: 1.6,
      },
    ]);
  }
  if (hasAnyPhrase(norm, ['college friend', 'old friend', 'best friend', 'unexpectedly called', 'caught up']) || (hasAnyPhrase(norm, ['called', 'friend']) && hasAnyPhrase(norm, ['laughed', 'old days', 'warm', 'smile']))) {
    return pickUnique([
      {
        state: 'intimacy',
        motif: localMotif,
        headline: 'Unexpected warmth from a friend',
        explanation: 'Reconnecting and laughing with someone familiar brought genuine lightness into the middle of the day.',
        salience: 1.55,
      },
    ]);
  }
  if (hasAnyPhrase(norm, ['walk in the rain', 'stepped outside', 'clear my head', 'walked outside', 'fresh air', 'quiet walk'])) {
    return pickUnique([
      {
        state: 'stillness',
        motif: 'recovery-return',
        headline: 'Stepping out to clear your head',
        explanation: 'Taking a brief pause outdoors gave the noise of the day space to settle.',
        salience: 1.45,
      },
    ]);
  }
  if (clause.valence > 0.1 && hasAnyPhrase(norm, ['balcony', 'deeply grateful', 'feeling grateful', 'grateful', 'thankful', 'settled', 'at ease'])) {
    return pickUnique([
      {
        state: hasAnyPhrase(norm, ['grateful', 'thankful']) ? 'contentment' : 'relief',
        motif: localMotif,
        headline: hasAnyPhrase(norm, ['grateful', 'thankful']) ? 'Grounded gratitude at nightfall' : 'Settled ease by evening',
        explanation: 'By the close of the day, the earlier rush gave way to sincere appreciation and settled ease.',
        salience: 1.55,
      },
    ]);
  }

  // 14. General beat-position fallback grounded in the actual clause emotion
  const emo = clause.dominantEmotion ?? fallbackEmotion;
  const st = defaultStateForEmotion(emo, states, localMotif, sarcasmDetected);
  if (emo === 'frustration') {
    const fState: ExperientialState = sarcasmDetected ? 'exasperation' : states.includes('anger') ? 'anger' : 'exasperation';
    return pickUnique([
      {
        state: fState,
        motif: localMotif,
        headline: beatIndex === 0 ? 'Where the friction started' : beatIndex === totalBeats - 1 ? 'What lingered afterward' : 'Escalating strain',
        explanation: 'This part of the day added real resistance and chipped away further at your patience.',
        salience: 1.1,
      },
    ]);
  }
  if (emo === 'anxiety') {
    return pickUnique([
      {
        state: 'tension',
        motif: localMotif,
        headline: beatIndex === 0 ? 'Early current of unease' : 'Restless tension carrying on',
        explanation: 'Your attention stayed taut around this moment, bracing for what might come next.',
        salience: 1.1,
      },
    ]);
  }
  if (emo === 'melancholy') {
    if (st === 'boredom' || states[0] === 'boredom') {
      return pickUnique([
        {
          state: 'boredom',
          motif: localMotif,
          headline: beatIndex === 0 ? 'Slow, uneventful stretch' : 'Dull hours dragging on',
          explanation: 'The afternoon moved without spark or momentum, feeling flat and disengaged rather than actively painful.',
          salience: 1.1,
        },
      ]);
    }
    if (st === 'disappointment' || states[0] === 'disappointment') {
      return pickUnique([
        {
          state: 'disappointment',
          motif: localMotif,
          headline: beatIndex === 0 ? 'Where hopes met a dead end' : 'Flat deflation afterward',
          explanation: 'Stepping back from what you had been hoping for leaves a plain, honest letdown in its wake.',
          salience: 1.1,
        },
      ]);
    }
    return pickUnique([
      {
        state: st,
        motif: localMotif,
        headline: beatIndex === 0 ? 'Initial weight of the day' : 'Heaviness lingering on',
        explanation: 'An honest heaviness stayed close through this part of your day.',
        salience: 1.1,
      },
    ]);
  }
  return pickUnique([
    {
      state: st,
      motif: localMotif,
      headline: `${EMOTION_LABELS[emo]} in this moment`,
      explanation: `This passage carries a clear note of ${EMOTION_LABELS[emo].toLowerCase()} inside the wider arc of your day.`,
      salience: 1.0,
    },
  ]);
}

/**
 * Split a long single clause containing two distinct action/feeling beats joined by "and"
 * into two clean verbatim sub-clauses (preserving exact substrings of originalText).
 */
function expandBeatsFromClauses(originalText: string, clauses: ClauseSummary[]): ClauseSummary[] {
  if (clauses.length >= 2) return clauses;
  if (clauses.length === 0) return clauses;

  const sole = clauses[0];
  const match = /\s+(?:and|while|after|before)\s+/i.exec(sole.text);
  if (!match || match.index < 10) return clauses;

  const left = sole.text.slice(0, match.index).trim();
  const right = sole.text.slice(match.index + match[0].length).trim();
  const leftWords = left.split(/\s+/).filter(Boolean);
  const rightWords = right.split(/\s+/).filter(Boolean);
  if (leftWords.length < 3 || rightWords.length < 3) return clauses;
  if (!originalText.includes(left) || !originalText.includes(right)) return clauses;

  return [
    { ...sole, index: 0, text: left, lowerWords: leftWords.map((w) => w.toLowerCase()) },
    { ...sole, index: 1, text: right, lowerWords: rightWords.map((w) => w.toLowerCase()) },
  ];
}

function isQuoteGroundedInText(quote: string, originalText: string): boolean {
  const base = quote.endsWith('...') ? quote.slice(0, -3) : quote;
  return base.length >= 3 && originalText.includes(base);
}

/**
 * Full-arc 3-zone beat selector for multi-sentence entries (>= 4 clauses / >= 30 words).
 * Scores ALL clauses across 0..1 (downsampled evenly if > 90 for 30k-char speed) and picks:
 * - Beat 1 (opening / early zone: position <= 0.38)
 * - Beat 2 (middle / inflection / contrast zone between Beat 1 and Beat 3)
 * - Beat 3 (late / closing zone: position >= 0.62)
 * Guaranteeing late sentences and emotional turns are NEVER dropped.
 */
function buildArcSpanningMoments(
  originalText: string,
  clauses: ClauseSummary[],
  emotions: EmotionScore[],
  motifHits: MotifHit[],
  states: ExperientialState[],
  sarcasmDetected: boolean,
  confidence: number
): ExperienceMoment[] {
  const totalClauses = clauses.length;
  if (totalClauses < 4) return [];

  // Sample evenly across full 0..1 arc if entry is ultra-long (e.g. 30,000 chars)
  const working =
    totalClauses <= 90
      ? clauses
      : Array.from({ length: 90 }, (_, i) => clauses[Math.round((i * (totalClauses - 1)) / 89)]);

  const primaryEmotion = emotions[0]?.id ?? 'calm';
  const primaryIntensity = emotions[0]?.intensity ?? 0.68;

  const scored = working
    .filter((c) => c.lowerWords.length >= 3)
    .map((beat) => {
      const pos = totalClauses <= 1 ? 0.5 : beat.index / (totalClauses - 1);
      const probeHeadlines = new Set<string>();
      const probeFacet = describeClauseFacet(
        beat,
        primaryEmotion,
        states,
        motifHits,
        probeHeadlines,
        beat.index,
        totalClauses,
        sarcasmDetected
      );
      const quote = truncateQuoteCleanly(beat.text, 135);
      const emo: EmotionId = beat.dominantEmotion ?? primaryEmotion;
      const affectScore =
        probeFacet.salience +
        Math.min(1.4, beat.dominantScore * 0.65) +
        Math.abs(beat.valence) * 0.45 +
        (beat.startsWithContrastive ? 0.2 : 0);
      return {
        beat,
        pos,
        quote,
        emotion: emo,
        state: probeFacet.state,
        score: affectScore,
      };
    })
    .filter((item) => isQuoteGroundedInText(item.quote, originalText));

  // Deduplicate identical quotes keeping first occurrence per zone
  const seenQ = new Set<string>();
  const unique = scored.filter((item) => {
    const k = item.quote.toLowerCase();
    if (seenQ.has(k)) return false;
    seenQ.add(k);
    return true;
  });
  if (unique.length < 3) return [];

  // Zone 1: Opening third (pos <= 0.30, favoring the genuine opening beat)
  const earlyPool = unique.filter((item) => item.pos <= 0.3);
  const beat1 =
    (earlyPool.length > 0 ? earlyPool : unique.filter((item) => item.pos <= 0.4)).reduce(
      (best, cur) => {
        const curRank = cur.score + (1 - cur.pos) * 0.22;
        const bestRank = best.score + (1 - best.pos) * 0.22;
        return curRank > bestRank ? cur : best;
      },
      unique[0]
    );

  // Zone 3: Closing third (pos >= 0.70, favoring strong closing/lingering sentences near the end)
  const latePool = unique.filter((item) => item.pos >= 0.7 && item.beat.index > beat1.beat.index);
  const fallbackLate = unique.filter((item) => item.pos >= 0.6 && item.beat.index > beat1.beat.index);
  const beat3 =
    (latePool.length > 0 ? latePool : fallbackLate.length > 0 ? fallbackLate : [unique[unique.length - 1]]).reduce(
      (best, cur) => {
        const curRank = cur.score + cur.pos * 0.32;
        const bestRank = best.score + best.pos * 0.32;
        return curRank > bestRank ? cur : best;
      }
    );

  if (beat3.beat.index <= beat1.beat.index) return [];

  // Zone 2: True middle inflection / contrast beat (preferring 0.28..0.74 strictly between beat1 and beat3)
  const strictMidPool = unique.filter(
    (item) =>
      item.beat.index > beat1.beat.index &&
      item.beat.index < beat3.beat.index &&
      item.pos >= 0.28 &&
      item.pos <= 0.74
  );
  const midPool =
    strictMidPool.length > 0
      ? strictMidPool
      : unique.filter((item) => item.beat.index > beat1.beat.index && item.beat.index < beat3.beat.index);
  if (midPool.length === 0) return [];

  const beat2 = midPool.reduce((best, cur) => {
    const bonus = (item: typeof cur) => {
      let b = item.score;
      if (item.emotion !== beat1.emotion && item.emotion !== beat3.emotion) b += 0.9;
      else if (item.emotion !== beat1.emotion || item.emotion !== beat3.emotion) b += 0.45;
      if (item.state !== beat1.state && item.state !== beat3.state) b += 0.55;
      if (item.beat.startsWithContrastive) b += 0.25;
      return b;
    };
    return bonus(cur) > bonus(best) ? cur : best;
  });

  const chosen = [beat1, beat2, beat3];
  const usedHeadlines = new Set<string>();
  const finalItems = chosen.map((item, idx) => {
    const facet = describeClauseFacet(
      item.beat,
      primaryEmotion,
      states,
      motifHits,
      usedHeadlines,
      idx,
      3,
      sarcasmDetected
    );
    return { ...item, facet };
  });

  const rankOrder = [...finalItems].sort((a, b) => b.score - a.score);
  const roleByIndex = new Map<number, 'dominant' | 'supporting' | 'accent'>();
  rankOrder.forEach((item, rank) => {
    roleByIndex.set(item.beat.index, rank === 0 ? 'dominant' : rank === 1 ? 'supporting' : 'accent');
  });

  const totalScore = finalItems.reduce((s, item) => s + item.score, 0) || 1;
  const moments: ExperienceMoment[] = finalItems.map((item, i) => {
    const role = roleByIndex.get(item.beat.index) ?? 'supporting';
    const intensityBoost = role === 'dominant' ? 0.04 : role === 'supporting' ? -0.04 : -0.1;
    const momentConf = round4(clamp01(confidence + (item.facet.salience >= 1.5 ? 0.04 : -0.04)));
    return {
      id: `moment-${i + 1}`,
      role,
      position: round4(clamp01(item.pos)),
      emotion: item.emotion,
      state: item.facet.state,
      ...(item.facet.motif ? { motif: item.facet.motif } : {}),
      weight: round4(item.score / totalScore),
      intensity: round4(clamp01(Math.max(0.45, primaryIntensity + intensityBoost))),
      headline: sanitizeNoDashes(item.facet.headline),
      explanation: sanitizeNoDashes(item.facet.explanation),
      quote: item.quote,
      confidence: momentConf,
      eventSummary: sanitizeNoDashes(item.facet.eventSummary ?? extractEventSummary(item.beat.text, item.facet.motif)),
      landingTone: describeLandingTone(item.facet.state, sarcasmDetected),
    };
  });

  const rem = round4(1 - moments.reduce((s, m) => s + m.weight, 0));
  if (moments.length > 0) {
    moments[0].weight = round4(moments[0].weight + rem);
  }
  return moments;
}

function buildClauseFacetMoments(
  originalText: string,
  clauses: ClauseSummary[],
  emotions: EmotionScore[],
  motifHits: MotifHit[],
  states: ExperientialState[],
  sarcasmDetected: boolean,
  confidence: number
): ExperienceMoment[] {
  const expanded = expandBeatsFromClauses(originalText, clauses).filter((c) => c.lowerWords.length >= 2);
  const beats =
    expanded.length <= 90
      ? expanded
      : Array.from({ length: 90 }, (_, i) => expanded[Math.round((i * (expanded.length - 1)) / 89)]);
  if (beats.length < 2) return [];

  const primaryEmotion = emotions[0]?.id ?? 'frustration';
  const primaryIntensity = emotions[0]?.intensity ?? 0.72;
  const usedHeadlines = new Set<string>();

  // Score every beat by emotional intensity + facet salience so we pick the 2-3 sharpest distinct passages
  const candidates = beats.map((beat, idx) => {
    const facet = describeClauseFacet(
      beat,
      primaryEmotion,
      states,
      motifHits,
      usedHeadlines,
      idx,
      beats.length,
      sarcasmDetected
    );
    const quote = truncateQuoteCleanly(beat.text, 135);
    // Keep emotion honest: prefer clause's own dominant emotion ONLY if it actually exists in entry `emotions`
    const entryEmoIds = new Set(emotions.map((e) => e.id));
    const emo: EmotionId =
      beat.dominantEmotion && entryEmoIds.has(beat.dominantEmotion)
        ? beat.dominantEmotion
        : primaryEmotion;
    const score = facet.salience + Math.min(1.2, beat.dominantScore * 0.55) + (idx === 0 || idx === beats.length - 1 ? 0.15 : 0);
    return {
      beatIndex: idx,
      quote,
      emotion: emo,
      facet,
      score,
      clauseText: beat.text,
    };
  }).filter((c) => isQuoteGroundedInText(c.quote, originalText));

  // Deduplicate quotes and pick top 2-3 distinct beats, then order chronologically by beatIndex
  const seenQuotes = new Set<string>();
  const unique = candidates.filter((c) => {
    const key = c.quote.toLowerCase();
    if (seenQuotes.has(key)) return false;
    seenQuotes.add(key);
    return true;
  });
  if (unique.length < 2) return [];

  const targetCount = unique.length >= 3 ? 3 : 2;
  const topSelected = [...unique]
    .sort((a, b) => b.score - a.score)
    .slice(0, targetCount)
    .sort((a, b) => a.beatIndex - b.beatIndex);

  // Determine roles by descending score (strongest = dominant, next = supporting, third = accent)
  const rankOrder = [...topSelected].sort((a, b) => b.score - a.score);
  const roleByBeat = new Map<number, 'dominant' | 'supporting' | 'accent'>();
  rankOrder.forEach((item, rank) => {
    roleByBeat.set(item.beatIndex, rank === 0 ? 'dominant' : rank === 1 ? 'supporting' : 'accent');
  });

  const totalScore = topSelected.reduce((s, item) => s + item.score, 0) || 1;
  const totalBeats = Math.max(2, beats.length);

  const moments: ExperienceMoment[] = topSelected.map((item, i) => {
    const role = roleByBeat.get(item.beatIndex) ?? 'supporting';
    const intensityBoost = role === 'dominant' ? 0.04 : role === 'supporting' ? -0.04 : -0.1;
    const momentConf = round4(clamp01(confidence + (item.facet.salience >= 1.5 ? 0.05 : -0.04)));
    return {
      id: `moment-${i + 1}`,
      role,
      position: round4(clamp01(item.beatIndex / (totalBeats - 1))),
      emotion: item.emotion,
      state: item.facet.state,
      ...(item.facet.motif ? { motif: item.facet.motif } : {}),
      weight: round4(item.score / totalScore),
      intensity: round4(clamp01(Math.max(0.45, primaryIntensity + intensityBoost))),
      headline: sanitizeNoDashes(item.facet.headline),
      explanation: sanitizeNoDashes(item.facet.explanation),
      quote: item.quote,
      confidence: momentConf,
      eventSummary: sanitizeNoDashes(item.facet.eventSummary ?? extractEventSummary(item.clauseText, item.facet.motif)),
      landingTone: describeLandingTone(item.facet.state, sarcasmDetected),
    };
  });

  const rem = round4(1 - moments.reduce((s, m) => s + m.weight, 0));
  if (moments.length > 0) {
    moments[0].weight = round4(moments[0].weight + rem);
  }
  return moments;
}

function buildExperienceMoments(
  originalText: string,
  fullLower: string,
  clauses: ClauseSummary[],
  emotions: EmotionScore[],
  motifHits: MotifHit[],
  states: ExperientialState[],
  relationship: EmotionalRelationship,
  dimensions: ExperienceDimensions,
  valence: number,
  wordCount: number,
  isNeutral: boolean,
  sarcasmDetected: boolean,
  confidence: number
): ExperienceMoment[] {
  if (isNeutral || !originalText.trim()) {
    const q = truncateQuoteCleanly(originalText, 120);
    const hasWords = wordCount > 0 && q.length > 0;
    return [
      {
        id: 'moment-1',
        role: 'dominant',
        position: 0.5,
        emotion: 'calm',
        state: 'ambivalence',
        weight: 1,
        intensity: emotions[0]?.intensity ?? 0.22,
        headline: hasWords ? 'Open, understated note' : 'Unmarked page',
        explanation: hasWords
          ? 'These few words hold back more than they reveal, so this note stays muted rather than guessing.'
          : 'With no words entered yet, no emotional cue is assumed.',
        quote: q,
        confidence: round4(confidence),
        eventSummary: hasWords ? extractEventSummary(originalText) : 'an open blank entry',
        landingTone: 'open ambivalence',
      },
    ];
  }

  // Acute short distress ("fix me", "i'm broken", "not okay", "falling apart")
  const distressKind = detectAcuteDistressKind(fullLower);
  if (distressKind && clauses.length <= 2 && wordCount < 14) {
    const q = truncateQuoteCleanly(originalText, 120);
    const emo: EmotionId = emotions[0]?.id ?? 'melancholy';
    return [
      {
        id: 'moment-1',
        role: 'dominant',
        position: 0.5,
        emotion: emo,
        state: distressKind,
        weight: 1,
        intensity: Math.max(0.72, emotions[0]?.intensity ?? 0.78),
        headline: distressKind === 'overwhelm' ? 'Unvarnished signal of strain' : 'Heavy, stretched-thin weight',
        explanation:
          distressKind === 'overwhelm'
            ? 'Writing this directly points straight to carrying more weight than feels manageable right now.'
            : 'Putting it that bluntly signals real heaviness sitting right at the surface.',
        quote: q,
        confidence: round4(confidence),
        eventSummary: extractEventSummary(originalText),
        landingTone: describeLandingTone(distressKind, false),
      },
    ];
  }

  // Short bleak / wanting-to-quit single-clause entry ("I wanted to quit trading for good.")
  if (hasAnyPhrase(fullLower, BLEAK_WASTE_PHRASES) && clauses.length === 1 && wordCount < 14) {
    const quitHit = hasAnyPhrase(fullLower, ['wanted to quit', 'want to quit', 'ready to quit', 'quit for good']);
    const q = truncateQuoteCleanly(originalText, 120);
    const emo: EmotionId = emotions[0]?.id ?? 'melancholy';
    const st: ExperientialState = quitHit ? 'exasperation' : 'disappointment';
    return [
      {
        id: 'moment-1',
        role: 'dominant',
        position: 0.5,
        emotion: emo,
        state: st,
        motif: 'interrupted-effort',
        weight: 1,
        intensity: Math.max(0.66, emotions[0]?.intensity ?? 0.68),
        headline: quitHit ? 'Drained to the point of quitting' : 'Bleak sense of wasted hours',
        explanation: quitHit
          ? 'Feeling worn down enough to walk away points to real, hollow exhaustion with how this went.'
          : 'Looking back on the day as a waste points to flat disappointment without a silver lining.',
        quote: q,
        confidence: round4(confidence),
        eventSummary: extractEventSummary(originalText),
        landingTone: describeLandingTone(st, false),
      },
    ];
  }

  const clauseCount = Math.max(1, clauses.length);
  const posForClause = (idx: number) =>
    clauseCount <= 1 ? 0.5 : round4(clamp01(idx / (clauseCount - 1)));

  // Archetype 1: "Evening After Effort" (work-rhythm + fatigue/relaxed + home/family/reading)
  const workHit = motifHits.find((m) => m.id === 'work-rhythm');
  const familyHit = motifHits.find((m) => m.id === 'family-warmth');
  const readHit = motifHits.find((m) => m.id === 'reading-solitude');
  if (
    !sarcasmDetected &&
    workHit &&
    (states.includes('fatigue') || hasAnyPhrase(fullLower, ['exhausted', 'tired', 'relaxed'])) &&
    (familyHit || readHit) &&
    clauses.length >= 2 &&
    !emotions.some((e) => e.id === 'frustration')
  ) {
    const workClause = clauses[workHit.clauseIndex];
    const tiredClause =
      clauses.find((c) => hasAnyPhrase(normalizeForPhraseMatch(c.text), ['exhausted', 'tired', 'relaxed'])) ??
      clauses[Math.min(1, clauses.length - 1)];
    const homeHit = familyHit ?? readHit!;
    const homeClause =
      clauses.find(
        (c) =>
          c.index !== workClause.index &&
          c.index !== tiredClause.index &&
          hasAnyPhrase(normalizeForPhraseMatch(c.text), ['home', 'family', 'read', 'reading'])
      ) ?? clauses[homeHit.clauseIndex];

    const rawMoments: Array<Omit<ExperienceMoment, 'role' | 'weight'> & { rawW: number }> = [
      {
        id: 'moment-effort',
        position: posForClause(workClause.index),
        emotion: 'hope',
        state: 'focus',
        motif: 'work-rhythm',
        rawW: 0.34,
        intensity: 0.68,
        headline: 'Hours of steady work',
        explanation: 'You gave sustained focus and quiet stamina to a long stretch of work from early on.',
        quote: cleanSnippet(workClause.text),
        confidence: round4(confidence),
        eventSummary: extractEventSummary(workClause.text, 'work-rhythm'),
        landingTone: describeLandingTone('focus', false),
      },
      {
        id: 'moment-tired-ease',
        position: posForClause(tiredClause.index),
        emotion: 'calm',
        state: 'fatigue',
        motif: 'recovery-return',
        rawW: 0.4,
        intensity: 0.72,
        headline: 'Tired, settled ease',
        explanation: 'Real physical tiredness and gentle relaxation sit side by side without pulling against each other.',
        quote: cleanSnippet(tiredClause.text),
        confidence: round4(confidence),
        eventSummary: 'winding down after hours of work',
        landingTone: describeLandingTone('fatigue', false),
      },
    ];

    if (homeClause.index !== tiredClause.index && homeClause.index !== workClause.index) {
      const homeState: ExperientialState = familyHit ? 'intimacy' : 'anticipation';
      rawMoments.push({
        id: 'moment-home',
        position: posForClause(homeClause.index),
        emotion: familyHit ? 'gratitude' : 'calm',
        state: homeState,
        motif: familyHit ? 'family-warmth' : 'reading-solitude',
        rawW: 0.26,
        intensity: 0.64,
        headline: familyHit && readHit ? 'Warmth of home and quiet pages' : familyHit ? 'Heading home to family' : 'Quiet pages waiting at home',
        explanation: 'Looking ahead to familiar company and unhurried quiet gives the end of the day a soft landing.',
        quote: cleanSnippet(homeClause.text),
        confidence: round4(confidence),
        eventSummary: extractEventSummary(homeClause.text, familyHit ? 'family-warmth' : 'reading-solitude'),
        landingTone: describeLandingTone(homeState, false),
      });
    }

    // Assign roles: highest rawW -> dominant, others supporting / accent; normalize weights to 1
    const sortedByW = [...rawMoments].sort((a, b) => b.rawW - a.rawW);
    const totalW = rawMoments.reduce((s, m) => s + m.rawW, 0);
    const roleMap = new Map<string, 'dominant' | 'supporting' | 'accent'>();
    sortedByW.forEach((m, i) => {
      roleMap.set(m.id, i === 0 ? 'dominant' : i === 1 ? 'supporting' : 'accent');
    });

    const normalized = rawMoments.map((m) => ({
      id: m.id,
      role: roleMap.get(m.id) ?? 'supporting',
      position: m.position,
      emotion: m.emotion,
      state: m.state,
      motif: m.motif,
      weight: round4(m.rawW / totalW),
      intensity: m.intensity,
      headline: sanitizeNoDashes(m.headline),
      explanation: sanitizeNoDashes(m.explanation),
      quote: m.quote,
      confidence: m.confidence,
      eventSummary: m.eventSummary,
      landingTone: m.landingTone,
    }));
    const rem = round4(1 - normalized.reduce((s, m) => s + m.weight, 0));
    normalized[0].weight = round4(normalized[0].weight + rem);
    return normalized;
  }

  // Archetype 2: Graduation / Achievement + Missing Someone (preserve FULL strength of both!)
  const achHit = motifHits.find((m) => m.id === 'achievement-light');
  const missHit = motifHits.find((m) => m.id === 'missing-someone');
  if (achHit && missHit && relationship === 'coexisting-tension') {
    const achClause = clauses[achHit.clauseIndex] ?? clauses[0];
    const missClause = clauses[missHit.clauseIndex] ?? clauses[clauses.length - 1];
    return [
      {
        id: 'moment-achievement',
        role: 'dominant',
        position: posForClause(achClause.index),
        emotion: 'joy',
        state: 'pride',
        motif: 'achievement-light',
        weight: 0.52,
        intensity: 0.88,
        headline: 'Hard-earned milestone',
        explanation: 'You reached a moment worth standing tall in, carrying genuine pride for what you saw through.',
        quote: cleanSnippet(achClause.text),
        confidence: round4(confidence),
        eventSummary: extractEventSummary(achClause.text, 'achievement-light'),
        landingTone: describeLandingTone('pride', false),
      },
      {
        id: 'moment-absence',
        role: 'supporting',
        position: posForClause(missClause.index),
        emotion: 'melancholy',
        state: 'grief',
        motif: 'missing-someone',
        weight: 0.48,
        intensity: 0.88,
        headline: 'The ache of who is missing',
        explanation: 'Right beside the milestone sits the deep grief of wishing someone dearly loved could witness it.',
        quote: cleanSnippet(missClause.text),
        confidence: round4(confidence),
        eventSummary: extractEventSummary(missClause.text, 'missing-someone'),
        landingTone: describeLandingTone('grief', false),
      },
    ];
  }

  // Archetype 3: Exhausted + relaxed coexistence (honest tired ease, zero frustration)
  if (
    !sarcasmDetected &&
    states.includes('fatigue') &&
    states.includes('contentment') &&
    relationship === 'coexisting-tension' &&
    !emotions.some((e) => e.id === 'frustration' || e.id === 'anxiety')
  ) {
    const baseQuote = cleanSnippet(originalText);
    const hasRelax = emotions.find((e) => e.id === 'calm');
    const hasTired = emotions.find((e) => e.id === 'melancholy');
    const tiredQuote =
      originalText.match(/\b(?:a bit\s+)?(?:exhausted|tired|fatigued|drained|worn out)\b/i)?.[0] ?? baseQuote;
    const relaxedQuote =
      originalText.match(/\b(?:relaxed|calm|peaceful|at ease)(?:\s+as well|\s+at the same time)?\b/i)?.[0] ?? baseQuote;
    return [
      {
        id: 'moment-ease',
        role: 'dominant',
        position: 0.55,
        emotion: 'calm',
        state: 'contentment',
        weight: 0.55,
        intensity: Math.max(0.55, hasRelax?.intensity ?? 0.6),
        headline: 'Settled ease',
        explanation: 'Even with low energy, your body and mind have found room to soften and unclench.',
        quote: cleanSnippet(relaxedQuote),
        confidence: round4(confidence),
        eventSummary: 'resting into quiet ease',
        landingTone: describeLandingTone('contentment', false),
      },
      {
        id: 'moment-fatigue',
        role: 'supporting',
        position: 0.45,
        emotion: 'melancholy',
        state: 'fatigue',
        weight: 0.45,
        intensity: Math.max(0.48, hasTired?.intensity ?? 0.52),
        headline: 'Quiet physical fatigue',
        explanation: 'There is an honest heaviness in your energy right now, asking simply to rest rather than push on.',
        quote: cleanSnippet(tiredQuote),
        confidence: round4(confidence),
        eventSummary: 'carrying physical tiredness',
        landingTone: describeLandingTone('fatigue', false),
      },
    ];
  }

  // Universal clause/beat-driven multi-moment builder for sarcastic, heavy, conflicted, angry,
  // anxious, stalled, or grieving entries (works regardless of whether any fatigue word appears!).
  const primary = emotions[0]?.id ?? 'calm';
  const isBriefQuietStillness =
    !sarcasmDetected &&
    primary === 'calm' &&
    relationship === 'singular-focus' &&
    dimensions.conflict < 0.22 &&
    valence >= 0.05 &&
    emotions.length === 1 &&
    clauses.length <= 2 &&
    (states.includes('stillness') || motifsIncludeOnlyQuiet(motifHits));

  const isHeavyOrDifficult =
    sarcasmDetected ||
    valence < -0.1 ||
    dimensions.conflict >= 0.35 ||
    primary === 'frustration' ||
    primary === 'anxiety' ||
    primary === 'melancholy';

  const hasMultipleBeats =
    clauses.length >= 2 ||
    wordCount >= 18 ||
    (isHeavyOrDifficult && /\s+(?:and|while|after|before)\s+/i.test(originalText) && wordCount >= 9);

  // Full-arc 3-zone beat selection for multi-sentence entries (>= 4 clauses & >= 30 words)
  // Scores ALL clauses across 0..1 so early, middle inflection, AND late closing sentences are always represented.
  if (!isBriefQuietStillness && clauses.length >= 4 && wordCount >= 30) {
    const arcMoments = buildArcSpanningMoments(
      originalText,
      clauses,
      emotions,
      motifHits,
      states,
      sarcasmDetected,
      confidence
    );
    if (arcMoments.length >= 3) {
      return arcMoments;
    }
  }

  if (!isBriefQuietStillness && isHeavyOrDifficult && hasMultipleBeats && (sarcasmDetected || emotions.length < 2 || emotions[0].weight >= 0.72)) {
    const facetMoments = buildClauseFacetMoments(
      originalText,
      clauses,
      emotions,
      motifHits,
      states,
      sarcasmDetected,
      confidence
    );
    if (facetMoments.length >= 2) {
      return facetMoments;
    }
  }

  // General multi-emotion case: keep 1 moment ONLY for brief single-beat serene/still entries
  const maxMoments =
    isBriefQuietStillness || (relationship === 'singular-focus' && !isHeavyOrDifficult && emotions.length === 1)
      ? 1
      : 3;

  const chosenEmotions = emotions.slice(0, maxMoments);
  const usedMotifs = new Set<LifeMotifId>();
  const usedMomentQuotes = new Set<string>();

  const findPositionForScore = (score: EmotionScore, fallbackIdx: number): { pos: number; clauseIdx: number } => {
    if (score.quote) {
      const qLower = score.quote.toLowerCase();
      const matched = clauses.find((c) => c.text.toLowerCase().includes(qLower));
      if (matched) return { pos: posForClause(matched.index), clauseIdx: matched.index };
    }
    const matchingClause = clauses.find((c) => c.dominantEmotion === score.id);
    if (matchingClause) return { pos: posForClause(matchingClause.index), clauseIdx: matchingClause.index };
    return { pos: chosenEmotions.length === 1 ? 0.5 : round4(fallbackIdx / (chosenEmotions.length - 1)), clauseIdx: 0 };
  };

  const rawBuilt: Array<Omit<ExperienceMoment, 'role' | 'weight'> & { rawW: number }> = [];
  for (let idx = 0; idx < chosenEmotions.length; idx += 1) {
    const score = chosenEmotions[idx];
    const { pos, clauseIdx } = findPositionForScore(score, idx);
    const quote = truncateQuoteCleanly(score.quote ?? (clauses[clauseIdx]?.text ?? originalText), 135);
    const quoteNorm = quote.toLowerCase();

    // Avoid redundant accent moments on a single-clause harmonic entry whose quote duplicates an earlier moment
    if (idx > 0 && clauses.length === 1 && usedMomentQuotes.has(quoteNorm) && relationship !== 'coexisting-tension') {
      continue;
    }
    usedMomentQuotes.add(quoteNorm);

    let motif: LifeMotifId | undefined;
    const localMotif = motifHits.find((m) => m.clauseIndex === clauseIdx && !usedMotifs.has(m.id));
    if (localMotif) {
      motif = localMotif.id;
      usedMotifs.add(localMotif.id);
    } else if (idx === 0 && motifHits[0] && !usedMotifs.has(motifHits[0].id)) {
      motif = motifHits[0].id;
      usedMotifs.add(motifHits[0].id);
    }

    const state = defaultStateForEmotion(score.id, states, motif, sarcasmDetected);

    let headline = score.headline;
    let explanation = score.explanation;
    if (motif === 'reading-solitude' && score.id === 'calm' && dimensions.connection < 0.45) {
      headline = 'Quiet pages alone';
      explanation = 'You gave yourself an unhurried pocket of solitude, letting a book hold the quiet evening.';
    } else if (motif === 'family-warmth' && (states.includes('intimacy') || states.includes('tenderness')) && hasAnyPhrase(fullLower, ['newborn', 'holding my', 'daughter', 'son', 'baby'])) {
      headline = 'Held close in quiet warmth';
      explanation = 'The evening centers on tender physical closeness, holding someone precious in complete presence.';
    } else if (score.id === 'melancholy' && states.includes('fatigue') && !states.includes('grief') && !states.includes('loneliness')) {
      headline = 'Quiet physical fatigue';
      explanation = 'There is an honest tiredness resting in these words, asking for gentleness and rest.';
    }

    const clauseText = clauses[clauseIdx]?.text ?? originalText;
    rawBuilt.push({
      id: `moment-${rawBuilt.length + 1}`,
      position: pos,
      emotion: score.id,
      state,
      ...(motif ? { motif } : {}),
      rawW: score.weight,
      intensity: score.intensity,
      headline: sanitizeNoDashes(headline),
      explanation: sanitizeNoDashes(explanation),
      quote,
      confidence: round4(confidence),
      eventSummary: sanitizeNoDashes(extractEventSummary(clauseText, motif)),
      landingTone: describeLandingTone(state, sarcasmDetected),
    });
  }

  const sumW = rawBuilt.reduce((s, m) => s + m.rawW, 0) || 1;
  const moments: ExperienceMoment[] = rawBuilt.map((m, idx) => ({
    id: m.id,
    role: idx === 0 ? 'dominant' : idx === 1 ? 'supporting' : 'accent',
    position: m.position,
    emotion: m.emotion,
    state: m.state,
    ...(m.motif ? { motif: m.motif } : {}),
    weight: round4(m.rawW / sumW),
    intensity: m.intensity,
    headline: m.headline,
    explanation: m.explanation,
    quote: m.quote,
    confidence: m.confidence,
    eventSummary: m.eventSummary,
    landingTone: m.landingTone,
  }));

  // Sort chronological-shift moments left-to-right by position while preserving dominant role on strongest!
  if (relationship === 'chronological-shift' && moments.length >= 2) {
    moments.sort((a, b) => a.position - b.position);
  }

  const weightRem = round4(1 - moments.reduce((s, m) => s + m.weight, 0));
  if (moments.length > 0) {
    moments[0].weight = round4(moments[0].weight + weightRem);
  }

  // If a heavy/difficult multi-beat entry still collapsed to 1 moment after emotion dedup,
  // expand cleanly via clause facets so heavy days always carry high resolution.
  if (moments.length < 2 && !isBriefQuietStillness && isHeavyOrDifficult && hasMultipleBeats) {
    const facetMoments = buildClauseFacetMoments(
      originalText,
      clauses,
      emotions,
      motifHits,
      states,
      sarcasmDetected,
      confidence
    );
    if (facetMoments.length >= 2) {
      return facetMoments;
    }
  }

  return moments;
}

function motifsIncludeOnlyQuiet(motifHits: MotifHit[]): boolean {
  if (motifHits.length === 0) return true;
  return motifHits.every((m) => m.id === 'reading-solitude' || m.id === 'recovery-return');
}

export function generateGroundedTitle(
  emotions: EmotionScore[],
  arc: ArcPoint[],
  themes: ContextTheme[],
  motifs: LifeMotifId[],
  states: ExperientialState[],
  primaryState: ExperientialState,
  relationship: EmotionalRelationship,
  dimensions: ExperienceDimensions,
  hasPriorAnxietyRelief: boolean,
  seed: number,
  isNeutral: boolean,
  sarcasmDetected = false,
  fullLower = ''
): string {
  if (isNeutral) {
    return NEUTRAL_TITLES[seed % NEUTRAL_TITLES.length];
  }

  // Acute short distress titles (2-5 words, muted/dark, zero calm/peaceful/quiet)
  if (fullLower && detectAcuteDistressKind(fullLower)) {
    const opts = ['Heavy Weight in Slate', 'Raw Strain Under Dusk', 'Held Heavy in Dark Ink'];
    return opts[seed % opts.length];
  }

  // Sarcasm / deadpan irony grounded titles (2-5 words, zero dashes)
  if (sarcasmDetected) {
    const opts = ['Dry Ink Over Wasted Hours', 'Pointless Hours Wearing Thin', 'Heavy Friction in Dry Ink'];
    return opts[seed % opts.length];
  }

  // Bleak / waste / quitting-for-good titles (zero calm/quiet/peaceful)
  if (fullLower && hasAnyPhrase(fullLower, BLEAK_WASTE_PHRASES)) {
    const opts = ['Hollow Hours in Ash', 'Grey Weight After Today', 'Muted End to Today'];
    return opts[seed % opts.length];
  }

  // Experiential grounded archetype titles (all 2-5 words, zero dashes)
  if (motifs.includes('work-rhythm') && (states.includes('fatigue') || states.includes('contentment')) && (motifs.includes('family-warmth') || motifs.includes('reading-solitude')) && !emotions.some((e) => e.id === 'frustration')) {
    return 'The Evening After Effort';
  }
  if (motifs.includes('achievement-light') && motifs.includes('missing-someone') && relationship === 'coexisting-tension') {
    const opts = ['Light Beside an Empty Chair', 'Proud Light and Quiet Absence'];
    return opts[seed % opts.length];
  }
  if (states.includes('fatigue') && states.includes('contentment') && relationship === 'coexisting-tension' && !emotions.some((e) => e.id === 'frustration' || e.id === 'anxiety')) {
    const opts = ['Tired Hands at Rest', 'Soft Weight of Ease'];
    return opts[seed % opts.length];
  }
  if (motifs.includes('reading-solitude') && emotions[0].id === 'calm' && dimensions.connection < 0.45 && relationship === 'singular-focus') {
    const opts = ['Quiet Pages in Pale Light', 'Evening Book in Solitude'];
    return opts[seed % opts.length];
  }
  if (motifs.includes('family-warmth') && (states.includes('intimacy') || states.includes('tenderness')) && dimensions.connection >= 0.72) {
    const opts = ['Held Close in Evening Light', 'Warmth in Quiet Arms'];
    return opts[seed % opts.length];
  }

  const primary = emotions[0].id;
  const secondary = emotions[1];
  const ids = new Set(emotions.map((e) => e.id));

  // Anticipatory showtime spotlight
  if (!hasPriorAnxietyRelief && themes.includes('performance') && ids.has('anxiety') && ids.has('excitement')) {
    const options = ['Nerves Before Showtime', 'Bright Spark Before Showtime', 'Steady Breath Before Showtime'];
    return options[seed % options.length];
  }

  // Strictly directional chronological title (NEVER symmetric!)
  const startEmotion = arc[0]?.emotion;
  const endEmotion = arc[arc.length - 1]?.emotion;
  if (relationship === 'chronological-shift' && arc.length >= 2 && startEmotion && endEmotion && startEmotion !== endEmotion) {
    const dirKey = `${startEmotion}>${endEmotion}`;
    const dirPool = DIRECTIONAL_TITLES[dirKey];
    if (dirPool && dirPool.length > 0) {
      return sanitizeNoDashes(dirPool[seed % dirPool.length]);
    }
    const startAdj = TITLE_ADJECTIVES[startEmotion][seed % TITLE_ADJECTIVES[startEmotion].length];
    const endNoun = TITLE_NOUNS[endEmotion][(seed >>> 2) % TITLE_NOUNS[endEmotion].length];
    return sanitizeNoDashes(`${startAdj} Turning Toward ${endNoun}`);
  }

  // Nuanced Cowen & Keltner state titles when that distinct state clearly leads
  if (primaryState === 'shame') {
    const opts = ['Quiet Heat of Exposure', 'Heavy Veil Turning Inward'];
    return opts[seed % opts.length];
  }
  if (primaryState === 'guilt') {
    const opts = ['Heavy Weight of Regret', 'Quiet Pull of Remorse'];
    return opts[seed % opts.length];
  }
  if (primaryState === 'disappointment') {
    const opts = ['Grey Sky After Hope', 'Hollow Drop of Letdown'];
    return opts[seed % opts.length];
  }
  if (primaryState === 'boredom') {
    const opts = ['Flat Grey Afternoon Clock', 'Muted Hours Moving Slowly'];
    return opts[seed % opts.length];
  }
  if (primaryState === 'tenderness') {
    const opts = ['Soft Light in Gentle Hands', 'Quiet Warmth Held Close'];
    return opts[seed % opts.length];
  }
  if (primaryState === 'envy') {
    const opts = ['Taut Edge of Comparison', 'Sharp Shadow of Wanting'];
    return opts[seed % opts.length];
  }

  // Non-directional harmonic or coexisting pair title
  if (secondary && secondary.weight >= 0.22) {
    const pairKey = [primary, secondary.id].sort().join('+');
    const pairPool = PAIR_TITLES[pairKey];
    if (pairPool && pairPool.length > 0) {
      return sanitizeNoDashes(pairPool[seed % pairPool.length]);
    }
    const adjList = TITLE_ADJECTIVES[primary];
    const nounList = TITLE_NOUNS[secondary.id];
    return sanitizeNoDashes(`${adjList[seed % adjList.length]} ${nounList[(seed >>> 3) % nounList.length]}`);
  }

  const singlePool = SINGLE_TITLES[primary];
  return sanitizeNoDashes(singlePool[seed % singlePool.length]);
}

const ALREADY_HEDGED_RE = /^(?:this reads like|this reads as|it sounds like|there seems to be|there isn't much|not enough has been|if i am reading|beneath the dry sarcasm)/i;

/**
 * Miller & Rollnick OARS confidence-calibrated hedging:
 * When signal confidence is below 0.65 (brief, sparse, flat, or tentative input),
 * explicitly hedge the reflection rather than mind-reading or overclaiming.
 * Zero calm/quiet/serene/unhurried/peaceful/luminous rest/breathing room words.
 */
function applyOarsHedging(
  rawReflection: string,
  primary: EmotionId,
  primaryState: ExperientialState,
  confidence: number,
  isNeutral: boolean,
  seed: number
): string {
  const cleaned = sanitizeNoDashes(rawReflection);
  if (isNeutral) {
    return NEUTRAL_REFLECTIONS[seed % NEUTRAL_REFLECTIONS.length];
  }
  if (confidence >= 0.65) {
    return cleaned;
  }
  if (ALREADY_HEDGED_RE.test(cleaned)) {
    return cleaned;
  }

  const tonePhrase = describeLandingTone(primaryState, false);
  const emotionPhrase = EMOTION_PROFILES[primary].nounPhrase;
  const hedgedFrames = [
    `This reads like a touch of ${tonePhrase}, though the note is brief enough to leave room for what you did not say.`,
    `It sounds like there may be some ${tonePhrase} sitting underneath these words, even in just a few lines.`,
    `There seems to be ${emotionPhrase} subtly present here, with a shade of ${tonePhrase}.`,
    `If I am reading this right, there is a note of ${tonePhrase} resting in what you shared.`,
  ];
  return sanitizeNoDashes(hedgedFrames[seed % hedgedFrames.length]);
}

export function generateGroundedReflection(
  emotions: EmotionScore[],
  arc: ArcPoint[],
  themes: ContextTheme[],
  motifs: LifeMotifId[],
  states: ExperientialState[],
  primaryState: ExperientialState,
  relationship: EmotionalRelationship,
  dimensions: ExperienceDimensions,
  hasPriorAnxietyRelief: boolean,
  seed: number,
  isNeutral: boolean,
  sarcasmDetected = false,
  confidence = 0.8,
  fullLower = ''
): string {
  if (isNeutral) {
    return NEUTRAL_REFLECTIONS[seed % NEUTRAL_REFLECTIONS.length];
  }

  // Acute short distress OARS reflection (honest, understated, zero cheerleading or calm/quiet)
  const distressKind = fullLower ? detectAcuteDistressKind(fullLower) : null;
  if (distressKind) {
    const opts =
      distressKind === 'overwhelm'
        ? [
            'It sounds like you are carrying real weight right now, and even a few blunt words are enough to signal genuine strain.',
            'This reads like real overwhelm sitting right at the surface, without asking you to explain it all at once.',
          ]
        : [
            'It sounds like something heavy is weighing on you right now, leaving very little reserve left to smooth it over.',
            'This reads like an honest, unvarnished moment of exhaustion and heaviness that does not need to be dressed up.',
          ];
    return sanitizeNoDashes(opts[seed % opts.length]);
  }

  // Sarcasm / deadpan irony OARS reflection
  if (sarcasmDetected) {
    return sanitizeNoDashes(
      'Beneath the dry sarcasm, this reads like real exasperation with a day full of pointless friction.'
    );
  }

  // Bleak / waste / wanting-to-quit reflection (zero calm/quiet/peaceful/serene)
  if (fullLower && hasAnyPhrase(fullLower, BLEAK_WASTE_PHRASES)) {
    const quitHit = hasAnyPhrase(fullLower, ['wanted to quit', 'want to quit', 'ready to quit', 'quit for good']);
    return sanitizeNoDashes(
      quitHit
        ? 'It sounds like exhaustion and frustration pushed you close to walking away for good, leaving a heavy, drained flatness behind.'
        : 'This reads like a bleak, draining day where effort felt spent with nothing worthwhile left to show for it.'
    );
  }

  // Grounded archetype reflections (zero invented irritation, zero forced positivity, zero dashes)
  if (motifs.includes('work-rhythm') && (states.includes('fatigue') || states.includes('contentment')) && (motifs.includes('family-warmth') || motifs.includes('reading-solitude')) && !emotions.some((e) => e.id === 'frustration')) {
    return 'After a full stretch of steady work, your words settle into a tired, honest ease as you look ahead to quiet time at home.';
  }
  if (motifs.includes('achievement-light') && motifs.includes('missing-someone') && relationship === 'coexisting-tension') {
    return 'Proud achievement and the sharp ache of absence stand side by side today, neither one erasing the other.';
  }
  if (states.includes('fatigue') && states.includes('contentment') && relationship === 'coexisting-tension' && !emotions.some((e) => e.id === 'frustration' || e.id === 'anxiety')) {
    return 'There is an honest, tired ease in your words, where real weariness rests quietly beside genuine relaxation.';
  }
  if (motifs.includes('reading-solitude') && emotions[0].id === 'calm' && dimensions.connection < 0.45 && relationship === 'singular-focus') {
    return 'Your evening reads unhurried and self-contained, savoring the quiet companionship of a good book in solitude.';
  }
  if (motifs.includes('family-warmth') && (states.includes('intimacy') || states.includes('tenderness')) && dimensions.connection >= 0.72) {
    return 'Your words rest in deep, tender closeness, holding an intimate evening that asks for nothing beyond being right there.';
  }

  const primary = emotions[0].id;
  const secondary = emotions[1];
  const ids = new Set(emotions.map((e) => e.id));

  if (!hasPriorAnxietyRelief && themes.includes('performance') && ids.has('anxiety') && ids.has('excitement')) {
    return 'You stand at the edge of something big, nerves humming alongside anticipation, while your preparation holds steady beneath your feet.';
  }

  // Strictly directional chronological reflection
  if (relationship === 'chronological-shift' && arc.length >= 2) {
    const first = arc[0];
    const last = arc[arc.length - 1];
    if (first.emotion !== last.emotion) {
      const openPhrase = EMOTION_PROFILES[first.emotion].openingPhrase;
      const closePhrase = EMOTION_PROFILES[last.emotion].closingPhrase;
      if (last.valence > first.valence + 0.15) {
        return sanitizeNoDashes(
          `It sounds like your day began carrying ${openPhrase}, before softening into ${closePhrase}.`
        );
      }
      if (last.valence < first.valence - 0.15) {
        return sanitizeNoDashes(
          `It sounds like the day began in ${openPhrase}, before gathering into ${closePhrase}.`
        );
      }
      return sanitizeNoDashes(
        `It sounds like your day moved from ${openPhrase} toward ${closePhrase}, shifting its weight as the hours passed.`
      );
    }
  }

  // Widened Cowen & Keltner state-grounded OARS reflections
  if (primaryState === 'anger' && primary === 'frustration') {
    return applyOarsHedging(
      'There is real heat and sharp anger in these words, the kind of sting that stays loud when a boundary has been crossed.',
      primary,
      primaryState,
      confidence,
      false,
      seed
    );
  }
  if (primaryState === 'shame') {
    return applyOarsHedging(
      'It sounds like a sharp sting of embarrassment or self-consciousness is sitting heavy right now, making you want to pull back from view.',
      primary,
      primaryState,
      confidence,
      false,
      seed
    );
  }
  if (primaryState === 'guilt') {
    return applyOarsHedging(
      'It sounds like remorse is weighing heavily on your mind today, lingering over what you wish had gone differently.',
      primary,
      primaryState,
      confidence,
      false,
      seed
    );
  }
  if (primaryState === 'disappointment') {
    return applyOarsHedging(
      'There seems to be an honest deflation in these words after hoping for something that did not land the way you wanted.',
      primary,
      primaryState,
      confidence,
      false,
      seed
    );
  }
  if (primaryState === 'boredom') {
    return applyOarsHedging(
      'This reads like a flat, monotonous stretch of hours, with dull routine draining color out of the day.',
      primary,
      primaryState,
      confidence,
      false,
      seed
    );
  }
  if (primaryState === 'tenderness') {
    return applyOarsHedging(
      'Your words carry a quiet, unhurried tenderness, resting gently in affection and care.',
      primary,
      primaryState,
      confidence,
      false,
      seed
    );
  }
  if (primaryState === 'envy') {
    return applyOarsHedging(
      'It sounds like watching someone else step into what you wanted stirred up a real, stinging ache of comparison.',
      primary,
      primaryState,
      confidence,
      false,
      seed
    );
  }

  if (relationship === 'coexisting-tension' && secondary) {
    const p1 = EMOTION_PROFILES[primary].nounPhrase;
    const p2 = EMOTION_PROFILES[secondary.id].nounPhrase;
    return applyOarsHedging(
      `Your day holds both ${p1} and ${p2} at once, letting two real feelings stand beside each other without forcing either away.`,
      primary,
      primaryState,
      confidence,
      false,
      seed
    );
  }

  if (secondary && secondary.weight >= 0.24) {
    const key = [primary, secondary.id].sort().join('+');
    if (PAIR_REFLECTIONS[key]) {
      return applyOarsHedging(PAIR_REFLECTIONS[key], primary, primaryState, confidence, false, seed);
    }
    const p1 = EMOTION_PROFILES[primary].nounPhrase;
    const p2 = EMOTION_PROFILES[secondary.id].nounPhrase;
    return applyOarsHedging(
      `Your words weave together ${p1} and ${p2}, capturing the real layered texture of how today felt.`,
      primary,
      primaryState,
      confidence,
      false,
      seed
    );
  }

  const pool = SINGLE_REFLECTIONS[primary];
  return applyOarsHedging(pool[seed % pool.length], primary, primaryState, confidence, false, seed);
}

type AnchorKind =
  | 'meeting-drudgery'
  | 'library-stall'
  | 'scope-ambush'
  | 'thrown-under-bus'
  | 'family-argument'
  | 'conflict-event'
  | 'unheard'
  | 'trust-break'
  | 'work-pileup'
  | 'work-setback'
  | 'deadline-event'
  | 'commute'
  | 'work-general'
  | 'person-missing'
  | 'empty-space'
  | 'quiet-scene'
  | 'sleepless'
  | 'sky-nature'
  | 'memories'
  | 'milestone'
  | 'decision'
  | 'generic-noun';

interface GroundedAnchor {
  phrase: string;
  kind: AnchorKind;
}

const GENERIC_SKIP_NOUNS = new Set([
  'day', 'days', 'time', 'times', 'thing', 'things', 'way', 'ways', 'lot', 'bit',
  'part', 'parts', 'moment', 'moments', 'feeling', 'feelings', 'something', 'everything',
  'nothing', 'everyone', 'nobody', 'someone', 'today', 'tonight', 'morning', 'afternoon',
  'evening', 'night', 'end', 'start', 'whole', 'rest', 'front', 'back', 'side', 'room', 'life',
  'first', 'second', 'third', 'last', 'next', 'best', 'worst', 'own', 'same', 'door', 'face',
]);

/**
 * Extract a concrete, grammatical anchor phrase directly from the user's journal entry
 * so the closing reflective question always speaks to what actually happened.
 */
function extractGroundedAnchor(
  paddedLower: string,
  originalText: string,
  moments: ExperienceMoment[]
): GroundedAnchor | null {
  const has = (phrases: readonly string[]) => hasAnyPhrase(paddedLower, phrases);

  if (has(['could have been an email'])) {
    return { phrase: 'that meeting that could have been an email', kind: 'meeting-drudgery' };
  }
  if (has(['threw me under the bus', 'thrown under the bus'])) {
    return { phrase: 'being thrown under the bus', kind: 'thrown-under-bus' };
  }
  if (has(['library']) && has(['got nothing done', 'getting nothing done', 'get nothing done', "couldn't focus", 'wasted', 'stuck', 'nothing done'])) {
    return { phrase: 'those hours in the library', kind: 'library-stall' };
  }
  if (has(['changed the entire scope', 'changed the scope'])) {
    return { phrase: 'that sudden scope change', kind: 'scope-ambush' };
  }
  if (has(['argued with my family', 'argued with family']) || (has(['family']) && has(['argued', 'argument', 'slammed the door', 'fought']))) {
    return { phrase: 'that argument with your family', kind: 'family-argument' };
  }
  if (has(['betrayal', 'betrayed', 'broke my trust', 'split our friendship'])) {
    return { phrase: 'that break in trust', kind: 'trust-break' };
  }
  if (has(['furious argument', 'argument', 'argued'])) {
    return { phrase: 'that argument', kind: 'conflict-event' };
  }
  if (has(['yelled at me', 'screamed at me', 'slammed the door'])) {
    return { phrase: 'that confrontation', kind: 'conflict-event' };
  }
  if (has(['talked over me', 'refused to listen', 'nobody listened'])) {
    return { phrase: 'being talked over', kind: 'unheard' };
  }
  if (has(['interview', 'interviewed']) && has(['job', 'role', 'offer'])) {
    return { phrase: 'that job interview', kind: 'deadline-event' };
  }
  if (has(['interview', 'interviewed'])) {
    return { phrase: 'the interview', kind: 'deadline-event' };
  }
  if (has(['published']) && has(['book', 'article', 'paper'])) {
    return { phrase: 'publishing your work', kind: 'milestone' };
  }
  if (has(['circular meetings', 'endless meetings', 'meetings'])) {
    return { phrase: 'those endless meetings', kind: 'work-pileup' };
  }
  if (has(['meeting'])) {
    return { phrase: 'that meeting', kind: 'conflict-event' };
  }
  if (has(['emails', 'email', 'inbox']) && has(['11pm', 'midnight', 'late', '2am', '3am'])) {
    return { phrase: 'those late emails', kind: 'work-pileup' };
  }
  if (has(['emails', 'email', 'inbox'])) {
    return { phrase: 'those emails', kind: 'work-pileup' };
  }
  if (has(['feedback'])) {
    return { phrase: 'that feedback', kind: 'work-pileup' };
  }
  if (has(['wiped out', 'careless mistake'])) {
    return { phrase: 'losing that work', kind: 'work-setback' };
  }
  if (has(['broken build', 'build', 'bugs', 'bug', 'crashed', 'deployment'])) {
    return { phrase: 'those technical breakdowns', kind: 'work-pileup' };
  }
  if (has(['deadlines', 'deadline'])) {
    return { phrase: 'that deadline', kind: 'deadline-event' };
  }
  if (has(['presentation', 'slides'])) {
    return { phrase: 'the presentation', kind: 'deadline-event' };
  }
  if (has(['demo'])) {
    return { phrase: 'the demo', kind: 'deadline-event' };
  }
  if (has(['conversation'])) {
    return { phrase: 'that conversation', kind: 'conflict-event' };
  }
  if (has(['commute', 'traffic'])) {
    return { phrase: 'the commute', kind: 'commute' };
  }
  if (has(['father', 'dad'])) {
    return { phrase: 'your father', kind: 'person-missing' };
  }
  if (has(['mother', 'mom'])) {
    return { phrase: 'your mother', kind: 'person-missing' };
  }
  if (has(['empty house', 'house stayed empty'])) {
    return { phrase: 'the empty house', kind: 'empty-space' };
  }
  if (has(['empty apartment', 'quiet the apartment'])) {
    return { phrase: 'the quiet apartment', kind: 'empty-space' };
  }
  if (has(['apartment'])) {
    return { phrase: 'that apartment', kind: 'generic-noun' };
  }
  if (has(['tea went cold', 'coffee went cold'])) {
    return { phrase: 'sitting by the window as the afternoon cooled', kind: 'quiet-scene' };
  }
  if (has(['dark room', 'stared at the wall'])) {
    return { phrase: 'those quiet hours alone', kind: 'empty-space' };
  }
  if (has(['sleepless', 'insomnia', "couldn't sleep", 'barely slept', '3am', '2am'])) {
    return { phrase: 'those sleepless hours', kind: 'sleepless' };
  }
  if (has(['project', 'draft', 'release'])) {
    return { phrase: 'the project', kind: 'work-general' };
  }
  if (has(['work', 'office', 'shift', 'client', 'manager', 'boss'])) {
    return { phrase: 'work today', kind: 'work-general' };
  }
  if (has(['night sky', 'stars', 'aurora', 'fireflies'])) {
    return { phrase: 'standing under that sky', kind: 'sky-nature' };
  }
  if (has(['ocean', 'horizon'])) {
    return { phrase: 'watching that horizon', kind: 'sky-nature' };
  }
  if (has(['photographs', 'photos', 'postcards', 'old song', 'childhood'])) {
    return { phrase: 'revisiting those memories', kind: 'memories' };
  }
  if (has(['graduated', 'graduation'])) {
    return { phrase: 'graduating today', kind: 'milestone' };
  }
  if (has(['residency', 'got the offer', 'got accepted'])) {
    return { phrase: 'this new opening', kind: 'milestone' };
  }
  if (has(['decision', 'crossroads', 'choice'])) {
    return { phrase: 'this decision', kind: 'decision' };
  }

  // Dynamic fallback: pick a concrete "the/my/that/this <noun>" phrase from dominant moment or text
  const searchPool = [moments[0]?.quote ?? '', originalText].join(' ');
  const npRegex = /\b(the|my|that|this)\s+([a-z]{4,16})\b/gi;
  let match: RegExpExecArray | null = npRegex.exec(searchPool);
  while (match !== null) {
    const noun = match[2].toLowerCase();
    if (!GENERIC_SKIP_NOUNS.has(noun) && !/(?:ing|ed|ly|ness|ful|less)$/.test(noun)) {
      const det = match[1].toLowerCase() === 'my' ? 'your' : match[1].toLowerCase();
      return { phrase: `${det} ${noun}`, kind: 'generic-noun' };
    }
    match = npRegex.exec(searchPool);
  }

  return null;
}

function generateReflectiveQuestion(
  primary: EmotionId,
  arc: ArcPoint[],
  motifs: LifeMotifId[],
  states: ExperientialState[],
  primaryState: ExperientialState,
  relationship: EmotionalRelationship,
  dimensions: ExperienceDimensions,
  valence: number,
  paddedLower: string,
  originalText: string,
  moments: ExperienceMoment[],
  isNeutral: boolean
): string {
  if (isNeutral) {
    const trimmed = originalText.trim();
    return trimmed.length === 0
      ? 'What is one small moment from today that feels worth putting into words?'
      : 'If you felt like adding one concrete detail about today, what stayed on your mind the longest?';
  }

  // Acute short distress closing prompt (understated, grounded, never preachy)
  if (detectAcuteDistressKind(paddedLower)) {
    return 'What feels heaviest right now that you would rather not carry alone?';
  }

  // Drive anchor extraction directly from the selected `moments` first so the closing question
  // stays unified with what `WHAT I HEARD` actually surfaced, falling back to full entry text only if needed.
  const momentsText = moments.map((m) => m.quote).filter(Boolean).join('. ');
  const momentsNorm = normalizeForPhraseMatch(momentsText);
  const anchor =
    (momentsText.length >= 4 ? extractGroundedAnchor(momentsNorm, momentsText, moments) : null) ??
    extractGroundedAnchor(paddedLower, originalText, moments);

  const isHeavyOrTense =
    valence < -0.1 ||
    dimensions.conflict >= 0.35 ||
    primary === 'frustration' ||
    primary === 'anxiety' ||
    primary === 'melancholy' ||
    states.includes('tension') ||
    states.includes('anger') ||
    states.includes('exasperation') ||
    states.includes('shame') ||
    states.includes('guilt') ||
    states.includes('disappointment') ||
    states.includes('envy') ||
    states.includes('grief') ||
    states.includes('overwhelm');

  // Calm / home / positive motif-specific questions (STRICTLY affect-gated — never fire on angry/stalled/heavy days!)
  if (
    !isHeavyOrTense &&
    motifs.includes('work-rhythm') &&
    (motifs.includes('family-warmth') || motifs.includes('reading-solitude'))
  ) {
    return 'What small part of this evening at home are you most looking forward to letting sink in?';
  }
  if (motifs.includes('achievement-light') && motifs.includes('missing-someone')) {
    if (anchor?.kind === 'person-missing') {
      return `What detail from today would you most want to share with ${anchor.phrase}?`;
    }
    return 'What detail from today would you most want to share with the person you are missing?';
  }
  if (
    !states.includes('tension') &&
    !states.includes('anger') &&
    !states.includes('exasperation') &&
    !states.includes('grief') &&
    primary !== 'frustration' &&
    states.includes('fatigue') &&
    states.includes('contentment') &&
    relationship === 'coexisting-tension'
  ) {
    return 'Where do you notice the tiredness softening into ease right now?';
  }
  if (
    !isHeavyOrTense &&
    primary === 'calm' &&
    motifs.includes('reading-solitude') &&
    dimensions.connection < 0.45
  ) {
    return 'What line or quiet feeling stayed with you after you set the pages down?';
  }
  if (
    !isHeavyOrTense &&
    motifs.includes('family-warmth') &&
    (states.includes('intimacy') || states.includes('tenderness')) &&
    dimensions.connection >= 0.72
  ) {
    return 'What tiny sensory detail from being close tonight do you hope stays vivid in your memory?';
  }
  if (motifs.includes('decision-fork')) {
    return 'Which direction feels quieter in your chest when you imagine waking up tomorrow?';
  }

  // Multi-beat full-arc unified question when Beat 1 and Beat 3 clearly shifted across the day
  if (moments.length >= 3) {
    const firstM = moments[0];
    const lastM = moments[moments.length - 1];
    const firstVal = EMOTION_PROFILES[firstM.emotion].valence;
    const lastVal = EMOTION_PROFILES[lastM.emotion].valence;
    if (Math.abs(lastVal - firstVal) >= 0.45 && firstM.position < 0.35 && lastM.position > 0.65) {
      const openPhrase = firstM.headline.toLowerCase();
      const closePhrase = lastM.headline.toLowerCase();
      return sanitizeNoDashes(
        `Between that ${openPhrase} and ${closePhrase}, what single moment made today's shift feel most real to you?`
      );
    }
  }

  // Chronological shift questions (strictly directional)
  if (relationship === 'chronological-shift' && arc.length >= 2) {
    const first = arc[0];
    const last = arc[arc.length - 1];
    if (last.valence > first.valence + 0.25) {
      return anchor
        ? `During ${anchor.phrase}, what was the exact moment you first felt the day beginning to soften?`
        : 'What was the exact moment you first noticed the day beginning to soften?';
    }
    if (last.valence < first.valence - 0.25) {
      return anchor
        ? `What shifted around ${anchor.phrase} between the steadier start of the day and the tension that followed?`
        : 'What shifted between the steadier part of the day and the weight that arrived later?';
    }
  }

  // Specific grounded questions for sarcastic drudgery, heavy, stalled, angry, anxious, and grieving days
  if (anchor?.kind === 'meeting-drudgery') {
    return 'Which part of sitting through that meeting that could have been an email wore down your patience the most today?';
  }
  if (anchor?.kind === 'library-stall') {
    return 'What kept pulling you away from focus during those hours in the library?';
  }
  if (anchor?.kind === 'thrown-under-bus') {
    if (hasAnyPhrase(paddedLower, ['library', 'getting nothing done', 'got nothing done'])) {
      return 'After being thrown under the bus before the call, what stayed loudest in your mind during those stalled hours in the library?';
    }
    return 'After being thrown under the bus like that, what boundary or conversation feels most needed next?';
  }
  if (anchor?.kind === 'scope-ambush') {
    return 'When that sudden scope change hit, what part felt hardest to absorb in the moment?';
  }
  if (anchor?.kind === 'family-argument') {
    return 'Once the heat around that argument with your family cools, what part of what you needed to say still feels unheard?';
  }
  if (anchor?.kind === 'trust-break') {
    return 'What feels most raw about that break in trust right now, and what needs space before you look at it again?';
  }

  // Nuanced Cowen & Keltner state questions
  if (primaryState === 'shame') {
    return 'If a close friend walked through that exact moment, what gentler view would you offer them?';
  }
  if (primaryState === 'guilt') {
    return 'What small, honest repair or acknowledgment would help lighten what you are carrying?';
  }
  if (hasAnyPhrase(paddedLower, ['wanted to quit', 'want to quit', 'ready to quit', 'quit for good'])) {
    return 'What pushed you closest to walking away today, and what feels hardest to keep carrying?';
  }
  if (hasAnyPhrase(paddedLower, ['all a waste', 'complete waste', 'waste of a day', 'wasted day'])) {
    return 'What part of today felt most draining or hollow when you look back over it?';
  }
  if (primaryState === 'disappointment') {
    return anchor
      ? `After the letdown around ${anchor.phrase}, what did you most hope would happen instead?`
      : 'What had you been hoping for that makes this letdown sting so plainly?';
  }
  if (primaryState === 'boredom') {
    return 'What small change of scenery or rhythm would bring a spark of interest back into your week?';
  }
  if (primaryState === 'envy') {
    return 'Beneath the sting of comparison, what genuine wish of your own is asking to be named?';
  }
  if (primaryState === 'tenderness') {
    return 'What small detail from that gentle moment do you want to keep close in memory?';
  }

  if (primary === 'frustration') {
    if (anchor?.kind === 'conflict-event') {
      return `What part of ${anchor.phrase} felt hardest to let go of once the room cleared?`;
    }
    if (anchor?.kind === 'unheard') {
      return `After ${anchor.phrase}, what boundary feels clearest to you now?`;
    }
    if (anchor?.kind === 'work-setback') {
      return `After ${anchor.phrase}, what would make it easiest to step away from work for tonight?`;
    }
    if (anchor?.kind === 'work-pileup') {
      return `Which piece of ${anchor.phrase} drained your patience fastest today?`;
    }
    if (anchor?.kind === 'commute') {
      return `After ${anchor.phrase} piled onto everything else, what can safely wait until tomorrow?`;
    }
    if (anchor?.kind === 'work-general' || anchor?.kind === 'generic-noun') {
      return `Which part of ${anchor.phrase} rubbed against your patience hardest today?`;
    }
    return 'What was the turning point where today shifted from ordinary friction into genuine exasperation?';
  }

  if (primary === 'anxiety') {
    if (anchor?.kind === 'deadline-event' || anchor?.kind === 'conflict-event' || anchor?.kind === 'work-pileup') {
      return `Around ${anchor.phrase}, which single worry feels loudest right now, and which one can wait until morning?`;
    }
    if (anchor?.kind === 'sleepless') {
      return `During ${anchor.phrase}, what single thought kept circling back the hardest?`;
    }
    if (anchor) {
      return `When you think about ${anchor.phrase}, what is the one worry you most want to set down for tonight?`;
    }
    return 'Which single worry from today feels loudest in your body right now, and which one can wait until morning?';
  }

  if (states.includes('grief') || primary === 'melancholy') {
    if (anchor?.kind === 'empty-space') {
      return `What felt heaviest about ${anchor.phrase} as the hours stretched on?`;
    }
    if (anchor?.kind === 'quiet-scene') {
      return `While ${anchor.phrase}, what memory or quiet ache kept sitting closest to you?`;
    }
    if (anchor?.kind === 'person-missing') {
      return `What small memory of ${anchor.phrase} felt closest to the surface today?`;
    }
    if (anchor) {
      return `What about ${anchor.phrase} made the weight feel heaviest today?`;
    }
    return 'What moment or detail made the weight feel heaviest today?';
  }

  if (primary === 'wonder') {
    return anchor?.kind === 'sky-nature'
      ? `While ${anchor.phrase}, what detail made you pause the longest?`
      : 'What made you pause long enough to really take that moment in?';
  }
  if (primary === 'gratitude') {
    return anchor
      ? `What small detail from ${anchor.phrase} still feels warm when you think back on it?`
      : 'What small gesture from today still feels warm when you think back on it?';
  }
  if (primary === 'nostalgia') {
    return anchor?.kind === 'memories'
      ? `While ${anchor.phrase}, which season or face came back most vividly?`
      : 'What part of that remembered season still feels alive inside you today?';
  }
  if (primary === 'excitement') {
    return anchor?.kind === 'milestone'
      ? `With ${anchor.phrase} opening ahead, what part feels most alive in your imagination right now?`
      : 'What part of what comes next feels most alive in your imagination right now?';
  }
  if (primary === 'hope') {
    return anchor
      ? `Looking ahead from ${anchor.phrase}, what small step feels most natural next?`
      : 'What small step feels most natural to take from here?';
  }
  if (primary === 'joy') {
    return anchor
      ? `What detail from ${anchor.phrase} do you most want to carry into tomorrow?`
      : 'What quiet detail from today do you most want to carry into tomorrow?';
  }
  if (anchor?.kind === 'sky-nature') {
    return `While ${anchor.phrase}, what felt easiest to finally let pass?`;
  }
  return 'What felt most worth lingering inside during today?';
}

const OVERLAP_STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'of', 'for', 'with', 'from', 'by',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'it', 'its', 'this', 'that', 'these', 'those',
  'your', 'you', 'today', 'here', 'there', 'like', 'into', 'as', 'so', 'not', 'no', 'more', 'than',
  'just', 'what', 'when', 'how', 'all', 'very', 'much', 'even', 'still', 'about', 'through',
]);

function contentWordSet(text: string): Set<string> {
  const words = text.toLowerCase().replace(/[^a-z0-9'\s]+/g, ' ').split(/\s+/).filter(Boolean);
  const out = new Set<string>();
  for (const w of words) {
    if (w.length >= 3 && !OVERLAP_STOPWORDS.has(w)) {
      out.add(w);
    }
  }
  return out;
}

function contentWordOverlap(a: string, b: string): number {
  const setA = contentWordSet(a);
  const setB = contentWordSet(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const w of setA) {
    if (setB.has(w)) inter += 1;
  }
  const union = setA.size + setB.size - inter;
  return union > 0 ? inter / union : 0;
}

/**
 * Guarantee structural separation between `analysis.reflection` (overall synthesis)
 * and every `moment.explanation` (quote-specific observation), plus between moments.
 */
function deduplicateMomentExplanations(
  moments: ExperienceMoment[],
  reflection: string,
  isNeutral: boolean
): ExperienceMoment[] {
  const seenExplanations: string[] = [reflection];
  return moments.map((m, idx) => {
    let explanation = sanitizeNoDashes(m.explanation);
    const overlapsExisting = (candidate: string) =>
      seenExplanations.some(
        (prev) =>
          candidate.toLowerCase() === prev.toLowerCase() ||
          contentWordOverlap(candidate, prev) >= 0.4
      );

    if (overlapsExisting(explanation)) {
      const tone = m.landingTone ?? describeLandingTone(m.state, false);
      const alternatives = isNeutral
        ? [
            'Those few words stay brief and open-ended, leaving any deeper feeling unstated for now.',
            'Because the phrasing stays minimal, this marker simply holds the line without projecting a mood onto it.',
          ]
        : [
            `That particular passage carries a distinct thread of ${tone}, standing apart from the rest of the entry.`,
            `Looking closely at this moment highlights ${tone}, adding clear texture to how the day unfolded.`,
            `This quoted beat specifically signals ${tone} as its own moment inside the wider entry.`,
          ];
      const fresh = alternatives.find((alt) => !overlapsExisting(alt)) ?? alternatives[idx % alternatives.length];
      explanation = sanitizeNoDashes(fresh);
    }

    seenExplanations.push(explanation);
    return { ...m, explanation };
  });
}

export function applyArtistCorrection(
  originalText: string,
  clauses: ClauseSummary[],
  base: {
    emotions: EmotionScore[];
    arc: ArcPoint[];
    arousal: number;
    complexity: number;
    dimensions: ExperienceDimensions;
    states: ExperientialState[];
    primaryState: ExperientialState;
    confidence: number;
    motifs: LifeMotifId[];
    relationship: EmotionalRelationship;
    suggestedComposition: CompositionId;
    moments: ExperienceMoment[];
    title: string;
    reflection: string;
    reflectiveQuestion?: string;
  },
  correction: ArtistCorrection
): ExperienceOutput {
  const dimensions = { ...base.dimensions };
  let states = [...base.states];
  const motifs = [...base.motifs];
  let relationship = base.relationship;
  let suggestedComposition = base.suggestedComposition;
  let moments = base.moments.map((m) => ({ ...m }));
  let adjustedEmotions = base.emotions.map((e) => ({ ...e }));
  let adjustedArousal = base.arousal;
  let adjustedComplexity = base.complexity;
  let title = base.title;
  let reflection = base.reflection;
  const reflectiveQuestion = base.reflectiveQuestion;
  const confidence = base.confidence;

  // 1. Handle emphasizedQuote: promote the matching passage to the dominant moment with boosted weight
  if (correction.emphasizedQuote && correction.emphasizedQuote.trim().length >= 3) {
    const targetLower = correction.emphasizedQuote.trim().toLowerCase();
    const existingIdx = moments.findIndex(
      (m) => m.quote.toLowerCase().includes(targetLower) || targetLower.includes(m.quote.toLowerCase())
    );

    if (existingIdx >= 0) {
      const [picked] = moments.splice(existingIdx, 1);
      moments.unshift(picked);
    } else {
      const matchedClause = clauses.find(
        (c) => c.text.toLowerCase().includes(targetLower) || targetLower.includes(c.text.toLowerCase())
      );
      const exactQuote =
        originalText.includes(correction.emphasizedQuote.trim())
          ? correction.emphasizedQuote.trim()
          : cleanSnippet(matchedClause?.text ?? correction.emphasizedQuote);
      const emo = matchedClause?.dominantEmotion ?? base.emotions[0]?.id ?? 'calm';
      const emphState = defaultStateForEmotion(emo, states);
      const newDom: ExperienceMoment = {
        id: 'moment-emphasized',
        role: 'dominant',
        position:
          matchedClause && clauses.length > 1
            ? round4(matchedClause.index / (clauses.length - 1))
            : 0.5,
        emotion: emo,
        state: emphState,
        weight: 0.62,
        intensity: Math.max(0.75, base.emotions[0]?.intensity ?? 0.72),
        headline: `Centered on ${EMOTION_LABELS[emo].toLowerCase()}`,
        explanation: 'You highlighted this passage as the true emotional center of your day.',
        quote: exactQuote,
        confidence: round4(Math.max(confidence, 0.85)),
        eventSummary: extractEventSummary(matchedClause?.text ?? exactQuote),
        landingTone: describeLandingTone(emphState, false),
      };
      moments = [newDom, ...moments.slice(0, 2)];
    }

    // Rebalance moment roles & weights so emphasized moment is strictly dominant (>= 0.6)
    if (moments.length === 1) {
      moments[0].role = 'dominant';
      moments[0].weight = 1;
      moments[0].intensity = round4(clamp01(Math.max(moments[0].intensity, 0.78)));
    } else {
      const domW = 0.62;
      const restCount = moments.length - 1;
      const restOldSum = moments.slice(1).reduce((s, m) => s + Math.max(0.05, m.weight), 0);
      moments[0].role = 'dominant';
      moments[0].weight = domW;
      moments[0].intensity = round4(clamp01(Math.max(moments[0].intensity, 0.78)));
      for (let i = 1; i < moments.length; i += 1) {
        moments[i].role = i === 1 ? 'supporting' : 'accent';
        const share = Math.max(0.05, moments[i].weight) / restOldSum;
        moments[i].weight = round4((1 - domW) * share);
      }
      const rem = round4(1 - moments.reduce((s, m) => s + m.weight, 0));
      moments[0].weight = round4(moments[0].weight + rem);
      if (restCount === 1) moments[1].role = 'supporting';
    }

    // Align primary emotion with emphasized dominant moment
    const domEmotion = moments[0].emotion;
    const emoIdx = adjustedEmotions.findIndex((e) => e.id === domEmotion);
    if (emoIdx > 0) {
      const [promoted] = adjustedEmotions.splice(emoIdx, 1);
      adjustedEmotions.unshift(promoted);
    } else if (emoIdx === -1) {
      adjustedEmotions.unshift({
        id: domEmotion,
        label: EMOTION_LABELS[domEmotion],
        weight: 0.6,
        intensity: moments[0].intensity,
        headline: moments[0].headline,
        explanation: moments[0].explanation,
        quote: moments[0].quote,
      });
      adjustedEmotions = adjustedEmotions.slice(0, 4);
    }
    if (adjustedEmotions.length === 1) {
      adjustedEmotions[0].weight = 1;
    } else {
      adjustedEmotions[0].weight = 0.58;
      const rSum = adjustedEmotions.slice(1).reduce((s, e) => s + Math.max(0.05, e.weight), 0);
      for (let i = 1; i < adjustedEmotions.length; i += 1) {
        adjustedEmotions[i].weight = round4(0.42 * (Math.max(0.05, adjustedEmotions[i].weight) / rSum));
      }
      const rem = round4(1 - adjustedEmotions.reduce((s, e) => s + e.weight, 0));
      adjustedEmotions[0].weight = round4(adjustedEmotions[0].weight + rem);
    }
  }

  // 2. Handle toneShift adjustments cleanly — update BOTH canvas dimensions AND prose reflection!
  const domState = states[0] ?? base.primaryState;
  const domEmotion = adjustedEmotions[0]?.id ?? base.emotions[0]?.id ?? 'calm';

  if (correction.toneShift === 'more-peaceful') {
    dimensions.intensity = round4(clamp01(dimensions.intensity * 0.72));
    dimensions.energy = round4(clamp01(dimensions.energy * 0.62));
    dimensions.pace = round4(clamp01(dimensions.pace * 0.58));
    dimensions.conflict = round4(clamp01(dimensions.conflict * 0.45));
    dimensions.control = round4(clamp01(Math.max(dimensions.control, 0.68)));
    dimensions.resolution = round4(clamp01(Math.max(dimensions.resolution, 0.74)));
    adjustedArousal = round4(clamp01(adjustedArousal * 0.62));
    moments.forEach((m) => {
      m.intensity = round4(clamp01(Math.max(0.24, m.intensity * 0.78)));
    });
    adjustedEmotions.forEach((e) => {
      e.intensity = round4(clamp01(Math.max(0.24, e.intensity * 0.8)));
    });
    if (!states.includes('stillness') && !states.includes('contentment')) {
      states = ['contentment', ...states.slice(0, 3)];
    }
    suggestedComposition =
      dimensions.connection >= 0.65
        ? 'embrace'
        : dimensions.connection < 0.35
          ? 'solitude'
          : dimensions.intensity < 0.48
            ? 'stillness'
            : 'horizon';
    reflection = sanitizeNoDashes(
      domEmotion === 'calm' || domEmotion === 'gratitude' || domEmotion === 'joy'
        ? 'Seen in a gentler register, the warmth of today settles into slower, softer ease with nothing pushing against it.'
        : 'Viewed in a softer register, the sharper edges of today step back slightly, leaving room to catch your breath.'
    );
  } else if (correction.toneShift === 'more-intense') {
    dimensions.intensity = round4(clamp01(Math.max(dimensions.intensity + 0.28, 0.8)));
    dimensions.energy = round4(clamp01(Math.max(dimensions.energy + 0.22, 0.62)));
    dimensions.pace = round4(clamp01(dimensions.pace + 0.16));
    dimensions.significance = round4(clamp01(Math.max(dimensions.significance + 0.18, 0.72)));
    adjustedArousal = round4(clamp01(Math.max(adjustedArousal + 0.2, 0.64)));
    moments.forEach((m) => {
      m.intensity = round4(clamp01(Math.max(m.intensity + 0.18, 0.82)));
    });
    adjustedEmotions.forEach((e) => {
      e.intensity = round4(clamp01(Math.max(e.intensity + 0.16, 0.8)));
    });
    if (suggestedComposition === 'stillness' || suggestedComposition === 'horizon') {
      suggestedComposition = 'ascent';
    } else if (suggestedComposition === 'embrace') {
      suggestedComposition = 'eruption';
    } else if (suggestedComposition === 'solitude') {
      suggestedComposition = 'descent';
    } else if (suggestedComposition === 'labyrinth') {
      suggestedComposition = 'collision';
    } else if (suggestedComposition === 'constellation') {
      suggestedComposition = 'eruption';
    }
    const toneName = describeLandingTone(domState, false);
    reflection = sanitizeNoDashes(
      domEmotion === 'calm' || domEmotion === 'gratitude' || domEmotion === 'joy' || domEmotion === 'wonder'
        ? `Held at full depth, the ${toneName} in your words carries rich, resonant weight rather than passing lightly.`
        : `Read at full intensity, the ${toneName} running through today lands sharper and heavier than a passing moment.`
    );
  } else if (correction.toneShift === 'more-complicated') {
    dimensions.conflict = round4(clamp01(Math.max(dimensions.conflict + 0.3, 0.66)));
    dimensions.clarity = round4(clamp01(dimensions.clarity * 0.68));
    adjustedComplexity = round4(clamp01(Math.max(adjustedComplexity + 0.25, 0.72)));
    relationship = 'coexisting-tension';
    states = ['ambivalence', ...states.filter((s) => s !== 'ambivalence').slice(0, 3)];
    if (moments.length === 1) {
      const baseM = moments[0];
      const counterEmo: EmotionId =
        EMOTION_PROFILES[baseM.emotion].valence >= 0 ? 'melancholy' : 'hope';
      moments = [
        { ...baseM, role: 'dominant', weight: 0.64, position: 0.32 },
        {
          id: 'moment-undercurrent',
          role: 'supporting',
          position: 0.72,
          emotion: counterEmo,
          state: 'ambivalence',
          weight: 0.36,
          intensity: round4(clamp01(Math.max(0.48, baseM.intensity * 0.82))),
          headline: 'Unspoken counter-current',
          explanation: 'Beneath the surface line sits a second, more tangled feeling pulling in a different direction.',
          quote: baseM.quote,
          confidence: round4(Math.max(0.45, confidence - 0.08)),
          eventSummary: baseM.eventSummary ?? extractEventSummary(baseM.quote),
          landingTone: 'layered ambivalence',
        },
      ];
    }
    if (suggestedComposition === 'stillness' || suggestedComposition === 'horizon' || suggestedComposition === 'embrace') {
      suggestedComposition = moments.length >= 2 ? 'passage' : 'labyrinth';
    }
    reflection = sanitizeNoDashes(
      'Looked at more closely, today carries layered undercurrents pulling in more than one direction rather than a single simple note.'
    );
  } else if (correction.toneShift === 'more-minimal') {
    dimensions.pace = round4(clamp01(dimensions.pace * 0.52));
    dimensions.intensity = round4(clamp01(dimensions.intensity * 0.72));
    adjustedComplexity = round4(clamp01(adjustedComplexity * 0.32));
    relationship = 'singular-focus';
    moments = [
      {
        ...moments[0],
        role: 'dominant',
        weight: 1,
      },
    ];
    suggestedComposition = dimensions.connection < 0.35 ? 'solitude' : 'stillness';
    reflection = sanitizeNoDashes(
      `Distilled to its core, today narrows down to one clear note of ${describeLandingTone(domState, false)} resting simply on the page.`
    );
  }

  // Guarantee reflection always differs from base when a toneShift was requested
  if (correction.toneShift && reflection === base.reflection) {
    reflection = sanitizeNoDashes(`Reframed around your adjustment, ${reflection.charAt(0).toLowerCase()}${reflection.slice(1)}`);
  }

  moments = deduplicateMomentExplanations(moments, reflection, false);
  const primaryState: ExperientialState = states[0] ?? base.primaryState;

  return {
    dimensions,
    states,
    primaryState,
    confidence,
    motifs,
    relationship,
    suggestedComposition,
    moments,
    title,
    reflection,
    reflectiveQuestion,
    adjustedPrimary: adjustedEmotions[0]?.id,
    adjustedEmotions,
    adjustedArousal,
    adjustedComplexity,
  };
}

export function buildExperienceLayer(params: {
  originalText: string;
  clauses: ClauseSummary[];
  emotions: EmotionScore[];
  arc: ArcPoint[];
  valence: number;
  arousal: number;
  complexity: number;
  entryVad: VadVector;
  profile: PsycholinguisticProfile;
  themes: ContextTheme[];
  hasPriorAnxietyRelief: boolean;
  seed: number;
  isNeutral: boolean;
  sarcasmDetected?: boolean;
  rawConfidence?: number;
  correction?: ArtistCorrection;
}): ExperienceOutput {
  const {
    originalText,
    clauses,
    emotions,
    arc,
    valence,
    arousal,
    complexity,
    entryVad,
    profile,
    themes,
    hasPriorAnxietyRelief,
    seed,
    isNeutral,
    sarcasmDetected = false,
    rawConfidence = 0.72,
    correction,
  } = params;

  const fullLower = normalizeForPhraseMatch(originalText);
  const wordSet = new Set(clauses.flatMap((c) => c.lowerWords));
  const primary = emotions[0]?.id ?? 'calm';
  const wordCount = clauses.reduce((sum, c) => sum + c.lowerWords.length, 0);

  // Calibrate final confidence using evidence density, entry brevity, and tentative hedging cues
  let confidence = rawConfidence;
  if (isNeutral) {
    confidence = Math.min(confidence, 0.29);
  } else {
    if (wordCount <= 5) {
      confidence = Math.min(confidence, 0.56);
    }
    if (
      wordCount < 14 &&
      (profile.tentativeCount >= 1 ||
        hasAnyPhrase(fullLower, ['i guess', 'kind of', 'sort of', 'maybe', 'not sure', 'fine i guess', 'whatever']))
    ) {
      confidence -= 0.14;
    }
    if (sarcasmDetected) {
      confidence = Math.max(confidence, 0.78);
    }
  }
  confidence = round4(Math.max(0.25, Math.min(0.96, confidence)));

  const motifHits = isNeutral ? [] : detectMotifs(clauses, fullLower);
  const motifs = motifHits.map((m) => m.id);
  const connection = isNeutral ? 0.4 : estimateConnection(fullLower, wordSet, profile, motifs);

  const statesPreview = isNeutral
    ? (['ambivalence'] as ExperientialState[])
    : detectStates(
        fullLower,
        wordSet,
        emotions,
        motifs,
        {
          connection,
          conflict: emotions.length > 1 ? 0.35 : 0.1,
          intensity: emotions[0]?.intensity ?? 0.25,
        },
        sarcasmDetected
      );

  const relationship: EmotionalRelationship = isNeutral
    ? 'singular-focus'
    : classifyRelationship(fullLower, emotions, arc, motifs, statesPreview);

  const dimensions = isNeutral
    ? {
        energy: 0.22,
        intensity: 0.2,
        control: 0.5,
        connection: 0.38,
        clarity: 0.42,
        conflict: 0.14,
        pace: 0.22,
        resolution: 0.45,
        significance: 0.24,
      }
    : computeDimensions(
        fullLower,
        wordSet,
        emotions,
        arc,
        arousal,
        entryVad,
        profile,
        motifs,
        statesPreview,
        connection,
        relationship
      );

  const states = isNeutral
    ? (['ambivalence'] as ExperientialState[])
    : detectStates(
        fullLower,
        wordSet,
        emotions,
        motifs,
        {
          connection: dimensions.connection,
          conflict: dimensions.conflict,
          intensity: dimensions.intensity,
        },
        sarcasmDetected
      );

  const primaryState: ExperientialState = states[0] ?? defaultStateForEmotion(primary, states, undefined, sarcasmDetected);

  const suggestedComposition = chooseComposition(
    fullLower,
    primary,
    valence,
    dimensions,
    states,
    primaryState,
    motifs,
    relationship,
    isNeutral,
    wordCount
  );

  const rawMoments = buildExperienceMoments(
    originalText,
    fullLower,
    clauses,
    emotions,
    motifHits,
    states,
    relationship,
    dimensions,
    valence,
    wordCount,
    isNeutral,
    sarcasmDetected,
    confidence
  );

  const title = generateGroundedTitle(
    emotions,
    arc,
    themes,
    motifs,
    states,
    primaryState,
    relationship,
    dimensions,
    hasPriorAnxietyRelief,
    seed,
    isNeutral,
    sarcasmDetected,
    fullLower
  );

  const reflection = generateGroundedReflection(
    emotions,
    arc,
    themes,
    motifs,
    states,
    primaryState,
    relationship,
    dimensions,
    hasPriorAnxietyRelief,
    seed,
    isNeutral,
    sarcasmDetected,
    confidence,
    fullLower
  );

  const moments = deduplicateMomentExplanations(rawMoments, reflection, isNeutral);

  const reflectiveQuestion = generateReflectiveQuestion(
    primary,
    arc,
    motifs,
    states,
    primaryState,
    relationship,
    dimensions,
    valence,
    fullLower,
    originalText,
    moments,
    isNeutral
  );

  const base: ExperienceOutput = {
    dimensions,
    states,
    primaryState,
    confidence,
    motifs,
    relationship,
    suggestedComposition,
    moments,
    title,
    reflection,
    reflectiveQuestion,
  };

  if (correction && (correction.toneShift || correction.emphasizedQuote)) {
    return applyArtistCorrection(
      originalText,
      clauses,
      {
        emotions,
        arc,
        arousal,
        complexity,
        dimensions,
        states,
        primaryState,
        confidence,
        motifs,
        relationship,
        suggestedComposition,
        moments,
        title,
        reflection,
        reflectiveQuestion,
      },
      correction
    );
  }

  return base;
}
