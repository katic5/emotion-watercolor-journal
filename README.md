# Emotion Watercolor Journal

Write freely about your day and watch your lived experience unfold as an explorable wet-on-wet watercolor painting on cold-press cotton paper. Everything runs privately in your browser with zero external API calls.

Live site: https://katic5.github.io/emotion-watercolor-journal/

## Highlights

- **Experiential psycholinguistic engine (`src/emotion/`)**: Combines 9 continuous experience dimensions, 15 experiential states, 10 abstract life motifs, a 3D Valence-Arousal-Dominance (VAD) manifold (Russell, Warriner-Kuperman-Brysbaert, NRC VAD), LIWC structural cues, Scherer appraisal patterns, Kövecses somatic and sensory imagery, Plutchik dyads, strict chronological direction tracking, and simultaneous conflicting emotions (`coexisting-tension`) without dilution. Produces 1 to 3 hierarchical moments, a grounded title, a 1-sentence reflection, verbatim quotes, and an understated reflective question.
- **Artistic Director and Kubelka-Munk watercolor physics (`src/painter/`)**: Routes every day through 12 structurally distinct compositions (`horizon`, `ascent`, `descent`, `collision`, `embrace`, `solitude`, `eruption`, `labyrinth`, `passage`, `constellation`, `fracture`, `stillness`) built on 25 historical mineral and organic pigments across 6 spectral bands using Curtis et al. (SIGGRAPH 1997) Kubelka-Munk optical glazing, a procedural cold-press paper heightfield, capillary backrun rims, mineral valley granulation, Japanese *tarashikomi* wet-on-wet diffusion, separated composition vs water-flow seeds, and per-region spotlighting.
- **Explorable gallery and private archive (`src/ui/`, `src/styles/`)**: Lined stationery notebook that tucks cleanly into an immersive gallery view once painted, tap-or-hover canvas regions linked 1-to-1 with `WHAT I HEARD` mineral swatches and visual rationales, synced live painting captions, inline editable painting titles, gentle `Did I understand your day?` refinements (`More peaceful`, `More intense`, `More complicated`, or `Emphasize a sentence`), 4:5 archival postcard PNG export, Gallery and Month Calendar views, and local-only `localStorage` persistence with JSON backup export and import.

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
