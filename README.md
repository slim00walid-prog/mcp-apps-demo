# mcp-apps-demo

**A tool result that renders as real UI inside the agent.** This is the MCP Apps pattern, demonstrated end-to-end in two files: a `search-rooms` tool returns room offers, and the host renders an interactive room-picker widget (a `ui://` HTML resource) right in the conversation — Claude, ChatGPT, or any MCP Apps-capable host.

```
┌─ agent conversation ─────────────────────────┐
│ "find me a room for July 10, 2 nights"       │
│                                              │
│  ┌─ widget (sandboxed iframe) ────────────┐  │
│  │ 🛏️ Standard Queen   120 EUR  [Select] │  │
│  │ 🌇 Deluxe King      185 EUR  [Select] │  │
│  │ ✨ Skyline Suite    320 EUR  [Select] │  │
│  └────────────────────────────────────────┘  │
│ clicking Select hands the choice back to     │
│ the agent as a follow-up message             │
└──────────────────────────────────────────────┘
```

## The one idea that matters

A tool result has **two audiences**, and mixing them is the classic mistake:

| Audience | Field | Contains |
|---|---|---|
| The **model** | `structuredContent` | prices, policies, offer ids — what reasoning needs |
| The **widget** | `_meta.widgetData` | emoji, marketing blurbs, images — what pixels need |

Display data in the model's context burns tokens and invites hallucination over things the model should never reason about. The split keeps reasoning clean and rendering rich — and it's what app-store compliance review looks for. I run this exact pattern in production for live hotel bookings inside Claude and ChatGPT; this repo is the minimal, generic version of it.

## Run it

```bash
npm install && npm start
# MCP endpoint:    POST http://localhost:3040/mcp
# Widget preview:  http://localhost:3040/widget   (standalone fallback data)
```

Connect to Claude:

```bash
claude mcp add demo-hotel --transport http http://localhost:3040/mcp
```

Ask: *"find me a room for 2026-07-10, two nights"* — the widget renders with the live tool data.

## How the pieces connect

1. **The UI is an MCP resource** (`ui://demo-hotel/rooms.html`, `text/html`) — hosts fetch it once and sandbox it.
2. **The tool links to it** via annotations/`_meta` — both conventions side by side, so any host finds it:
   - `"openai/outputTemplate": "ui://demo-hotel/rooms.html"` (OpenAI Apps)
   - `ui: { resourceUri: "ui://demo-hotel/rooms.html" }` (MCP Apps)
3. **The widget is host-agnostic**: reads `window.openai.toolOutput`, listens for `postMessage`, and falls back to demo data when opened standalone — so it's always inspectable in a plain browser.
4. **Interaction flows back**: Select → `sendFollowUpMessage` / postMessage → the agent continues the booking in conversation.

## Production notes

The real version of this pattern adds: per-hotel dynamic registries (onboard a property with zero redeploys), live PMS availability and booking, strict CSP headers on the resource, and Vite single-file React builds instead of a hand-rolled HTML file. Start here; add machinery when you measure the need.

---

Built by **Walid Slim** — [portfolio](https://slim00walid-prog.github.io/portfolio/) (itself an MCP server: `npx -y github:slim00walid-prog/portfolio`) · related: [nestjs-mcp-kit](https://github.com/slim00walid-prog/nestjs-mcp-kit)

MIT
