# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Everyday consumers using an online messaging application for personal, 1-on-1 communication in Vietnamese or English directly from desktop, tablet, or mobile web browsers without installing a native app.

CloudChat is a consumer messaging product—never an admin dashboard, SaaS landing page, or technical cloud-infrastructure showcase.

## Product Purpose

Deliver fast, private, real-time personal messaging in the browser with commercial-grade polish and native-application ergonomics.

Success means frictionless daily communication: reliable real-time message delivery, intuitive friend discovery and safety controls, rich personal media (voice notes, images, files, emoji), and a calm, responsive interface that feels like a mature consumer messenger.

## Positioning

A browser-native consumer messenger combining desktop-grade usability and mobile responsiveness—without requiring installation—with strict friend-only privacy boundaries and self-owned distributed infrastructure behind the scenes.

Prioritizes personal communication and a distinctive CloudChat brand identity over decoration, generic AI templates, or technical/SaaS framing.

## Operating Context

- **Production surface**: Web SPA served via Cloudflare Workers/Assets (`https://chat.mahira.top`, `frontend/`) backed by a distributed Node.js + Express + Socket.IO + PostgreSQL cluster on AWS (`backend/`).
- **Viewports & input**: Desktop (`>= 1025px`), tablet (`768px–1024px`), and mobile (`<= 767px`) web browsers, supporting both keyboard-driven desktop workflows and touch-first mobile usage.
- **Core user workflows**: Account sign-in/registration (email/password or Google OAuth), finding friends via search or QR friend cards/scanning, managing incoming/sent friend requests, real-time 1-on-1 chatting (reply, forward, revoke, delete for me, voice notes, images, file attachments, in-chat search, per-chat wallpaper/color customization), managing blocked/hidden conversations, and updating user profile/password.

## Capabilities and Constraints

### Confirmed Capabilities to Preserve
- **Authentication & profile**: Email/password registration and login (BCrypt + 30-day HS256 JWT), Google OAuth (Google Identity Services), anti-bot challenge when triggered, session persistence, logout, profile editing (avatar crop/presets, bio, DOB, gender), and password change.
- **Real-time 1-on-1 messaging**: Socket.IO + REST messaging (`backend/src/routes/messages.js`), official `cloudchat` system account (`CLOUDCHAT_SYSTEM_BOT`), reply, forward/share, two-sided revoke, delete-for-me, read receipts, online presence and anti-skew heartbeat (`25s` client heartbeat / `70s` offline threshold), voice note recording/playback (pause, resume, waveform), image upload/preview with local IndexedDB + memory cache (`frontend/src/chatMediaDb.js`), file attachments, Apple Emoji rendering (`frontend/src/appleEmoji.jsx`), in-chat search, and per-chat wallpaper/color presets.
- **Friend & safety model**: Username/user search, QR code friend card generation/download and camera/image QR scanning, pending received/sent friend requests, strict friend-only messaging (except the `cloudchat` system account), bidirectional block (permanently unfriends and requires a new accepted friend request after unblocking), and Blocked / Hidden management.
- **Bilingual UI**: Consistent Vietnamese (default, `<html lang="vi">`) and English translations across the app.

### Technical & Security Constraints
- Preserve 100% of backend architecture, API contracts (`/api/auth`, `/api/friends`, `/api/messages`, `/api/upload`, `/live`, `/ready`, `/health`), Socket.IO events, PostgreSQL schema (`backend/migrations/001_initial.sql`), authentication, and security mechanisms.
- Preserve `DisableDevtool` runtime guard in `frontend/src/main.jsx` (keeping right-click, text selection, copy, paste, and cut enabled).
- Preserve strict security headers in `frontend/public/_headers` (`X-Frame-Options: SAMEORIGIN`, `Content-Security-Policy: frame-ancestors 'self'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS) and backend CORS/security headers (`backend/src/server.js`).
- Never ship fabricated users, synthetic chat transcripts, or mock data in production views.
- Validate all existing user flows after any frontend changes; never deploy to production without explicit user approval.

### Open Decisions & Redesign Scope
- **Frontend redesign freedom**: The entire frontend (layout, navigation, components, typography, color system, and interaction patterns) may be redesigned from scratch; the existing `DESIGN.md` and Midnight Blue aesthetic are **not** binding and should not be kept merely for compatibility.
- **Reserved group chat schema**: `groups` and `group_members` tables are reserved in `backend/migrations/001_initial.sql`, with no group API routes or UI exposed yet (scope remains open/future roadmap).

## Brand Commitments

- **Brand name**: `CloudChat` (official system account: `@cloudchat`).
- **Identity direction**: Establish a distinctive, commercial-grade CloudChat brand identity; eliminate generic AI-template aesthetics and SaaS-dashboard patterns.
- **Ergonomic benchmarks**: Draw functional and interaction inspiration from Apple Messages, Telegram, and WhatsApp without copying any single product wholesale.
- **Non-binding legacy style**: Existing `DESIGN.md` and Midnight Blue styling are superseded whenever a new visual direction is established.
- **Existing brand assets on disk**: `frontend/public/favicon.svg`, `frontend/public/og-image.png`, `frontend/public/og-image.jpg`, and icon link in `frontend/index.html` (brand mark/icon unification is open during redesign).

## Evidence on Hand

- **Frontend application**: `frontend/src/App.jsx`, `frontend/src/App.css`, `frontend/src/index.css`, `frontend/src/api.js`, `frontend/src/chatClient.js`, `frontend/src/ChatImage.jsx`, `frontend/src/chatMediaDb.js`, `frontend/src/appleEmoji.jsx`, `frontend/src/ErrorBoundary.jsx`, `frontend/src/main.jsx`.
- **Backend & schema**: `backend/src/server.js`, `backend/src/socket.js`, `backend/src/db.js`, `backend/src/routes/*.js`, `backend/migrations/001_initial.sql`.
- **Documentation**: `README.md`, `docs/CloudChat-*.md`, and incumbent `DESIGN.md` (non-binding for redesign).
- **Absences not to fabricate**: No mock user profiles, fake conversations, invented testimonials, pricing, or unverified usage claims.

## Product Principles

1. **Communication Over Decoration**: Prioritize conversation legibility, rapid scanning, and frictionless messaging over ornamental chrome.
2. **Native-App Feel in the Browser**: Structure navigation, layout, and interactions like a mature commercial messaging app, never a web dashboard or generic template.
3. **Privacy & Safety by Design**: Friend-only messaging, strict bidirectional unfriend-on-block, runtime security guards, and authentic empty states are core invariants.
4. **Preserve System Truth, Rethink the Surface**: Keep backend APIs, WebSocket protocols, auth, database schemas, and user capabilities intact while giving the frontend room for a complete visual and UX evolution.
5. **Bilingual Parity & Cross-Device Ergonomics**: Deliver consistent Vietnamese and English UX alongside responsive desktop, tablet, and mobile ergonomics.

## Accessibility & Inclusion

- Maintain complete Vietnamese (default) and English UX copy parity across auth, chat, friend requests, settings, and error/empty states.
- Support keyboard navigation, visible focus states, reduced-motion preferences, strong text contrast, and comfortable mobile touch targets.
