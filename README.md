# CHRONO-01

Horizontal minimalist LCD desk chronograph, Pomodoro focus deck, daily mission tracker, and 16-bit procedural ambience radio—designed as a 100% offline-capable Progressive Web App (PWA) inspired by Dieter Rams / Braun industrial field electronics.

**Live App (GitHub Pages):** https://lynxxes.github.io/chrono-01/

## Highlights

- **True Dot-Matrix Reflective LCD:** Physical pixel-grid overlay, reflective backing offset shadows, unlit ghost segments, strict bitmap typography, and recessed polarizer glass across Clock Mode and diegetic `LOG` / `SYS` menus.
- **32 Complete Curated Device Themes:** Each theme pairs a tactile chassis finish with a curated screen palette, optical filters, and default clock renderer—plus independent `MIX` overrides across 32 chassis finishes, 16 screen palettes, and 15 clock styles.
- **15 Animated Dot-Matrix Clock Renderers:** Digital Split-Flap, 7-Segment Classic LCD, 14-Segment Starburst, 5x7 Dot-Matrix, Casio Field LCD, Braun Analog Sweep, Flip-Dot Matrix, VFD Fluorescent Bar, Nixie Wireframe, Twin-Dial Chronograph, Sonar / Radar Sweep, Pixel Hourglass, Binary BCD Matrix, Vernier Tuner Scale, and Tactical Telemetry.
- **Drift-Proof iOS PWA Timing:** Anchored to `Date.now()` (`targetEndTimestamp` / `stopwatchOrigin`) with `visibilitychange` resync and Screen Wake Lock across 8 Pomodoro protocols (including Flowtime +20% earned break and Custom).
- **100% Procedural Web Audio Engine:** Hardware foley, velocity-pitched knurled wheel detents, 8 clock tick profiles, 5 completion chimes, and 12 generative 16-bit ambience radio stations synthesized live with zero external audio files.
- **Local Persistence & JSON Backup:** Auto-saved to `localStorage` with midnight habit auto-reset, streak tracking, 7-day focus pixel chart, and `.json` save export/import.

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
npm start
```
