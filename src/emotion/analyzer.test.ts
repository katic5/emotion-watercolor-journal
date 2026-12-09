import { describe, expect, it } from 'vitest';
import { analyzeJournal, EMOTION_LABELS } from './analyzer';
import { EXAMPLE_DAYS } from './examples';
import {
  EMOTION_VAD,
  computeVadResonance,
  extractPsycholinguisticProfile,
  lemmatizeCandidates,
} from './psycholinguistics';
import type { CompositionId, EmotionAnalysis, EmotionId } from './types';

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
      expect(sourceText.includes(score.quote)).toBe(true);
      expect(score.quote.trim().length).toBeGreaterThanOrEqual(3);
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
  for (const m of result.moments) {
    expect(m.headline).not.toMatch(/[\u2014\u2013]/);
    expect(m.explanation).not.toMatch(/[\u2014\u2013]/);
    expect(m.position).toBeGreaterThanOrEqual(0);
    expect(m.position).toBeLessThanOrEqual(1);
    expect(m.intensity).toBeGreaterThan(0);
    expect(m.intensity).toBeLessThanOrEqual(1);
  }
  if (result.reflectiveQuestion !== undefined) {
    expect(result.reflectiveQuestion).not.toMatch(/[\u2014\u2013]/);
    expect(result.reflectiveQuestion.trim().endsWith('?')).toBe(true);
  }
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


