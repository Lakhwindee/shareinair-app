# Implementation Plan: Fix Random Room Code Entry Across Cloudflare Edge & Server

A critical flaw was discovered in `functions/api/[[route]].ts` (the Cloudflare Pages/Worker edge router that directly powers `shareinair.com`):
When a client requests `GET /api/rooms/:code` for an invalid or non-existent room code, the Cloudflare worker was explicitly coded to **"Return blank default structure rather than 404" with HTTP 200 OK** (`{ code, roomName: "Room #" + code, isPaused: false, isEnded: false, files: [], members: [] }`).
Because `shareinair.com` returned HTTP 200 OK with a fake room object for **any random code**, the client immediately assumed the room existed and opened it.

Additionally, `functions/api/[[route]].ts` auto-created rooms on non-existent codes across `POST /api/rooms`, `POST /api/rooms/:code/files`, and `POST /api/rooms/:code/upload`.

---

## User Review Required

> [!IMPORTANT]
> Once this plan is executed:
> 1. Any random, non-existent, or invalid 6-digit code entered on `shareinair.com` or local preview will strictly return **HTTP 404 Not Found** and display an error message ("Room does not exist. Please check the code.").
> 2. The Cloudflare Edge API and Express backend will refuse to auto-create rooms when a user supplies an arbitrary room code.
> 3. A fresh production bundle (`npm run build`) will be compiled and committed so that pushing to GitHub instantly deploys the fix to `shareinair.com`.

---

## Proposed Changes

### Cloudflare Edge Worker (`functions/api/[[route]].ts`)

- **`GET /api/rooms/:code`**:
  - Remove the fallback that returned HTTP 200 with blank default room structure.
  - Return HTTP 404: `{ error: "Room not found. Please verify the 6-digit code or ask the host.", code }`.
- **`POST /api/rooms`**:
  - If `rawCode` is supplied by the user and the room does not exist in `roomsMap`, return HTTP 404 immediately.
  - Only allow room creation if generating a new room without a pre-existing user-typed code.
- **`POST /api/rooms/:code/files`**, **`POST /api/rooms/:code/upload`**, **`POST /api/rooms/:code/chunk-upload`**:
  - Require that the room exists. If `!room`, return HTTP 404 instead of auto-creating an empty room.

### Client Validation Safeguard (`src/App.tsx` & `src/services/firebase.ts`)

- In `src/services/firebase.ts` (`getRoomFromServer`), if the response contains empty default data without host information or valid creation metadata, treat it as null / not found.
- In `src/App.tsx` (`handleJoinOrCreateRoom`), verify that when joining as receiver, if the room does not have a host or files or active presence, do not fall back to room creation.

### Production Build & Deployment Artifacts

- Run `npm run build` to update `./dist` (`dist/assets/*.js` and `dist/index.html`).
- Commit all changes cleanly to `main` and `master` branches in Git.

---

## Verification Plan

### Automated Tests & Checks
- Compile codebase using `compile_applet`.
- Verify TypeScript types with `npm run lint`.
- Verify production build succeeds with `npm run build`.

### Manual Testing Walkthrough
1. **Invalid Code Test**:
   - Enter `000000` or `981935` (random non-existent 6-digit code) into the "CODE: E.G. 981935" input field and click "Enter Room".
   - Verify that the room **does NOT open**.
   - Verify that a clear red error message ("Room does not exist. Please check the code.") is displayed.
2. **Valid Room Test**:
   - Generate a valid room via "Generate Code" (Host).
   - Enter the generated code from another device or incognito window.
   - Verify that the valid room opens smoothly and files/members sync seamlessly.
