# World Cup 2026 Dashboard

A resilient World Cup 2026 companion app built in **vanilla JavaScript** — no frameworks, just the DOM. It consumes the public [World Cup 2026 REST API](https://worldcup26.ir) through a shared resilience core (exponential backoff, stale-while-revalidate caching, live retry countdowns) and five independent interactive features, each practicing a different DOM/API pattern.

## Features

- **Tour Virtual de Sedes** — clickable stadium tour with `scrollIntoView` navigation and per-section error isolation (a failed matches request never blocks stadium browsing).
- **Matriz de Enfrentamientos** — a 12-group head-to-head grid built by crossing three endpoints (`groups`, `teams`, `games`); patches only the affected cells in place when results arrive, never re-rendering the whole grid.
- **Agenda Simultánea** — groups matches by date to surface days with simultaneous kickoffs, rendered as a split-column layout with skeleton loading states.
- **Dashboard del Fanático Incondicional** — a favorite-team dashboard with persisted preference (`localStorage`) and dynamic per-team theming via CSS custom properties.
- **Timeline Infinito** — chronological match feed with progressive rendering via `IntersectionObserver` (no HTTP pagination — all 104 matches load once, revealed in batches of 10 as you scroll).

## Resilience core

Every feature consumes the same `core/apiClient.js` instead of calling `fetch` directly:

- **429 / 500** → automatic retry with exponential backoff (1s, 2s, 4s, 8s), with a live countdown exposed back to the UI.
- **Cache fallback** — every successful response is cached in `localStorage`; if a request ultimately fails, the last known good response is served with a visible "stale data" indicator instead of a blank screen.
- Each feature defines its own recovery UX on top of this shared core: disabled-but-visible controls, per-section error messages, skeletons, or manual retry — but never an uncontrolled crash or empty state.

## Tech stack

- Vanilla JavaScript (ES modules), no framework
- [Vite](https://vitejs.dev) as the build tool / dev server
- CSS custom properties for theming (a World Cup 2026-inspired palette, plus dynamic per-team accent colors)
- `IntersectionObserver`, `localStorage`, and the native Fetch API — no external runtime dependencies

## Project structure

```
src/
├── core/            # apiClient.js, cache.js, retryCountdown.js
├── features/         # one folder per feature, each consumes core/apiClient.js
│   ├── tour-sedes/
│   ├── matriz-grupos/
│   ├── agenda-simultanea/
│   ├── dashboard-fanatico/
│   └── timeline-infinito/
├── shared/           # reusable UI bits: skeleton, flag icons, badges
├── theme.css         # World Cup 2026 color palette (CSS custom properties)
└── main.js           # tab navigation shell wiring all five features
```

## Running locally

```bash
npm install
npm run dev
```

Then open the local URL Vite prints (defaults to `http://localhost:5173`).

## Build

```bash
npm run build
npm run preview
```
