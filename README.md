# Emotion Watercolor Journal

Write freely about your day and watch your feelings unfold as a wet-on-wet watercolor painting on cold-press cotton paper. Everything runs privately in your browser with zero external API calls.

## Highlights

- **Psycholinguistic emotion engine (`src/emotion/`)**: Combines a 3D Valence-Arousal-Dominance (VAD) manifold (Russell, Warriner-Kuperman-Brysbaert, NRC VAD), LIWC-inspired structural cues, Scherer appraisal patterns, Kövecses somatic and sensory imagery, Plutchik emotion dyads, clause-scoped negation, and VADER pragmatics. Detects both explicit emotional language and zero-emotion-word descriptive diary entries, producing a poetic title, a 1-sentence reflection, and verbatim quotes under `WHAT I HEARD`.
- **Kubelka-Munk watercolor physics engine (`src/painter/`)**: Models 25 historical mineral and organic pigments across 6 spectral bands using Curtis et al. (SIGGRAPH 1997) inverse/forward Kubelka-Munk optical glazing, a continuous procedural cold-press cotton paper heightfield, physical capillary backrun rims, mineral valley granulation, Japanese *tarashikomi* wet-on-wet diffusion, delicate ink-bleed tendrils, and hand-painted watercolor swatches.
- **Tactile journal experience (`src/ui/`, `src/styles/`)**: Lined stationery notebook with `Cmd/Ctrl + Enter` submission, optional browser voice dictation, dynamic pastel ambient page washes, high-resolution PNG export, live brushstroke replay, and a `localStorage` archive of kept days.

## Running locally

```bash
npm install
npm run dev
```

## Testing and production build

```bash
npm test
npm run build
npm run preview
```
