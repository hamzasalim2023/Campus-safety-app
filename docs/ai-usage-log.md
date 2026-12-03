# AI usage log

The prototype was built with Claude Code (Anthropic) from a written specification prepared by the
team ("Claude Code Prompt: IIT Campus Safety App Prototype"). The team reviewed and ran the
result. This log lists each major task, what was generated, and what needed fixing.

## Session 1 (2026-12-02): scaffold and core safety flows

| # | Task / prompt | What was generated | Fixes and notes |
|---|---|---|---|
| 1 | Scaffold Next.js 15 + TypeScript + Tailwind, config, types | `package.json`, `lib/config.ts` (all magic numbers), `lib/types.ts` (data model with the Implementation Plan gaps fixed: separate delivery status and officer status, check-in outcome) | Kept the existing repo and its `.gitignore`; added Node entries. |
| 2 | In-memory store, seed data, sign-in with 5 demo accounts, role routing | `lib/server/store.ts`, `lib/seed.ts`, `app/page.tsx`, auth API routes, `requireOfficer` 403 check | Session token kept per browser tab so a student and an officer can be signed in side by side. |
| 3 | Panic button state machine + UI | `lib/panic/machine.ts` (pure reducer), `PanicProvider`, `PanicButton`, `PanicOverlay`, panic API routes, simulated SMS route | Fixed design pseudocode bug: no upper limit on hold length (any hold of 3 s or more fires once). Never shows "received" before an officer ack. |
| 4 | Check-in engine + tab | `lib/checkin/engine.ts`, `CheckInTab`, check-in API | Fixed Implementation Plan issues: two timers (45 min interval, 120 s response instead of 180 s); "I'M SAFE" cancels escalation (pseudocode had it inverted); 30 m boundary buffer for GPS flicker. |
| 5 | Alerts tab | `AlertsTab`, critical banner in the app shell | Severity floor: CRITICAL is never hidden. |

## Session 2 (2026-12-03): map, officer dashboard, demo panel, tests, docs

| # | Task / prompt | What was generated | Fixes and notes |
|---|---|---|---|
| 6 | Resources tab | `ResourcesTab` with `tel:` links, offline cache, emergency contact editor, role content | First version only cached the list after the tab was opened, so going offline first showed the built-in copy. Fixed by caching at app start. |
| 7 | Demo Control Panel | `DemoPanel`: clock and speed, location presets, walk route, GPS jitter demo, all condition toggles, 403 test, live event log | Speed buttons overflowed the panel; made the row wrap. |
| 8 | Crime data + heat map | `lib/server/incidents.ts`, `/api/incidents`, `scripts/generate-sample-incidents.mjs`, `data/incidents-sample.json` (300 simulated points) | The Chicago API took ~7 s, so the first 6 s timeout always fell back to sample data. Raised to 15 s and shared one in-flight request between callers. |
| 9 | Map tab | `MapTab` with MapLibre, heat map, "You" dot, safe zone outline, preset chips, route list | Two bugs found when run in the browser: (a) MapLibre 6's web worker could not be loaded through Next's webpack build: fixed by copying the worker to `public/` (`scripts/copy-maplibre-worker.mjs`) and calling `setWorkerUrl`; (b) the map was 0 px tall because MapLibre sets `position: relative` on its container: fixed with a wrapper div. |
| 10 | Lower-risk routing | `lib/routing/score.ts`, `lib/server/routing.ts`, `/api/route` | Public OSRM returned only one route for most trips, so there was nothing to compare: added via-point alternatives with de-duplication. With 2000 real incidents every route was labelled "Higher": changed labels to compare with the area average. The 35th St Red Line point sat in the expressway median and produced a 115-minute car detour: moved it to the 35th St entrance. |
| 11 | Officer dashboard | `/officer` page, `OfficerMap`: live queue with flash + beep, map markers, detail panel, acknowledge / resolve, broadcast form, history | Marker styling first overwrote MapLibre's own classes; switched to `classList`. |
| 12 | Tests + report | 44 Vitest tests in `tests/` named with Test Plan IDs; `scripts/test-report.mjs` writes `docs/test-results.md` | One test compared an encoded URL string; fixed to read the query parameter. The report script broke on the space in the project path; fixed by using a relative output path. Converted `vitest.config` to ESM. |
| 13 | Docs | `README.md` (setup, demo script, requirement table), `docs/known-limitations.md`, this log | |

## How the output was checked

- `npx tsc --noEmit` and `npm run build` after each step.
- `npm test`: 44 of 44 passing (see `docs/test-results.md`).
- Manual run in a browser (student window + officer window): sign-in, map and routing with live
  Chicago data, panic happy path with officer ack, panic with network offline (SMS fallback,
  "Not confirmed", Call 911 off campus), check-in prompt, offline resources, 403 test.

## Things the team should still review

- Emergency phone numbers in `lib/resources.ts`.
- The safe-zone polygon in `lib/places.ts` (approximate).
- Wording on every safety screen (aimed at international students: short and plain).
