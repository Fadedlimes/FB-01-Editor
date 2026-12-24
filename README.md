# FB-01 Editor

A dark-mode visual editor and live FM waveform studio for the **Yamaha FB-01** 4-operator FM synthesizer, built with React, TypeScript, Vite, and Electron.
<img width="1440" height="899" alt="image" src="https://github.com/user-attachments/assets/e1087489-bd77-4df4-b8ce-fdc042111922" />

## Overview

FB-01 Editor gives the compact FB-01 a full-screen editing surface with real-time SysEx parameter changes, animated waveform feedback, interactive algorithm diagrams, and a built-in FM preview engine. It runs as a desktop app via Electron or in any Web MIDI-capable browser during development.

## Key Features

- **Live FM Waveform Preview** — real-time oscilloscope-style waveform and harmonic spectrum rendered from the current voice, with envelope-aware time preview.
- **2D SVG Algorithms** — all 8 FB-01 algorithms drawn as interactive SVG topology diagrams showing operators, carriers, modulators, and feedback paths.
- **4-Op Visual Editor** — per-operator envelope, level, frequency, keyboard scaling, velocity sensitivity, LFO, and global voice controls with immediate SysEx sync.
- **BYOS `.syx` Workflow** — open, browse, extract, edit, and save individual voice dumps or full banks. Drag-and-drop or file dialog, plus bank export.
- **Virtual MIDI Thru** — route incoming MIDI through the editor with a throttled SysEx queue, MIDI monitor log, and panic/all-notes-off controls.
- **Musical Random Patch/Bank Generator** — generate musically constrained random voices or complete 48-voice banks, audition them, and export them as `.syx`.
- **MIDI Setup** — select any Web MIDI / ALSA input and output, system channel 1–16, target instrument 1–8, and memory-protect toggle.

## Bring Your Own SysEx (BYOS)

This project does **not** ship Yamaha FB-01 ROM patches or `.syx` sound banks. You supply your own `.syx` voice/bank files (or create them from scratch with the editor). All `.syx` files are ignored by git.

## Setup & Run

```bash
# Install dependencies
npm install

# Build and launch the desktop app
npm start

# Development: Electron + Vite
npm run dev:electron

# Development: browser only (Vite dev server)
npm run dev

# Run the test suite
npm test

# Production build
npm run build
```

## MIDI Setup

Connect any class-compliant USB MIDI interface (ALSA on Linux). Select the output and input ports in the toolbar. Auto-Sync sends real-time SysEx on parameter changes. On desktop, MIDI SysEx permissions are granted automatically by the Electron shell.

## Keyboard Shortcuts

Mini keyboard: `A W S E D F T G Y H U J K` (2 octaves). The **Panic** button sends All Notes Off (CC 123).

## Tech Stack

- React 19 + TypeScript
- Vite 8
- Electron 41
- Vitest + Testing Library
- No audio samples — a lightweight TypeScript FM engine renders the previews

## Download & Install (No Coding Required)

Prebuilt installers are available on the [GitHub Releases](https://github.com/Fadedlimes/FB-01-Editor/releases) page:

- **Windows**: `.exe` installer or portable `.exe`
- **macOS**: `.dmg`
- **Linux**: `.AppImage` or `.deb`

Notes on unsigned indie builds:

- **Windows SmartScreen**: click "More info" → "Run anyway".
- **macOS Gatekeeper**: right-click the app → "Open", or run `xattr -cr /Applications/FB-01\ Editor.app`.

## Developer Setup

```bash
npm install && npm start
```

Node.js 20+ required. Prebuilt installers are not bundled in the repo yet.

## Release Tagging

```bash
git tag v1.0.0 && git push --tags
```

This triggers the 3-OS GitHub Actions release workflow.

## What's New in v1.1.0

- **Multi-select patch checkboxes** (+ Shift+Click range select, `Sel First 48` / `Sel None`, Bank Name) for building custom 48-voice `.syx` banks (auto-pads `< 48` with `Init`).
- **Paced 49-chunk Send Bank 1 (A) / Bank 2 (B)** upload via `@julusian/midi` (`120 ms` per packet, live progress, pauses `THRU` / `Auto-Sync` during transfer).
- **MIDI Clock (`0xF8`) and Active Sensing (`0xFE`)** filtering in the MIDI Log.

MIT — see [LICENSE](./LICENSE).
