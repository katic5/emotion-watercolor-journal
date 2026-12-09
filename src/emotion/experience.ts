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

function detectMotifs(clauses: ClauseSummary[], fullLower: string): MotifHit[] {
  const bestByMotif = new Map<LifeMotifId, MotifHit>();

  for (const [motifId, patterns] of Object.entries(MOTIF_PATTERNS) as Array<[LifeMotifId, readonly string[]]>) {
    let bestClause = -1;
    let bestScore = 0;

    for (const clause of clauses) {
      const cLower = ` ${clause.text.toLowerCase()} `;
      let hits = 0;
      for (const pat of patterns) {
        const needle = pat.includes(' ') || pat.includes(':') ? pat : ` ${pat} `;
        const cleanClause = cLower.replace(/[.,!?;:"'()]/g, ' ');
        if (pat.includes(':')) {
          if (cLower.includes(pat)) hits += 1.2;
        } else if (cleanClause.includes(needle)) {
          hits += pat.includes(' ') ? 1.5 : 1.0;
        }
      }
      if (hits > bestScore) {
        bestScore = hits;
        bestClause = clause.index;
      }
    }

    // Also allow full-text multi-word pattern match if split across punctuation
    if (bestScore === 0) {
      for (const pat of patterns) {
        if (pat.includes(' ') && fullLower.includes(pat)) {
          bestScore = 1.2;
          bestClause = 0;
          break;
        }
      }
    }

    if (bestScore >= 1.0 && bestClause >= 0) {
      bestByMotif.set(motifId, { id: motifId, clauseIndex: bestClause, score: bestScore });
    }
  }

  return Array.from(bestByMotif.values()).sort((a, b) => b.score - a.score);
}

function detectStates(
  fullLower: string,
  wordSet: Set<string>,
  emotions: EmotionScore[],
  motifs: LifeMotifId[],
  dimensionsPreview: { connection: number; conflict: number; intensity: number }
): ExperientialState[] {
  const scored: Array<{ state: ExperientialState; score: number }> = [];
  const primary = emotions[0]?.id ?? 'calm';
  const emotionSet = new Set(emotions.map((e) => e.id));

  const add = (state: ExperientialState, score: number) => {
    if (score > 0.35) scored.push({ state, score });
  };

  // Fatigue (physical/mental tiredness — NEVER hallucinated as anger/frustration)
  let fatigueScore = 0;
  if (hasAnyPhrase(fullLower, ['exhausted', 'tired', 'fatigued', 'drained', 'weary', 'worn out', 'sleepy', 'running on empty', 'late nights', 'out of gas'])) {
    fatigueScore += 1.6;
  }
  if (motifs.includes('work-rhythm') && hasAnyPhrase(fullLower, ['since morning', 'straight through', 'all day', '9:00', '9am', 'hours'])) {
    fatigueScore += 0.6;
  }
  add('fatigue', fatigueScore);

  // Contentment
  let contentScore = 0;
  if (
    hasAnyPhrase(fullLower, ['relaxed', 'content', 'at ease', 'peaceful', 'cozy', 'comfortable', 'warmth', 'porch', 'last slice of pie']) ||
    (primary !== 'melancholy' && !emotionSet.has('melancholy') && hasAnyPhrase(fullLower, ['settled']))
  ) {
    contentScore += 1.3;
  }
  if (primary === 'calm' || primary === 'gratitude') contentScore += 0.5;
  add('contentment', contentScore);

  // Relief
  let reliefScore = 0;
  if (hasAnyPhrase(fullLower, ['relieved', 'relief', 'weight lifted', 'weight off my shoulders', 'breathing easy', 'exhaled', 'shoulders dropped', 'unclenched', 'no longer stressed', 'no longer anxious', 'finally clicked'])) {
    reliefScore += 1.7;
  }
  add('relief', reliefScore);

  // Pride
  let prideScore = 0;
  if (hasAnyPhrase(fullLower, ['proud', 'graduated', 'graduation', 'accomplished', 'pulled it off', 'saved the final draft', 'promoted', 'earned', 'applauded', 'got accepted', 'published'])) {
    prideScore += 1.65;
  }
  add('pride', prideScore);

  // Grief
  let griefScore = 0;
  if (hasAnyPhrase(fullLower, ['grief', 'grieving', 'mourn', 'had been alive', 'were still alive', 'passed away', 'died', 'funeral', 'heartbroken', 'heartbreak', 'empty chair', 'wish he were here', 'wish she were here', 'shattered', 'torn apart', 'broke my trust', 'betrayal', 'betrayed', 'split our friendship', 'sharp break'])) {
    griefScore += 1.9;
  }
  if (motifs.includes('missing-someone') && emotionSet.has('melancholy')) {
    griefScore += 0.9;
  }
  add('grief', griefScore);

  // Loneliness
  let lonelyScore = 0;
  if (hasAnyPhrase(fullLower, ['lonely', 'loneliness', 'felt so alone', 'all alone', 'nobody noticed', 'no one called', 'everyone moved away', 'empty apartment', 'empty house', 'tea went cold', 'dark room'])) {
    lonelyScore += 1.5;
  }
  add('loneliness', lonelyScore);

  // Intimacy
  let intimacyScore = 0;
  if (hasAnyPhrase(fullLower, ['holding my newborn', 'newborn', 'daughter', 'son', 'baby', 'holding her', 'holding him', 'hugged', 'hand in hand', 'in my arms', 'spend time with family', 'close friends', 'crowded table', 'partner'])) {
    intimacyScore += 1.65;
  }
  if (dimensionsPreview.connection >= 0.72 && (emotionSet.has('gratitude') || emotionSet.has('calm'))) {
    intimacyScore += 0.5;
  }
  add('intimacy', intimacyScore);

  // Stillness
  let stillnessScore = 0;
  if (hasAnyPhrase(fullLower, ['stillness', 'still', 'quiet room', 'breathing slowly', 'deep rest', 'nowhere to be', 'unhurried', 'reading a book', 'by myself', 'meditated', 'silent', 'hushed', 'slow saturday'])) {
    stillnessScore += 1.45;
  }
  if (primary === 'calm' && dimensionsPreview.intensity < 0.5 && dimensionsPreview.conflict < 0.2) {
    stillnessScore += 0.6;
  }
  add('stillness', stillnessScore);

  // Focus
  let focusScore = 0;
  if (motifs.includes('work-rhythm') || hasAnyPhrase(fullLower, ['working', 'concentrated', 'focused', 'prepped', 'prepared', 'rehearsed', 'reading a book', 'studying', 'draft'])) {
    focusScore += 1.15;
  }
  add('focus', focusScore);

  // Anticipation
  let anticScore = 0;
  if (hasAnyPhrase(fullLower, ["can't wait", 'looking forward', 'head home', 'heading home', 'will probably', 'tomorrow', 'buzzing', 'anticipation', 'new chapter', 'upcoming', 'opportunity', 'next season'])) {
    anticScore += 1.3;
  }
  if (emotionSet.has('excitement') || emotionSet.has('hope')) anticScore += 0.4;
  add('anticipation', anticScore);

  // Ambivalence
  let ambivScore = 0;
  if (hasAnyPhrase(fullLower, ['at the same time', 'as well', 'mixed feelings', 'torn between', 'part of me', 'crossroads', 'and yet', 'both']) && (dimensionsPreview.conflict >= 0.35 || (fatigueScore > 0.8 && contentScore > 0.8))) {
    ambivScore += 1.4;
  }
  if (motifs.includes('decision-fork')) ambivScore += 1.2;
  add('ambivalence', ambivScore);

  // Boredom
  let boredomScore = 0;
  if (hasAnyPhrase(fullLower, ['bored', 'boredom', 'tedious', 'monotonous', 'dull', 'staring at the clock', 'nothing to do', 'dragged on'])) {
    boredomScore += 1.4;
  }
  add('boredom', boredomScore);

  // Overwhelm
  let overwhelmScore = 0;
  if (hasAnyPhrase(fullLower, ['overwhelmed', 'overwhelming', 'too much on my plate', 'spinning', 'spiraling', 'drowning', 'paralyzed', '11pm', 'panic', 'racing thoughts'])) {
    overwhelmScore += 1.55;
  }
  add('overwhelm', overwhelmScore);

  // Tension
  let tensionScore = 0;
  if (hasAnyPhrase(fullLower, ['knots', 'tight chest', 'chest was tight', 'clenched', 'nervous', 'anxious', 'dread', 'furious', 'argument', 'angry', 'frustrated', 'irritated', 'snapped', 'friction', 'on edge', 'betrayed', 'betrayal', 'stopped speaking', 'clean rift'])) {
    tensionScore += 1.5;
  }
  if (wordSet.has('anxious') || wordSet.has('furious') || wordSet.has('angry')) {
    tensionScore += 0.5;
  }
  add('tension', tensionScore);

  // Awe
  let aweScore = 0;
  if (hasAnyPhrase(fullLower, ['awe', 'breathtaking', 'wonder', 'stars', 'night sky', 'aurora', 'fireflies', 'rose gold', 'mesmerized', 'speechless', 'vast', 'miracle', 'constellations'])) {
    aweScore += 1.6;
  }
  if (primary === 'wonder') aweScore += 0.7;
  add('awe', aweScore);

  if (scored.length === 0) {
    return [defaultStateForEmotion(primary, [])];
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

  // Explicit intimate / communal anchors push connection sharply up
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
  for (const p of intimatePhrases) {
    if (fullLower.includes(` ${p} `)) intimateHits += 1;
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

  // 1. Energy (vitality / activation — fatigue drops energy sharply)
  let energy = arousal * 0.72 + (primary === 'excitement' || primary === 'joy' ? 0.18 : 0);
  if (states.includes('fatigue')) energy -= 0.28;
  if (states.includes('stillness')) energy -= 0.18;
  if (primary === 'melancholy') energy -= 0.14;
  if (primary === 'excitement') energy += 0.14;

  // 2. Intensity (emotional depth & magnitude)
  let intensity = primaryIntensity * 0.75 + Math.min(0.22, profile.absolutistCount * 0.06);
  if (states.includes('grief') || states.includes('awe') || states.includes('overwhelm')) intensity += 0.18;
  if (states.includes('stillness') && emotions.length === 1 && !hasAnyPhrase(fullLower, ['deeply', 'complete', 'overwhelmingly'])) {
    intensity = Math.min(intensity, 0.42);
  }

  // 3. Control (3D VAD Dominance + coping agency)
  let control = entryVad.dominance;
  if (states.includes('focus') || states.includes('pride') || states.includes('relief')) control += 0.12;
  if (states.includes('overwhelm') || states.includes('grief') || motifs.includes('uncertainty-mist')) control -= 0.18;

  // 4. Clarity (lucidity vs foggy uncertainty)
  let clarity = 0.62 + profile.insightCount * 0.1 - profile.tentativeCount * 0.1;
  if (motifs.includes('uncertainty-mist') || motifs.includes('decision-fork')) clarity -= 0.28;
  if (states.includes('overwhelm') || states.includes('ambivalence')) clarity -= 0.16;
  if (motifs.includes('achievement-light') || states.includes('stillness') || states.includes('focus')) clarity += 0.14;

  // 5. Conflict (internal ambivalence or external clash)
  let conflict = 0.08;
  if (relationship === 'coexisting-tension') conflict += 0.52;
  if (primary === 'frustration') conflict += 0.56;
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
  if (states.includes('fatigue') && states.includes('contentment') && !states.includes('tension') && !states.includes('grief')) {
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
  motifs: LifeMotifId[],
  relationship: EmotionalRelationship,
  isNeutral: boolean
): CompositionId {
  if (isNeutral) return 'stillness';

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

  // 2. Furious / forceful collision (high-energy conflict / anger)
  if (primary === 'frustration' && dimensions.conflict >= 0.48 && dimensions.energy >= 0.5) {
    return 'collision';
  }

  // 3. Radical minimalist stillness (deep rest, quiet breathing, whisper-low intensity)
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

  // 4. Passage: chronological transitions, Evening After Effort, or decision-fork journeys
  if (
    relationship === 'chronological-shift' ||
    motifs.includes('decision-fork') ||
    (motifs.includes('work-rhythm') && (motifs.includes('family-warmth') || motifs.includes('reading-solitude') || states.includes('fatigue')))
  ) {
    return 'passage';
  }

  // 5. Labyrinth: entangled anxious/overwhelmed mind (not a chronological resolution)
  if (
    (primary === 'anxiety' || (states.includes('overwhelm') && dimensions.clarity < 0.45)) &&
    dimensions.control < 0.5
  ) {
    return 'labyrinth';
  }

  // 6. Embrace: high-connection intimate warmth (holding newborn, family dinner, close love)
  if (
    dimensions.connection >= 0.62 &&
    valence > 0.08 &&
    dimensions.conflict < 0.42 &&
    (motifs.includes('family-warmth') || motifs.includes('love-intertwine') || states.includes('intimacy') || primary === 'gratitude')
  ) {
    return 'embrace';
  }

  // 7. Solitude: peaceful reading alone, solitary interiority (not angry, not high connection)
  if (
    (motifs.includes('reading-solitude') && dimensions.connection < 0.48) ||
    (primary === 'calm' && dimensions.connection < 0.28) ||
    (states.includes('loneliness') && motifs.includes('missing-someone') && relationship !== 'coexisting-tension')
  ) {
    return 'solitude';
  }

  // 8. Constellation: wonder, stargazing, luminous awe, or wistful glowing memories
  if (
    primary === 'wonder' ||
    states.includes('awe') ||
    (primary === 'nostalgia' && valence >= -0.15)
  ) {
    return 'constellation';
  }

  // 9. Eruption: electric excitement or high-energy joyful burst
  if (
    (primary === 'excitement' || (primary === 'joy' && dimensions.energy >= 0.68 && dimensions.pace >= 0.55)) &&
    valence > 0.35 &&
    relationship !== 'coexisting-tension'
  ) {
    return 'eruption';
  }

  // 10. Descent: heavy sorrow, sinking grief, depletion, cold-tea quiet grief
  if (
    (primary === 'melancholy' && states.includes('grief') && !motifs.includes('achievement-light')) ||
    (valence <= -0.22 && dimensions.energy < 0.48 && relationship !== 'coexisting-tension')
  ) {
    return 'descent';
  }

  // 11. Ascent: rising hope, achievement light, graduation pride (including coexisting pride+grief)
  if (
    primary === 'hope' ||
    motifs.includes('achievement-light') ||
    (primary === 'joy' && dimensions.energy >= 0.42)
  ) {
    return 'ascent';
  }

  // 12. Horizon: serene wide calm acceptance & grounded low-arousal ease
  return 'horizon';
}

function defaultStateForEmotion(emotion: EmotionId, states: ExperientialState[], motif?: LifeMotifId): ExperientialState {
  if (motif === 'achievement-light') return 'pride';
  if (motif === 'missing-someone') return 'grief';
  if (motif === 'work-rhythm') return 'focus';
  if (motif === 'family-warmth' || motif === 'love-intertwine') return 'intimacy';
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
      return 'contentment';
    case 'gratitude':
      return states.includes('intimacy') ? 'intimacy' : 'contentment';
    case 'hope':
      return 'anticipation';
    case 'nostalgia':
      return states.includes('loneliness') ? 'loneliness' : 'ambivalence';
    case 'melancholy':
      if (states.includes('grief')) return 'grief';
      if (states.includes('fatigue')) return 'fatigue';
      return 'loneliness';
    case 'anxiety':
      return states.includes('overwhelm') ? 'overwhelm' : 'tension';
    case 'frustration':
      return 'tension';
    case 'wonder':
      return 'awe';
  }
}

function cleanSnippet(text: string): string {
  return text
    .trim()
    .replace(/^["'\u201C\u201D\u2018\u2019,;:]+/, '')
    .replace(/^(?:and|but|though|although|yet|so)\s+/i, '')
    .replace(/["'\u201C\u201D\u2018\u2019,;:.]+$/, '')
    .trim();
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
  isNeutral: boolean
): ExperienceMoment[] {
  if (isNeutral || !originalText.trim()) {
    const q = cleanSnippet(originalText).slice(0, 80);
    return [
      {
        id: 'moment-1',
        role: 'dominant',
        position: 0.5,
        emotion: 'calm',
        state: 'stillness',
        weight: 1,
        intensity: emotions[0]?.intensity ?? 0.2,
        headline: emotions[0]?.headline ?? 'Quiet stillness',
        explanation: emotions[0]?.explanation ?? 'The page rests quietly in soft light.',
        quote: q,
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
      },
    ];

    if (homeClause.index !== tiredClause.index && homeClause.index !== workClause.index) {
      rawMoments.push({
        id: 'moment-home',
        position: posForClause(homeClause.index),
        emotion: familyHit ? 'gratitude' : 'calm',
        state: familyHit ? 'intimacy' : 'anticipation',
        motif: familyHit ? 'family-warmth' : 'reading-solitude',
        rawW: 0.26,
        intensity: 0.64,
        headline: familyHit && readHit ? 'Warmth of home and quiet pages' : familyHit ? 'Heading home to family' : 'Quiet pages waiting at home',
        explanation: 'Looking ahead to familiar company and unhurried quiet gives the end of the day a soft landing.',
        quote: cleanSnippet(homeClause.text),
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
        explanation: 'Right beside the milestone sits the unmistakable grief of wishing someone deeply loved could witness it.',
        quote: cleanSnippet(missClause.text),
      },
    ];
  }

  // Archetype 3: Exhausted + relaxed coexistence (honest tired ease, zero frustration)
  if (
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
      },
    ];
  }

  // General case: 1 moment for singular quiet focus; 2-3 moments for rich/layered/shifting entries
  const maxMoments =
    relationship === 'singular-focus' && dimensions.conflict < 0.2 && emotions.length === 1
      ? 1
      : relationship === 'singular-focus' && emotions[0].weight >= 0.82 && motifHits.length <= 1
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
    const quote = score.quote ?? cleanSnippet(clauses[clauseIdx]?.text ?? originalText).slice(0, 80);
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

    const state = defaultStateForEmotion(score.id, states, motif);

    let headline = score.headline;
    let explanation = score.explanation;
    if (motif === 'reading-solitude' && score.id === 'calm' && dimensions.connection < 0.45) {
      headline = 'Quiet pages alone';
      explanation = 'You gave yourself an unhurried pocket of solitude, letting a book hold the quiet evening.';
    } else if (motif === 'family-warmth' && states.includes('intimacy') && hasAnyPhrase(fullLower, ['newborn', 'holding my', 'daughter', 'son', 'baby'])) {
      headline = 'Held close in quiet warmth';
      explanation = 'The evening centers on tender physical closeness, holding someone precious in complete presence.';
    } else if (score.id === 'melancholy' && states.includes('fatigue') && !states.includes('grief') && !states.includes('loneliness')) {
      headline = 'Quiet physical fatigue';
      explanation = 'There is an honest tiredness resting in these words, asking for gentleness and rest.';
    }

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
  }));

  // Sort chronological-shift moments left-to-right by position while preserving dominant role on strongest!
  if (relationship === 'chronological-shift' && moments.length >= 2) {
    moments.sort((a, b) => a.position - b.position);
  }

  const weightRem = round4(1 - moments.reduce((s, m) => s + m.weight, 0));
  if (moments.length > 0) {
    moments[0].weight = round4(moments[0].weight + weightRem);
  }

  return moments;
}

export function generateGroundedTitle(
  emotions: EmotionScore[],
  arc: ArcPoint[],
  themes: ContextTheme[],
  motifs: LifeMotifId[],
  states: ExperientialState[],
  relationship: EmotionalRelationship,
  dimensions: ExperienceDimensions,
  hasPriorAnxietyRelief: boolean,
  seed: number,
  isNeutral: boolean
): string {
  if (isNeutral) {
    return NEUTRAL_TITLES[seed % NEUTRAL_TITLES.length];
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
  if (motifs.includes('family-warmth') && states.includes('intimacy') && dimensions.connection >= 0.72) {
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

export function generateGroundedReflection(
  emotions: EmotionScore[],
  arc: ArcPoint[],
  themes: ContextTheme[],
  motifs: LifeMotifId[],
  states: ExperientialState[],
  relationship: EmotionalRelationship,
  dimensions: ExperienceDimensions,
  hasPriorAnxietyRelief: boolean,
  seed: number,
  isNeutral: boolean
): string {
  if (isNeutral) {
    return NEUTRAL_REFLECTIONS[seed % NEUTRAL_REFLECTIONS.length];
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
  if (motifs.includes('family-warmth') && states.includes('intimacy') && dimensions.connection >= 0.72) {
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
          `The day seemed to begin in ${openPhrase}, before gathering into ${closePhrase}.`
        );
      }
      return sanitizeNoDashes(
        `Your day moved from ${openPhrase} toward ${closePhrase}, shifting its weight cleanly as the hours passed.`
      );
    }
  }

  if (relationship === 'coexisting-tension' && secondary) {
    const p1 = EMOTION_PROFILES[primary].nounPhrase;
    const p2 = EMOTION_PROFILES[secondary.id].nounPhrase;
    return sanitizeNoDashes(
      `Your day holds both ${p1} and ${p2} at once, letting two real feelings stand beside each other without forcing either away.`
    );
  }

  if (secondary && secondary.weight >= 0.24) {
    const key = [primary, secondary.id].sort().join('+');
    if (PAIR_REFLECTIONS[key]) {
      return sanitizeNoDashes(PAIR_REFLECTIONS[key]);
    }
    const p1 = EMOTION_PROFILES[primary].nounPhrase;
    const p2 = EMOTION_PROFILES[secondary.id].nounPhrase;
    return sanitizeNoDashes(
      `Your words weave together ${p1} and ${p2}, capturing the real layered texture of how today actually felt.`
    );
  }

  const pool = SINGLE_REFLECTIONS[primary];
  return sanitizeNoDashes(pool[seed % pool.length]);
}

function generateReflectiveQuestion(
  primary: EmotionId,
  arc: ArcPoint[],
  motifs: LifeMotifId[],
  states: ExperientialState[],
  relationship: EmotionalRelationship,
  dimensions: ExperienceDimensions,
  isNeutral: boolean
): string | undefined {
  if (isNeutral) return undefined;

  if (motifs.includes('work-rhythm') && (motifs.includes('family-warmth') || motifs.includes('reading-solitude')) && !states.includes('tension')) {
    return 'What small part of this evening at home are you most looking forward to letting sink in?';
  }
  if (motifs.includes('achievement-light') && motifs.includes('missing-someone')) {
    return 'What detail from today would you most want to share with the person you are missing?';
  }
  if (states.includes('fatigue') && states.includes('contentment') && relationship === 'coexisting-tension') {
    return 'Where do you notice the tiredness softening into ease right now?';
  }
  if (motifs.includes('reading-solitude') && dimensions.connection < 0.45) {
    return 'What line or quiet feeling stayed with you after you set the pages down?';
  }
  if (motifs.includes('family-warmth') && states.includes('intimacy') && dimensions.connection >= 0.72) {
    return 'What tiny sensory detail from being close tonight do you hope stays vivid in your memory?';
  }
  if (motifs.includes('decision-fork')) {
    return 'Which direction feels quieter in your chest when you imagine waking up tomorrow?';
  }
  if (relationship === 'chronological-shift' && arc.length >= 2) {
    const first = arc[0];
    const last = arc[arc.length - 1];
    if (last.valence > first.valence + 0.25) {
      return 'What was the exact moment you first noticed the day beginning to soften?';
    }
    if (last.valence < first.valence - 0.25) {
      return 'What shifted between the steadier part of the day and the weight that arrived later?';
    }
  }
  if (states.includes('grief') || primary === 'melancholy') {
    return 'What kind of unhurried gentleness feels easiest to allow yourself tonight?';
  }
  if (primary === 'frustration') {
    return 'What part of today can safely be set down until tomorrow morning?';
  }
  if (primary === 'anxiety') {
    return 'If only one thing truly needed your attention right now, which one would it be?';
  }
  if (primary === 'wonder') {
    return 'What made you pause long enough to really take that moment in?';
  }
  if (primary === 'gratitude') {
    return 'What small gesture from today still feels warm when you think back on it?';
  }
  if (primary === 'nostalgia') {
    return 'What part of that remembered season still feels alive inside you today?';
  }
  if (primary === 'excitement') {
    return 'What part of what comes next feels most alive in your imagination right now?';
  }
  if (primary === 'hope') {
    return 'What small step feels most natural to take from here?';
  }
  if (primary === 'joy') {
    return 'What quiet detail from today do you most want to carry into tomorrow?';
  }
  return 'What felt most worth lingering inside during today?';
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
      const newDom: ExperienceMoment = {
        id: 'moment-emphasized',
        role: 'dominant',
        position:
          matchedClause && clauses.length > 1
            ? round4(matchedClause.index / (clauses.length - 1))
            : 0.5,
        emotion: emo,
        state: defaultStateForEmotion(emo, states),
        weight: 0.62,
        intensity: Math.max(0.75, base.emotions[0]?.intensity ?? 0.72),
        headline: `Centered on ${EMOTION_LABELS[emo].toLowerCase()}`,
        explanation: 'You highlighted this passage as the true emotional center of your day.',
        quote: exactQuote,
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

  // 2. Handle toneShift adjustments cleanly
  if (correction.toneShift === 'more-peaceful') {
    dimensions.energy = round4(clamp01(dimensions.energy * 0.65));
    dimensions.pace = round4(clamp01(dimensions.pace * 0.6));
    dimensions.conflict = round4(clamp01(dimensions.conflict * 0.5));
    dimensions.control = round4(clamp01(Math.max(dimensions.control, 0.66)));
    dimensions.resolution = round4(clamp01(Math.max(dimensions.resolution, 0.72)));
    adjustedArousal = round4(clamp01(adjustedArousal * 0.65));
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
  } else if (correction.toneShift === 'more-intense') {
    dimensions.intensity = round4(clamp01(Math.max(dimensions.intensity + 0.22, 0.78)));
    dimensions.energy = round4(clamp01(dimensions.energy + 0.18));
    dimensions.significance = round4(clamp01(dimensions.significance + 0.14));
    adjustedArousal = round4(clamp01(adjustedArousal + 0.16));
    moments.forEach((m) => {
      m.intensity = round4(clamp01(m.intensity + 0.16));
    });
    adjustedEmotions.forEach((e) => {
      e.intensity = round4(clamp01(e.intensity + 0.14));
    });
    if (suggestedComposition === 'stillness' || suggestedComposition === 'horizon') {
      suggestedComposition = 'ascent';
    } else if (suggestedComposition === 'labyrinth') {
      suggestedComposition = 'collision';
    } else if (suggestedComposition === 'constellation') {
      suggestedComposition = 'eruption';
    }
  } else if (correction.toneShift === 'more-complicated') {
    dimensions.conflict = round4(clamp01(Math.max(dimensions.conflict + 0.28, 0.62)));
    dimensions.clarity = round4(clamp01(dimensions.clarity * 0.72));
    adjustedComplexity = round4(clamp01(Math.max(adjustedComplexity + 0.22, 0.68)));
    if (moments.length >= 2) {
      relationship = 'coexisting-tension';
    }
    if (!states.includes('ambivalence')) {
      states = ['ambivalence', ...states.slice(0, 3)];
    }
    if (suggestedComposition === 'stillness' || suggestedComposition === 'horizon' || suggestedComposition === 'embrace') {
      suggestedComposition = moments.length >= 2 ? 'passage' : 'labyrinth';
    }
  } else if (correction.toneShift === 'more-minimal') {
    dimensions.pace = round4(clamp01(dimensions.pace * 0.55));
    dimensions.intensity = round4(clamp01(dimensions.intensity * 0.75));
    adjustedComplexity = round4(clamp01(adjustedComplexity * 0.35));
    relationship = 'singular-focus';
    moments = [
      {
        ...moments[0],
        role: 'dominant',
        weight: 1,
      },
    ];
    suggestedComposition = dimensions.connection < 0.35 ? 'solitude' : 'stillness';
    title = sanitizeNoDashes(title);
    reflection = sanitizeNoDashes(reflection);
  }

  return {
    dimensions,
    states,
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
    correction,
  } = params;

  const fullLower = normalizeForPhraseMatch(originalText);
  const wordSet = new Set(clauses.flatMap((c) => c.lowerWords));
  const primary = emotions[0]?.id ?? 'calm';

  const motifHits = isNeutral ? [] : detectMotifs(clauses, fullLower);
  const motifs = motifHits.map((m) => m.id);
  const connection = isNeutral ? 0.4 : estimateConnection(fullLower, wordSet, profile, motifs);

  const statesPreview = isNeutral
    ? (['stillness'] as ExperientialState[])
    : detectStates(fullLower, wordSet, emotions, motifs, {
        connection,
        conflict: emotions.length > 1 ? 0.35 : 0.1,
        intensity: emotions[0]?.intensity ?? 0.25,
      });

  const relationship: EmotionalRelationship = isNeutral
    ? 'singular-focus'
    : classifyRelationship(fullLower, emotions, arc, motifs, statesPreview);

  const dimensions = isNeutral
    ? {
        energy: 0.2,
        intensity: 0.18,
        control: 0.62,
        connection: 0.4,
        clarity: 0.65,
        conflict: 0.05,
        pace: 0.18,
        resolution: 0.65,
        significance: 0.22,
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
    ? (['stillness'] as ExperientialState[])
    : detectStates(fullLower, wordSet, emotions, motifs, {
        connection: dimensions.connection,
        conflict: dimensions.conflict,
        intensity: dimensions.intensity,
      });

  const suggestedComposition = chooseComposition(
    fullLower,
    primary,
    valence,
    dimensions,
    states,
    motifs,
    relationship,
    isNeutral
  );

  const moments = buildExperienceMoments(
    originalText,
    fullLower,
    clauses,
    emotions,
    motifHits,
    states,
    relationship,
    dimensions,
    isNeutral
  );

  const title = generateGroundedTitle(
    emotions,
    arc,
    themes,
    motifs,
    states,
    relationship,
    dimensions,
    hasPriorAnxietyRelief,
    seed,
    isNeutral
  );

  const reflection = generateGroundedReflection(
    emotions,
    arc,
    themes,
    motifs,
    states,
    relationship,
    dimensions,
    hasPriorAnxietyRelief,
    seed,
    isNeutral
  );

  const reflectiveQuestion = generateReflectiveQuestion(
    primary,
    arc,
    motifs,
    states,
    relationship,
    dimensions,
    isNeutral
  );

  const base: ExperienceOutput = {
    dimensions,
    states,
    motifs,
    relationship,
    suggestedComposition,
    moments,
    title,
    reflection,
    ...(reflectiveQuestion ? { reflectiveQuestion } : {}),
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
