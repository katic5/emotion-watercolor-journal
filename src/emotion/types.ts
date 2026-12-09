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

export interface EmotionScore {
  id: EmotionId;
  label: string;         // Core emotion display name, e.g. "Excitement"
  weight: number;        // Normalized 0..1 (sum to 1)
  intensity: number;     // Raw strength 0..1
  headline: string;      // Nuanced contextual feeling title, e.g. "Bright anticipation", "Pre-demo jitters", "Grounded confidence"
  explanation: string;   // Warm, empathetic 1-sentence reflection on why the journal heard this feeling (NO em-dashes)
  quote?: string;        // Exact short verbatim excerpt/clause extracted directly from the user's input text that triggered this feeling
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
  reflection: string;       // Warm, empathetic 1-sentence reflection on what the journal heard, NO em-dashes
  seed: number;             // Deterministic positive integer hash derived from normalized input text
  wordCount: number;
}

export interface ExampleDay {
  id: string;
  label: string;
  text: string;
}
