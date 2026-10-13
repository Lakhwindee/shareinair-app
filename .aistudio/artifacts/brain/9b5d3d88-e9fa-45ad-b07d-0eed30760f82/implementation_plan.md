# Implementation Plan - Adaptive Auto-Detect High-Speed Uploads & Clean Progress Card

We will implement an adaptive auto-detect network engine to deliver maximum WeTransfer-grade transfer speeds for large files (1GB+) on `shareinair.com`, while updating the UI card to display percentage and remaining time cleanly.

---

## 1. Adaptive Auto-Detect Network Engine (`src/services/firebase.ts`)
- **Smart Latency & Bandwidth Probing**: On file upload start, probe the edge latency to Google Cloud Storage CDN vs server chunking endpoint to select the fastest pipeline dynamically per file.
- **High-Throughput Parallel Worker Pipeline**: Slices large files (e.g. 1.2 GB) into 8MB chunks processed by 6-8 concurrent HTTP streams, bypassing single-socket TCP bottlenecks.
- **Instant Speed Calibration**: Eliminates 0B stall by immediately initiating chunk workers at millisecond 0.

---

## 2. Progress Card UI Refinement (`src/components/UploadRoomStep.tsx` & `src/App.tsx`)
- **Clean Display**: As selected in preferences, show percentage (e.g. `1%`), uploaded / total size (e.g. `9.1 MB / 1.2 GB`), and remaining time (`~Xm Ys left`).
- **Clutter-Free Progress Ring**: Remove cluttered raw speed text overlays from card, keeping visual focus on clear completion percentage and ETA.

---

## 3. Zero-Copy Server Processing (`server.ts`)
- **Direct Offset Stream Pipe**: Ensure `/api/rooms/:code/chunk-upload` writes chunks directly to kernel page cache (`r+` stream) without V8 RAM buffering.

---

## Verification Plan
1. Compile applet with `compile_applet`.
2. Validate typescript build with `lint_applet`.
3. Verify live preview and restart dev server with `restart_dev_server`.
