# Anime Club Tech Team — 3D Sakura Street Lander

Scroll-driven 3D manga Sakura Street landing page built with **Next.js 15**, **Three.js**, **Tailwind CSS**, and **Bun**.

## Features
- Camera-locked 45° screen-space manga halftone shaders
- Two curated themes: **Riso (Day)** and **Night** (moon, twinkling stars, lit house windows, streetlamps)
- Seamless low-poly sakura trees, bounded courtyard petal mulch, and drifting 3D petals
- True 3D world-space stacked typography with 45° halftone dissolve & interactive 3D `apply` button
- Fully responsive across desktop, tablet, and mobile portrait viewports

## Quick Start with Bun
```bash
bun install
bun run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

## Production Build
```bash
bun run build
bun run start
```

## Customizing the Questionnaire URL
Edit `QUESTIONNAIRE_URL` at the top of `src/components/SakuraStreetLander.tsx`.
