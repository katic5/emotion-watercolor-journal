import { analyzeJournal, EMOTION_LABELS } from './analyzer';
import { truncateQuoteCleanly } from './experience';
import type {
  ArtistCorrection,
  CompositionId,
  EmotionAnalysis,
  EmotionId,
  EmotionScore,
  EmotionalRelationship,
  ExperienceDimensions,
  ExperienceMoment,
  ExperientialState,
  LifeMotifId,
} from './types';

export const GEMINI_MODEL = 'gemini-2.5-flash';

const VALID_EMOTIONS = new Set<EmotionId>([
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

const VALID_STATES = new Set<ExperientialState>([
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

const VALID_COMPOSITIONS = new Set<CompositionId>([
  'horizon',
  'ascent',
  'descent',
  'collision',
  'embrace',
  'solitude',
  'eruption',
  'labyrinth',
  'passage',
  'constellation',
  'fracture',
  'stillness',
]);

const VALID_RELATIONSHIPS = new Set<EmotionalRelationship>([
  'singular-focus',
  'harmonic-resonance',
  'chronological-shift',
  'coexisting-tension',
  'culmination',
  'interrupted',
]);

const VALID_MOTIFS = new Set<LifeMotifId>([
  'work-rhythm',
  'family-warmth',
  'reading-solitude',
  'missing-someone',
  'decision-fork',
  'love-intertwine',
  'interrupted-effort',
  'recovery-return',
  'uncertainty-mist',
  'achievement-light',
]);

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

function stripDashes(text: string): string {
  return text
    .replace(/\s*[\u2014\u2013]\s*/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function asEmotion(v: unknown, fallback: EmotionId): EmotionId {
  return typeof v === 'string' && VALID_EMOTIONS.has(v as EmotionId) ? (v as EmotionId) : fallback;
}

function asState(v: unknown, fallback: ExperientialState): ExperientialState {
  return typeof v === 'string' && VALID_STATES.has(v as ExperientialState)
    ? (v as ExperientialState)
    : fallback;
}

function asComposition(v: unknown, fallback: CompositionId): CompositionId {
  return typeof v === 'string' && VALID_COMPOSITIONS.has(v as CompositionId)
    ? (v as CompositionId)
    : fallback;
}

function asRelationship(v: unknown, fallback: EmotionalRelationship): EmotionalRelationship {
  return typeof v === 'string' && VALID_RELATIONSHIPS.has(v as EmotionalRelationship)
    ? (v as EmotionalRelationship)
    : fallback;
}

function asNumber(v: unknown, fallback: number, lo: number, hi: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? round4(clamp(v, lo, hi)) : fallback;
}

function ensureSingleSentence(text: string, fallback: string): string {
  const cleaned = stripDashes(text);
  if (cleaned.length < 16) return fallback;
  const firstSentenceMatch = cleaned.match(/^.+?[.!?](?:\s|$)/);
  const candidate = firstSentenceMatch ? firstSentenceMatch[0].trim() : cleaned;
  return candidate.length >= 16 ? candidate : cleaned;
}

function ensureTitleLength(text: string, fallback: string): string {
  const cleaned = stripDashes(text).replace(/[.!?]+$/, '').trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2 && words.length <= 5) return cleaned;
  if (words.length > 5) return words.slice(0, 5).join(' ');
  return fallback;
}

function groundVerbatimQuote(candidate: unknown, originalText: string, fallback: string): string {
  if (typeof candidate !== 'string' || candidate.trim().length < 3) {
    return fallback;
  }
  const clean = truncateQuoteCleanly(candidate, 135);
  const base = clean.endsWith('...') ? clean.slice(0, -3) : clean;
  if (base.length >= 3 && originalText.includes(base)) {
    return clean;
  }
  // Case-insensitive slice recovery from originalText
  const lowerOrig = originalText.toLowerCase();
  const idx = lowerOrig.indexOf(base.toLowerCase());
  if (idx >= 0) {
    const recovered = originalText.slice(idx, idx + base.length);
    return clean.endsWith('...') ? `${recovered}...` : recovered;
  }
  return fallback;
}

export function buildGeminiPrompt(text: string, correction?: ArtistCorrection): string {
  const correctionLines: string[] = [];
  if (correction?.emphasizedQuote) {
    correctionLines.push(`- The writer emphasized this passage as central: "${correction.emphasizedQuote}"`);
  }
  if (correction?.emphasizedFeeling) {
    correctionLines.push(`- The writer said that moment made them feel: ${correction.emphasizedFeeling}`);
  }
  if (correction?.clarificationNote) {
    correctionLines.push(`- Additional note from writer: "${correction.clarificationNote}"`);
  }
  if (correction?.toneShift) {
    correctionLines.push(`- Tone adjustment requested: ${correction.toneShift}`);
  }

  return [
    'You are an empathetic, restrained affective reader for a private watercolor journal.',
    'Analyze the journal entry below with deep attention to implicit show-dont-tell emotion, negation, sarcasm, simultaneity vs sequence, and multilingual phrasing.',
    'STRICT RULES:',
    '- NEVER invent events, laughter, coffee, or actions the writer did not mention.',
    '- NEVER use em-dashes or en-dashes in any text.',
    '- NEVER attach a negative quote as evidence for a positive emotion (or vice versa, unless sarcasm).',
    '- Mark each moment source as "explicit" if the feeling was directly named, or "inferred" if read from actions/scenes; use tentative OARS phrasing ("This reads like...", "It sounds like...") for inferred feelings.',
    '- Keep title 2 to 5 words, reflection strictly 1 warm grounded sentence, and reflectiveQuestion 1 open question ending in "?".',
    '',
    'Return ONLY valid JSON matching this schema:',
    '{',
    '  "primary": "joy|excitement|calm|gratitude|hope|nostalgia|melancholy|anxiety|frustration|wonder",',
    '  "primaryState": "anger|shame|guilt|pride|loneliness|boredom|relief|tenderness|disappointment|envy|exasperation|contentment|fatigue|ambivalence|grief|anticipation|intimacy|focus|overwhelm|awe|tension|stillness",',
    '  "states": ["..."],',
    '  "relationship": "singular-focus|harmonic-resonance|chronological-shift|coexisting-tension|culmination|interrupted",',
    '  "suggestedComposition": "horizon|ascent|descent|collision|embrace|solitude|eruption|labyrinth|passage|constellation|fracture|stillness",',
    '  "motifs": ["work-rhythm|family-warmth|reading-solitude|missing-someone|decision-fork|love-intertwine|interrupted-effort|recovery-return|uncertainty-mist|achievement-light"],',
    '  "valence": -1..1,',
    '  "arousal": 0..1,',
    '  "complexity": 0..1,',
    '  "confidence": 0..1,',
    '  "sarcasmDetected": boolean,',
    '  "emotionalCenter": "exact verbatim phrase from the entry",',
    '  "title": "2-5 word poetic painting title",',
    '  "reflection": "1 warm, honest sentence synthesizing the whole entry",',
    '  "reflectiveQuestion": "1 grounded open question ending in ?",',
    '  "dimensions": { "energy": 0..1, "intensity": 0..1, "control": 0..1, "connection": 0..1, "clarity": 0..1, "conflict": 0..1, "pace": 0..1, "resolution": 0..1, "significance": 0..1 },',
    '  "moments": [',
    '    { "emotion": "...", "state": "...", "position": 0..1, "weight": 0..1, "intensity": 0..1, "headline": "...", "explanation": "distinct 1-sentence note on what this quote signals", "quote": "exact verbatim substring", "eventSummary": "what happened", "landingTone": "how it landed", "source": "explicit|inferred" }',
    '  ]',
    '}',
    ...(correctionLines.length > 0 ? ['', 'Writer adjustments:', ...correctionLines] : []),
    '',
    'Journal entry:',
    `"""${text}"""`,
  ].join('\n');
}

/**
 * Validate and hydrate a structured JSON response from Gemini into a complete,
 * invariant-safe `EmotionAnalysis` object backed by `localFallback`.
 */
export function hydrateGeminiAnalysis(
  raw: unknown,
  originalText: string,
  localFallback: EmotionAnalysis,
  correction?: ArtistCorrection
): EmotionAnalysis {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Gemini returned a non-object JSON payload.');
  }
  const obj = raw as Record<string, unknown>;

  const primary = asEmotion(obj.primary, localFallback.primary);
  const primaryState = asState(obj.primaryState, localFallback.primaryState ?? localFallback.states[0] ?? 'contentment');
  const rawStates = Array.isArray(obj.states)
    ? obj.states.filter((s): s is ExperientialState => typeof s === 'string' && VALID_STATES.has(s as ExperientialState))
    : [];
  const states: ExperientialState[] = [
    primaryState,
    ...rawStates.filter((s) => s !== primaryState),
  ].slice(0, 4);

  const relationship = asRelationship(obj.relationship, localFallback.relationship);
  const suggestedComposition = asComposition(obj.suggestedComposition, localFallback.suggestedComposition);
  const motifs: LifeMotifId[] = Array.isArray(obj.motifs)
    ? obj.motifs.filter((m): m is LifeMotifId => typeof m === 'string' && VALID_MOTIFS.has(m as LifeMotifId)).slice(0, 4)
    : localFallback.motifs;

  const valence = asNumber(obj.valence, localFallback.valence, -1, 1);
  const arousal = asNumber(obj.arousal, localFallback.arousal, 0, 1);
  const complexity = asNumber(obj.complexity, localFallback.complexity, 0, 1);
  const confidence = asNumber(obj.confidence, Math.max(localFallback.confidence ?? 0.72, 0.75), 0.25, 0.98);
  const sarcasmDetected = typeof obj.sarcasmDetected === 'boolean' ? obj.sarcasmDetected : Boolean(localFallback.sarcasmDetected);

  const rawDims = (obj.dimensions && typeof obj.dimensions === 'object' ? obj.dimensions : {}) as Record<string, unknown>;
  const dimensions: ExperienceDimensions = {
    energy: asNumber(rawDims.energy, localFallback.dimensions.energy, 0, 1),
    intensity: asNumber(rawDims.intensity, localFallback.dimensions.intensity, 0, 1),
    control: asNumber(rawDims.control, localFallback.dimensions.control, 0, 1),
    connection: asNumber(rawDims.connection, localFallback.dimensions.connection, 0, 1),
    clarity: asNumber(rawDims.clarity, localFallback.dimensions.clarity, 0, 1),
    conflict: asNumber(rawDims.conflict, localFallback.dimensions.conflict, 0, 1),
    pace: asNumber(rawDims.pace, localFallback.dimensions.pace, 0, 1),
    resolution: asNumber(rawDims.resolution, localFallback.dimensions.resolution, 0, 1),
    significance: asNumber(rawDims.significance, localFallback.dimensions.significance, 0, 1),
  };

  const title = ensureTitleLength(typeof obj.title === 'string' ? obj.title : '', localFallback.title);
  const reflection = ensureSingleSentence(typeof obj.reflection === 'string' ? obj.reflection : '', localFallback.reflection);
  const rawQuestion = typeof obj.reflectiveQuestion === 'string' ? stripDashes(obj.reflectiveQuestion) : '';
  const reflectiveQuestion =
    rawQuestion.length >= 10 && rawQuestion.endsWith('?')
      ? rawQuestion
      : localFallback.reflectiveQuestion ?? 'What small detail from today feels most worth noticing right now?';

  const rawMoments = Array.isArray(obj.moments) ? obj.moments.slice(0, 3) : [];
  const hydratedMoments: ExperienceMoment[] = [];
  const usedQuotes = new Set<string>();

  for (let i = 0; i < rawMoments.length; i += 1) {
    const rm = rawMoments[i];
    if (!rm || typeof rm !== 'object') continue;
    const mObj = rm as Record<string, unknown>;
    const emo = asEmotion(mObj.emotion, i === 0 ? primary : localFallback.primary);
    const st = asState(mObj.state, i === 0 ? primaryState : states[i] ?? primaryState);
    const fallbackQuote = localFallback.moments[i]?.quote ?? truncateQuoteCleanly(originalText, 130);
    const quote = groundVerbatimQuote(mObj.quote, originalText, fallbackQuote);
    if (i > 0 && usedQuotes.has(quote.toLowerCase())) continue;
    usedQuotes.add(quote.toLowerCase());

    const headline = stripDashes(typeof mObj.headline === 'string' && mObj.headline.trim().length > 2 ? mObj.headline : EMOTION_LABELS[emo]);
    let explanation = ensureSingleSentence(
      typeof mObj.explanation === 'string' ? mObj.explanation : '',
      localFallback.moments[i]?.explanation ?? `This passage specifically highlights ${st} inside your day.`
    );
    if (explanation.toLowerCase() === reflection.toLowerCase()) {
      explanation = `This specific passage signals ${st} as its own distinct layer inside the day.`;
    }

    const source: 'explicit' | 'inferred' =
      mObj.source === 'explicit' || mObj.source === 'inferred' ? mObj.source : 'inferred';

    hydratedMoments.push({
      id: `moment-${hydratedMoments.length + 1}`,
      role: hydratedMoments.length === 0 ? 'dominant' : hydratedMoments.length === 1 ? 'supporting' : 'accent',
      position: asNumber(mObj.position, rawMoments.length === 1 ? 0.5 : i / Math.max(1, rawMoments.length - 1), 0, 1),
      emotion: emo,
      state: st,
      weight: asNumber(mObj.weight, 1 / Math.max(1, rawMoments.length), 0.05, 1),
      intensity: asNumber(mObj.intensity, dimensions.intensity, 0.2, 0.99),
      headline,
      explanation,
      quote,
      confidence,
      eventSummary: stripDashes(typeof mObj.eventSummary === 'string' && mObj.eventSummary.trim() ? mObj.eventSummary : quote),
      landingTone: stripDashes(typeof mObj.landingTone === 'string' && mObj.landingTone.trim() ? mObj.landingTone : st),
      source,
    });
  }

  const finalMoments = hydratedMoments.length > 0 ? hydratedMoments : localFallback.moments;
  const mSum = finalMoments.reduce((s, m) => s + m.weight, 0) || 1;
  for (const m of finalMoments) {
    m.weight = round4(m.weight / mSum);
  }
  const mRem = round4(1 - finalMoments.reduce((s, m) => s + m.weight, 0));
  if (finalMoments.length > 0) {
    finalMoments[0].weight = round4(finalMoments[0].weight + mRem);
  }

  // Build consistent EmotionScore[] sorted descending by weight with primary first
  const emoMap = new Map<EmotionId, EmotionScore>();
  for (const m of finalMoments) {
    const prev = emoMap.get(m.emotion);
    if (!prev) {
      emoMap.set(m.emotion, {
        id: m.emotion,
        label: EMOTION_LABELS[m.emotion],
        weight: m.weight,
        intensity: m.intensity,
        headline: m.headline,
        explanation: m.explanation,
        quote: m.quote,
      });
    } else {
      prev.weight = round4(prev.weight + m.weight);
      prev.intensity = Math.max(prev.intensity, m.intensity);
    }
  }
  if (!emoMap.has(primary)) {
    emoMap.set(primary, {
      id: primary,
      label: EMOTION_LABELS[primary],
      weight: 0.5,
      intensity: dimensions.intensity,
      headline: finalMoments[0]?.headline ?? EMOTION_LABELS[primary],
      explanation: finalMoments[0]?.explanation ?? reflection,
      quote: finalMoments[0]?.quote,
    });
  }
  const emotions = Array.from(emoMap.values())
    .sort((a, b) => {
      if (a.id === primary) return -1;
      if (b.id === primary) return 1;
      return b.weight - a.weight;
    })
    .slice(0, 4);
  const eSum = emotions.reduce((s, e) => s + e.weight, 0) || 1;
  for (const e of emotions) {
    e.weight = round4(e.weight / eSum);
  }
  const eRem = round4(1 - emotions.reduce((s, e) => s + e.weight, 0));
  if (emotions.length > 0) {
    emotions[0].weight = round4(emotions[0].weight + eRem);
  }

  const emotionalCenter = groundVerbatimQuote(
    obj.emotionalCenter ?? correction?.emphasizedQuote,
    originalText,
    finalMoments[0]?.quote ?? localFallback.emotionalCenter ?? ''
  );

  return {
    ...localFallback,
    primary,
    emotions,
    valence,
    arousal,
    complexity,
    title,
    reflection,
    dimensions,
    states,
    primaryState,
    motifs,
    relationship,
    suggestedComposition,
    moments: finalMoments,
    reflectiveQuestion,
    confidence,
    sarcasmDetected,
    ...(emotionalCenter ? { emotionalCenter } : {}),
    needsClarification: false,
    interpretationSource: 'gemini',
  };
}

/**
 * Opt-in privacy-first Gemini 2.5 Flash interpreter.
 * Never called unless the user explicitly enables AI listening with their own API key.
 * Throws cleanly on auth/network/parse errors so callers can fall back to local `analyzeJournal`.
 */
export async function analyzeJournalWithGemini(
  text: string,
  apiKey: string,
  correction?: ArtistCorrection,
  fetchImpl: typeof fetch = fetch
): Promise<EmotionAnalysis> {
  const cleanKey = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!cleanKey) {
    throw new Error('A Gemini API key is required when optional AI listening is enabled.');
  }

  const localFallback = analyzeJournal(text, correction);
  if (!text.trim()) {
    return localFallback;
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(cleanKey)}`;
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [{ text: buildGeminiPrompt(text, correction) }],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.25,
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Gemini request failed with HTTP ${response.status}.`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  };
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('Gemini returned an empty response payload.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    const stripped = rawText.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    parsed = JSON.parse(stripped);
  }

  return hydrateGeminiAnalysis(parsed, text, localFallback, correction);
}
