# Implementation Plan - Robust Server-Driven Room Synchronization

## Overview
Re-architect room creation, join validation, and real-time synchronization to rely entirely on the high-performance Express server memory and Server-Sent Events (SSE) stream. This completely eliminates Firestore quota limits and ensures that when a host creates a 6-digit room code, any friend/receiver can join instantly without errors.

## Proposed Changes

### 1. Server-Side Room Persistence & Persistence (`server.ts`)
- Ensure all created rooms and files are stored in Express in-memory maps (`rooms`) with disk backup (`rooms.json`) so they survive restarts.
- Ensure `POST /api/rooms` instantly registers new rooms and returns them with `isEnded: false`, `allowMemberUploads`, and member profiles.
- Ensure `GET /api/rooms/:code` returns immediate 200 OK with full room details when valid.

### 2. Client-Side Room Operations (`src/services/firebase.ts` & `src/App.tsx`)
- Disable Firestore read/write fallback when `isFirestoreQuotaExhausted()` is true, routing 100% of room lookups and syncs through `/api/rooms`.
- Simplify `getRoomFromFirestore` and `createOrUpdateRoomInFirestore` to rely exclusively on the Express backend when quota is reached or forced.
- Ensure receiver join validation cleanly checks `/api/rooms` and accepts 6-digit codes instantly.

## Verification Plan
- Build and compile applet successfully.
- Test room creation and receiver join flow via API curl commands.
