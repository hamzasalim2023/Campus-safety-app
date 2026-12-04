# IIT Campus Safety App: class prototype

CS 487 Software Engineering, Team Ruth.

A working demo of the app's core safety flows (panic button, late-night check-in, lower-risk
routing, campus alerts, emergency resources, officer dashboard) running against **simulated
conditions**. It is a prototype for the final report and presentation, **not a deployable
system**: SMS is simulated, there is no real 911 or campus radio link, and all data lives in
memory.

## Setup

Requires Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. No API keys are needed.

| Command | What it does |
|---|---|
| `npm run dev` | Dev server (also copies the MapLibre worker into `public/`) |
| `npm run build` / `npm start` | Production build and server |
| `npm test` | Vitest unit tests |
| `npm run test:report` | Runs the tests and writes `docs/test-results.md` (test ID, description, pass/fail) |
| `npm run lint` | TypeScript type check |
| `npm run gen:incidents` | Rebuilds `data/incidents-sample.json` (300 simulated incidents) |
| `npm run screenshots` | With the app running on port 3000: retakes the presentation screenshots in `docs/screenshots/` (Playwright; first run `npx playwright install chromium`) |
| `npm run deck` | Rebuilds `docs/IIT_Campus_Safety_Prototype.pptx` from those screenshots |

**Two windows for the demo.** The session is kept per browser tab, so you can sign in as a
student in one tab and as the officer in another. Put them side by side.

Restarting the server resets everything (in-memory store). The Demo Panel also has **Reset demo**.

## Tech stack

- Next.js 15 (App Router), TypeScript, Tailwind CSS 4
- MapLibre GL JS with the free OpenFreeMap "liberty" style
- Next.js API routes with an in-memory store (module singleton), clients poll every 1 s
- City of Chicago crime open data (fallback: bundled simulated sample)
- Public OSRM demo server for routes
- Vitest

## Demo script (about 5 minutes)

Before you start: `npm run dev`, open two browser windows side by side.

1. **Sign-in and roles (30 s).** Window 1: sign in as **Off-campus student**. Show the location
   permission screen (asked once, at sign-in, never during an emergency) and choose an option.
   Window 2: sign in as **Campus Security Officer**: it opens the Security Dashboard.
   In the Demo Panel press **Try officer action as student**: the server answers 403 and the
   app handles it (event log shows a `SECURITY` line). *TC 2.18, 2.19*
2. **Map and lower-risk route (60 s).** On the Map tab, point out the heat map ("Darker = more
   reported incidents"), the "Data last updated" label and the count of incidents near the
   saved home. Tap the **Off-campus apartment** chip. Up to 3 routes appear; the recommended one
   is highlighted with ETA and a Lower / Medium / Higher label, and may be slower ("+4 min,
   passes fewer reported incidents"). Turn on **Routing service down** and search again:
   "Routing unavailable. Showing direct line. Not risk-checked." Turn it off. *TC 2.1, 2.2, 2.14*
3. **Panic button, happy path (60 s).** Press and hold **SOS** for 1 second and let go:
   "Cancelled, no alert sent". Hold it again past 3 seconds (keep holding as long as you like:
   it still fires once). The phone shows "Sending to Campus Security…" and the delivery time
   in ms. The officer window flashes and beeps; click **Acknowledge**. Only now does the
   phone say "Campus Security received your alert at …". *TC 2.3, 2.4*
4. **Panic button, failure path (45 s).** Close the panic screen. In the Demo Panel choose
   location **Off-campus apartment** and turn on **Network offline**. Hold SOS again. The app
   cannot reach the server, so it shows the exact SMS text it would send, then
   **"Not confirmed. Call Campus Security now"** with a big call button and, because the user is
   off campus, a **Call 911** option. The officer still gets the alert (via SMS). Turn
   **Network offline** off. *TC 2.5, 2.6, 2.15*
5. **Late-night check-in (60 s).** Set the clock to **11:45 PM** and keep location off campus.
   Press **Send check-in prompt now** (or set speed to 60x and wait for the 45-minute timer).
   Open Check-In: "OUTSIDE SAFE ZONE", the 2:00 countdown and the big **I'M SAFE** button. Tap it:
   "Confirmed at 11:47 PM" appears only after the server saves it. Send another prompt, set
   speed **60x**, and let it run out: the event log shows the SMS to the emergency contact and
   the officer gets a **MISSED CHECK-IN** alert with last known location. Choose **Inside
   campus**: prompts stop. Press **GPS jitter at boundary**: status does not flicker (30 m
   buffer). *TC 2.7 to 2.13*
6. **Alerts and resources (30 s).** In the officer window, **Send Campus Alert** with severity
   CRITICAL. The phone shows a red banner over every tab until it is opened. Open Resources,
   turn on **Network offline**: "Core contact numbers available offline"; every number is a
   `tel:` link. *TC 2.16, 2.17*
7. **Resilience (15 s).** Turn on **Crash the map**: the Map tab shows "Map unavailable" while
   the panic button and check-in keep working. Turn it off and press **Try again**.

Finish by showing the **event log** (every simulated SMS, push and API call, with real and
simulated time) and `docs/test-results.md`.

## Feature-to-requirement table

| Feature | Where | Requirement / test case |
|---|---|---|
| 5 demo accounts, role routing, location permission at first sign-in | `app/page.tsx`, `app/app/page.tsx`, `components/LocationPermission.tsx` | Req 3.1.4, CCI-07, HCI-05, amendment 2.3, TC 2.18, 2.19 |
| Server-side officer role check (403) | `lib/server/http.ts` `requireOfficer` | Req 3.1.4, CCI-07, TC 2.18 |
| Role content: commuter transit/parking cards, off-campus home incidents, faculty note | `components/tabs/ResourcesTab.tsx`, `components/tabs/MapTab.tsx` | Req 3.1.4 |
| Heat map from Chicago crime data, fallback sample, freshness label | `lib/server/incidents.ts`, `components/tabs/MapTab.tsx` | Req 3.1.1, CCI-01, TC 2.14 |
| Lower-risk routing with risk labels, straight-line fallback | `lib/routing/score.ts`, `lib/server/routing.ts`, `app/api/route` | Req 3.1.1, CCI-02, CCI-03, HCI-01, TC 2.1, 2.2 |
| GPS lost: last known location + how to turn it back on | `components/tabs/MapTab.tsx`, `components/SimProvider.tsx` | TC 2.15 |
| Panic state machine (3 s hold, no upper limit, ack, SMS fallback, not confirmed) | `lib/panic/machine.ts`, `components/panic/*` | Req 3.1.2, CCI-04, CCI-06, HCI-02, TC 2.3 to 2.6 |
| Off-campus panic shows Call 911 | `components/panic/PanicOverlay.tsx` | Amendment 2.2 |
| Delivery latency in ms | `app/api/panic/route.ts`, panic overlay | Req 3.1.2 (5-second target) |
| Check-in engine (interval + 120 s response timer, I'm Safe cancels, escalation, safe-zone stop, 30 m buffer) | `lib/checkin/engine.ts`, `lib/server/store.ts`, `components/tabs/CheckInTab.tsx` | Req 3.1.5, CCI-05, HCI-03, risk R5, TC 2.7 to 2.13 |
| Campus notices with severity floor, critical banner | `components/tabs/AlertsTab.tsx`, `app/app/page.tsx` | Section 4.5, TC 2.16 |
| Emergency resources, `tel:` links, offline cache, emergency contact editor | `components/tabs/ResourcesTab.tsx`, `lib/resources.ts` | Req 3.1.3, HCI-04, TC 2.17 |
| Officer dashboard: live queue, map, detail, ack/resolve, broadcast, history | `app/officer/page.tsx`, `components/officer/OfficerMap.tsx` | Req 3.1.4, CCI-04, HCI-06, TC 2.18 |
| Contact info only for active alerts | `lib/server/views.ts` | Data minimization, TC 2.19 |
| Map isolated by an error boundary; panic/check-in do not import map code | `components/ErrorBoundary.tsx`, `app/app/page.tsx` | Architecture rule |
| Demo Control Panel + event log | `components/DemoPanel.tsx` | Test evidence |

## Project layout

```
app/                 pages (/, /app, /officer) and API routes (app/api/*)
components/          UI: phone frame, tabs, panic, demo panel, officer map
lib/config.ts        every tunable number (HOLD_MS, RESPONSE_WINDOW_S, ...)
lib/panic/           panic state machine (pure)
lib/checkin/         check-in engine (pure)
lib/routing/         route risk scoring (pure)
lib/server/          in-memory store, role checks, crime data, OSRM
data/                bundled simulated incidents
tests/               Vitest tests named with Test Plan IDs
docs/                test results, known limitations, AI usage log
```

## More

- [docs/known-limitations.md](docs/known-limitations.md)
- [docs/test-results.md](docs/test-results.md)
- [docs/ai-usage-log.md](docs/ai-usage-log.md)
