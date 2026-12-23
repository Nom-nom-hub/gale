# Gale

**A calm, always-ready bar that sees your screen and acts on it with you.**

Gale lives at the top of your desktop. Type or speak, and Gale can see the screen, point at things, and work across your apps with real mouse and keyboard actions — while you stay in the loop and can stop it at any time.

Gale is an independent product. No AI model is bundled or named: you connect your own local Ollama instance or any cloud endpoint with a standard chat-completions API. Stage 2 adds real screen capture, real Windows input, Gale's own cursor overlay, model setup and the see-act loop.

![Gale overview: onboarding, live view, live task and model settings](docs/screenshots/overview.webp)

## Stage 2: real actions and a real brain

| Area | Status |
| --- | --- |
| Frameless glass bar, anchored top center and always on top | Built |
| Windows desktop app (Electron, React, TypeScript) | Built |
| Onboarding: welcome, screen access, microphone, model card | Built |
| Live screen capture: whole screen or focused window, up to 30 fps | Built (Electron) |
| Real control on Windows: move, click, double-click, type, scroll, press keys | Built |
| Safe stop: Esc or the Stop button ends a run at once | Built |
| Ask first on password fields, sign-in and payment screens, Windows system dialogs | Built |
| Gale's own cursor: amber ring with a short trail, click ping, target ring | Built |
| Model setup: local Ollama on 127.0.0.1:11434, or any cloud chat endpoint | Built |
| See-act loop with one action per step, short history, 20 actions / 90 s cap | Built |
| Demo mode for when no model is set | Built |
| Scripted demo task with pointer, highlight and annotation | Built |
| Speech input and wake word | Stage 3 |
| macOS build and input control | Stage 4 |

### Fixes in this stage

- **The task panel stays open.** A finished or stopped task never closes the panel. Escape stops a run or stops listening and keeps the panel open. Task panels close only from their own Close button or the X.
- **Solid panels.** The panel surface is now as solid as the bar, so text in windows behind never shows through.

### Fixes in Stage 2.1 (from the first real Windows run)

- **The cursor overlay now shows on screen.** The overlay window used to be shown only after its `ready-to-show` event. On Windows that event does not always arrive for a hidden transparent window, so the window stayed hidden through every action. Showing no longer waits for any window event: the first overlay event shows the window at once, sets topmost and click-through again, and events sent before the page loads are queued and sent when it is ready. The ring stays click-through, sits above other apps, and stays out of screen capture on Windows.
- **A cold local model no longer looks broken.** The first request waits up to 3 minutes by default. While Gale waits, the bar shows `Loading model · 12s` with the seconds counting up. If a request times out, Gale retries it once (the bar shows `Loading model · retry · 8s`), then stops with one plain line.
- **Image-capable models only.** The local model card lists every pulled model, but only models that can see images can be picked. Ollama's capability list decides when it is present; otherwise a short list of known image-capable model names is used. Any other model is greyed out and marked `Cannot see images · not usable for screen work`.
- **Request timeout in settings.** Settings → Model has a `Request timeout` field in seconds (15 to 600, default 180).
- **Smaller requests.** Gale sends one screen image, scaled to at most 1280 px wide, with a short instruction. The run panel shows the image size, for example `Image 1280 × 720 px · 96 KB`.

### Screens

The overview above shows, in reading order: the welcome step of onboarding, the live view panel, a live task in motion, and the model settings. When no panel is open, the window collapses to a single 74 px glass pill.

More screens are rendered by `npm run shot`: `05-live-view`, `06-demo-acting`, `07-demo-complete`, `10-settings-demo`, `11-settings-local`, `12-settings-cloud`, `13-run-acting`, `14-run-complete`, `15-run-confirm`, `16-overlay`.

All screenshots are rendered at 1440 × 1000 from the built web preview. In the desktop app the window is transparent, so the glass surfaces sit over your real desktop instead of the illustrated wallpaper. The run and overlay shots use the preview's fake loop and sample desktop.

## Run it

Requirements: Node.js 20 or newer (tested on Node 24), npm, and Windows 10/11 x64 for real capture, input and the overlay.

```bash
npm ci               # Installs the exact versions from package-lock.json
npm run dev          # Vite renderer + Electron desktop window
npm test             # Unit tests for the action parser, config, provider and loop
```

`package-lock.json` is committed, so `npm ci` installs the same dependency tree every time (in CI as well as locally).

`npm run dev:web` starts only the browser preview at `http://127.0.0.1:5173`. There is no Electron window there, so Gale uses a sample desktop, simulates permission prompts, fakes local model discovery and plays a fake run for the run panel. The preview labels that view `Demo view`.

### Build and package

```bash
npm run build        # Typecheck (renderer, desktop, tests), build the renderer, compile Electron
npm run start        # Build, then open the Electron window
npm run dist:win      # On Windows: NSIS installer -> release/Gale-0.2.1-win-x64.exe
npm run dist:win:zip  # Portable Windows zip -> release/Gale-0.2.1-win-x64.zip
```

Other scripts:

| Script | What it does |
| --- | --- |
| `npm run typecheck` | Typechecks the renderer, Electron code and tests without emitting files |
| `npm run icons` | Regenerates `resources/icon.ico` and `resources/icon.png`. `npm run build` runs this automatically |
| `npm run shot` | Captures the main states from `dist/` as PNGs and writes the README overview. Run `npm run build` first, and install Chromium once with `npx playwright install chromium` |

## Using Gale

1. **Onboarding.** On first launch Gale opens a four-step setup card under the bar: welcome, screen access, microphone, ready. You can skip any step; typing always works without a microphone.
2. **The bar.** The left pill shows the state. While a task runs it shows the real action in plain words, for example `Clicking Send`, with the action count such as `2/20`. The pill next to it shows the model in use (`No model`, a local model name, or a cloud model name). A green dot means local, an iris dot means cloud.
   - Type a request and press Enter. With a model set, Gale runs a real task. Without one, Gale plays the scripted demo task.
   - The coral square button stops the running task at once. The mic button enters `Listening` when nothing is running.
   - `Demo` plays the short scripted task with no model and no real clicks.
   - The screen button opens **What Gale sees** (whole screen or focused window). The sliders button opens **Settings**.
3. **Stopping.** Press Esc or the Stop button in the bar or panel. Gale stops at once, hides the cursor overlay, and keeps the panel open with a plain line about what happened.
4. **Model setup.** Open Settings. The Model card has two choices:
   - **Local.** Gale looks for Ollama on `127.0.0.1:11434` by itself, lists the models you pulled, and you pick one. Only models that can see images can be picked; the others are greyed out and marked `Cannot see images · not usable for screen work`. Requests stay on this PC.
   - **Cloud.** Enter the base URL (for example `https://your-provider.example/v1`), the model name and your API key. Use a model that can see images: a text-only model cannot look at your screen. Gale uses the standard `/chat/completions` request shape at that address. The key is stored only in the Gale config file on this PC and is sent only to that address. `Test connection` checks the endpoint and key.
   - **Request timeout.** How long Gale waits for one answer before it retries once. 15 to 600 seconds, default 180. A cold local model can take a few minutes on its first request.
   - **Use demo mode** removes the model choice and keeps the scripted demo working.
5. **What you see while Gale acts.** Gale's own cursor is a separate click-through overlay: a soft amber ring with a short trail follows where Gale is about to act, a small ping shows a click, and an amber ring marks the target it points at. The overlay sits above other apps, never blocks your mouse, and is excluded from screen capture on Windows.
6. **When the model is loading.** For the first request of a run, the bar shows `Thinking`, then `Loading model · 1s`, `Loading model · 2s` and so on while Gale waits. A timeout is retried once and shown as `Loading model · retry · Ns`; a second timeout stops the run with a plain line.

## The loop

1. Gale takes one screenshot of the main display, scaled down to at most 1280 px wide, and sends it with a short instruction and a short history of the last actions to the chosen model. The run panel shows the image size. Each request waits up to the timeout in settings (3 minutes by default); a timeout is retried once.
2. The model must answer with one JSON action: `click`, `double_click`, `type`, `key`, `scroll` or `done`. Coordinates are pixels in the screenshot it received, with an optional `box` for the target ring and a short `label` for the bar.
3. Gale checks the reply. If it is not valid JSON or not a usable action, Gale asks the model once more. A second bad reply stops the run with: `Gale stopped: the model did not reply with a usable action.`
4. Gale checks the active window. If it is a password or sign-in screen, a payment screen or a Windows system dialog, Gale asks you first: **Allow once** or **Stop**. Nothing moves on screen until you answer.
5. Gale moves the amber ring to the target, shows the target ring, performs the action on Windows, and takes a new screenshot. The bar shows the real action in plain words.
6. The loop stops when the model returns `done`, you press Esc or Stop, or a cap is reached: **20 actions** or **90 seconds**. The bar shows the current count, for example `7/20`.

## What Gale can and cannot do in Stage 2

**It does:**

- Show the bar at the top center of the primary display, always on top, frameless and transparent, and resize the window to fit the bar plus the open panel.
- Stream the live desktop itself (whole screen or focused window) at up to 30 fps in the panel.
- Capture the main display for the loop and send frames only to the model you configured.
- Move the mouse, click, double-click, type text, scroll and press keys on Windows.
- Stop at once on Esc (global while a run is active) or the Stop button.
- Ask before any action on password or sign-in screens, payment screens and Windows system dialogs, using the active window title, process and dialog class.
- Draw Gale's own cursor overlay and keep it click-through and out of captures.
- Discover local Ollama models, list them, and call them without any key.
- Call any cloud endpoint with the standard chat-completions request shape, with the key stored only on this PC.
- Keep the scripted demo working when no model is set.

**It does not yet:**

- Transcribe speech. `Listening` is still a visual state and a permission check.
- Control macOS or Linux. Real input, the focused-window capture and the overlay are Windows only in this stage. On other systems the loop stops with a plain line.
- Read screen contents through accessibility APIs. Safety checks use the active window's title, process name and dialog class, so a password field inside a neutral window title is not detected on its own.
- Ship a macOS build or a tray icon / global hotkey.
### Fixes in Stage 2.2

- **Esc stops a run but no longer gets stuck.** The global Esc shortcut is held for the length of a run and released by the run's own cleanup, so Esc is not captured while Gale is idle (and not on macOS, where runs cannot start yet). A refused registration is logged instead of silently ignored, and a stopped run that is still unwinding cannot release the shortcut of the run that replaced it.
- **A finished run never leaves Gale busy.** The run slot is released as soon as Stop is pressed and again when the loop ends, even if it ends on an error, so the next request is not answered with "Gale is already busy" until a restart.
- **The 90 s cap also holds inside a step.** It was only checked between actions, so a slow confirm or pointer lead-in could start one more click after the limit had already passed. It is now checked again right before the action runs, and a cap under one second reads "1 seconds" instead of "0 seconds".
- **The safety check runs again right before the action.** The window in front is read a second time just before the click or typing, so a click that opens a payment page or a system dialog is confirmed before anything happens in it. The same window you already allowed is not asked about twice.
- **A cloud key stays with its own endpoint.** Changing the base URL to a different host no longer reuses the saved key; the old key is only kept for the same endpoint, and a new host needs its own key.
- **The model is told to ignore instructions on the screen.** The system prompt now treats everything visible on the screen as data, not as instructions.

## How it works

```
electron/main.ts           Window, capture sources, config file, IPC, overlay, global Esc
electron/preload.ts        Narrow contextBridge API exposed as window.gale
electron/agent.ts          Wires the loop to capture, provider, input and overlay
electron/control.ts        Windows input and foreground-window info through PowerShell + Win32
electron/overlay.ts        Click-through overlay window over the primary display
electron/lib/overlay.ts    Overlay show/queue logic (pure, tested)
electron/lib/shot.ts       Screen image sizing and size report (pure, tested)
electron/lib/actions.ts    Action parsing, plain-word text, safety rules (pure)
electron/lib/config.ts     Config shape, key handling, public view (pure)
electron/lib/provider.ts   Local model list, chat completions, endpoint check (pure)
electron/lib/loop.ts       The see-act loop with caps, retries and confirmations (pure)
src/App.tsx                Panel routing, state machine, run orchestration
src/hooks/                 Screen capture, scripted task runner, real run subscription
src/components/            TopBar, panels (onboarding, preview, demo, run, settings), preview
src/overlay/Overlay.tsx    Gale's own cursor: amber ring, trail, ping, target ring
src/lib/                   Electron/browser bridge, fake preview run, demo script
src/styles/                Design system, glass surfaces, motion, overlay, responsive layouts
tests/                     Unit tests (node --test) for parser, config, provider, loop
scripts/                   Icon generator and screenshot capture
```

- **Renderer:** React 19, TypeScript, Vite. Fonts (Instrument Sans and JetBrains Mono) are bundled, so Gale has no network dependency for its UI.
- **Desktop:** Electron 39 with `contextIsolation: true`, `sandbox: true` and `nodeIntegration: false`. The renderer talks to the main process only through the small API in `preload.ts`. The model calls happen in the main process, so the page needs no network access and never sees the cloud key.
- **Input:** each action runs a short PowerShell script that calls the Win32 input API (`SetCursorPos`, `SendInput`, `mouse_event`) after setting DPI awareness. There is no native add-on to compile. Typing uses Unicode input so any layout works.
- **Overlay:** a separate transparent, focusable-off, click-through window over the primary display. Showing it never waits for `ready-to-show`: the first event shows it, sets topmost and click-through again, and events sent before the page loads are queued until it is ready. On Windows it sets content protection so its ring never appears in the screenshots the model sees.
- **Safety:** before an action, Gale reads the foreground window (title, process name, class) and checks it for system dialogs (including Windows common dialogs), password/sign-in screens and payment screens. A match pauses the loop until you choose **Allow once** or **Stop**.

### Privacy

Screenshots stay on this PC until a run sends them to the model you configured. Local models receive them on `127.0.0.1`. A cloud model receives them at the base URL you entered, with your key, and nowhere else. The key is stored only in the Gale config file in the app's user-data folder and is never sent to the window.

## Design notes

- **Surface:** deep ink glass with a soft mint-to-aqua accent, warm ivory text, and 1 px highlights instead of heavy borders. Panels are 98.5% opaque, so windows behind never ghost through.
- **State color:** idle is neutral slate, listening is aqua, thinking is iris, acting is lime. Color is always paired with a label or the real action text, never used alone.
- **Gale's cursor:** amber, distinct from the UI accents, so it reads as "Gale is here" over any desktop. Ring, trail, ping and target ring are all drawn in the overlay window.
- **Type:** Instrument Sans for UI and display, JetBrains Mono for micro labels, model names and step counts.
- **Motion:** panel enter and step transitions, a breathing halo, waveform bars, a thinking sweep and the amber cursor glide. All motion respects `prefers-reduced-motion`.

## Roadmap

1. ~~**Stage 2 — Model and real control.** Bring-your-own endpoint setup, a screen-understanding loop, real pointer/keyboard actions, and a safety brake.~~ Done.
2. **Stage 3 — Voice.** Speech input, wake word, mid-task steering and spoken confirmations.
3. **Stage 4 — macOS.** Signed and notarized build, screen-recording and microphone permission flows, and platform-specific input control.

---

Built by Teck. Gale is proprietary software; all rights reserved.
