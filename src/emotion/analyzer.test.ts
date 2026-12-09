import { describe, expect, it } from 'vitest';
import { analyzeJournal, appendReflectionLayer, EMOTION_LABELS, splitSentences } from './analyzer';
import { truncateQuoteCleanly } from './experience';
import { analyzeJournalWithGemini, buildGeminiPrompt, GEMINI_MODEL, hydrateGeminiAnalysis } from './llm';
import { EXAMPLE_DAYS } from './examples';
import {
  EMOTION_VAD,
  STATE_VAD,
  computeVadResonance,
  extractPsycholinguisticProfile,
  lemmatizeCandidates,
} from './psycholinguistics';
import type { CompositionId, EmotionAnalysis, EmotionId, ExperientialState } from './types';

const ALL_COMPOSITIONS: CompositionId[] = [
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
];

const ALL_EMOTIONS: EmotionId[] = [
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
];

function assertValidAnalysis(result: EmotionAnalysis, sourceText: string): void {
  expect(ALL_EMOTIONS).toContain(result.primary);
  expect(result.emotions.length).toBeGreaterThanOrEqual(1);
  expect(result.emotions.length).toBeLessThanOrEqual(4);
  expect(result.emotions[0].id).toBe(result.primary);

  const weightSum = result.emotions.reduce((acc, e) => acc + e.weight, 0);
  expect(weightSum).toBeCloseTo(1, 3);

  for (let i = 0; i < result.emotions.length; i += 1) {
    const score = result.emotions[i];
    expect(score.label).toBe(EMOTION_LABELS[score.id]);
    expect(score.weight).toBeGreaterThan(0);
    expect(score.weight).toBeLessThanOrEqual(1);
    expect(score.intensity).toBeGreaterThan(0);
    expect(score.intensity).toBeLessThanOrEqual(1);
    expect(score.headline.trim().length).toBeGreaterThan(2);
    expect(score.explanation.trim().length).toBeGreaterThan(10);
    expect(score.headline).not.toMatch(/[\u2014\u2013]/);
    expect(score.explanation).not.toMatch(/[\u2014\u2013]/);
    if (score.quote !== undefined) {
      const baseQ = score.quote.endsWith('...') ? score.quote.slice(0, -3) : score.quote;
      expect(sourceText.includes(baseQ)).toBe(true);
      expect(baseQ.trim().length).toBeGreaterThanOrEqual(3);
    }
    if (i > 0) {
      expect(score.weight).toBeLessThanOrEqual(result.emotions[i - 1].weight + 1e-6);
    }
  }

  expect(Number.isNaN(result.valence)).toBe(false);
  expect(result.valence).toBeGreaterThanOrEqual(-1);
  expect(result.valence).toBeLessThanOrEqual(1);

  expect(Number.isNaN(result.arousal)).toBe(false);
  expect(result.arousal).toBeGreaterThanOrEqual(0);
  expect(result.arousal).toBeLessThanOrEqual(1);

  expect(Number.isNaN(result.complexity)).toBe(false);
  expect(result.complexity).toBeGreaterThanOrEqual(0);
  expect(result.complexity).toBeLessThanOrEqual(1);

  expect(result.arc.length).toBeGreaterThanOrEqual(1);
  for (let i = 0; i < result.arc.length; i += 1) {
    const pt = result.arc[i];
    expect(pt.position).toBeGreaterThanOrEqual(0);
    expect(pt.position).toBeLessThanOrEqual(1);
    expect(pt.valence).toBeGreaterThanOrEqual(-1);
    expect(pt.valence).toBeLessThanOrEqual(1);
    expect(pt.arousal).toBeGreaterThanOrEqual(0);
    expect(pt.arousal).toBeLessThanOrEqual(1);
    if (i > 0) {
      expect(pt.position).toBeGreaterThanOrEqual(result.arc[i - 1].position);
    }
  }

  const titleWords = result.title.trim().split(/\s+/);
  expect(titleWords.length).toBeGreaterThanOrEqual(2);
  expect(titleWords.length).toBeLessThanOrEqual(5);
  expect(result.title).not.toMatch(/[\u2014\u2013]/);

  expect(result.reflection.trim().length).toBeGreaterThan(15);
  expect(result.reflection).not.toMatch(/[\u2014\u2013]/);
  // Single sentence check: no internal sentence break
  expect(result.reflection.trim().replace(/[.!?]$/, '')).not.toMatch(/[.!?]\s+[A-Z]/);

  expect(Number.isInteger(result.seed)).toBe(true);
  expect(result.seed).toBeGreaterThan(0);
  expect(result.wordCount).toBeGreaterThanOrEqual(0);

  // v3 experiential invariants
  const dimKeys = [
    'energy',
    'intensity',
    'control',
    'connection',
    'clarity',
    'conflict',
    'pace',
    'resolution',
    'significance',
  ] as const;
  for (const key of dimKeys) {
    expect(Number.isNaN(result.dimensions[key])).toBe(false);
    expect(result.dimensions[key]).toBeGreaterThanOrEqual(0);
    expect(result.dimensions[key]).toBeLessThanOrEqual(1);
  }
  expect(result.states.length).toBeGreaterThanOrEqual(1);
  expect(ALL_COMPOSITIONS).toContain(result.suggestedComposition);
  expect(result.moments.length).toBeGreaterThanOrEqual(1);
  expect(result.moments.length).toBeLessThanOrEqual(3);
  const momentWeightSum = result.moments.reduce((s, m) => s + m.weight, 0);
  expect(momentWeightSum).toBeCloseTo(1, 3);
  expect(result.moments.some((m) => m.role === 'dominant')).toBe(true);
  // v5 confidence, primaryState, clause event/tone separation, and anti-sycophancy invariants
  const BANNED_SYCOPHANCY = /light up|unmistakable|clearly feels like|overflowing with/i;
  expect(result.title).not.toMatch(BANNED_SYCOPHANCY);
  expect(result.reflection).not.toMatch(BANNED_SYCOPHANCY);
  expect(typeof result.sarcasmDetected).toBe('boolean');
  expect(result.confidence).toBeDefined();
  expect(Number.isNaN(result.confidence!)).toBe(false);
  expect(result.confidence!).toBeGreaterThanOrEqual(0);
  expect(result.confidence!).toBeLessThanOrEqual(1);
  expect(result.primaryState).toBeDefined();
  expect(result.states).toContain(result.primaryState!);

  for (const score of result.emotions) {
    expect(score.headline).not.toMatch(BANNED_SYCOPHANCY);
    expect(score.explanation).not.toMatch(BANNED_SYCOPHANCY);
  }
  for (const m of result.moments) {
    expect(m.headline).not.toMatch(/[\u2014\u2013]/);
    expect(m.explanation).not.toMatch(/[\u2014\u2013]/);
    expect(m.headline).not.toMatch(BANNED_SYCOPHANCY);
    expect(m.explanation).not.toMatch(BANNED_SYCOPHANCY);
    expect(m.position).toBeGreaterThanOrEqual(0);
    expect(m.position).toBeLessThanOrEqual(1);
    expect(m.intensity).toBeGreaterThan(0);
    expect(m.intensity).toBeLessThanOrEqual(1);
    expect(m.confidence).toBeDefined();
    expect(m.confidence!).toBeGreaterThanOrEqual(0);
    expect(m.confidence!).toBeLessThanOrEqual(1);
    expect(m.eventSummary?.trim().length).toBeGreaterThan(1);
    expect(m.landingTone?.trim().length).toBeGreaterThan(2);
    expect(m.explanation.trim().toLowerCase()).not.toBe(result.reflection.trim().toLowerCase());
  }
  expect(result.reflectiveQuestion).toBeDefined();
  expect(result.reflectiveQuestion!.trim().length).toBeGreaterThan(10);
  expect(result.reflectiveQuestion!).not.toMatch(/[\u2014\u2013]/);
  expect(result.reflectiveQuestion!.trim().endsWith('?')).toBe(true);
}

describe('EMOTION_LABELS', () => {
  it('defines Sentence-case labels for all 10 emotions', () => {
    for (const id of ALL_EMOTIONS) {
      expect(EMOTION_LABELS[id]).toMatch(/^[A-Z][a-z]+$/);
    }
  });
});

describe('analyzeJournal core emotion coverage', () => {
  const cases: Array<{ emotion: EmotionId; text: string }> = [
    {
      emotion: 'joy',
      text: "We laughed so hard over breakfast and I couldn't stop smiling all afternoon, genuinely joyful and cheerful.",
    },
    {
      emotion: 'excitement',
      text: "I am so thrilled and pumped up! We got accepted and I can't wait to jump into this electric new adventure!",
    },
    {
      emotion: 'calm',
      text: 'Spent a quiet, unhurried afternoon sipping chamomile tea by the window in serene stillness and complete peace.',
    },
    {
      emotion: 'gratitude',
      text: 'Feeling deeply grateful and thankful for my friends who showed up with such steady kindness, my heart is full.',
    },
    {
      emotion: 'hope',
      text: 'After a long winter it finally feels like we are turning a corner, hopeful and optimistic about this fresh start.',
    },
    {
      emotion: 'nostalgia',
      text: 'Flipped through old photographs and faded postcards from my childhood hometown, reminiscing about summers years ago.',
    },
    {
      emotion: 'melancholy',
      text: 'A heavy heart and quiet sorrow sat with me all day, feeling lonely and hollow inside under a gloomy overcast sky.',
    },
    {
      emotion: 'anxiety',
      text: 'Woke up with knots in my stomach and racing thoughts, terrified and overwhelmed by deadlines with a tight chest.',
    },
    {
      emotion: 'frustration',
      text: 'Everything kept breaking in pointless circular meetings and I am completely fed up, irritated, and exasperated.',
    },
    {
      emotion: 'wonder',
      text: 'Stood in awe beneath a breathtaking night sky full of stars, mesmerized by the luminous aurora and sublime beauty.',
    },
  ];

  for (const { emotion, text } of cases) {
    it(`detects ${emotion} accurately as primary emotion`, () => {
      const result = analyzeJournal(text);
      assertValidAnalysis(result, text);
      expect(result.primary).toBe(emotion);
    });
  }
});

describe('idioms, negation, intensifiers, and stylistic cues', () => {
  it('handles explicit negation without misclassifying negated anxiety', () => {
    const text = 'I was not anxious at all today, just deeply peaceful and grateful.';
    const result = analyzeJournal(text);
    assertValidAnalysis(result, text);
    expect(result.emotions.some((e) => e.id === 'anxiety')).toBe(false);
    expect(['calm', 'gratitude']).toContain(result.primary);
    expect(result.valence).toBeGreaterThan(0.3);
  });

  it('handles negated positive emotions properly', () => {
    const text = "I was not happy today and didn't feel joyful at all.";
    const result = analyzeJournal(text);
    assertValidAnalysis(result, text);
    expect(result.emotions.some((e) => e.id === 'joy')).toBe(false);
    expect(result.valence).toBeLessThan(0);
  });

  it('recognizes self-contained positive idioms with negative words', () => {
    const smiling = analyzeJournal("I couldn't stop smiling after hearing the good news.");
    expect(smiling.primary).toBe('joy');
    expect(smiling.valence).toBeGreaterThan(0.3);

    const better = analyzeJournal('Honestly I have never felt better in my life.');
    expect(['joy', 'calm']).toContain(better.primary);
    expect(better.valence).toBeGreaterThan(0.3);

    const noLonger = analyzeJournal('I am no longer stressed and finally breathing easy.');
    expect(noLonger.primary).toBe('calm');
    expect(noLonger.emotions.some((e) => e.id === 'anxiety')).toBe(false);

    const hyperbole = analyzeJournal('I have never felt so peaceful sitting by the ocean.');
    expect(hyperbole.primary).toBe('calm');
    expect(hyperbole.valence).toBeGreaterThan(0.2);

    const notBad = analyzeJournal("Today wasn't bad at all.");
    expect(notBad.valence).toBeGreaterThanOrEqual(0);
  });

  it('scales intensity with intensifiers vs diminishers', () => {
    const intense = analyzeJournal('I felt overwhelmingly anxious and deeply worried.');
    const mild = analyzeJournal('I felt slightly anxious and a little worried.');
    const intenseScore = intense.emotions.find((e) => e.id === 'anxiety')?.intensity ?? 0;
    const mildScore = mild.emotions.find((e) => e.id === 'anxiety')?.intensity ?? 0;
    expect(intenseScore).toBeGreaterThan(mildScore);
  });

  it('adjusts arousal for stylistic exclamations and caps vs ellipses', () => {
    const hyped = analyzeJournal('WE DID IT! I am SO excited and thrilled today!!');
    const hushed = analyzeJournal('Just feeling quietly peaceful... drifting slowly through the evening...');
    expect(hyped.arousal).toBeGreaterThan(hushed.arousal + 0.35);
  });
});

describe('arc tracking, mixed days, and verbatim quote extraction', () => {
  it('captures emotional shift from anxious morning to calm proud relief', () => {
    const text =
      'Woke up with knots in my stomach and shaking hands before the presentation. Then halfway through everything finally clicked, and a huge weight lifted off my shoulders as I walked home calm and proud.';
    const result = analyzeJournal(text);
    assertValidAnalysis(result, text);
    expect(result.arc.length).toBeGreaterThanOrEqual(2);
    expect(result.arc[0].emotion).toBe('anxiety');
    expect(result.arc[0].valence).toBeLessThan(0);
    expect(['calm', 'joy']).toContain(result.arc[result.arc.length - 1].emotion);
    expect(result.arc[result.arc.length - 1].valence).toBeGreaterThan(0);
    expect(result.emotions.length).toBeGreaterThanOrEqual(2);
    expect(result.complexity).toBeGreaterThan(0.35);
  });

  it('produces rich multi-emotion breakdown with contextual headlines and verbatim quotes on demo entry', () => {
    const text =
      "I'm excited because I got this incredible opportunity to present my project. A little nervous, though I really prepped for my demo and I think it's gonna go well.";
    const result = analyzeJournal(text);
    assertValidAnalysis(result, text);

    expect(result.emotions.length).toBeGreaterThanOrEqual(3);
    const ids = result.emotions.map((e) => e.id);
    expect(ids).toContain('excitement');
    expect(ids).toContain('anxiety');
    expect(ids).toContain('hope');

    const anxietyScore = result.emotions.find((e) => e.id === 'anxiety');
    expect(anxietyScore?.headline).toBe('Pre-demo jitters');
    expect(anxietyScore?.quote).toBeDefined();
    expect(text.includes(anxietyScore!.quote!)).toBe(true);

    const quotedCount = result.emotions.filter((e) => Boolean(e.quote)).length;
    expect(quotedCount).toBeGreaterThanOrEqual(3);
  });
});

describe('graceful edge cases and determinism', () => {
  it('handles empty, whitespace, punctuation-only, and neutral entries without crashing or NaN', () => {
    for (const input of ['', '   \n\t  ', '...!!!???', 'Bought groceries and folded laundry at three.']) {
      const result = analyzeJournal(input);
      assertValidAnalysis(result, input);
      expect(result.primary).toBe('calm');
      expect(result.emotions[0].intensity).toBeLessThanOrEqual(0.35);
    }
    expect(analyzeJournal('').wordCount).toBe(0);
    expect(analyzeJournal('   ').wordCount).toBe(0);
  });

  it('produces identical deterministic seeds for normalized equivalent text', () => {
    const a = analyzeJournal('Quiet rain on the window today.');
    const b = analyzeJournal('  quiet   rain on the window today.  ');
    const c = analyzeJournal('Completely different sunny morning!');
    expect(a.seed).toBe(b.seed);
    expect(a.seed).not.toBe(c.seed);
  });
});

describe('EXAMPLE_DAYS dataset', () => {
  it('contains 6 varied, dash-free authentic entries spanning distinct compositions and relationships', () => {
    expect(EXAMPLE_DAYS).toHaveLength(6);

    const expectedCompositions: Record<string, CompositionId> = {
      'evening-after-effort': 'passage',
      'graduation-and-absence': 'ascent',
      'quiet-reading-alone': 'solitude',
      'newborn-evening': 'embrace',
      'furious-argument': 'collision',
      'stargazing-wonder': 'constellation',
    };

    const seenCompositions = new Set<CompositionId>();
    for (const example of EXAMPLE_DAYS) {
      expect(example.label).not.toMatch(/[\u2014\u2013]/);
      expect(example.text).not.toMatch(/[\u2014\u2013]/);
      const analysis = analyzeJournal(example.text);
      assertValidAnalysis(analysis, example.text);
      expect(analysis.suggestedComposition).toBe(expectedCompositions[example.id]);
      seenCompositions.add(analysis.suggestedComposition);
    }

    expect(seenCompositions.size).toBe(6);

    // Verify graduation example preserves coexisting tension
    const gradExample = EXAMPLE_DAYS.find((e) => e.id === 'graduation-and-absence')!;
    const gradAnalysis = analyzeJournal(gradExample.text);
    expect(gradAnalysis.relationship).toBe('coexisting-tension');
    expect(gradAnalysis.moments.length).toBe(2);

    // Verify Evening After Effort has zero hallucinated frustration
    const effortExample = EXAMPLE_DAYS.find((e) => e.id === 'evening-after-effort')!;
    const effortAnalysis = analyzeJournal(effortExample.text);
    expect(effortAnalysis.emotions.some((e) => e.id === 'frustration')).toBe(false);
    expect(effortAnalysis.title).toBe('The Evening After Effort');
  });
});

describe('verifier regression suite', () => {
  const DANGLING_START = /^(of|end|in|at|to|for|from|with|until|up|down|out|off|alongside|and|but|though)\b/i;
  const DANGLING_END = /\b(before|after|until|from|to|of|for|with|in|on|at|the|a|an|will|would|bring|and|or|but)$/i;

  function assertCleanDistinctQuotes(result: EmotionAnalysis): void {
    const seen = new Set<string>();
    for (const score of result.emotions) {
      if (!score.quote) continue;
      expect(score.quote).not.toMatch(DANGLING_START);
      expect(score.quote).not.toMatch(DANGLING_END);
      const normalized = score.quote.toLowerCase();
      expect(seen.has(normalized)).toBe(false);
      seen.add(normalized);
    }
  }

  it('treats laughter-hurt idioms as joy without false melancholy and assigns distinct quotes', () => {
    const text =
      "What a radiant, sunlit morning! My best friend surprised me with warm croissants and we laughed until our ribs hurt walking through the park. I couldn't stop smiling all afternoon, overflowing with pure joy and gratitude.";
    const result = analyzeJournal(text);
    assertValidAnalysis(result, text);
    assertCleanDistinctQuotes(result);

    expect(result.primary).toBe('joy');
    expect(result.emotions.some((e) => e.id === 'melancholy')).toBe(false);
    expect(result.emotions.some((e) => e.id === 'gratitude')).toBe(true);
    expect(result.valence).toBeGreaterThan(0.6);

    const general = analyzeJournal('We laughed so hard until my jaw hurt and my cheeks were sore.');
    expect(general.primary).toBe('joy');
    expect(general.emotions.some((e) => e.id === 'melancholy')).toBe(false);
  });

  it('classifies rainy empty-apartment longing as primary melancholy rather than calm', () => {
    const text =
      'Rain tapped against the window all afternoon and I kept thinking about how quiet the apartment feels since everyone moved away. I felt a heavy ache in my chest, missing those easy Sunday dinners, though part of me softly hopes next season will bring gentler days.';
    const result = analyzeJournal(text);
    assertValidAnalysis(result, text);
    assertCleanDistinctQuotes(result);

    expect(result.primary).toBe('melancholy');
    const ids = result.emotions.map((e) => e.id);
    expect(ids).toContain('nostalgia');
    expect(ids).toContain('hope');
    expect(result.arc[0].emotion).toBe('melancholy');
    expect(result.arc[result.arc.length - 1].emotion).toBe('hope');

    const hopeScore = result.emotions.find((e) => e.id === 'hope');
    expect(hopeScore?.quote).toBe('part of me softly hopes next season will bring gentler days');
  });

  it('assigns Bright breakthrough theme and clean quotes on dread-to-relief breakthrough entry', () => {
    const text =
      'This morning my chest was tight with dread and racing thoughts before the big conversation. But halfway through the conversation everything finally clicked, a huge weight lifted off my shoulders, and by evening I felt calm, steady, and deeply relieved.';
    const result = analyzeJournal(text);
    assertValidAnalysis(result, text);
    assertCleanDistinctQuotes(result);

    expect(result.primary).toBe('calm');
    expect(result.arc[0].emotion).toBe('anxiety');
    expect(result.arc[result.arc.length - 1].emotion).toBe('calm');

    const joyScore = result.emotions.find((e) => e.id === 'joy');
    expect(joyScore?.headline).toBe('Bright breakthrough');

    const calmScore = result.emotions.find((e) => e.id === 'calm');
    expect(calmScore?.headline).toBe('Hard-won relief');

    const anxietyScore = result.emotions.find((e) => e.id === 'anxiety');
    expect(anxietyScore?.quote).toBe('This morning my chest was tight with dread and racing thoughts');
  });

  it('keeps quotes clean and distinct across all 6 EXAMPLE_DAYS', () => {
    for (const example of EXAMPLE_DAYS) {
      const result = analyzeJournal(example.text);
      assertCleanDistinctQuotes(result);
    }
  });
});

describe('psycholinguistic, 3D VAD, implicit imagery, and sarcasm suite', () => {
  const DANGLING_START = /^(of|end|in|at|to|for|from|with|until|up|down|out|off|alongside|and|but|though)\b/i;
  const DANGLING_END = /\b(before|after|until|from|to|of|for|with|in|on|at|the|a|an|will|would|bring|and|or|but)$/i;

  function assertDistinctNonDanglingQuotes(result: EmotionAnalysis): void {
    const seen = new Set<string>();
    for (const score of result.emotions) {
      if (!score.quote) continue;
      expect(score.quote).not.toMatch(DANGLING_START);
      expect(score.quote).not.toMatch(DANGLING_END);
      const key = score.quote.toLowerCase();
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  }

  it('infers authentic emotion blends from implicit zero-emotion-word literary scenes', () => {
    const coldTea = 'I sat by the window watching the rain streak the glass while my tea went cold.';
    const coldTeaRes = analyzeJournal(coldTea);
    assertValidAnalysis(coldTeaRes, coldTea);
    assertDistinctNonDanglingQuotes(coldTeaRes);
    expect(coldTeaRes.primary).toBe('melancholy');
    expect(coldTeaRes.valence).toBeLessThan(-0.2);
    expect(coldTeaRes.arousal).toBeLessThan(0.45);
    expect(coldTeaRes.emotions.some((e) => e.id === 'nostalgia')).toBe(true);

    const porchPie = 'We stayed on the porch passing around the last slice of pie while crickets sang.';
    const porchRes = analyzeJournal(porchPie);
    assertValidAnalysis(porchRes, porchPie);
    assertDistinctNonDanglingQuotes(porchRes);
    expect(['gratitude', 'calm', 'joy']).toContain(porchRes.primary);
    expect(porchRes.valence).toBeGreaterThan(0.35);

    const emails11pm = "Three emails landed at 11pm asking why the numbers still don't match.";
    const emailRes = analyzeJournal(emails11pm);
    assertValidAnalysis(emailRes, emails11pm);
    assertDistinctNonDanglingQuotes(emailRes);
    expect(['frustration', 'anxiety']).toContain(emailRes.primary);
    expect(emailRes.emotions.map((e) => e.id)).toEqual(expect.arrayContaining(['frustration', 'anxiety']));
    expect(emailRes.valence).toBeLessThan(-0.35);
    expect(emailRes.arousal).toBeGreaterThan(0.65);

    const openRoad = 'The highway opened up ahead of us as the sky turned rose gold over the ridge.';
    const roadRes = analyzeJournal(openRoad);
    assertValidAnalysis(roadRes, openRoad);
    assertDistinctNonDanglingQuotes(roadRes);
    expect(['wonder', 'hope']).toContain(roadRes.primary);
    expect(roadRes.emotions.map((e) => e.id)).toEqual(expect.arrayContaining(['wonder', 'hope']));
    expect(roadRes.valence).toBeGreaterThan(0.4);

    const finishDraft =
      'After three weeks of late nights I closed my laptop, saved the final draft, and leaned back in my chair.';
    const draftRes = analyzeJournal(finishDraft);
    assertValidAnalysis(draftRes, finishDraft);
    assertDistinctNonDanglingQuotes(draftRes);
    expect(['calm', 'joy']).toContain(draftRes.primary);
    expect(draftRes.emotions.some((e) => e.id === 'joy')).toBe(true);
    expect(draftRes.valence).toBeGreaterThan(0.35);
  });

  it('separates frustration, anxiety, and melancholy via 3D VAD Dominance and Scherer appraisal', () => {
    // 3D VAD geometry checks (NRC VAD / Mehrabian-Russell)
    expect(EMOTION_VAD.frustration.dominance).toBeGreaterThan(0.6);
    expect(EMOTION_VAD.anxiety.dominance).toBeLessThan(0.3);
    expect(EMOTION_VAD.melancholy.dominance).toBeLessThan(0.3);
    expect(EMOTION_VAD.wonder.dominance).toBeLessThan(EMOTION_VAD.joy.dominance - 0.3);

    const highDomNeg = computeVadResonance({ valence: -0.72, arousal: 0.8, dominance: 0.72 });
    expect(highDomNeg.frustration).toBeGreaterThan(highDomNeg.anxiety * 1.5);

    const lowDomHighAroNeg = computeVadResonance({ valence: -0.7, arousal: 0.84, dominance: 0.22 });
    expect(lowDomHighAroNeg.anxiety).toBeGreaterThan(lowDomHighAroNeg.frustration * 1.5);

    const lowDomLowAroNeg = computeVadResonance({ valence: -0.74, arousal: 0.18, dominance: 0.2 });
    expect(lowDomLowAroNeg.melancholy).toBeGreaterThan(lowDomLowAroNeg.anxiety * 1.5);

    // End-to-end dominance separation
    const frustText = 'They refused to listen, moved the goalposts again, and talked over me the whole meeting.';
    const anxText = 'What if everything unravels tomorrow and my palms start sweating while I brace for the worst?';
    const melText = 'My shoulders slumped as I stared at the wall in a dark room while my coffee went cold.';

    const frustRes = analyzeJournal(frustText);
    const anxRes = analyzeJournal(anxText);
    const melRes = analyzeJournal(melText);

    expect(frustRes.primary).toBe('frustration');
    expect(anxRes.primary).toBe('anxiety');
    expect(melRes.primary).toBe('melancholy');
    expect(melRes.emotions[0].headline).not.toBe('Rainy quietness');
    expect(anxRes.arousal).toBeGreaterThan(melRes.arousal + 0.35);
  });

  it('detects subtle sarcastic praise in friction contexts without misclassifying genuine praise', () => {
    const sarcasticBuild = 'Oh great, another broken build at 6pm, just what I needed.';
    const buildRes = analyzeJournal(sarcasticBuild);
    assertValidAnalysis(buildRes, sarcasticBuild);
    expect(buildRes.primary).toBe('frustration');
    expect(buildRes.emotions.some((e) => e.id === 'joy')).toBe(false);
    expect(buildRes.valence).toBeLessThan(-0.3);

    const sarcasticTraffic = 'Love it when traffic leaves us stuck for two hours, how lovely.';
    const trafficRes = analyzeJournal(sarcasticTraffic);
    assertValidAnalysis(trafficRes, sarcasticTraffic);
    expect(trafficRes.primary).toBe('frustration');
    expect(trafficRes.emotions.some((e) => e.id === 'joy')).toBe(false);

    const genuinePraise = 'Oh great, we got tickets to the concert and my best friend is coming too!';
    const genuineRes = analyzeJournal(genuinePraise);
    assertValidAnalysis(genuineRes, genuinePraise);
    expect(genuineRes.emotions.some((e) => e.id === 'frustration')).toBe(false);
    expect(genuineRes.valence).toBeGreaterThan(0.2);
  });

  it('resolves inflected literary prose via morphological lemmatizer and LIWC features', () => {
    expect(lemmatizeCandidates('unraveled')).toContain('unravel');
    expect(lemmatizeCandidates('glistening')).toContain('glisten');
    expect(lemmatizeCandidates('unclenched')).toContain('unclench');
    expect(lemmatizeCandidates('lingered')).toContain('linger');
    expect(lemmatizeCandidates('trembling')).toContain('tremble');

    const literary =
      'Watching the frost thaw across the glistening valley, my jaw unclenched and something inside me soared.';
    const res = analyzeJournal(literary);
    assertValidAnalysis(res, literary);
    assertDistinctNonDanglingQuotes(res);
    expect(res.valence).toBeGreaterThan(0.4);
    expect(res.emotions.length).toBeGreaterThanOrEqual(2);

    const liwcPlural = extractPsycholinguisticProfile(['we', 'stayed', 'together', 'on', 'our', 'porch']);
    const liwcSingular = extractPsycholinguisticProfile(['i', 'sat', 'alone', 'in', 'my', 'empty', 'room']);
    expect(liwcPlural.firstPersonPluralRate).toBeGreaterThan(liwcSingular.firstPersonPluralRate);
    expect(liwcSingular.firstPersonSingularRate).toBeGreaterThan(liwcPlural.firstPersonSingularRate);
    expect(liwcSingular.appraisalDominanceShift).toBeLessThan(0);
  });
});

describe('v3 experiential intelligence, benchmark scenarios, and ArtistCorrection', () => {
  it('1. respects strict chronological direction on reversed arc entries', () => {
    const anxToPeace = analyzeJournal('Anxious morning, peaceful evening.');
    const peaceToAnx = analyzeJournal('Peaceful morning, anxious evening.');

    assertValidAnalysis(anxToPeace, 'Anxious morning, peaceful evening.');
    assertValidAnalysis(peaceToAnx, 'Peaceful morning, anxious evening.');

    expect(anxToPeace.relationship).toBe('chronological-shift');
    expect(peaceToAnx.relationship).toBe('chronological-shift');
    expect(anxToPeace.arc[0].emotion).toBe('anxiety');
    expect(anxToPeace.arc[anxToPeace.arc.length - 1].emotion).toBe('calm');
    expect(peaceToAnx.arc[0].emotion).toBe('calm');
    expect(peaceToAnx.arc[peaceToAnx.arc.length - 1].emotion).toBe('anxiety');

    // Titles and reflections MUST strictly reflect opposite chronological directions
    expect(anxToPeace.title).not.toBe(peaceToAnx.title);
    expect(anxToPeace.reflection).not.toBe(peaceToAnx.reflection);
    expect(anxToPeace.title).toBe('Storm Clearing Into Stillness');
    expect(peaceToAnx.title).toBe('Stillness Gathering Into Storm');
  });

  it('2. never hallucinates frustration or anxiety on exhausted + relaxed entries', () => {
    const text = 'I am exhausted and relaxed at the same time.';
    const res = analyzeJournal(text);
    assertValidAnalysis(res, text);

    expect(res.emotions.some((e) => e.id === 'frustration')).toBe(false);
    expect(res.emotions.some((e) => e.id === 'anxiety')).toBe(false);
    expect(res.states).toContain('fatigue');
    expect(res.states).toContain('contentment');
    expect(res.relationship).toBe('coexisting-tension');
    expect(res.reflection.toLowerCase()).not.toContain('irritat');
    expect(res.reflection.toLowerCase()).not.toContain('frustrat');
  });

  it('3. differentiates the experience behind identical emotion words (reading alone vs holding newborn)', () => {
    const readingText = 'I spent a peaceful evening reading a book by myself.';
    const newbornText = 'I spent a peaceful evening holding my newborn daughter.';
    const reading = analyzeJournal(readingText);
    const newborn = analyzeJournal(newbornText);

    assertValidAnalysis(reading, readingText);
    assertValidAnalysis(newborn, newbornText);

    expect(reading.motifs).toContain('reading-solitude');
    expect(reading.dimensions.connection).toBeLessThan(0.35);
    expect(reading.suggestedComposition).toBe('solitude');

    expect(newborn.motifs).toContain('family-warmth');
    expect(newborn.dimensions.connection).toBeGreaterThan(0.75);
    expect(newborn.suggestedComposition).toBe('embrace');
    expect(newborn.title).not.toBe(reading.title);
  });

  it('4. preserves simultaneous conflicting emotions without dilution (graduation + missing father)', () => {
    const text = 'Today I graduated, and I wish my father had been alive to see it.';
    const res = analyzeJournal(text);
    assertValidAnalysis(res, text);

    expect(res.relationship).toBe('coexisting-tension');
    expect(res.dimensions.significance).toBeGreaterThanOrEqual(0.8);
    expect(res.dimensions.conflict).toBeGreaterThanOrEqual(0.7);
    expect(res.motifs).toContain('achievement-light');
    expect(res.motifs).toContain('missing-someone');

    const joyMoment = res.moments.find((m) => m.emotion === 'joy' && m.state === 'pride');
    const griefMoment = res.moments.find((m) => m.emotion === 'melancholy' && m.state === 'grief');
    expect(joyMoment).toBeDefined();
    expect(griefMoment).toBeDefined();
    expect(joyMoment!.intensity).toBeGreaterThanOrEqual(0.8);
    expect(griefMoment!.intensity).toBeGreaterThanOrEqual(0.8);
    expect(joyMoment!.weight).toBeGreaterThanOrEqual(0.4);
    expect(griefMoment!.weight).toBeGreaterThanOrEqual(0.4);
  });

  it('5. nails the Evening After Effort benchmark with chronological passage and zero invented irritation', () => {
    const text =
      'Since morning 9:00 a.m. I was working... I feel a bit exhausted and relaxed as well. I will probably head home now and spend time with family and read.';
    const res = analyzeJournal(text);
    assertValidAnalysis(res, text);

    expect(res.suggestedComposition).toBe('passage');
    expect(res.relationship).toBe('chronological-shift');
    expect(res.title).toBe('The Evening After Effort');
    expect(res.emotions.some((e) => e.id === 'frustration')).toBe(false);
    expect(res.emotions.some((e) => e.id === 'anxiety')).toBe(false);
    expect(res.motifs).toEqual(expect.arrayContaining(['work-rhythm', 'family-warmth', 'reading-solitude']));
    expect(res.states).toEqual(expect.arrayContaining(['fatigue', 'contentment']));
    expect(res.moments.length).toBe(3);
    expect(res.moments[0].motif).toBe('work-rhythm');
    expect(res.moments[1].state).toBe('fatigue');
    expect(res.moments[2].motif).toBe('family-warmth');
  });

  it('6. applies ArtistCorrection toneShift and emphasizedQuote cleanly', () => {
    const baseText =
      'Woke up with knots in my stomach before the presentation. Later everything clicked and I walked home breathing easy and quietly proud.';
    const base = analyzeJournal(baseText);

    const peaceful = analyzeJournal(baseText, { toneShift: 'more-peaceful' });
    assertValidAnalysis(peaceful, baseText);
    expect(peaceful.arousal).toBeLessThan(base.arousal);
    expect(peaceful.dimensions.conflict).toBeLessThanOrEqual(base.dimensions.conflict);

    const intense = analyzeJournal(baseText, { toneShift: 'more-intense' });
    assertValidAnalysis(intense, baseText);
    expect(intense.dimensions.intensity).toBeGreaterThanOrEqual(base.dimensions.intensity);

    const complicated = analyzeJournal(baseText, { toneShift: 'more-complicated' });
    assertValidAnalysis(complicated, baseText);
    expect(complicated.dimensions.conflict).toBeGreaterThanOrEqual(base.dimensions.conflict);

    const minimal = analyzeJournal(baseText, { toneShift: 'more-minimal' });
    assertValidAnalysis(minimal, baseText);
    expect(minimal.moments).toHaveLength(1);
    expect(['stillness', 'solitude']).toContain(minimal.suggestedComposition);

    const emphasized = analyzeJournal(baseText, {
      emphasizedQuote: 'Woke up with knots in my stomach before the presentation',
    });
    assertValidAnalysis(emphasized, baseText);
    expect(emphasized.moments[0].role).toBe('dominant');
    expect(emphasized.moments[0].emotion).toBe('anxiety');
    expect(emphasized.moments[0].weight).toBeGreaterThanOrEqual(0.58);
    expect(emphasized.moments[0].quote).toContain('knots in my stomach');
  });

  it('7. reaches all 12 structural compositions across contrasting human journal entries', () => {
    const compositionPrompts: Array<[CompositionId, string]> = [
      ['stillness', 'Deep rest today, just breathing slowly in a quiet room.'],
      ['horizon', 'Spent a calm, unhurried afternoon by the ocean watching soft waves roll in at complete peace.'],
      ['ascent', 'After months of building, everything feels promising and I am hopeful about turning a corner into a fresh start.'],
      ['descent', 'A heavy sorrow sat in my chest all evening, shoulders slumped in a dark room while my tea went cold.'],
      ['collision', 'We had a furious argument and I walked out angry and fed up with being talked over.'],
      ['embrace', 'I spent a peaceful evening holding my newborn daughter.'],
      ['solitude', 'I spent a peaceful evening reading a book by myself.'],
      ['eruption', 'Got the call that the residency came through! Heart racing in the best way, buzzing with excitement and thrilled!'],
      ['labyrinth', 'My mind keeps spiraling with knots in my stomach, paralyzed by uncertainty and overwhelmed by what if thoughts.'],
      ['passage', 'Anxious morning, peaceful evening.'],
      ['constellation', 'Stood in awe beneath a breathtaking night sky full of stars and luminous aurora.'],
      ['fracture', 'Everything shattered today when they broke my trust and we stopped speaking, leaving a clean rift.'],
    ];

    const reached = new Set<CompositionId>();
    for (const [expected, text] of compositionPrompts) {
      const res = analyzeJournal(text);
      assertValidAnalysis(res, text);
      expect(res.suggestedComposition).toBe(expected);
      reached.add(res.suggestedComposition);
    }
    expect(reached.size).toBe(12);
  });

  it('8. regression (#37): classifies betrayal/broken friendship as melancholy/frustration fracture without false gratitude/joy', () => {
    const text = 'The sudden betrayal split our friendship clean in two, leaving a sharp break nothing could bridge.';
    const res = analyzeJournal(text);
    assertValidAnalysis(res, text);

    expect(res.suggestedComposition).toBe('fracture');
    expect(['melancholy', 'frustration']).toContain(res.primary);
    expect(res.emotions.some((e) => e.id === 'gratitude')).toBe(false);
    expect(res.emotions.some((e) => e.id === 'joy')).toBe(false);
    expect(res.valence).toBeLessThan(-0.35);
  });

  it('9. regression (#37): classifies heavy sinking grief settling over an empty house as descent without false calm', () => {
    const text =
      'A heavy grief settled slowly over me all evening, sinking down like rain into cold soil while the house stayed empty.';
    const res = analyzeJournal(text);
    assertValidAnalysis(res, text);

    expect(res.primary).toBe('melancholy');
    expect(res.suggestedComposition).toBe('descent');
    expect(res.emotions.some((e) => e.id === 'calm')).toBe(false);
    expect(res.states).toContain('grief');
    expect(res.valence).toBeLessThan(-0.4);
  });

  it('10. regression (#37): classifies serene ocean horizon acceptance as horizon without false intimacy/embrace from "seasons"', () => {
    const text = 'I watched the flat ocean horizon slowly turn pale silver and accepted that some seasons simply pass.';
    const res = analyzeJournal(text);
    assertValidAnalysis(res, text);

    expect(res.primary).toBe('calm');
    expect(res.suggestedComposition).toBe('horizon');
    expect(res.states).not.toContain('intimacy');
    expect(res.dimensions.connection).toBeLessThan(0.55);
  });
});

describe('v4.2 affect-gated motifs, high-resolution bad days, and grounded closing questions (#62, #65)', () => {
  function assertDistinctMoments(result: EmotionAnalysis, sourceText: string, minMoments = 2): void {
    expect(result.moments.length).toBeGreaterThanOrEqual(minMoments);
    expect(result.moments.length).toBeLessThanOrEqual(3);
    const seenQuotes = new Set<string>();
    const seenHeadlines = new Set<string>();
    for (const m of result.moments) {
      expect(sourceText.includes(m.quote)).toBe(true);
      const qKey = m.quote.toLowerCase();
      const hKey = m.headline.toLowerCase();
      expect(seenQuotes.has(qKey)).toBe(false);
      expect(seenHeadlines.has(hKey)).toBe(false);
      seenQuotes.add(qKey);
      seenHeadlines.add(hKey);
    }
  }

  it('affect-gates library/reading cues so stalled library sessions map to interrupted-effort without cozy book questions', () => {
    const text = 'I sat in the library for four hours and got nothing done.';
    const res = analyzeJournal(text);
    assertValidAnalysis(res, text);
    assertDistinctMoments(res, text, 2);

    expect(res.primary).toBe('frustration');
    expect(res.motifs).not.toContain('reading-solitude');
    expect(res.motifs).toContain('interrupted-effort');
    expect(res.reflectiveQuestion).toBeDefined();
    expect(res.reflectiveQuestion!.toLowerCase()).not.toContain('pages');
    expect(res.reflectiveQuestion!.toLowerCase()).not.toContain('what line or quiet feeling');
    expect(res.reflectiveQuestion!.toLowerCase()).toContain('library');
  });

  it('surfaces 3 distinct moments on multi-clause angry bad days with ZERO fatigue words', () => {
    const scopeBusLibrary =
      'The client changed the entire scope ten minutes before the call, my manager threw me under the bus in front of everyone, and I sat in the library for four hours afterwards getting nothing done.';
    const res = analyzeJournal(scopeBusLibrary);
    assertValidAnalysis(res, scopeBusLibrary);
    assertDistinctMoments(res, scopeBusLibrary, 3);

    expect(res.primary).toBe('frustration');
    expect(res.motifs).not.toContain('reading-solitude');
    expect(res.motifs).toContain('interrupted-effort');
    expect(res.reflectiveQuestion).toBeDefined();
    expect(res.reflectiveQuestion!.toLowerCase()).not.toContain('pages');
    expect(res.reflectiveQuestion!.toLowerCase()).not.toContain('what line or quiet feeling');
    expect(res.reflectiveQuestion!.toLowerCase()).toMatch(/thrown under the bus|library|call/);

    const furiousArg =
      'We had a furious argument in the afternoon after they refused to listen, moved the goalposts again, and talked over me in front of the room. I walked out with my jaw clenched, completely fed up and irritated.';
    const argRes = analyzeJournal(furiousArg);
    assertValidAnalysis(argRes, furiousArg);
    assertDistinctMoments(argRes, furiousArg, 3);
    expect(argRes.suggestedComposition).toBe('collision');
    expect(argRes.reflectiveQuestion!.toLowerCase()).toContain('argument');
    expect(argRes.reflectiveQuestion!.toLowerCase()).not.toContain('what line or quiet feeling');
  });

  it('affect-gates family cues so family arguments never tag family-warmth or embrace', () => {
    const text = 'I argued with my family all evening and slammed the door.';
    const res = analyzeJournal(text);
    assertValidAnalysis(res, text);
    assertDistinctMoments(res, text, 2);

    expect(res.primary).toBe('frustration');
    expect(res.motifs).not.toContain('family-warmth');
    expect(res.suggestedComposition).not.toBe('embrace');
    expect(res.suggestedComposition).toBe('collision');
    expect(res.reflectiveQuestion!.toLowerCase()).toContain('family');
    expect(res.reflectiveQuestion!.toLowerCase()).not.toContain('what line or quiet feeling');
  });

  it('gives high-resolution 2-3 moments and entry-grounded questions across exasperation, anxiety, and lonely grief while preserving 1-moment stillness', () => {
    const pileup =
      'Everything kept breaking at work today. Endless circular meetings ate the morning, three hours of careful progress were wiped out by one careless mistake, and the commute home dragged on forever.';
    const pileupRes = analyzeJournal(pileup);
    assertValidAnalysis(pileupRes, pileup);
    assertDistinctMoments(pileupRes, pileup, 3);
    expect(pileupRes.reflectiveQuestion!.toLowerCase()).toMatch(/meetings|work|commute/);
    expect(pileupRes.reflectiveQuestion!.toLowerCase()).not.toContain('what line or quiet feeling');

    const spiral =
      'My mind kept spiraling all morning with knots in my stomach before the deadline. Every email felt urgent, my palms were sweating, and I could not stop rehearsing every single thing that might go wrong.';
    const spiralRes = analyzeJournal(spiral);
    assertValidAnalysis(spiralRes, spiral);
    assertDistinctMoments(spiralRes, spiral, 3);
    expect(spiralRes.primary).toBe('anxiety');
    expect(spiralRes.suggestedComposition).toBe('labyrinth');
    expect(spiralRes.reflectiveQuestion!.toLowerCase()).toMatch(/email|deadline|worry/);

    const heavyGrief =
      'A heavy grief settled slowly over me all evening, sinking down like rain into cold soil while the house stayed empty.';
    const griefRes = analyzeJournal(heavyGrief);
    assertValidAnalysis(griefRes, heavyGrief);
    assertDistinctMoments(griefRes, heavyGrief, 3);
    expect(griefRes.suggestedComposition).toBe('descent');
    expect(griefRes.reflectiveQuestion!.toLowerCase()).toContain('empty house');

    // Brief quiet/still entries keep serene 1-moment minimalism
    const briefStill = analyzeJournal('Quiet afternoon resting.');
    assertValidAnalysis(briefStill, 'Quiet afternoon resting.');
    expect(briefStill.moments).toHaveLength(1);
  });
});

describe('v5 affective architecture: sarcasm, negation, Cowen & Keltner states, OARS hedging (#66)', () => {
  it('detects multi-sentence deadpan sarcasm without leaking joy, excitement, or Bright anticipation', () => {
    const sarcastic =
      'Great. Another perfect day where everything went exactly as planned. Absolutely thrilled about the third meeting that could have been an email.';
    const res = analyzeJournal(sarcastic);
    assertValidAnalysis(res, sarcastic);

    expect(res.sarcasmDetected).toBe(true);
    expect(res.primary).toBe('frustration');
    expect(res.primaryState).toBe('exasperation');
    expect(res.valence).toBeLessThan(-0.35);
    expect(res.emotions.some((e) => e.id === 'joy' || e.id === 'excitement')).toBe(false);
    expect(res.title.toLowerCase()).not.toContain('bright anticipation');
    expect(res.reflection.toLowerCase()).not.toContain('light up');
    expect(res.moments.length).toBeGreaterThanOrEqual(2);
    for (const m of res.moments) {
      expect(m.state).toBe('exasperation');
      expect(m.headline.toLowerCase()).not.toContain('bright anticipation');
      expect(m.landingTone).toContain('exasperation');
      expect(sarcastic.includes(m.quote)).toBe(true);
    }
    expect(res.reflectiveQuestion).toBeDefined();
    expect(res.reflectiveQuestion!.toLowerCase()).toMatch(/meeting|email/);
  });

  it('preserves genuine warm enthusiasm without false sarcasm triggers', () => {
    const controls = [
      "What a radiant, sunlit morning! My best friend surprised me with warm croissants and we laughed until our ribs hurt walking through the park.",
      'Oh great, my sister finally landed safely and we are grabbing dinner!',
      "I'm excited because I got this incredible opportunity to present my project. A little nervous, though I really prepped for my demo and I think it's gonna go well.",
    ];
    for (const text of controls) {
      const res = analyzeJournal(text);
      assertValidAnalysis(res, text);
      expect(res.sarcasmDetected).toBe(false);
      expect(res.valence).toBeGreaterThan(0.15);
    }
  });

  it('handles multi-negation without false joy or gratitude', () => {
    const text = 'Not happy at all, nothing good happened, not grateful';
    const res = analyzeJournal(text);
    assertValidAnalysis(res, text);

    expect(res.primary).toBe('melancholy');
    expect(res.emotions.some((e) => e.id === 'joy')).toBe(false);
    expect(res.emotions.some((e) => e.id === 'gratitude')).toBe(false);
    expect(res.valence).toBeLessThan(-0.3);
  });

  it('separates all widened Cowen & Keltner experiential states (including anger vs exasperation)', () => {
    const ALL_22_STATES: ExperientialState[] = [
      'contentment', 'fatigue', 'ambivalence', 'grief', 'pride', 'relief',
      'anticipation', 'intimacy', 'loneliness', 'focus', 'overwhelm', 'awe',
      'tension', 'stillness', 'boredom', 'anger', 'exasperation', 'shame',
      'guilt', 'tenderness', 'disappointment', 'envy',
    ];
    for (const st of ALL_22_STATES) {
      expect(STATE_VAD[st]).toBeDefined();
      expect(STATE_VAD[st].valence).toBeGreaterThanOrEqual(-1);
      expect(STATE_VAD[st].valence).toBeLessThanOrEqual(1);
    }

    const stateProbes: Array<[ExperientialState, string]> = [
      ['anger', 'I am livid and seething after they yelled at me and slammed the door in my face.'],
      ['exasperation', 'Another pointless round of circular meetings where everything kept breaking and I am completely exasperated.'],
      ['shame', 'My face burned with humiliation after I froze in front of everyone, so ashamed I wanted to disappear.'],
      ['guilt', 'I feel awful and guilty for missing her birthday; it was all my fault and I owe her a real apology.'],
      ['pride', 'I finally published my first book today and I am genuinely proud of myself for seeing it through.'],
      ['loneliness', 'Nobody called or texted all weekend and the empty apartment made me feel completely lonely and isolated.'],
      ['boredom', 'Staring at the clock through another monotonous afternoon with nothing interesting to do, completely bored and listless.'],
      ['relief', 'The test results came back clear and I let out a huge sigh of relief, shoulders finally dropping.'],
      ['tenderness', 'I tucked my daughter in, softly kissed her forehead, and held her little hand with quiet tenderness.'],
      ['disappointment', 'I did not get the job I interviewed for and felt deeply disappointed and deflated when the email arrived.'],
      ['envy', 'Watching my coworker get the promotion I wanted stung with envy and I hated comparing myself to them.'],
    ];

    for (const [expectedState, text] of stateProbes) {
      const res = analyzeJournal(text);
      assertValidAnalysis(res, text);
      expect(res.primaryState).toBe(expectedState);
    }

    // Anger vs exasperation must map to distinct states
    const angerRes = analyzeJournal(stateProbes[0][1]);
    const exaspRes = analyzeJournal(stateProbes[1][1]);
    expect(angerRes.primaryState).toBe('anger');
    expect(exaspRes.primaryState).toBe('exasperation');
    expect(angerRes.primaryState).not.toBe(exaspRes.primaryState);
  });

  it('calibrates lower confidence and uses OARS hedged reflections on brief or ambiguous entries', () => {
    const HEDGED_PREFIX = /^(?:this reads like|it sounds like|there seems to be|if i am reading)/i;
    const thinInputs = ['Fine I guess.', 'Long day.', 'Kind of tired.', 'Maybe a little off today.'];
    for (const input of thinInputs) {
      const res = analyzeJournal(input);
      assertValidAnalysis(res, input);
      expect(res.confidence!).toBeLessThan(0.65);
      expect(res.reflection).toMatch(HEDGED_PREFIX);
    }

    // Neutral setting nouns (office, desk, library, meeting, email, commute) must not inflate positivity
    const neutralSetting = 'Sat at my desk in the office checking email after the morning commute.';
    const neutralRes = analyzeJournal(neutralSetting);
    assertValidAnalysis(neutralRes, neutralSetting);
    expect(neutralRes.emotions.some((e) => e.id === 'joy' || e.id === 'gratitude' || e.id === 'excitement')).toBe(false);
    expect(neutralRes.confidence!).toBeLessThan(0.65);
  });

  it('regression (#77): classifies unfulfilled-hope letdowns as disappointment rather than optimistic anticipation', () => {
    const apartmentLetdown =
      'We did not get the apartment we hoped for. It was a quiet letdown after picturing our furniture in those rooms.';
    const aptRes = analyzeJournal(apartmentLetdown);
    assertValidAnalysis(aptRes, apartmentLetdown);
    expect(aptRes.primary).toBe('melancholy');
    expect(aptRes.primaryState).toBe('disappointment');
    expect(aptRes.suggestedComposition).toBe('descent');
    expect(aptRes.emotions.some((e) => e.id === 'hope')).toBe(false);
    expect(aptRes.valence).toBeLessThan(-0.35);
    expect(aptRes.moments.length).toBeGreaterThanOrEqual(2);
    expect(aptRes.moments.every((m) => m.state === 'disappointment')).toBe(true);
    expect(aptRes.reflectiveQuestion?.toLowerCase()).toContain('apartment');

    const fellThrough = 'The offer fell through even though we were really hoping it would happen.';
    const fellRes = analyzeJournal(fellThrough);
    assertValidAnalysis(fellRes, fellThrough);
    expect(fellRes.primary).toBe('melancholy');
    expect(fellRes.primaryState).toBe('disappointment');
    expect(fellRes.emotions.some((e) => e.id === 'hope')).toBe(false);
    expect(fellRes.valence).toBeLessThan(-0.3);
  });

  it('regression (#77): gives multi-moment boredom entries flat monotonous copy without melancholy ache prose', () => {
    const ceilingBoredom =
      'Nothing happened all afternoon. Stared at the ceiling waiting for the clock to move, completely bored and disengaged.';
    const res = analyzeJournal(ceilingBoredom);
    assertValidAnalysis(res, ceilingBoredom);
    expect(res.primaryState).toBe('boredom');
    expect(res.suggestedComposition).toBe('horizon');
    expect(res.moments.length).toBeGreaterThanOrEqual(2);
    for (const m of res.moments) {
      expect(m.state).toBe('boredom');
      expect(m.explanation.toLowerCase()).not.toContain('ache');
      expect(m.headline.toLowerCase()).not.toContain('initial weight');
      expect(m.headline.toLowerCase()).not.toContain('heaviness lingering');
    }
  });
});

describe('v5.1 / v5.2 multi-sentence arc, short distress, for-good, bleak fallback, tone controls, quote truncation, and 30k perf (#83, #86)', () => {
  const BANNED_CALM_BLEAK = /\b(calm|quiet|serene|unhurried|peaceful)\b|luminous rest|breathing room/i;

  it('captures full 6-sentence arc across opening, middle inflection, and late closing sentences with unified question', () => {
    const text =
      'Woke up late and rushed through a chaotic, anxious morning trying to catch up on missed messages. At noon the client pushed back hard on our proposal and my frustration flared up immediately. After lunch I stepped outside for a quiet walk in the rain to clear my head. Mid afternoon my old college friend unexpectedly called and we laughed about the old days. By early evening the proposal finally got approved and a huge wave of relief hit me. Tonight I am sitting on the balcony feeling deeply grateful and settled.';
    const res = analyzeJournal(text);
    assertValidAnalysis(res, text);

    expect(res.moments).toHaveLength(3);
    expect(res.moments[0].position).toBeLessThan(0.35);
    expect(res.moments[1].position).toBeGreaterThanOrEqual(0.25);
    expect(res.moments[1].position).toBeLessThanOrEqual(0.75);
    expect(res.moments[2].position).toBeGreaterThan(0.65);

    const quotes = new Set(res.moments.map((m) => m.quote.toLowerCase()));
    const headlines = new Set(res.moments.map((m) => m.headline.toLowerCase()));
    const explanations = new Set(res.moments.map((m) => m.explanation.toLowerCase()));
    expect(quotes.size).toBe(3);
    expect(headlines.size).toBe(3);
    expect(explanations.size).toBe(3);

    // Closing prompt directly bridges the surfaced opening & closing beats
    expect(res.reflectiveQuestion!.toLowerCase()).toContain(res.moments[0].headline.toLowerCase());
    expect(res.reflectiveQuestion!.toLowerCase()).toContain(res.moments[2].headline.toLowerCase());
  });

  it('FIX #1 (#86): never reads "for good" as joy while keeping genuine positive "good" collocations intact', () => {
    const quit = 'I wanted to quit trading for good.';
    const res = analyzeJournal(quit);
    assertValidAnalysis(res, quit);

    expect(res.emotions.some((e) => e.id === 'joy')).toBe(false);
    expect(res.emotions.some((e) => e.headline.toLowerCase().includes('quiet gladness'))).toBe(false);
    expect(res.moments.some((m) => m.headline.toLowerCase().includes('quiet gladness'))).toBe(false);
    expect(res.valence).toBeLessThan(-0.3);
    expect(res.title).not.toMatch(BANNED_CALM_BLEAK);
    expect(res.reflection).not.toMatch(BANNED_CALM_BLEAK);

    const positiveGood = 'We had such a good time sharing good news with good friends today!';
    const posRes = analyzeJournal(positiveGood);
    assertValidAnalysis(posRes, positiveGood);
    expect(posRes.valence).toBeGreaterThan(0.35);
    expect(posRes.emotions.some((e) => e.id === 'joy' || e.id === 'gratitude')).toBe(true);
  });

  it('FIX #3 (#86) & #83: handles bleak waste days, short distress ("fix me"), and short unmatched entries without calm/peaceful leakage or duplication', () => {
    // 1. Bleak waste day
    const bleak = 'Nothing good happened today. It was all a waste.';
    const bleakRes = analyzeJournal(bleak);
    assertValidAnalysis(bleakRes, bleak);
    expect(bleakRes.valence).toBeLessThan(-0.35);
    expect(bleakRes.primaryState).toBe('disappointment');
    expect(bleakRes.title).not.toMatch(BANNED_CALM_BLEAK);
    expect(bleakRes.reflection).not.toMatch(BANNED_CALM_BLEAK);
    for (const m of bleakRes.moments) {
      expect(m.headline).not.toMatch(BANNED_CALM_BLEAK);
      expect(m.explanation).not.toMatch(BANNED_CALM_BLEAK);
    }

    // 2. Short acute distress ("fix me", "i'm broken", "not okay", "falling apart", "too much")
    for (const phrase of ['fix me', "i'm broken", 'not okay', 'falling apart', 'too much']) {
      const res = analyzeJournal(phrase);
      assertValidAnalysis(res, phrase);
      expect(res.valence).toBeLessThan(-0.35);
      expect(['overwhelm', 'grief', 'tension']).toContain(res.primaryState);
      expect(res.title).not.toMatch(BANNED_CALM_BLEAK);
      expect(res.reflection).not.toMatch(BANNED_CALM_BLEAK);
      expect(res.moments[0].headline).not.toMatch(BANNED_CALM_BLEAK);
      expect(res.moments[0].explanation).not.toMatch(BANNED_CALM_BLEAK);
      expect(res.moments[0].explanation).not.toBe(res.reflection);
    }

    // 3. Short unmatched / ambiguous inputs ("hmm", "idk", "just a day", "...")
    for (const phrase of ['hmm', 'idk', 'just a day', '...']) {
      const res = analyzeJournal(phrase);
      assertValidAnalysis(res, phrase);
      expect(res.primaryState).toBe('ambivalence');
      expect(res.confidence!).toBeLessThanOrEqual(0.3);
      expect(res.valence).toBeLessThanOrEqual(0);
      expect(res.title).not.toMatch(BANNED_CALM_BLEAK);
      expect(res.reflection).not.toMatch(BANNED_CALM_BLEAK);
      expect(res.moments[0].headline).not.toMatch(BANNED_CALM_BLEAK);
      expect(res.moments[0].explanation).not.toMatch(BANNED_CALM_BLEAK);
      expect(res.moments[0].explanation).not.toBe(res.reflection);
    }
  });

  it('FIX #2 (#86): all 4 toneShift controls update reflection prose and dimensions across calm, gratitude, and active entries', () => {
    const entries = [
      'Spent a calm afternoon watching soft clouds drift over the garden.',
      'Deeply grateful for my sister bringing homemade soup when I was under the weather.',
      'Woke up nervous before the review, though things smoothed out by evening.',
    ];
    for (const text of entries) {
      const base = analyzeJournal(text);
      for (const toneShift of ['more-peaceful', 'more-intense', 'more-complicated', 'more-minimal'] as const) {
        const mod = analyzeJournal(text, { toneShift });
        assertValidAnalysis(mod, text);
        expect(mod.reflection).not.toBe(base.reflection);
        if (toneShift === 'more-intense') {
          expect(mod.dimensions.intensity).toBeGreaterThanOrEqual(0.78);
        }
        if (toneShift === 'more-complicated') {
          expect(mod.dimensions.conflict).toBeGreaterThanOrEqual(0.65);
          expect(mod.moments.length).toBeGreaterThanOrEqual(2);
        }
        if (toneShift === 'more-minimal') {
          expect(mod.moments).toHaveLength(1);
        }
      }
    }
  });

  it('FIX #5 & #6 (#86): cleanly truncates long quotes on word boundaries with ellipsis, preserves abbreviations in splitSentences, and analyzes 30k chars under 500ms', () => {
    const runOn =
      'The review meeting went badly and I could not make my case because everyone kept interrupting with contradictory requests while my hands shaking and sat under the table waiting for the hour to end before anyone listened.';
    const cut = truncateQuoteCleanly(runOn, 90);
    expect(cut.endsWith('...')).toBe(true);
    const cutBase = cut.slice(0, -3);
    expect(runOn.includes(cutBase)).toBe(true);
    // Must not cut mid-word: next char in source after cutBase must be whitespace or punctuation
    const endPos = runOn.indexOf(cutBase) + cutBase.length;
    expect(endPos === runOn.length || /[\s,.;:!?]/.test(runOn[endPos])).toBe(true);

    // 2000+ char multi-paragraph run-on entry
    const long2000 = `${runOn} `.repeat(10);
    const r2000 = analyzeJournal(long2000);
    assertValidAnalysis(r2000, long2000);
    for (const m of r2000.moments) {
      if (m.quote.endsWith('...')) {
        const base = m.quote.slice(0, -3);
        const idx = long2000.indexOf(base);
        expect(idx).toBeGreaterThanOrEqual(0);
        const after = long2000[idx + base.length];
        expect(after === undefined || /[\s,.;:!?]/.test(after)).toBe(true);
      }
    }

    // Abbreviation-safe splitSentences
    const sents = splitSentences(
      'Since morning 9:00 a.m. I was working with Dr. Smith on version 3.5. By 6:30 p.m. Mr. Lee approved it.'
    );
    expect(sents).toHaveLength(2);
    expect(sents[0]).toBe('Since morning 9:00 a.m. I was working with Dr. Smith on version 3.5.');
    expect(sents[1]).toBe('By 6:30 p.m. Mr. Lee approved it.');

    // 30,000-character speed budget (< 500ms)
    const long30k = `${runOn} `.repeat(150);
    expect(long30k.length).toBeGreaterThan(30000);
    const t0 = performance.now();
    const r30k = analyzeJournal(long30k);
    const elapsed = performance.now() - t0;
    expect(elapsed).toBeLessThan(500);
    assertValidAnalysis(r30k, long30k);
  });
});

describe('v6 real-world 10-entry interpretation suite, evidence integrity, reflection layer, and opt-in Gemini hydration (#97, #101)', () => {
  it('passes all 10 real-world user testing table entries 100% locally with zero API key', () => {
    // 1. Anxious morning -> calm/relieved evening (HARD INVARIANT: zero anxious quote on gladness!)
    const e1Text = 'I woke up anxious and afraid. By evening I felt calm and relieved.';
    const e1 = analyzeJournal(e1Text);
    assertValidAnalysis(e1, e1Text);
    expect(e1.relationship).toBe('chronological-shift');
    expect(e1.arc[0].emotion).toBe('anxiety');
    expect(e1.arc[e1.arc.length - 1].emotion).toBe('calm');
    for (const m of e1.moments) {
      if (['joy', 'calm', 'gratitude', 'hope'].includes(m.emotion)) {
        expect(m.quote.toLowerCase()).not.toContain('anxious and afraid');
      }
    }

    // 2. Reversed: calm/relieved morning -> anxious/afraid evening
    const e2Text = 'I woke up calm and relieved. By evening I felt anxious and afraid.';
    const e2 = analyzeJournal(e2Text);
    assertValidAnalysis(e2, e2Text);
    expect(e2.relationship).toBe('chronological-shift');
    expect(e2.primary).toBe('anxiety');
    expect(e2.primaryState).toBe('tension');
    expect(e2.arc[0].emotion).toBe('calm');
    expect(e2.arc[e2.arc.length - 1].emotion).toBe('anxiety');

    // 3. Negated sadness & loneliness + chosen solitude
    const e3Text = 'I am not sad. I am not lonely. I feel perfectly content spending the evening alone.';
    const e3 = analyzeJournal(e3Text);
    assertValidAnalysis(e3, e3Text);
    expect(e3.primary).toBe('calm');
    expect(e3.primaryState).toBe('contentment');
    expect(e3.valence).toBeGreaterThan(0.35);
    expect(e3.emotions.some((e) => e.id === 'melancholy')).toBe(false);
    expect(e3.states).not.toContain('loneliness');

    // 4. Ordinary errands -> needsClarification true with specific prompt
    const e4Text = 'Bought milk. Did laundry. Took the bus home.';
    const e4 = analyzeJournal(e4Text);
    assertValidAnalysis(e4, e4Text);
    expect(e4.needsClarification).toBe(true);
    expect(e4.clarificationPrompt?.trim().endsWith('?')).toBe(true);
    expect(e4.primaryState).toBe('ambivalence');
    expect(e4.confidence!).toBeLessThanOrEqual(0.34);

    // 5. Implicit bereavement & ritual absence (two cups / Dad died / put one back)
    const e5Text = 'I set out two cups for tea again. It has been six months since Dad died. I put one back in the cupboard.';
    const e5 = analyzeJournal(e5Text);
    assertValidAnalysis(e5, e5Text);
    expect(e5.primary).toBe('melancholy');
    expect(e5.primaryState).toBe('grief');
    expect(e5.motifs).toContain('missing-someone');
    expect(e5.needsClarification).toBe(false);
    expect(e5.emotionalCenter).toBe('I put one back in the cupboard');
    expect(e5.valence).toBeLessThan(-0.35);
    expect(e5.moments.every((m) => m.source === 'inferred')).toBe(true);

    // 6. Simultaneous thrilled + heartbroken (NEVER sequential "Turning Toward", ZERO invented laughter!)
    const e6Text = 'I am thrilled my sister got the job abroad. I am heartbroken that she is leaving. Both feelings are here at once.';
    const e6 = analyzeJournal(e6Text);
    assertValidAnalysis(e6, e6Text);
    expect(e6.relationship).toBe('coexisting-tension');
    expect(e6.title.toLowerCase()).not.toContain('turning toward');
    const allE6Copy = [e6.title, e6.reflection, ...e6.moments.flatMap((m) => [m.headline, m.explanation])].join(' ').toLowerCase();
    expect(allE6Copy).not.toContain('shared laughter');
    expect(allE6Copy).not.toContain('could not wait to share');
    expect(e6.moments.some((m) => m.state === 'grief')).toBe(true);
    expect(e6.moments.some((m) => m.emotion === 'excitement')).toBe(true);

    // 7. Sarcasm ("Fantastic. ... Best day ever.") -> ZERO literal joy/excitement/nostalgia
    const e7Text = 'Fantastic. Missed my train, spilled coffee on my shirt and got rejected again. Best day ever.';
    const e7 = analyzeJournal(e7Text);
    assertValidAnalysis(e7, e7Text);
    expect(e7.sarcasmDetected).toBe(true);
    expect(e7.primaryState).toBe('exasperation');
    expect(e7.emotions.some((e) => e.id === 'joy' || e.id === 'excitement' || e.id === 'nostalgia')).toBe(false);
    expect(e7.valence).toBeLessThan(-0.4);
    expect(e7.reflectiveQuestion!.toLowerCase()).not.toContain('your train');

    // 8. Hinglish / Romanized Hindi tension -> familial relief
    const e8Text = 'Aaj bahut tension thi. Phir Maa ke saath chai pi aur dil halka ho gaya.';
    const e8 = analyzeJournal(e8Text);
    assertValidAnalysis(e8, e8Text);
    expect(e8.relationship).toBe('chronological-shift');
    expect(e8.arc[0].emotion).toBe('anxiety');
    expect(e8.arc[e8.arc.length - 1].emotion).toBe('calm');
    expect(e8.states).toContain('relief');
    expect(e8.states).toContain('tenderness');
    expect(e8.motifs).toContain('family-warmth');

    // 9. Implicit quiet accomplishment + feeling seen (piano + Mum listening + She clapped)
    const e9Text = 'I finally played the whole piece on the piano without stopping. Mum was listening from the kitchen. She clapped.';
    const e9 = analyzeJournal(e9Text);
    assertValidAnalysis(e9, e9Text);
    expect(e9.relationship).toBe('culmination');
    expect(e9.primaryState).toBe('pride');
    expect(e9.states).toContain('tenderness');
    expect(e9.suggestedComposition).toBe('ascent');
    expect(e9.emotionalCenter).toBe('She clapped');
    expect(e9.needsClarification).toBe(false);
    expect(e9.valence).toBeGreaterThan(0.45);
    expect(e9.moments.every((m) => m.source === 'inferred')).toBe(true);

    // 10. Brief direct anger
    const e10Text = 'I am furious.';
    const e10 = analyzeJournal(e10Text);
    assertValidAnalysis(e10, e10Text);
    expect(e10.primary).toBe('frustration');
    expect(e10.primaryState).toBe('anger');
    expect(e10.suggestedComposition).toBe('collision');
    expect(e10.valence).toBeLessThan(-0.4);
    expect(e10.title.toLowerCase()).not.toContain('friction');
    expect(e10.reflectiveQuestion!.toLowerCase()).toContain('anger');
    expect(e10.reflectiveQuestion!.toLowerCase()).not.toContain('exasperation');
  });

  it('honors ArtistCorrection.emphasizedFeeling ("She clapped." -> Loved/Proud) and clarificationNote on errands', () => {
    const pianoText = 'I finally played the whole piece on the piano without stopping. Mum was listening from the kitchen. She clapped.';
    const loved = analyzeJournal(pianoText, { emphasizedQuote: 'She clapped.', emphasizedFeeling: 'tenderness' });
    assertValidAnalysis(loved, pianoText);
    expect(loved.primary).toBe('gratitude');
    expect(loved.primaryState).toBe('tenderness');
    expect(loved.suggestedComposition).toBe('embrace');
    expect(loved.emotionalCenter).toBe('She clapped');
    expect(loved.moments[0].role).toBe('dominant');
    expect(loved.moments[0].weight).toBeGreaterThanOrEqual(0.6);

    const errands = 'Bought milk. Did laundry. Took the bus home.';
    const clarified = analyzeJournal(errands, {
      clarificationNote: 'Honestly I felt quietly proud of getting through everything today.',
    });
    assertValidAnalysis(clarified, errands);
    expect(clarified.needsClarification).toBe(false);
    expect(clarified.primaryState).toBe('pride');
    expect(clarified.valence).toBeGreaterThan(0.3);
  });

  it('appendReflectionLayer (#101) preserves original seed and moments while appending an isReflectionLayer glaze', () => {
    const baseText = 'I set out two cups for tea again. It has been six months since Dad died. I put one back in the cupboard.';
    const base = analyzeJournal(baseText);
    const answer = 'Even though I miss him deeply, I am grateful we had so many warm mornings together.';
    const layered = appendReflectionLayer(base, answer);

    expect(layered.seed).toBe(base.seed);
    expect(layered.moments.length).toBe(base.moments.length + 1);
    expect(layered.moments.length).toBeLessThanOrEqual(4);
    const weightSum = layered.moments.reduce((s, m) => s + m.weight, 0);
    expect(weightSum).toBeCloseTo(1, 3);

    const added = layered.moments[layered.moments.length - 1];
    expect(added.id).toBe('moment-reflection');
    expect(added.role).toBe('accent');
    expect(added.isReflectionLayer).toBe(true);
    expect(added.quote).toContain('grateful');
    expect(added.headline).not.toMatch(/[\u2014\u2013]/);
    expect(added.explanation).not.toMatch(/[\u2014\u2013]/);

    // Updating the reflection answer replaces the prior reflection layer rather than stacking duplicates
    const revised = appendReflectionLayer(layered, 'Now I feel a little calmer after writing it out.');
    expect(revised.moments.filter((m) => m.isReflectionLayer)).toHaveLength(1);
    expect(revised.seed).toBe(base.seed);
  });

  it('hydrates and validates opt-in Gemini JSON payloads cleanly without making live network calls', async () => {
    const text = 'I finally played the whole piece on the piano without stopping. Mum was listening from the kitchen. She clapped.';
    const local = analyzeJournal(text);

    expect(GEMINI_MODEL).toBe('gemini-2.5-flash');
    expect(buildGeminiPrompt(text)).toContain('She clapped.');

    const hydrated = hydrateGeminiAnalysis(
      {
        primary: 'joy',
        primaryState: 'pride',
        states: ['pride', 'tenderness', 'not-a-real-state'],
        relationship: 'culmination',
        suggestedComposition: 'ascent',
        motifs: ['achievement-light', 'family-warmth'],
        valence: 1.5, // out of range -> clamped to 1
        arousal: 0.52,
        complexity: 0.48,
        confidence: 0.91,
        sarcasmDetected: false,
        emotionalCenter: 'She clapped',
        title: 'Warm Gold — After the Last Note', // em-dash -> stripped!
        reflection: 'This reads like quiet pride — crowned by warmth.',
        reflectiveQuestion: 'What felt most vivid when you heard her clap?',
        dimensions: { energy: 0.6, intensity: 0.78, control: 0.8, connection: 0.84, clarity: 0.82, conflict: 0.1, pace: 0.42, resolution: 0.9, significance: 0.85 },
        moments: [
          {
            emotion: 'joy',
            state: 'pride',
            position: 0.1,
            weight: 0.55,
            intensity: 0.8,
            headline: 'Finishing without stopping',
            explanation: 'This reads like earned pride in seeing the whole piece through.',
            quote: 'I finally played the whole piece on the piano without stopping',
            source: 'inferred',
          },
          {
            emotion: 'gratitude',
            state: 'tenderness',
            position: 0.95,
            weight: 0.45,
            intensity: 0.85,
            headline: 'Warmth of being heard',
            explanation: 'It sounds like her applause made the milestone feel deeply shared.',
            quote: 'She clapped',
            source: 'inferred',
          },
        ],
      },
      text,
      local
    );

    assertValidAnalysis(hydrated, text);
    expect(hydrated.interpretationSource).toBe('gemini');
    expect(hydrated.seed).toBe(local.seed);
    expect(hydrated.valence).toBeLessThanOrEqual(1);
    expect(hydrated.title).not.toMatch(/[\u2014\u2013]/);
    expect(hydrated.reflection).not.toMatch(/[\u2014\u2013]/);
    expect(hydrated.states).not.toContain('not-a-real-state' as never);

    // Mocked fetch flow + auth error handling
    const mockFetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      primary: 'gratitude',
                      primaryState: 'tenderness',
                      states: ['tenderness', 'pride'],
                      relationship: 'culmination',
                      suggestedComposition: 'embrace',
                      title: 'Held in Warm Applause',
                      reflection: 'This reads like tender pride after being quietly heard by someone who matters.',
                      reflectiveQuestion: 'What stayed warmest about hearing her clap?',
                      moments: [
                        {
                          emotion: 'gratitude',
                          state: 'tenderness',
                          position: 0.9,
                          weight: 1,
                          intensity: 0.84,
                          headline: 'Quiet applause',
                          explanation: 'Her applause made the effort feel deeply seen.',
                          quote: 'She clapped',
                          source: 'inferred',
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );

    const viaMock = await analyzeJournalWithGemini(text, 'fake-test-key', undefined, mockFetch as unknown as typeof fetch);
    assertValidAnalysis(viaMock, text);
    expect(viaMock.interpretationSource).toBe('gemini');
    expect(viaMock.primaryState).toBe('tenderness');

    await expect(analyzeJournalWithGemini(text, '')).rejects.toThrow(/API key/i);
    const failFetch = async () => new Response('Unauthorized', { status: 401 });
    await expect(
      analyzeJournalWithGemini(text, 'bad-key', undefined, failFetch as unknown as typeof fetch)
    ).rejects.toThrow(/HTTP 401/);
  });
});


