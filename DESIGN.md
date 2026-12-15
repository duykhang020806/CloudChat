---
name: CloudChat
description: Consumer 1-on-1 web messenger combining a 3-zone Telegram-inspired workspace with Be Vietnam Pro typography and dual Light/Dark appearances.
colors:
  slate-canvas: "#0e1621"
  slate-rail: "#0b121b"
  slate-panel: "#17212b"
  slate-surface: "#202b36"
  slate-active: "#2b5278"
  azure-fill: "#296eb8"
  azure-text: "#73a8e2"
  daylight-canvas: "#e5ebef"
  daylight-rail: "#f4f6f8"
  daylight-panel: "#ffffff"
  daylight-bubble: "#dff2ff"
  daylight-azure: "#1976d2"
  ink-dark: "#f5f7fa"
  ink-light: "#111827"
  online-emerald: "#4fae4e"
  danger-coral: "#ec6058"
typography:
  body:
    fontFamily: "Be Vietnam Pro, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
  title:
    fontFamily: "Be Vietnam Pro, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  meta:
    fontFamily: "Be Vietnam Pro, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "0em"
rounded:
  xs: "6px"
  sm: "8px"
  md: "12px"
  lg: "14px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.azure-fill}"
    textColor: "{colors.ink-dark}"
    rounded: "{rounded.sm}"
    height: "42px"
  button-primary-hover:
    backgroundColor: "#357ec9"
  input-field:
    backgroundColor: "{colors.slate-surface}"
    textColor: "{colors.ink-dark}"
    rounded: "{rounded.sm}"
    height: "42px"
  rail-item:
    backgroundColor: "transparent"
    textColor: "#9fb0c4"
    rounded: "{rounded.sm}"
    width: "62px"
  bubble-mine:
    backgroundColor: "{colors.slate-active}"
    textColor: "{colors.ink-dark}"
    rounded: "{rounded.md}"
    padding: "9px 14px 8px"
  bubble-theirs:
    backgroundColor: "#182533"
    textColor: "{colors.ink-dark}"
    rounded: "{rounded.md}"
    padding: "9px 14px 8px"
---

# Design System: CloudChat

## Overview
**Creative North Star: "Focused Consumer Messenger"**

CloudChat is structured as a calm, commercial-grade consumer messaging application rather than an admin dashboard or technical showcase. The layout pairs a 3-zone desktop shell (left folder rail, conversation column, active chat stage with dockable info drawer) with generous `Be Vietnam Pro` typography and roomier `56px` / `336px` proportions so Vietnamese and English conversations scan effortlessly across desktop and mobile browsers.

Both Dark (`#0e1621` / `#17212b`) and Light (`#e5ebef` / `#ffffff`) appearances are first-class, with high-contrast text roles and zero decorative gradients, neon halos, or SaaS marketing cards.

**Key Characteristics:**
- 3-zone desktop navigation (`72px` folder rail + `336px` conversation list + fluid chat workspace + optional `310px` info drawer).
- `Be Vietnam Pro` typography at a comfortable `14px` body scale with tabular timestamps and read ticks placed inline inside message bubbles.
- Edge-to-edge docked composer (`56px` min-height) on desktop and mobile, plus native-feeling slide-in thread navigation on mobile (`<= 767px`).
- Uniform `lucide-react` chrome (`1.85` stroke) with Apple Emoji reserved strictly for message expressions and the emoji picker.

## Colors
Every UI surface and interactive state resolves through CSS custom properties (`--cc-*`) in [index.css](file:///c:/Users/as/Downloads/CloudChat/frontend/src/index.css) across Dark, Light, and System (`prefers-color-scheme`) modes.

### Primary & Neutral (Dark Appearance — Slate Night)
- **Slate Canvas** (`#0e1621` / `--cc-bg`): Main message stream backdrop.
- **Slate Rail** (`#0b121b` / `--cc-rail`): Left `72px` folder rail.
- **Slate Panel** (`#17212b` / `--cc-sidebar`): Conversation list, headers, composer bar, info drawer, and modals.
- **Slate Surface** (`#202b36` / `--cc-surface`): Secondary buttons, accordion headers, and elevated menus.
- **Slate Active** (`#2b5278` / `--cc-surface-active` / `--cc-bubble-mine`): Active conversation row and outgoing message bubbles.
- **Azure Fill** (`#296eb8` / `--cc-primary`): Filled primary CTA buttons and send circle with `#ffffff` text (`> 5.3:1` contrast).
- **Azure Text** (`#73a8e2` / `--cc-accent-text`): Active rail icon/label, links, and focus indicators on dark panels (`~6.0:1` contrast).

### Primary & Neutral (Light Appearance — Classic Daylight)
- **Daylight Canvas** (`#e5ebef` / `--cc-bg`): Calm neutral chat stream backdrop.
- **Daylight Rail** (`#f4f6f8` / `--cc-rail`): Left folder rail.
- **Daylight Panel** (`#ffffff` / `--cc-sidebar`): Conversation list, headers, incoming bubbles, composer bar, and info drawer.
- **Daylight Bubble** (`#dff2ff` / `--cc-bubble-mine`): Outgoing message bubble paired with `#111827` primary ink and `#295c85` timestamp ink.
- **Daylight Azure** (`#1976d2` / `--cc-primary` / `--cc-accent-text`): Active row fill, primary buttons, and text accents.

**The Dual-Token Contrast Rule.** Never reuse a bright link accent directly behind `#ffffff` button text; filled primary actions reference `--cc-primary` (`#296eb8` dark / `#1976d2` light), while text/icon accents on panels reference `--cc-accent-text` (`#73a8e2` dark / `#1976d2` light).

## Typography
**UI & Display Font:** `'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif` (loaded at weights `400`, `500`, `600`, `700` in [index.html](file:///c:/Users/as/Downloads/CloudChat/frontend/index.html)), tuned for sharp Vietnamese diacritics and calm scanability.

### Hierarchy
- **Modal & Section Title** (`600`, `16px–17px`, line-height `1.3`): Dialog headers and empty-workspace headings.
- **Partner Header & Conversation Title** (`600`, `14px–15px`, line-height `1.35`): Active chat header and list row titles.
- **Message Body & Form Inputs** (`400`, `14px`, line-height `1.45–1.46`): Main stream copy, search inputs, and composer.
- **Secondary Preview & Subtitles** (`400–500`, `13px–13.5px`, line-height `1.4`): Conversation previews and partner status.
- **Inline Bubble Timestamp & Rail Labels** (`500`, `11px–11.5px`, `font-variant-numeric: tabular-nums`): Bubble bottom-right time/ticks and rail labels.

## Layout
- **Desktop (`>= 1025px`):** Full `100dvh` 3-zone shell: `72px` left folder rail + `336px` conversation list + fluid `1fr` chat workspace + toggleable `310px` right info panel.
- **Tablet (`768px – 1024px`):** `72px` folder rail + `300px` conversation list + fluid chat workspace; right info panel opens as an overlay drawer with scrim.
- **Mobile (`<= 767px`):** Left folder rail hides; hamburger menu button and horizontal folder tabs appear in the `100%` conversation list; selecting a chat slides the chat workspace full-screen (`100dvh`).

## Elevation & Depth
Surface hierarchy relies primarily on crisp tonal steps (`--cc-rail` -> `--cc-bg` -> `--cc-sidebar` -> `--cc-surface`) and `1px` structural borders (`--cc-border`, `--cc-border-subtle`). Floating overlays (dropdown menus, message action popovers, modals) use restrained offset shadows (`--cc-shadow-md`, `--cc-shadow-lg`) without heavy decorative blur.

## Shapes
- **Bubbles:** Rounded (`12px`) with a tighter (`4px`) tail corner on the sender's bottom edge.
- **Controls & Inputs:** Gently curved (`8px` radius) across auth forms, buttons, search bars, and folder rail items; avatars and primary send/mic actions remain circular (`9999px`).
- **Composer Bar:** Edge-to-edge full-width surface (`0px` outer radius, `1px` top border) anchored at the bottom of the chat stage.

## Components
- **Left Folder Rail (`.tg-folder-rail`):** Vertical `72px` navigation strip with menu trigger, `Tất cả`, `Bạn bè`, `Lời mời` (with numeric badge), `Đã ẩn`, plus bottom Light/Dark toggle, Add Friend, and Settings shortcuts.
- **Auth Card (`.fpt-form-card`):** Focused centered `420px` card with CloudChat header, `VI`/`EN` + Light/Dark controls, `Đăng nhập` / `Tạo tài khoản` tabs, `42px` inputs, Google OAuth, and math anti-bot verification when triggered.
- **Message Bubble (`.tg-msg-bubble`):** Supports text, reply quote bar, voice player, file card, image/video media, and inline bottom-right timestamp + single/double read checkmarks.
- **Docked Composer (`.tg-input-area`):** Edge-to-edge `56px` bar with attachment trigger, input, Apple emoji picker, and circular Send/Mic button; cleanly swaps to voice recorder or strict block/friend-request notice bars when applicable.

## Do's and Don'ts
### Do:
- **Do** use CSS custom properties (`--cc-*`) for every surface, border, and text color across Dark, Light, and System themes.
- **Do** preserve `lucide-react` icons (`1.85` stroke) for all UI chrome and reserve Apple Emoji strictly for user message expressions and the emoji picker.
- **Do** keep `Be Vietnam Pro` (`14px` base) and `56px` header / `336px` sidebar proportions consistent across desktop views.

### Don't:
- **Don't** add SaaS marketing showcases, fake user transcripts, gradient text, or decorative neon glows anywhere in production UI.
- **Don't** bypass `DisableDevtool` (`frontend/src/main.jsx`), security headers (`frontend/public/_headers`), or the strict friend-only and bidirectional unfriend-on-block rules.
