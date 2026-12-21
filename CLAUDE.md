# Project Specification: Offline-First "Live Listening" Microphone PWA

## Overview
Build a minimal, ultra-reliable, **100% offline-capable Progressive Web App (PWA)** using **Vite + Vanilla JavaScript (or TypeScript)** and **`vite-plugin-pwa`**.

The core purpose of v1 is **Live Listening**: capturing raw audio from an external microphone (USB-C / Lightning / audio interface) and routing it directly to the user's connected headphones in real time, while displaying a smooth visual animation on screen reacting to incoming sound reception.

There is **no backend server**. Once installed on an iPhone, Android phone, or laptop, the app must boot and work **100% offline**—even after turning the device completely off and back on.

---

## Core Requirements

### 1. Tech Stack & Project Structure
- **Build Tool:** Vite (`vanilla` or `vanilla-ts`)
- **Offline Caching:** `vite-plugin-pwa` using Workbox (`registerType: 'autoUpdate'`)
- **Architecture:** Keep the audio processing graph modular (`src/audioEngine.js`) so future DSP effects (EQ, filters, noise gates, custom `AudioWorklet` nodes) can be easily inserted between the microphone input and headphone output later.
- **No external runtime CDN dependencies:** All fonts, icons, styles, and scripts must be bundled locally so nothing fails when offline.

### 2. Strict 100% Offline Persistence (`vite.config.js` & `index.html`)
- Configure `vite-plugin-pwa` to precache **all** build assets (`**/*.{js,css,html,ico,png,svg,wasm}`).
- Include a complete Web App Manifest:
  - `name`: `"Live Listening"`
  - `short_name`: `"LiveListen"`
  - `display`: `"standalone"`
  - `background_color`: `"#0d0f12"`
  - `theme_color`: `"#0d0f12"`
  - Local PNG icons (`192x192` and `512x512`) generated in `public/` (do not rely on external URLs).
- Include iOS Safari PWA meta tags in `index.html` (`apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style="black-translucent"`, `apple-touch-icon`, and `viewport-fit=cover`).
- Show a clear status badge in the UI indicating **"Offline Ready"** once the Service Worker finishes caching all assets.

### 3. External Microphone Selection & Low-Latency "Live Listening"
- **Device Picker (`enumerateDevices`):**
  - Populate a clean dropdown (`<select>`) listing all available `audioinput` devices so the user can explicitly choose their external USB/Lightning microphone instead of the built-in phone/laptop mic.
  - Listen to `navigator.mediaDevices.ondevicechange` to automatically update the list if an external microphone or headphones are plugged in or unplugged.
- **Raw Audio Capture (`getUserMedia`):**
  - Request raw, unprocessed microphone audio with low-latency hint and browser voice-processing disabled:
    ```js
    {
      audio: {
        deviceId: selectedDeviceId ? { exact: selectedDeviceId } : undefined,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false
      }
    }
    ```
- **Low-Latency AudioContext & Live Listening Routing:**
  - Initialize `AudioContext` with `{ latencyHint: 'interactive' }` inside a direct user click/tap gesture (required by iOS Safari).
  - Route: `MediaStreamAudioSourceNode` -> `GainNode` (Output Volume / Boost slider) -> `AnalyserNode` -> `audioContext.destination` (headphones).
  - **Feedback Safety Guard:** Display a brief reminder ("Use headphones to prevent audio feedback") near the main **"Start Live Listening"** / **"Stop Live Listening"** button.
  - **iOS Background/Lock Recovery:** Listen to `audioContext.onstatechange`; if iOS suspends audio after locking the screen or switching apps, display a clear one-tap **"Resume Live Listening"** state.

### 4. Live Sound Reception Animation
- Render a smooth, 60fps HTML5 `<canvas>` animation driven by `AnalyserNode` (`getByteTimeDomainData` and/or `getByteFrequencyData` via `requestAnimationFrame`).
- **Visual Behavior:**
  - When **Idle / Stopped**: Displays a calm, subtle resting pulse/ring indicating standby.
  - When **Live Listening is Active**: Dynamically animates in real time (e.g., concentric pulsing audio rings + responsive waveform/level aura) directly proportional to the incoming microphone volume/amplitude so the user immediately sees that sound is being received—even if their headphone volume is low.
  - Cleanly pause the `requestAnimationFrame` loop when stopped to save battery.

### 5. Clean, Responsive Cross-Device UI
- Mobile-first dark interface that works cleanly on iPhone (accounting for notch/home indicator safe areas), Android, and laptop browsers:
  1. **Header:** App title + **"Offline Ready"** status badge.
  2. **Centerpiece:** Large **Live Sound Reception Animation** canvas.
  3. **Primary Control:** Prominent **"Start Live Listening"** / **"Stop Live Listening"** toggle button.
  4. **Essential Controls:**
     - **Microphone Input Selector** dropdown (with Refresh button)
     - **Headphone Output Volume / Gain** slider (`0%` to `200%`)
  5. **Collapsible Offline Install Tip:** Brief instructions for iPhone (**Share -> Add to Home Screen**, then open once while online) and Android/Desktop (**Install App**).

---

## Deliverables Requested from Claude Code
1. Initialize the Vite project and install `vite-plugin-pwa`.
2. Generate local PNG app icons (`192x192` and `512x512`) so the PWA manifest installs cleanly on iOS and Android without broken icon links.
3. Implement `index.html`, `src/style.css`, `src/audioEngine.js`, `src/visualizer.js`, `src/main.js`, and `vite.config.js`.
4. Run `npm run build` and verify there are zero errors and that `dist/sw.js` and `dist/manifest.webmanifest` are properly generated with all assets precached.
5. Provide quick commands for local testing and deploying to a free static HTTPS host (e.g., Cloudflare Pages, Vercel, or Netlify).
