export type EmotionId =
  | 'joy'
  | 'excitement'
  | 'calm'
  | 'gratitude'
  | 'hope'
  | 'nostalgia'
  | 'melancholy'
  | 'anxiety'
  | 'frustration'
  | 'wonder';

export type ExperientialState =
  | 'anger'
  | 'shame'
  | 'guilt'
  | 'pride'
  | 'loneliness'
  | 'boredom'
  | 'relief'
  | 'tenderness'
  | 'disappointment'
  | 'envy'
  | 'exasperation'
  | 'contentment'
  | 'fatigue'
  | 'ambivalence'
  | 'grief'
  | 'anticipation'
  | 'intimacy'
  | 'focus'
  | 'overwhelm'
  | 'awe'
  | 'tension'
  | 'stillness';

export type LifeMotifId =
  | 'work-rhythm'
  | 'family-warmth'
  | 'reading-solitude'
  | 'missing-someone'
  | 'decision-fork'
  | 'love-intertwine'
  | 'interrupted-effort'
  | 'recovery-return'
  | 'uncertainty-mist'
  | 'achievement-light';

export type EmotionalRelationship =
  | 'singular-focus'
  | 'harmonic-resonance'
  | 'chronological-shift'
  | 'coexisting-tension'
  | 'culmination'
  | 'interrupted';

export type CompositionId =
  | 'horizon'
  | 'ascent'
  | 'descent'
  | 'collision'
  | 'embrace'
  | 'solitude'
  | 'eruption'
  | 'labyrinth'
  | 'passage'
  | 'constellation'
  | 'fracture'
  | 'stillness';

export interface ExperienceDimensions {
  energy: number;       // 0..1 (depleted/hushed -> kinetic drive)
  intensity: number;    // 0..1 (whisper-mild -> profound)
  control: number;      // 0..1 (helpless/swept along -> grounded agency)
  connection: number;   // 0..1 (deep solitude -> intimate/communal)
  clarity: number;      // 0..1 (foggy/uncertain -> lucid)
  conflict: number;     // 0..1 (unified -> sharp inner/outer tension)
  pace: number;         // 0..1 (unhurried -> hurried/frantic)
  resolution: number;   // 0..1 (unresolved/open -> settled/released)
  significance: number; // 0..1 (ordinary quiet -> milestone/life-shaping)
}

export interface ExperienceMoment {
  id: string;
  role: 'dominant' | 'supporting' | 'accent';
  position: number;         // 0..1 chronological position in entry
  emotion: EmotionId;
  state: ExperientialState;
  motif?: LifeMotifId;
  weight: number;           // Normalized 0..1 across returned moments (sum to 1)
  intensity: number;        // Raw strength 0..1
  headline: string;         // Nuanced contextual title, NO em-dashes
  explanation: string;      // Grounded OARS 1-sentence reflection, NO em-dashes
  quote: string;            // Verbatim excerpt from user's text
  confidence?: number;      // 0..1 calibrated reading confidence
  eventSummary?: string;    // Plain description of what happened in that clause
  landingTone?: string;     // Plain description of how it landed emotionally
  source?: 'explicit' | 'inferred'; // Whether the feeling was stated explicitly or inferred from scene/actions
  isReflectionLayer?: boolean;      // True when appended as a follow-up reflection glaze layer
}

export interface ArtistCorrection {
  toneShift?: 'more-peaceful' | 'more-intense' | 'more-complicated' | 'more-minimal';
  emphasizedQuote?: string;
  emphasizedFeeling?: ExperientialState;
  clarificationNote?: string;
}

export interface EmotionScore {
  id: EmotionId;
  label: string;         // Core emotion display name, e.g. "Excitement"
  weight: number;        // Normalized 0..1 (sum to 1)
  intensity: number;     // Raw strength 0..1
  headline: string;      // Nuanced contextual feeling title, e.g. "Bright anticipation"
  explanation: string;   // Grounded OARS 1-sentence reflection (NO em-dashes)
  quote?: string;        // Exact short verbatim excerpt/clause extracted directly from the user's input text
}

export interface ArcPoint {
  position: number;    // 0..1 along the entry (start -> end)
  emotion: EmotionId;
  valence: number;     // -1..1
  arousal: number;     // 0..1
}

export interface EmotionAnalysis {
  primary: EmotionId;
  emotions: EmotionScore[]; // 1 to 4 emotions sorted descending by weight, weights sum to 1
  valence: number;          // -1 (heavy/dark) to +1 (bright/uplifting)
  arousal: number;          // 0 (still/hushed) to 1 (kinetic/intense)
  complexity: number;       // 0 (pure single feeling) to 1 (rich multi-emotion mix)
  arc: ArcPoint[];          // Sentence/clause progression so painting reflects emotional shift
  title: string;            // Poetic 2-5 word painting title, NO em-dashes or spaced en-dashes
  reflection: string;       // Grounded OARS 1-sentence reflection on what the journal heard, NO em-dashes
  seed: number;             // Deterministic positive integer hash derived from normalized input text
  wordCount: number;
  dimensions: ExperienceDimensions;
  states: ExperientialState[];
  motifs: LifeMotifId[];
  relationship: EmotionalRelationship;
  suggestedComposition: CompositionId;
  moments: ExperienceMoment[]; // 1 to 3 hierarchical moments (or up to 4 when a reflection layer is appended)
  reflectiveQuestion?: string; // One understated, non-preachy question grounded in the entry, NO em-dashes
  confidence?: number;         // 0..1 calibrated overall reading confidence
  primaryState?: ExperientialState; // Widened Cowen & Keltner primary state label
  sarcasmDetected?: boolean;   // True when deadpan irony or sarcastic praise incongruity was detected
  emotionalCenter?: string;    // Verbatim anchor phrase carrying the emotional center of the entry
  needsClarification?: boolean; // True only when local confidence is genuinely low with no clear implicit/explicit signal
  clarificationPrompt?: string; // One curious, entry-grounded question shown before painting when uncertain
  interpretationSource?: 'local' | 'gemini'; // Which interpreter produced this reading
}

export interface ExampleDay {
  id: string;
  label: string;
  text: string;
}
