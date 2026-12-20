# Gale

**A calm, always-ready bar that sees your screen and acts on it with you.**

Gale lives at the top of your desktop. Type or speak, and Gale can see the screen, point at things, draw and annotate, and work across your apps — while you stay in the loop and can cut in at any time.

Gale is an independent product. No AI model is bundled or named: you connect your own local Ollama instance or any compatible endpoint. Stage 1 ships the desktop shell; model connection and real input control come next.

## Stage 1: the shell

This stage is the complete feel of Gale without any real control of your machine yet.

| Area | Status |
| --- | --- |
| Frameless glass bar, anchored top center and always on top | Built |
| Windows desktop app (Electron, React, TypeScript) | Built |
| Onboarding: welcome, screen access, microphone, next-stage model card | Built |
| Live screen preview of the main display | Built (Electron) |
| Browser preview fallback with a clearly labelled demo desktop | Built |
| States: idle, listening, thinking, acting, with smooth motion | Built |
| Scripted demo task with pointer, highlight, annotation and activity timeline | Built |
| Interrupting a task with the mic, the Interrupt button, or by typing | Built (mock) |
| Model connection (Ollama or compatible endpoint) | Next stage |
| Mouse and keyboard control across apps | Next stage |

### Screens

Run `npm run build` once, then `npm run shot` to render the main states at 1440 × 1000 into `docs/screenshots/`: onboarding (welcome, screen, voice, ready), live view, the demo task while acting and when complete, listening, idle, and settings. The script also builds a 2×2 overview sheet, `overview.webp`. Generated images are not committed; run the script to refresh them after a design change.

The states shown are: the welcome step of onboarding, the live view panel, the demo task on its annotation step, and the listening bar. When no panel is open, the window collapses to a single 74 px glass pill.

In the desktop app the window is transparent, so the glass surfaces sit over your real desktop instead of the illustrated wallpaper.

## Run it

Requirements: Node.js 20 or newer (tested on Node 24), npm, and Windows 10/11 x64 for the desktop app.

```bash
npm install
npm run dev          # Vite renderer + Electron desktop window
```

`npm run dev:web` starts only the browser preview at `http://127.0.0.1:5173`. There is no Electron window there, so Gale uses a sample desktop and simulates system permission prompts. The preview labels that view `Demo view` instead of `Live`.

### Build and package

```bash
npm run build        # Typecheck, build the renderer, compile the Electron process
npm run start        # Build, then open the Electron window
npm run dist:win      # On Windows: NSIS installer -> release/Gale-0.1.0-win-x64.exe
npm run dist:win:zip  # Portable Windows zip -> release/Gale-0.1.0-win-x64.zip (also works when cross-building on Linux)
npm run dist          # Installer for the current platform
```

Other scripts:

| Script | What it does |
| --- | --- |
| `npm run typecheck` | Typechecks the renderer and Electron code without emitting files |
| `npm run icons` | Regenerates `resources/icon.ico` and `resources/icon.png` from one vector. `npm run build` runs this automatically |
| `npm run shot` | Builds nothing; captures the main states from `dist/` as PNGs and writes a 2×2 overview sheet to `docs/screenshots/overview.webp`. Run `npm run build` first, and install Chromium once with `npx playwright install chromium` |

## Using Gale

1. **Onboarding.** On first launch Gale opens a four-step setup card under the bar. It explains the product, asks for screen access, asks for the microphone, and shows what is coming for model setup. You can skip any step; typing always works without a microphone.
2. **The bar.** The left pill always shows one of four states: `Idle`, `Listening`, `Thinking`, or `Acting`. During the demo it also shows which action is running, for example `2/4`.
   - Type a request and press Enter, or type while Gale is working to steer it.
   - Press the round mic button to enter `Listening`. Press it again or press Escape to stop. The microphone is not recorded in Stage 1; this state is ready for speech input in a later stage.
   - `Demo` plays a short scripted task with no model and no real clicks. It opens the activity panel automatically.
   - The screen button opens **What Gale sees**. The sliders button opens **Settings**.
3. **Interrupting.** While the demo is thinking or acting, press the mic button, the **Interrupt** button in the panel, or type in the bar. The running script stops immediately. Typing starts the next task; the mic opens `Listening`.
4. **After setup.** Gale remembers that onboarding is done and opens as the compact bar on later launches. Use **Settings → Replay setup** to run the tour again.

## What Gale can and cannot do in Stage 1

**It does:**

- Show the bar at the top center of the primary display, always on top, frameless and transparent.
- Resize the transparent window to fit the bar plus the open panel, staying top-centered.
- List the main display with `desktopCapturer` and show a live, local preview at up to 15 fps.
- Ask for and show the state of screen and microphone permissions.
- Run the four visual states and the scripted demo task, including a simulated pointer, click ring, highlight box and annotation label.
- Keep onboarding state in a small JSON file in the app's user-data folder.

**It does not yet:**

- Move the real mouse, click, type, draw on the real screen, or read the screen contents into a model.
- Connect to a model. The model card in onboarding and the row in Settings are intentionally informational.
- Transcribe speech. `Listening` is a live visual state and a permission check in this stage.
- Ship a macOS build. The Electron code includes macOS permission checks, and `npm run dist:mac` is configured, but the target order is Windows first, then macOS.
- Have a tray icon or global hotkey yet.

## How it works

```
electron/main.ts       Window, always-on-top positioning, desktopCapturer, permissions, IPC
electron/preload.ts    Narrow contextBridge API exposed as window.gale
src/App.tsx            Panel routing, state machine, onboarding and capture orchestration
src/hooks/             Screen capture stream, scripted task runner
src/components/        TopBar, Onboarding, ScreenPreview, panels, brand mark, illustrations
src/lib/               Electron/browser bridge and the demo script
src/styles/            Design system, glass surfaces, motion, responsive panel layouts
scripts/               Icon generator and screenshot capture
resources/             App icons (.ico with 16-256 px images, .png)
```

- **Renderer:** React 19, TypeScript, Vite. Fonts (Instrument Sans and JetBrains Mono) are bundled, so Gale has no network dependency for its UI. Package icons are generated by `scripts/make-icon.mjs` and are not stored in git.
- **Desktop:** Electron 39 with `contextIsolation: true`, `sandbox: true` and `nodeIntegration: false`. The renderer talks to the main process only through the small API in `preload.ts`.
- **Navigation:** New windows and remote navigation are blocked. A Content Security Policy limits the renderer to local assets.
- **Window placement:** The window is 960 px wide. The renderer reports its content height after every layout change, and the main process resizes the transparent window around it. The bar and panels are 900 px wide and stay centered. If the work area changes, the window is re-centered on the primary display.
- **Live preview:** The main process chooses the primary display with `desktopCapturer`, and the renderer opens a `getUserMedia` desktop stream from that source. The stream is stopped when the last preview surface closes.
- **Mock mode:** `src/lib/script.ts` defines five steps (one thinking step and four acting steps). The preview panel draws the pointer and annotation as overlays; nothing is sent to another app.

### Privacy

Screen frames are captured and displayed on the device. In this stage they are not uploaded anywhere because no model is connected. When a model is added later, only the frames needed for a request should go to the endpoint the user configures.

## Design notes

- **Surface:** deep ink glass with a soft mint-to-aqua accent, warm ivory text, and 1 px highlights instead of heavy borders.
- **State color:** idle is neutral slate, listening is aqua, thinking is iris, acting is lime. Color is always paired with a label and a shape, never used alone.
- **Type:** Instrument Sans for UI and display, JetBrains Mono for micro labels and step counts.
- **Motion:** panel enter and step transitions, a breathing halo, waveform bars, a thinking sweep, a traveling pointer, click rings and an annotation pop. All motion respects `prefers-reduced-motion`.

## Roadmap

1. **Stage 2 — Model and real control.** Bring-your-own endpoint setup, a screen-understanding loop, real pointer/keyboard actions, and a safety brake.
2. **Stage 3 — Voice.** Speech input, wake word, mid-task steering and spoken confirmations.
3. **Stage 4 — macOS.** Signed and notarized build, screen-recording and microphone permission flows, and platform-specific input control.

---

Built by Teck. Gale is proprietary software; all rights reserved.
