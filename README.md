<p align="center">
  <img src="public/logo.svg" alt="Coast Rush" width="520" />
</p>

<h1 align="center">Coast Rush — Pacific Highway</h1>

<p align="center">
  A fast, atmospheric arcade racer set on a sun-drenched Pacific coast highway.<br />
  Built with TypeScript, Three.js and Electron.
</p>

<p align="center">
  <a href="https://github.com/notknowngamerz/coast-rush/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/notknowngamerz/coast-rush?style=flat-square&color=dbff41&label=release" /></a>
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows%2010%2F11-1bb6ee?style=flat-square" />
  <img alt="Electron" src="https://img.shields.io/badge/Electron-45-47848f?style=flat-square&logo=electron&logoColor=white" />
  <img alt="Three.js" src="https://img.shields.io/badge/Three.js-r180-000000?style=flat-square&logo=three.js&logoColor=white" />
  <img alt="License" src="https://img.shields.io/badge/license-MIT-dbff41?style=flat-square" />
</p>

---

## Overview

**Coast Rush** is a 2.4 km arcade sprint along a procedurally dressed Pacific coastline. Weave through traffic, collect energy cells and burn N₂O toward the finish line under a sunset sky — alone against the clock or split-screen against a friend.

The game ships as a native Windows desktop app (Electron) and also runs in any modern browser via Vite.

## Gameplay video

![Coast Rush gameplay preview — solo boost, split-screen duel and classic mode](media/CoastRush-Gameplay.gif)

[▶ Watch the full 60-second gameplay video](media/CoastRush-Gameplay.webm) — a complete tour through the menu, solo run with N₂O boost and camera swap, split-screen Duel and the overhead Classic mode, with full game audio. `1920×1080` VP9 WebM with Opus audio.

## Screenshots

| Menu | Solo sprint |
| :---: | :---: |
| ![Main menu](screenshots/01-menu.png) | ![Solo race](screenshots/03-solo.png) |

| N₂O boost | Hood camera |
| :---: | :---: |
| ![Boost](screenshots/04-solo-boost.png) | ![Hood camera](screenshots/05-solo-hood.png) |

| Split-screen duel | Classic overhead |
| :---: | :---: |
| ![Duel](screenshots/07-duel.png) | ![Classic](screenshots/08-classic.png) |

| Countdown | Pause menu |
| :---: | :---: |
| ![Countdown](screenshots/02-countdown.png) | ![Paused](screenshots/06-paused.png) |

## Features

- **Three game modes** — Solo time trial, split-screen Duel (chase cameras) and Classic (overhead split screen).
- **Hand-built driving model** — acceleration, braking, boost management, collisions and road-edge friction, simulated at a fixed 120 Hz step.
- **Living coast** — procedural cliffs, palms, rocks, waterfront towers, animated sea shader, distant headlands and a sunset sky.
- **Dynamic presentation** — bloom post-processing, chase/hood cameras, camera shake, speed-sensitive FOV and brake lights.
- **Synthesised audio** — engine, wind, tyre squeal, boost, pickups, horn and a generative menu loop via the Web Audio API.
- **Local records & settings** — best times per difficulty, paint selection, volume, traffic density, graphics quality and shake preferences saved to `localStorage`.
- **Desktop-grade packaging** — hardened Electron shell with a branded Inno Setup installer, desktop/Start Menu shortcuts and single-instance lock.
- **Touch controls** — on-screen steering and pedals on coarse-pointer devices.

## Controls

| Action | Solo / Player 1 | Player 2 |
| --- | --- | --- |
| Accelerate | `W` / `↑` | `↑` |
| Brake | `S` / `↓` | `↓` |
| Steer | `A` `D` / `←` `→` | `←` `→` |
| N₂O boost | `Shift` | `Right Shift` |
| Change camera | `C` | — |
| Horn | `H` | — |
| Pause | `P` / `Esc` | `P` / `Esc` |
| Restart | `R` | `R` |
| Fullscreen (desktop) | `F11` | `F11` |

## Getting started

Requirements: **Node.js 20+** and npm.

```bash
npm install
npm run dev
```

Vite serves the game at `http://localhost:5173` and opens it automatically via `run.bat` on Windows. A WebGL 2 capable browser with hardware acceleration is required.

### Useful scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server. |
| `npm run build` | Type-check with `tsc` and build production assets into `dist/`. |
| `npm start` | Build, then launch the game in Electron. |
| `npm test` | Run the physics/course unit tests (`node --test`). |
| `npm run test:browser` | Build and run the production Chrome smoke test (requires Chrome). |
| `npm run dist` | Build the app, package Electron, then compile the Inno Setup installer. |
| `npm run dist:dir` | Produce an unpacked Electron build in `release/win-unpacked/`. |
| `npm run installer` | Recompile only the installer from the existing unpacked build. |

## Windows installer

The latest signed-out build is attached to [GitHub Releases](https://github.com/notknowngamerz/coast-rush/releases/latest):

- **`CoastRush-Setup-1.0.0.exe`** — per-user Inno Setup 6 installer (no UAC prompt), desktop and Start Menu shortcuts, uninstall entry, branded wizard images and welcome page.

To build it locally you need [Inno Setup 6](https://jrsoftware.org/isinfo.php); `scripts/build-installer.mjs` finds `ISCC.exe` automatically or via the `ISCC` environment variable.

> The installer is currently unsigned, so Windows SmartScreen may show a warning until a code-signing certificate is configured.

## Tech stack

- **TypeScript** + **Vite** for the web build
- **Three.js** for rendering, with `postprocessing` bloom
- **Web Audio API** for all sound design (no audio assets)
- **Electron** for the desktop shell
- **Inno Setup 6** for the Windows installer
- **Node test runner** and **Playwright** for automated checks

## Project structure

```
coast-rush/
├─ electron/            Electron main process
├─ installer/           Inno Setup script + wizard artwork
├─ media/               Recorded gameplay video
├─ public/              Logo, favicon, icons, web manifest
├─ screenshots/         Gameplay screenshots used in this README
├─ scripts/             Installer build helper
├─ tests/               Unit tests and Chrome smoke test
├─ web/                 Game source (race, view, world, car, audio, UI)
├─ index.html           App shell
├─ vite.config.ts       Relative-base production build for Electron
└─ package.json         Scripts, dependencies and electron-builder config
```

## Notes

- The course is deterministic per seed; both split-screen players race the identical layout.
- Player preferences and best times are stored locally in the app's browser storage — no account, telemetry or network requests.
- All rendering and audio assets are generated at runtime except the SVG logo artwork.

## License

Released under the [MIT License](LICENSE).

<p align="center"><sub>Built with late nights, lime green accents and an unreasonable amount of ocean.</sub></p>