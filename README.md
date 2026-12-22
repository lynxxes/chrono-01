# CHRONO-01

Horizontal minimalist LCD desk chronograph, Pomodoro focus deck, daily mission tracker, and 16-bit procedural ambience radio—designed as a 100% offline-capable Progressive Web App (PWA) inspired by Dieter Rams / Braun industrial field electronics.

**Live App (GitHub Pages):** https://lynxxes.github.io/chrono-01/

## Highlights

- **Unified Diegetic LCD Architecture:** Single oversized recessed LCD viewport that switches seamlessly between Clock Mode and crisp retro BIOS `LOG` / `SYS` menus—zero modern popups or slide-up drawers.
- **32 Complete Curated Device Themes:** Each theme pairs a tactile chassis finish (matte plastic, brushed alloy, woodgrain, leatherette, translucent polycarbonate, linen, enamel, concrete) with a curated screen palette, optical filters, and default clock renderer—plus `MIX` overrides across 16 screen palettes and 8 clock styles.
- **8 Animated Clock Renderers:** Digital Split-Flap, 7-Segment LED, Nixie Tube Array, Dot-Matrix Handheld LCD, VFD Vacuum Fluorescent, Braun Analog Sweep, Flip-Dot Electromechanical, and Tactical Telemetry.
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
