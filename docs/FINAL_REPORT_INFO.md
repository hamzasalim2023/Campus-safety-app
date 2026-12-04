# Final Report Info Pack

This file collects everything the team needs to write the CS 487 final report. Every fact comes
from the code, tests, docs and git history in this repo, or from our earlier reports (Analysis
Report, Design Report, Implementation Plan). Anything we could not confirm from those sources is
marked **TODO: team to confirm**.

Sources used:

- Code: `app/`, `components/`, `lib/`, `tests/`, `scripts/` (branch `feature/prototype`)
- Docs: `README.md`, `docs/known-limitations.md`, `docs/test-results.md`, `docs/ai-usage-log.md`, `docs/screenshots/INDEX.md`
- Earlier reports: Analysis Report (Sept 20, 2026), Design Report (Oct 30, 2026), Implementation Plan (Nov 8, 2026)
- Test run: `npm run test:report` on Dec 3, 2026

---

## 1. Cover Page Info

| Field | Value |
|---|---|
| Title | IIT Campus Safety App Final Report |
| Team | Team Ruth |
| Course | CS 487 |
| Members | Mazin Haider, Muhammad Ahmad Hasan, Hamza Salim, William Taylor, Majid Raza |
| Date | TODO: team to confirm |

Earlier reports used "Last, First" order on the cover (Haider, Mazin; Hasan, Muhammad Ahmad; Salim,
Hamza; Taylor, William; Raza, Majid). Use the same order for consistency.

---

## 2. Prototype Overview

### 2.1 What was built

A working web prototype of the IIT Campus Safety App. It demonstrates the core safety flows against
**simulated conditions**. It is a class prototype, not a deployable system.

It has three parts, matching the Design Report architecture (Section 2.2):

1. **Student app** (`/app`). A phone-shaped web page with four tabs (Map, Check-In, Alerts,
   Resources) and an SOS panic button that stays on screen. Used by four roles: on-campus student,
   off-campus student, commuter, faculty.
2. **Officer dashboard** (`/officer`). Live alert queue, alert map, alert detail with
   Acknowledge / Mark Resolved, campus alert broadcast form, alert history.
3. **Backend**. Next.js API routes (`app/api/*`) with an in-memory store. Handles sign-in, role
   checks, panic alerts, check-in timers and escalation, notices, crime data and routing.

Plus a **Demo Control Panel** (presenter only) that controls the simulated clock, GPS location and
failure conditions (network offline, GPS lost, routing down, and so on), and shows a live event
log of every simulated SMS, push and API call.

### 2.2 Tech stack

| Layer | Technology (version from `package.json`) |
|---|---|
| Framework | Next.js 15 (App Router), React 19 |
| Language | TypeScript 5.9 |
| Styling | Tailwind CSS 4 |
| Map | MapLibre GL JS 6 with the free OpenFreeMap "liberty" style |
| Crime data | City of Chicago open data API (`data.cityofchicago.org`, dataset `ijzp-q8t2`), fallback to a bundled sample of 300 simulated incidents |
| Routing | Public OSRM demo server (`router.project-osrm.org`) |
| Backend storage | In-memory store (one module singleton), no database |
| Live updates | Clients poll the server every 1 second (`POLL_MS = 1000`) |
| Tests | Vitest 5 |
| Presentation tooling | Playwright (screenshots), pptxgenjs and sharp (slide deck), tsx |

No API keys are needed.

### 2.3 How to run it

Requires Node.js 20 or newer.

```bash
npm install
npm run dev          # open http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm run dev` | Dev server (also copies the MapLibre worker into `public/`) |
| `npm run build` / `npm start` | Production build and server |
| `npm test` | Runs the 44 Vitest tests |
| `npm run test:report` | Runs the tests and writes `docs/test-results.md` |
| `npm run lint` | TypeScript type check |
| `npm run gen:incidents` | Rebuilds `data/incidents-sample.json` (300 simulated incidents) |
| `npm run screenshots` | With the app running: retakes all screenshots in `docs/screenshots/` |
| `npm run deck` | Rebuilds the slide deck `docs/IIT_Campus_Safety_Prototype.pptx` |

Demo tip: the session is kept per browser tab, so sign in as a student in one window and as the
officer in another and put them side by side. Restarting the server clears all data.

Do not run `npm run build` while `npm run dev` is running: it overwrites the dev server's `.next`
folder and the dev server breaks until restarted.

### 2.4 Project folder structure

```
app/
  page.tsx               sign-in page (5 demo accounts)
  app/page.tsx           student app shell (tabs, SOS button, critical banner)
  officer/page.tsx       officer dashboard
  api/                   backend API routes
    auth/                signin, me
    panic/               create alert, poll status, delivery status, cancellation note
    checkin/respond/     "I'M SAFE"
    officer/             alerts (list, ack, resolve), notices (broadcast); officer only
    contacts/            emergency contacts (add, edit, delete)
    incidents/           crime data for the heat map
    route/               lower-risk routing
    notices/, resources/, sync/
    sim/                 Demo Control Panel: state, reset, checkin-now, sms, log
components/
  tabs/                  MapTab, CheckInTab, AlertsTab, ResourcesTab
  panic/                 PanicButton, PanicOverlay, PanicProvider
  officer/OfficerMap.tsx
  DemoPanel.tsx, LocationPermission.tsx, PhoneFrame.tsx, ErrorBoundary.tsx, SimProvider.tsx, SyncProvider.tsx
lib/
  config.ts              every tunable number
  types.ts               data model
  panic/machine.ts       panic state machine (pure logic)
  checkin/engine.ts      check-in engine (pure logic)
  routing/score.ts       route risk scoring (pure logic)
  server/                in-memory store, role checks, crime data, OSRM client, officer views
  resources.ts, places.ts, geo.ts, seed.ts, sim.ts
data/incidents-sample.json   300 simulated incidents
tests/                   6 Vitest files named by Test Plan ID
scripts/                 helper scripts (see Section 7)
docs/                    test results, limitations, AI log, screenshots, slide deck, this file
```

### 2.5 How the parts connect

```
 Student app (/app)            Officer dashboard (/officer)
   polls every 1 s                 polls every 1 s
        |                                |
        +------------+     +-------------+
                     v     v
              Next.js API routes (app/api/*)
              - role check on every request (requireUser / requireOfficer)
              - store.tick() advances check-in timers on every request
                     |
              In-memory store (lib/server/store.ts)
              users, sessions, contacts, alerts, check-ins, notices, event log, sim state
                     |
        +------------+------------+
        v                         v
 City of Chicago crime API   Public OSRM routing server
 (fallback: cache, then       (fallback: straight line,
  bundled sample)              "Not risk-checked")
```

- **Sign-in:** one-click demo accounts. The server returns a random session token
  (`crypto.randomUUID()`), stored per browser tab and sent in the `x-session-token` header.
- **Panic:** student app POSTs `/api/panic` with a minimal payload (user, role, lat/lng, accuracy,
  timestamp, type). The alert appears in the officer queue on the officer's next poll. When the
  officer acknowledges, the student app sees it on its next poll of `/api/panic/[id]`.
- **SMS fallback:** `/api/sim/sms` stands in for an SMS gateway. It is treated as a separate
  channel, so it still works when the Demo Panel's "Network offline" switch is on. Nothing is
  actually sent; the text goes to the event log.
- **Check-in:** the server runs the check-in timers. Every API request calls `store.tick()`, which
  creates prompts, expires them and escalates missed ones.
- **Isolation:** the map is wrapped in an error boundary, and the panic and check-in code do not
  import any map or routing code, so a map crash does not stop the safety features.

---

## 3. Updates to Requirements and Design

### 3.1 Changes from the original design

| # | What the design said | What we built | Why |
|---|---|---|---|
| 1 | **Safety check-in.** The Analysis Report listed four functional requirements (3.1.1 to 3.1.4). Check-in was added during the Test Plan. | Check-in is a full requirement, **3.1.5**, with its own engine (`lib/checkin/engine.ts`), tab and 9 test cases (TC 2.7 to 2.13). | It was added in the Test Plan and kept in the Design Report. The Implementation Plan (Section 2.1) questioned whether it duplicates the panic button; we kept it because it covers the case where the student cannot press anything. TODO: team to confirm this reasoning matches the team's decision. |
| 2 | **Panic hold.** Design pseudocode: `if button_hold >= 3 && button_hold <= 5`, so a hold longer than 5 s sent nothing. | Any hold of **3 s or more fires exactly once**. No upper limit. Release before 3 s cancels. | A frightened user may hold the button longer. Flagged in Implementation Plan 1.2 and 3.4. Tested by "an 8 s hold still fires, exactly once". |
| 3 | **Check-in response window.** Pseudocode used 180 s (3 min). Text and Test Plan said 2 minutes. | `RESPONSE_WINDOW_S = 120`. Two separate timers: interval timer (45 min) and response timer (120 s). | Match the Test Plan. Flagged in Implementation Plan 1.2. |
| 4 | **"I'm Safe" button.** Pseudocode sent a security notification when the user tapped the button, which is the reverse of what was intended. | "I'M SAFE" records the response and **cancels escalation**. Only a missed deadline escalates. "Confirmed" shows only after the server saves it. If saving fails, the app says so and retries every 2 s. | Fix the inverted logic (Implementation Plan 1.2, 3.4). Retry matches risk R5 ("tell user if a tap failed"). |
| 5 | **Data model.** Design had User, Student, Faculty, Security Officer, Incident, Chicago Crime, Panic Button (`push_count`) and Safety Check In (counts). No emergency contacts, safe zones, check-in history or delivery status. | Added **EmergencyContact**, **SafeZone**, **CheckIn** (one record per prompt with outcome), **Alert** with separate **delivery status** (SENDING, DELIVERED, SMS_FALLBACK, NOT_CONFIRMED) and **officer status** (NEW, ACKNOWLEDGED, RESOLVED), channel (APP or SMS) and measured latency. Also **CampusNotice** and **EventLogEntry**. Replaced the role subtables with a single `role` field. Replaced counts with per-event records. See 3.2. | Check-in escalation needs contacts and safe zones. The user must be told whether an alert reached security, which needs a delivery status. Flagged in Implementation Plan 1.2 and 3.3. |
| 6 | **Off-campus panic.** Design sent every panic to campus security. | When the user is **off campus** and the alert is not confirmed, the panic screen also shows a **Call 911** button. | Implementation Plan amendment 2.2: campus security is not the closest responder off campus. |
| 7 | **Location permission.** Design said that if location is off, the app explains and uses the last position. | Location permission is asked **once, at first sign-in**, with a reason ("Allow location so help can find you"). The choice is saved per user. The user can still choose "Not now (panic will send less accurate location)". | Implementation Plan amendment 2.3: never show a permission pop-up during an emergency. Note: it is asked at sign-in but **not strictly required**; the user can decline. TODO: team to confirm this is acceptable or whether it should be mandatory. |
| 8 | **Safe-zone boundary.** Risk R5 proposed a buffer at safe-zone edges. | **30 m hysteresis buffer** (`SAFE_ZONE_BUFFER_M = 30`). Status changes only after the user is more than 30 m past the line. | Stop GPS jitter from flipping inside/outside status and causing false prompts. Tested with ±15 m jitter. |
| 9 | **Check-in movement condition.** Design 4.4 kept "still moving" as a condition but noted some test cases left it out. | Movement is **kept**. A prompt is due only when outside the safe zone, between 23:30 and 06:00, and moving. | Design 4.4 kept it so the requirement was not silently changed. TODO: team to confirm. |
| 10 | **Check-in interval.** 45 to 60 minutes, undecided (Design 4.4, Implementation Plan 3.4). | Fixed at **45 minutes** (`CHECKIN_INTERVAL_MIN = 45`). The allowed range 45 to 60 is recorded in config but not used as a setting. | Needed one value to build and test. TODO: team to confirm 45. |
| 11 | **Check-in active window.** Cutoff 11:30 PM. Implementation Plan 2.1 suggested 11:30 PM to 6:00 AM. | Active from **23:30 to 06:00** (crosses midnight). | Implementation Plan 2.1. |
| 12 | **SMS fallback.** Design: real SMS when there is no data connection. | **Simulated.** The exact SMS text is shown to the user and written to the event log. Nothing is sent. | Implementation Plan 1.3 and 3.2: browsers cannot send SMS, and iOS does not allow background SMS. |
| 13 | **Push notifications** to officers and emergency contacts. | **Simulated** as event log lines and in-app banners. No APNs or FCM. Officer dashboard flashes and beeps for new alerts. | Same as above. |
| 14 | **Clock.** Real time. | **Simulated clock** that can be set and sped up (1x, 10x or 60x) from the Demo Panel. | Testing an 11:30 PM cutoff and 45-minute interval in real time is not practical (Implementation Plan 3.2). |
| 15 | **GPS.** Real phone GPS. | **Simulated GPS** from Demo Panel presets (inside campus, off-campus apartment, and others), with "GPS lost" and "GPS jitter at boundary" switches. The browser permission is requested to show the flow, but the real position is never read. | Repeatable demos and tests (Implementation Plan 2.4). |
| 16 | **Officer acknowledgement.** Real officers. | Real ack button in our dashboard, plus a Demo Panel "Simulated officer auto-ack" (acknowledges after 2 s) and "Officer offline" switch. | Repeatable demo of both the happy path and the no-ack path. |
| 17 | **Accounts.** Sign-up and login. | **5 one-click demo accounts** with fake names and 555 numbers. No passwords, no SSO. | Prototype scope (Implementation Plan 3.2: "dummy accounts"). |
| 18 | **Mobile app** for iOS and Android. | **Web app** shown inside a phone-shaped frame. No native build. | Single-platform prototype (Implementation Plan table: "One platform, plus emulator"). |
| 19 | **Live delivery.** Push to the dashboard, message queue. | Clients **poll every 1 s**. Single Node process. | Simplest reliable approach for a demo. |
| 20 | **Panic retry.** NFR 1 said the app should "send it again automatically". | If the app send fails or no ack arrives within **5 s**, the app goes to the **SMS fallback**, then shows **"Not confirmed. Call Campus Security now"**. There is no automatic repeat of the app send. A late officer ack still moves the screen to "received". | The fallback covers the same risk (R1). TODO: team to decide whether automatic resend is still needed. |
| 21 | **False alarm.** Risk R2 proposed a short cancel window. | After sending, the user can send a **cancellation note** ("may be a false alarm"). The alert is not withdrawn; the officer sees the note. | Lets the user correct a mistake without hiding a real alert. |
| 22 | **Heat map and routing.** Pseudocode: `map.NavigationControl(on, avoid_hot_spot)`. MapLibre has no routing. | Heat map from City of Chicago data (last **90 days**, within **3 km** of IIT, up to **2000** rows). Routes from OSRM, plus extra candidates through via points **350 m** either side of the direct line, up to **3 routes**. Each route scored by incidents within **100 m** of points every **25 m**, labelled **Lower / Medium / Higher** relative to the area average. Never labelled "safe". | Implementation Plan 1.4 and 3.2 predicted routing would be the weakest part. Public OSRM only serves the car profile, so ETA is recomputed at walking speed (1.35 m/s). |
| 23 | **Stale data.** Design: show last data with an age label. | "Data last updated" label always shown. If the City API fails or is slow, uses the last good copy (older than 1 hour is labelled "May be outdated"), then the bundled 300-point sample. | Matches CCI-03 and risk R10. |
| 24 | **Adaptive alerts** (Design NFR 6). | **Not implemented.** Only the severity floor: CRITICAL notices are always shown, as a red banner on every tab until opened. | No learning model or data was designed (Implementation Plan 1.2, 3.2). |
| 25 | **Officer view of check-in counts.** Information Architecture said officers could see how often a student is off campus. Privacy NFR said location is shared only on alert or missed check-in. | Chose **data minimization**: officers see only alerts. Contact details (student phone, emergency contact) are shown **only while an alert is active** and hidden after it is resolved. | Implementation Plan 3.3 said we had to pick one. |
| 26 | **Low battery mode** (Design NFR 4: adaptive GPS sampling). | Demo switch only: shows a low-battery indicator and slows polling to every 3 s. Panic still works. No real battery measurement. | No native build, so no real energy data. |
| 27 | **Role content** (Analysis 3.1.4). | Commuter: transit station and parking safety cards. Off-campus student: count of incidents within **500 m** of saved home on the Map tab. Faculty: note that they can be an emergency contact for advisees. All students: emergency contact editor in Resources. | Analysis Report user categories 2.1 to 2.4. |
| 28 | **Feature isolation** (Design summary, canon 1). | Map wrapped in an error boundary ("Map unavailable" with "Try again"). Panic and check-in code do not import map code. Demo switch "Crash the map" proves it. | Canon 1: one feature failing must not block the others. |

### 3.2 Final data model

Defined in `lib/types.ts`. Stored in memory (`lib/server/store.ts`), not in a database.

**User**

| Field | Type | Notes |
|---|---|---|
| id | string | e.g. `u-offcampus` |
| role | ON_CAMPUS_STUDENT, OFF_CAMPUS_STUDENT, COMMUTER, FACULTY, OFFICER | Replaces the Student / Faculty / Security Officer subtables |
| name | string | |
| phone | string | |
| email | string | |
| homeLocation | lat, lng, label (optional) | Used for off-campus "incidents near your home" |

**EmergencyContact** (new)

| Field | Type |
|---|---|
| id | string |
| userId | string (FK to User) |
| name | string |
| phone | string |
| relationship | string |

**SafeZone** (new)

| Field | Type | Notes |
|---|---|---|
| id | string | |
| name | string | |
| polygon | list of [lng, lat] | Approximate rectangle around the Mies campus (`lib/places.ts`) |

**Incident** (replaces Incident + Chicago Crime)

| Field | Type | Notes |
|---|---|---|
| id | string | |
| type | string | Crime type from the City feed |
| datetime | string | |
| lat, lng | number | |
| source | chicago or simulated | Replaces the `chicago_historic` flag |

**Alert** (replaces Panic Button counts; covers panic and missed check-in)

| Field | Type | Notes |
|---|---|---|
| id | string | e.g. `PNC-0001` |
| userId | string | FK to User |
| role | Role | |
| type | PANIC or MISSED_CHECKIN | |
| lat, lng | number | |
| accuracy | number (m) | |
| createdAt | number | Simulated-clock time |
| locationAt | number | Time of the location fix |
| deliveryStatus | SENDING, DELIVERED, SMS_FALLBACK, NOT_CONFIRMED | Did it reach security? |
| status | NEW, ACKNOWLEDGED, RESOLVED | Officer workflow |
| ackAt, resolvedAt | number (optional) | |
| latencyMs | number (optional) | Measured client to server delivery time, real ms |
| cancellationNote | string (optional) | "May be a false alarm" |
| channel | APP or SMS | How it reached security |

**CheckIn** (replaces Safety Check In counts)

| Field | Type | Notes |
|---|---|---|
| id | string | |
| userId | string | |
| promptedAt | number | |
| deadline | number | promptedAt + 120 s |
| respondedAt | number (optional) | |
| outcome | CONFIRMED, MISSED, CANCELLED_SAFE_ZONE (optional) | |

**CampusNotice** (new)

| Field | Type |
|---|---|
| id | string |
| title | string |
| body | string |
| severity | CRITICAL, WARNING, ADVISORY |
| createdAt | number |
| createdBy | string |

**EventLogEntry** (new, demo evidence)

| Field | Type | Notes |
|---|---|---|
| id | number | |
| at | number | Real time |
| simAt | number | Simulated time |
| kind | SMS, PUSH, API, SYSTEM, SECURITY | |
| message | string | |

Server-only runtime state (not entities): sessions (token to user id), per-user tracking (last
known location, GPS lost, zone status, moving, check-in engine state), and `SimState` (clock, simulated
location, last GPS fix and the Demo Panel switches).

Fields from the design that were **dropped**: Student `year`, `age`, `housing_status` (role covers
housing); Faculty `department`; Security Officer `campus_department`; Panic Button `push_count`;
Safety Check In `check_notification_count`, `check_emergency_count`; Incident `resolved`,
`reported_by`.

### 3.3 Final configuration values

All from `lib/config.ts`.

| Setting | Value | Meaning |
|---|---|---|
| HOLD_MS | 3000 ms | Panic hold time. No upper limit |
| ACK_TIMEOUT_MS | 5000 ms | Wait for officer ack before SMS fallback |
| SMS_FALLBACK_DISPLAY_MS | 1500 ms | How long the SMS screen shows before "Not confirmed" |
| RESPONSE_WINDOW_S | 120 s | Time to tap I'M SAFE |
| CHECKIN_INTERVAL_MIN | 45 min | Time between check-in prompts |
| CHECKIN_INTERVAL_RANGE | 45 to 60 min | Allowed range (recorded, not used as a setting) |
| CUTOFF / END | 23:30 / 06:00 | Check-in active window |
| SAFE_ZONE_BUFFER_M | 30 m | Safe-zone boundary buffer |
| POLL_MS | 1000 ms | Client polling interval (3x slower in low battery mode) |
| IIT_CENTER | 41.8349, -87.627 | Map center (Mies campus) |
| MAP_ZOOM | 14 | |
| CRIME_RADIUS_M | 3000 m | Crime query radius |
| CRIME_LOOKBACK_DAYS | 90 | Crime query period |
| CRIME_LIMIT | 2000 | Max incidents per query |
| CRIME_CACHE_TTL_MS | 1 hour | Older cached data labelled "May be outdated" |
| Crime fetch timeout | 15 s | In `lib/server/incidents.ts` (City API often takes 5 to 10 s) |
| ROUTING_TIMEOUT_MS | 8000 ms | OSRM timeout |
| WALK_SPEED_MPS | 1.35 m/s | Walking ETA |
| ROUTE_SAMPLE_M | 25 m | Sample spacing along a route |
| ROUTE_INCIDENT_RADIUS_M | 100 m | Incident counted if within this distance |
| RISK_THRESHOLDS | Medium at 1.0x, Higher at 2.0x area average | Risk labels |
| VIA_OFFSET_M | 350 m | Via points for extra route options |
| MAX_ROUTES | 3 | |
| AUTO_ACK_DELAY_MS | 2000 ms | Simulated officer ack delay (demo only) |
| HOME_INCIDENT_RADIUS_M | 500 m | "Incidents near your home" radius |

---

## 4. Feature Details

Status key: **Fully** = works as designed in the prototype; **Partially** = works but with known
gaps; **Simulated** = the logic runs but the real-world part (SMS, GPS, dispatch) is faked.

### 4.1 Heat map and lower-risk routing

| Item | Detail |
|---|---|
| What it does | Map tab shows a heat map of reported incidents around IIT ("Darker = more reported incidents"), a "Data last updated" label, the user's position, the safe-zone outline, and preset destination chips. Requesting a route shows up to 3 options with ETA, distance, a RECOMMENDED tag and a Lower / Medium / Higher risk label. The recommended route can be slower if it passes fewer incidents. Routes are drawn on the map. |
| Main files | `components/tabs/MapTab.tsx`, `lib/server/incidents.ts`, `lib/server/routing.ts`, `lib/routing/score.ts`, `app/api/incidents/route.ts`, `app/api/route/route.ts`, `lib/places.ts`, `lib/geo.ts` |
| Requirement / protocol | Req 3.1.1, CCI-01, CCI-02, CCI-03, HCI-01 |
| Test cases | TC 2.1, 2.2, 2.14 (automated); TC 2.15 GPS lost (manual) |
| Failure handling | Routing service down: "Routing unavailable. Showing direct line. Not risk-checked." Crime API down or slow: last good copy, then 300-point sample, labelled "May be outdated". GPS lost: header shows "GPS lost · last fix", map card says how to turn location back on. Map crash: "Map unavailable" with "Try again"; panic and check-in keep working. |
| Status | Heat map: **Fully**. Routing: **Partially** (car-profile routes from public OSRM, simple incident-count score, no lighting or time of day, preset destinations only, no geocoder). |

### 4.2 Panic button

| Item | Detail |
|---|---|
| What it does | Red SOS button on every student tab. Hold 3 s (progress ring, "Keep holding... 2s"). Release early: "Cancelled, no alert sent". At 3 s the alert is sent with location, accuracy and time. Screen shows "Sending to Campus Security..." and the delivery time in ms. Only after an officer acknowledges does it say "Campus Security received your alert at ...". User can send a cancellation note. |
| Main files | `lib/panic/machine.ts` (state machine: IDLE, HOLDING, SENDING, ACKNOWLEDGED, SMS_FALLBACK, NOT_CONFIRMED), `components/panic/PanicButton.tsx`, `PanicOverlay.tsx`, `PanicProvider.tsx`, `app/api/panic/*`, `app/api/sim/sms/route.ts` |
| Requirement / protocol | Req 3.1.2, Req 3.2.1, CCI-04, CCI-06, HCI-02 |
| Test cases | TC 2.3, 2.4, 2.5, 2.6 (automated); TC 2.15 (manual) |
| Failure handling | No ack within 5 s, or network offline: SMS fallback (exact SMS text shown), then "Not confirmed. Call Campus Security now" with a large call button. Off campus: also "Call 911". The officer still gets the alert via the simulated SMS channel. A late ack still updates the screen. Pressing again while an alert is in progress does nothing. |
| Status | Hold, states, ack, delivery status: **Fully**. SMS fallback: **Simulated**. Delivery to real dispatch: not built. |

### 4.3 Safety check-in

| Item | Detail |
|---|---|
| What it does | Between 23:30 and 06:00, if the user is outside the safe zone and moving, a prompt appears every 45 minutes: "Are you safe?" with a 2-minute countdown and one large I'M SAFE button. Tapping it confirms ("Confirmed at 11:45 PM") and shows the next check-in time. Missing it sends an SMS to the emergency contact and a MISSED CHECK-IN alert to the officer dashboard with the last known location. Entering the safe zone stops prompts and cancels an open one. |
| Main files | `lib/checkin/engine.ts`, `lib/server/store.ts` (`tick`, `handleCheckinEvent`, `respondCheckin`), `components/tabs/CheckInTab.tsx`, `app/api/checkin/respond/route.ts`, `lib/server/views.ts` |
| Requirement / protocol | Req 3.1.5, CCI-05, HCI-03, risk R5 |
| Test cases | TC 2.7, 2.8, 2.9, 2.10, 2.11, 2.12, 2.13 (automated) |
| Failure handling | Saving "I'M SAFE" fails: app shows it is retrying and retries every 2 s; never shows "Confirmed" until the server saves it. Tap after the deadline: refused, already escalated. GPS jitter at the boundary: 30 m buffer stops flicker. No emergency contact on file: logged, officer alert still created. |
| Status | Engine and escalation: **Fully**. Clock, GPS, SMS and push to contact: **Simulated**. Background timers on a real phone: not built. |

### 4.4 Alerts (campus notices)

| Item | Detail |
|---|---|
| What it does | Alerts tab lists campus notices with severity CRITICAL, WARNING or ADVISORY. A CRITICAL notice shows as a red banner over every tab until the student opens it. Two seeded notices (an advisory and a warning) are present at start. |
| Main files | `components/tabs/AlertsTab.tsx`, `app/app/page.tsx` (banner), `app/api/notices/route.ts`, `app/api/officer/notices/route.ts` |
| Requirement / protocol | Design Section 4.5 (alert priority), Design NFR 6 (severity floor) |
| Test cases | TC 2.16 (manual; screenshot 16). TODO: team to confirm TC 2.16 wording in the Test Plan |
| Failure handling | Severity floor: CRITICAL is never hidden. |
| Status | Notices and severity: **Fully**. Device push: **Simulated** (in-app only). Adaptive learning: **not implemented**. |

### 4.5 Emergency resources

| Item | Detail |
|---|---|
| What it does | Resources tab lists Call IIT Public Safety (312-808-6363), Call 911, Public Safety non-emergency (312-808-6300), campus escort and transit info, and safety guidelines. Every number is a `tel:` link that opens the phone dialer. Includes an emergency contact editor and role-specific content (commuter cards, faculty note). |
| Main files | `components/tabs/ResourcesTab.tsx`, `lib/resources.ts`, `app/api/resources/route.ts`, `app/api/contacts/*` |
| Requirement / protocol | Req 3.1.3, HCI-04 |
| Test cases | TC 2.17 (automated) |
| Failure handling | List is cached when the app starts. Offline: cached list, "Core contact numbers available offline". No cache or corrupted cache: built-in copy of the core numbers. |
| Status | **Fully**. Phone numbers must be verified with IIT Public Safety before any real use. TODO: team to confirm numbers. |

### 4.6 Officer dashboard

| Item | Detail |
|---|---|
| What it does | Live alert queue (new alerts flash and beep), map with alert markers, detail panel (time, location, accuracy and age of fix, role, delivery channel and ms, contact while active), Acknowledge and Mark Resolved buttons, Send Campus Alert form (title, message, severity), alert history. |
| Main files | `app/officer/page.tsx`, `components/officer/OfficerMap.tsx`, `app/api/officer/alerts/*`, `app/api/officer/notices/route.ts`, `lib/server/views.ts` |
| Requirement / protocol | Req 3.1.4, CCI-04, HCI-06, Req 3.2.2 (data minimization) |
| Test cases | TC 2.18, 2.19 (automated) |
| Failure handling | Contact details hidden after an alert is resolved. Demo "Officer offline" switch shows the no-ack path on the student side. |
| Status | **Partially**. View, acknowledge, resolve and broadcast work. No link to real campus radio or dispatch, no assignment of officers, no audit trail. |

### 4.7 Role-based access

| Item | Detail |
|---|---|
| What it does | Five demo accounts. Officer goes to the Security Dashboard; the other four roles go to the student app with role-specific content. Location permission is asked once at first sign-in. Every `/api/officer/*` request is checked on the server: non-officers get **403 Forbidden** and a SECURITY line in the event log; no session gets **401**. |
| Main files | `app/page.tsx`, `app/app/page.tsx`, `components/LocationPermission.tsx`, `lib/server/http.ts` (`requireUser`, `requireOfficer`), `lib/server/store.ts`, `lib/seed.ts` |
| Requirement / protocol | Req 3.1.4, Req 3.2.2, CCI-07, HCI-05, amendment 2.3 |
| Test cases | TC 2.18, 2.19 (automated) |
| Failure handling | Server-side check, so a student calling an officer API directly is refused whatever the UI shows. Demo Panel button "Try officer action as student" shows it live. |
| Status | Role checks: **Fully**. Authentication: **Simulated** (one-click demo accounts, no passwords, in-memory sessions). |

---

## 5. Test Results

### 5.1 Run details

| Item | Value |
|---|---|
| Command | `npm run test:report` (Vitest 5) |
| Date | Dec 3, 2026, 9:33 PM |
| Test files | 6 (`tests/checkin.test.ts`, `incidents.test.ts`, `panic.test.ts`, `resources.test.ts`, `roles.test.ts`, `routing.test.ts`) |
| Total | **44 tests, 44 passed, 0 failed** |
| Failures | None |
| Report file | `docs/test-results.md` (regenerated by the command) |

Automated tests cover the logic behind each test case (state machines, timers, scoring, role
checks, offline cache). UI behaviour was checked by hand with the Demo Control Panel and is shown
in the screenshots (Section 6).

### 5.2 Automated test table

"Actual result" is what the test observed. Every test asserts the expected result, so a pass means
the actual result matched.

| Test case | Description | Expected result | Actual result | Pass/Fail |
|---|---|---|---|---|
| TC 2.1 | Recommends the lower-risk route even when it is longer and slower | Route with fewer nearby incidents is recommended | Lower-risk, slower route recommended | PASS |
| TC 2.1 | With no incidents, the faster route wins the tie | Faster route recommended | Faster route recommended | PASS |
| TC 2.1 | Returns at most 3 routes and exactly one is recommended | 3 or fewer routes, one recommended | As expected | PASS |
| TC 2.1 | Risk labels are Lower / Medium / Higher relative to the area average, never "safe" | Only Lower, Medium, Higher labels | As expected | PASS |
| TC 2.1 | Via points sit on both sides of the direct line; duplicate routes are dropped | Two via points, no duplicate routes | As expected | PASS |
| TC 2.2 | Routing fallback is a straight line from start to destination | Direct line returned when routing fails | As expected | PASS |
| TC 2.3 | Releasing before 3 s cancels and sends nothing | Back to IDLE, no alert | As expected | PASS |
| TC 2.4 | Holding for 3 s fires the alert | Moves to SENDING, alert fired | As expected | PASS |
| TC 2.4 | An 8 s hold still fires, exactly once (no upper limit) | One alert | One alert | PASS |
| TC 2.4 | Release exactly at the threshold fires even if no timer tick saw it | Alert fired | As expected | PASS |
| TC 2.4 | Pressing again while an alert is in progress does nothing | No second alert | As expected | PASS |
| TC 2.5 | No officer ack within 5 s switches to SMS fallback | SMS_FALLBACK | As expected | PASS |
| TC 2.5 | Network offline (send fails) goes straight to SMS fallback | SMS_FALLBACK | As expected | PASS |
| TC 2.6 | After the SMS is sent with no ack, the user sees NOT_CONFIRMED | NOT_CONFIRMED | As expected | PASS |
| TC 2.6 | Only an officer ACK shows "received" (never before) | ACKNOWLEDGED only after ACK | As expected | PASS |
| TC 2.6 | A late ack after NOT_CONFIRMED still moves to ACKNOWLEDGED | ACKNOWLEDGED | As expected | PASS |
| TC 2.7 | Check-in active only from 11:30 PM until 6:00 AM | In window only 23:30 to 06:00 | As expected | PASS |
| TC 2.8 | Check-in only when outside the safe zone | Not eligible inside | As expected | PASS |
| TC 2.9 | Check-in only while the user is moving | Not eligible when still | As expected | PASS |
| TC 2.9 | No prompt is scheduled before 11:30 PM | No prompt | As expected | PASS |
| TC 2.10 | Prompts every 45 min with a 120 s response window | Interval 45 min, deadline +120 s | As expected | PASS |
| TC 2.11 | Tapping I'M SAFE records the response and cancels escalation | Confirmed, no escalation | As expected | PASS |
| TC 2.11 | A confirmed check-in is recorded and never escalates (server store, end to end) | Outcome CONFIRMED, no alert | As expected | PASS |
| TC 2.12 | No response within 120 s escalates | Escalation | As expected | PASS |
| TC 2.12 | I'M SAFE after the deadline is refused (already escalated) | Refused | As expected | PASS |
| TC 2.12 | A missed check-in notifies the emergency contact and creates a MISSED_CHECKIN alert (end to end) | SMS log line to contact, officer alert | As expected | PASS |
| TC 2.13 | Entering the safe zone stops prompts and cancels an open one | CANCELLED_SAFE_ZONE | As expected | PASS |
| TC 2.13 | GPS jitter of ±15 m does not flip status (30 m buffer) | Status unchanged | As expected | PASS |
| TC 2.13 | Moving clearly past the buffer does change status, both ways | Status changes | As expected | PASS |
| TC 2.14 | "Crime data down" uses fallback data and flags it as possibly outdated | Fallback data, outdated = true | As expected | PASS |
| TC 2.14 | Bundled sample has about 300 simulated points around IIT | About 300 points near IIT | As expected | PASS |
| TC 2.14 | City of Chicago query asks for the last 90 days within 3 km of IIT | Correct query | As expected | PASS |
| TC 2.14 | Rows without coordinates are skipped | Skipped | As expected | PASS |
| TC 2.17 | Online load returns the list and saves it to the cache | List returned and cached | As expected | PASS |
| TC 2.17 | Offline load uses the cached list | Cached list | As expected | PASS |
| TC 2.17 | Offline with no cache still has core numbers built in | Built-in list | As expected | PASS |
| TC 2.17 | A corrupted cache falls back to the built-in list | Built-in list | As expected | PASS |
| TC 2.18 | On-campus student gets 403 on every /api/officer/* endpoint | 403 | 403 | PASS |
| TC 2.18 | Off-campus student gets 403 on every /api/officer/* endpoint | 403 | 403 | PASS |
| TC 2.18 | Commuter gets 403 on every /api/officer/* endpoint | 403 | 403 | PASS |
| TC 2.18 | Faculty gets 403 on every /api/officer/* endpoint | 403 | 403 | PASS |
| TC 2.18 | No session at all gets 401 | 401 | 401 | PASS |
| TC 2.18 | An officer can list, acknowledge, resolve and broadcast | All succeed | As expected | PASS |
| TC 2.19 | Contact details are shown only while an alert is active (data minimization) | Contact shown when active, hidden after resolve | As expected | PASS |

### 5.3 Test cases checked by hand or not tested

| Test case | Topic | How it was checked | Result |
|---|---|---|---|
| TC 2.15 | GPS lost: last known location with time, user told how to fix | Manual, Demo Panel "GPS lost" (screenshot 22) | Worked as expected in the manual run |
| TC 2.16 | Alert priority / stale data label | Manual: CRITICAL banner (screenshot 16), "Data last updated" and "May be outdated" labels (screenshot 03; automated TC 2.14 covers the outdated flag) | Worked as expected in the manual run. TODO: team to confirm the exact TC 2.16 wording |
| TC 2.20 | Usability and accessibility (Design risks R3, R13) | **Not tested.** Labels and large touch targets were built, but no screen reader test, no SUS survey, no accessible alternative to the hold | Not run |
| TC 2.21 | Battery and device compatibility (Design risks R9, R15) | **Not tested.** No native build, no battery measurement, no real devices | Not run |

TODO: team to confirm the exact titles of TC 2.15, 2.16, 2.20 and 2.21 from the Test Plan.

### 5.4 Panic delivery latency

The app measures the time from when the hold completes on the phone to when the server stores the
alert (`latencyMs`, shown on the phone and in the officer detail).

| Measurement | Value | Conditions |
|---|---|---|
| One recorded sample (screenshot 10) | **950 ms** | Local dev server on one laptop, Dec 3, 2026 |
| Target (Design NFR 1) | Under 5 s | Good network conditions |

The officer sees the alert on the next poll (up to 1 s later). One sample is not enough evidence.
TODO: team to measure 10 or more runs and report the average and maximum. Note that the first
request after starting the dev server is slower because Next.js compiles the route.

---

## 6. UI Screens

All screenshots are in `docs/screenshots/`. Phone shots are cropped to the phone frame; officer
shots are 1440x900; all at 2x scale. They were taken with Playwright (`npm run screenshots`).

| Figure | File | Caption | Requirement / test case |
|---|---|---|---|
| Figure 1 | 01-signin.png | Sign-in screen with the five demo role accounts | Req 3.1.4, TC 2.18 |
| Figure 2 | 02-location-permission.png | Location permission asked once at first sign-in, with a reason | Amendment 2.3, HCI-05 |
| Figure 3 | 03-map-heatmap.png | Map tab: incident heat map, legend, "Data last updated" label, incidents near home | Req 3.1.1, CCI-01, TC 2.14 |
| Figure 4 | 04-map-lower-risk-route.png | Route options with ETA, distance, RECOMMENDED tag and Lower / Medium / Higher risk labels | Req 3.1.1, CCI-02, HCI-01, TC 2.1 |
| Figure 5 | 04b-map-routes-drawn.png | Routes drawn on the heat map (recommended in navy, others in grey) | Req 3.1.1, TC 2.1 |
| Figure 6 | 05-map-routing-unavailable.png | Routing service down: "Showing direct line. Not risk-checked." | CCI-02, TC 2.2 |
| Figure 7 | 06-commuter-transit-parking.png | Commuter role: transit station and parking safety cards | Req 3.1.4 |
| Figure 8 | 07-panic-hold.png | SOS button mid-hold with progress ring ("Keep holding... 2s") | Req 3.1.2, HCI-02, TC 2.3 |
| Figure 9 | 08-panic-sending.png | Panic screen: "Sending to Campus Security..." with delivery status | Req 3.1.2, CCI-04, TC 2.4 |
| Figure 10 | 09-officer-new-panic.png | Officer dashboard: new PANIC alert in the live queue and on the map | Req 3.1.4, CCI-04, HCI-06, TC 2.4 |
| Figure 11 | 10-officer-alert-detail.png | Alert detail: time, location, accuracy, role, delivery time (950 ms), contact, Acknowledge / Mark Resolved | Req 3.1.4, TC 2.19 |
| Figure 12 | 11-panic-acknowledged.png | Student screen: "Campus Security received your alert at 9:00:07 PM" | Req 3.1.2, TC 2.6 |
| Figure 13 | 12-panic-offline-sms-fallback.png | Network offline: SMS backup text, "Not confirmed. Call Campus Security now", Call 911 off campus | Req 3.1.2, CCI-06, TC 2.5, 2.6, amendment 2.2 |
| Figure 14 | 13-checkin-countdown.png | Check-In tab: OUTSIDE SAFE ZONE, "Are you safe?", 2-minute countdown, I'M SAFE | Req 3.1.5, HCI-03, TC 2.7, 2.8, 2.10 |
| Figure 15 | 14-checkin-confirmed.png | "Confirmed at 11:45 PM" with the next check-in time | Req 3.1.5, TC 2.11 |
| Figure 16 | 15-missed-checkin-officer.png | Officer dashboard: MISSED CHECK-IN alert with last known location | Req 3.1.5, CCI-05, TC 2.12 |
| Figure 17 | 15b-missed-checkin-sms-log.png | Event log: simulated SMS to the emergency contact | Req 3.1.5, TC 2.12 |
| Figure 18 | 16-alerts-critical-banner.png | Alerts tab with the red CRITICAL banner from an officer broadcast | Design 4.5 severity floor, TC 2.16 |
| Figure 19 | 17-officer-send-alert.png | Officer "Send Campus Alert" form with severity CRITICAL | Req 3.1.4, TC 2.16 |
| Figure 20 | 18-resources-offline.png | Resources tab offline: "Core contact numbers available offline", tap-to-call | Req 3.1.3, HCI-04, TC 2.17 |
| Figure 21 | 19-student-403.png | Student tries an officer endpoint: server answers 403, SECURITY log line | Req 3.1.4, CCI-07, TC 2.18 |
| Figure 22 | 20-demo-control-panel.png | Demo Control Panel: clock, location presets, condition switches | Test evidence (all TCs) |
| Figure 23 | 21-tests-passing.png | Vitest run: 6 test files, 44 of 44 tests passed | TC 2.1 to 2.19 |
| Figure 24 | 22-gps-lost.png | GPS lost: "GPS lost · last fix" and how to turn location back on | TC 2.15 |

Notes for the report:

- Figures 9 and 12 come from two different panic runs. In Figure 12 the Demo Panel's simulated
  officer acknowledged the alert (after 2 s).
- Figure 13: the panic screen scrolls; its Close button is just below the edge of the image.
- Figure 11 is cropped to the officer's right-hand panel so it is readable.
- The Demo Control Panel is hidden in every shot except Figures 17, 21 and 22.

---

## 7. Documentation and Code Artifacts

GitHub repository link: **TODO: team to confirm** (the team repo is `hamzasalim2023/Campus-safety-app`;
this work is on branch `feature/prototype` and had not been pushed when this file was written).

### 7.1 Documentation

| File | Purpose |
|---|---|
| `README.md` | Setup, commands, tech stack, 5-minute demo script, feature-to-requirement table, project layout |
| `docs/known-limitations.md` | Everything simulated, data and routing limits, what is not implemented |
| `docs/test-results.md` | Generated test table (test ID, description, area, pass/fail) |
| `docs/ai-usage-log.md` | Each AI-assisted task, what was generated, and what had to be fixed |
| `docs/screenshots/INDEX.md` | Every screenshot with what it shows, the requirement it proves and one presenter sentence |
| `docs/screenshots/*.png` | 24 UI screenshots |
| `docs/IIT_Campus_Safety_Prototype.pptx` | 15-slide presentation deck with speaker notes |
| `docs/FINAL_REPORT_INFO.md` | This file |

### 7.2 Test files

| File | Purpose |
|---|---|
| `tests/routing.test.ts` | Route scoring, risk labels, via points, straight-line fallback (TC 2.1, 2.2) |
| `tests/panic.test.ts` | Panic state machine: hold, cancel, ack, SMS fallback, not confirmed (TC 2.3 to 2.6) |
| `tests/checkin.test.ts` | Check-in window, eligibility, timers, I'M SAFE, escalation, safe-zone buffer (TC 2.7 to 2.13) |
| `tests/incidents.test.ts` | Crime data query, fallback, sample size (TC 2.14) |
| `tests/resources.test.ts` | Resources offline cache (TC 2.17) |
| `tests/roles.test.ts` | 403 / 401 role checks, officer actions, contact data minimization (TC 2.18, 2.19) |
| `vitest.config.mts` | Vitest settings |

### 7.3 Scripts

| File | Purpose |
|---|---|
| `scripts/copy-maplibre-worker.mjs` | Copies the MapLibre web worker into `public/` before dev and build |
| `scripts/generate-sample-incidents.mjs` | Builds the 300-point simulated incident sample |
| `scripts/test-report.mjs` | Runs Vitest and writes `docs/test-results.md` |
| `scripts/screenshots.ts` | Playwright script that drives the app and takes all screenshots |
| `scripts/build-deck.mjs` | Builds the slide deck from the screenshots |

### 7.4 Key code files

| File | Purpose |
|---|---|
| `lib/config.ts` | All tunable numbers (Section 3.3) |
| `lib/types.ts` | Data model (Section 3.2) |
| `lib/panic/machine.ts` | Panic state machine |
| `lib/checkin/engine.ts` | Check-in engine (timers, eligibility, buffer) |
| `lib/routing/score.ts` | Route risk scoring |
| `lib/server/store.ts` | In-memory store, check-in escalation, simulated officer |
| `lib/server/http.ts` | Server-side role checks (401 / 403) |
| `lib/server/views.ts` | Officer alert view with data minimization |
| `lib/server/incidents.ts` | Crime data fetch, cache and fallback |
| `lib/server/routing.ts` | OSRM client with via-point alternatives |
| `components/DemoPanel.tsx` | Demo Control Panel and event log |

### 7.5 Git history

| Commit | Date | Author | Summary |
|---|---|---|---|
| bbfabad | 2026-12-02 | Hamza Salim | Initial commit (`.gitignore`, `README.md`) |
| f87442f | 2026-12-02 | Majid Raza | Scaffold prototype core (panic, check-in, alerts) |
| bd5a6d6 | 2026-12-03 | Majid Raza | Complete prototype: map, routing, officer dashboard, tests, docs (co-authored with Claude Code) |
| (uncommitted) | 2026-12-03 | | Screenshots, slide deck, screenshot and deck scripts, this file |

TODO: team to confirm whether other members' feature branches exist outside this repo and should be
listed. The Implementation Plan (Section 4.3) planned one branch per member; the history above shows
only these commits.

---

## 8. Conclusion: Remaining Work for User Acceptance

The prototype shows that the core safety flows work and that every failure is visible to the user.
It is not ready for real students. The table ranks the remaining work: **P1** must be done before
any real student relies on the app; **P2** is needed to show it is usable and holds up; **P3**
improves it but is not a blocker.

| Rank | Priority | Work item | Why it matters | Current state in prototype |
|---|---|---|---|---|
| 1 | P1 | Real SMS and push delivery | The fallback is the main answer to risk R1 (alert not delivered). Today nothing is sent. Needs an SMS gateway, APNs/FCM push, delivery receipts and a plan for when SMS also fails. | Simulated in the event log |
| 2 | P1 | Integration with campus security radio or dispatch | Officers work from radios. An alert in a web dashboard nobody is watching does not help. Needs agreement with IIT Public Safety on how alerts reach dispatch. | Our own dashboard only |
| 3 | P1 | Native iOS and Android builds with background location | Check-in timers, location and panic must work with the screen locked. Browsers cannot do this. Also needed for lock-screen panic access. | Web page in a phone frame |
| 4 | P1 | Authentication hardening | Must use university SSO, real sessions with expiry, rate limits and an audit trail of who saw what. | One-click demo accounts, tokens in memory |
| 5 | P1 | Production database with encryption at rest | Location, check-in history and alerts must survive restarts and be encrypted (Analysis 3.2.2). Needs backups and retention limits. | In memory, cleared on restart |
| 6 | P1 | FERPA and Clery Act compliance review | Required by Analysis 3.2.2. IIT compliance office must review data collected, who can see it, retention and deletion. | Data minimization only (contacts hidden after resolve) |
| 7 | P2 | Usability testing with real students (SUS) | We have not tested with any real users. Run tasks (panic, check-in, find route) with students from each category, including international students, and score with the System Usability Scale. | Not done |
| 8 | P2 | Accessible alternative to the 3-second hold | Risk R3: users with motor disabilities may not be able to hold. Needs a design (for example a two-step tap) that still avoids accidental alerts, plus screen reader testing. | Labels and large targets only |
| 9 | P2 | Load and scalability testing | A campus-wide emergency could send many alerts at once (risk R14). Polling every second from every phone will not scale; needs push, a queue and load tests. | One Node process, not tested |
| 10 | P2 | Battery measurement | Risk R9 is our highest-scored risk (16). Needs measurement on real phones with adaptive GPS sampling and geofencing. | Demo switch only |
| 11 | P3 | Real-time hazard data | City crime data lags about a week and reported crime is not the same as risk. Add campus incident reports, weather and crowd data, and review the heat map for bias. | 90 days of historical data |
| 12 | P3 | Multilingual support | International students (Analysis 2.1, risk R13). Translate all safety screens and test with native speakers. | English only |
| 13 | P3 | Adaptive alerts | Design NFR 6: learn from how users react to low-severity advisories only, never suppress critical alerts. | Severity floor only |

TODO: team to confirm the ranking. Other items the team may add: verify phone numbers with IIT
Public Safety, draw an exact safe-zone polygon (current one is an approximate rectangle), replace
the public OSRM server with a walking router, add a geocoder for typed addresses.

---

## 9. AI Tools Usage

Sources: `docs/ai-usage-log.md` (15 logged tasks over 3 sessions), commit `bd5a6d6` (marked
"Co-Authored-By: Claude"), and the Design Report and Implementation Plan sections on planned AI use.

### 9.1 Claude Code (Anthropic), coding agent

| Item | Detail |
|---|---|
| Purpose | Generate the prototype code, tests, documentation, screenshots and slide deck from a written specification prepared by the team ("Claude Code Prompt: IIT Campus Safety App Prototype"). |
| Tasks it did | Session 1 (Dec 2): scaffold, config and data model; in-memory store, seed data, sign-in and 403 role check; panic state machine and UI; check-in engine and tab; Alerts tab. Session 2 (Dec 3): Resources tab with offline cache; Demo Control Panel; crime data and heat map; Map tab; lower-risk routing; officer dashboard; 44 Vitest tests and report script; README, known limitations, AI log. Session 3 (Dec 3): Playwright screenshot script and 24 screenshots with index; 15-slide deck with speaker notes; this info pack. |
| Benefits | Built a full working prototype across five features in about two days. Fixed the design inconsistencies the Implementation Plan had flagged (hold limit, 180 s timer, inverted I'M SAFE, missing data model tables). Wrote tests named by Test Plan ID, which made the test report easy to map to requirements. Kept every tunable number in one config file. |
| Challenges and mistakes, and how they were caught | Caught by running the app in a browser: the MapLibre worker would not load through the Next.js build, and the map was 0 px tall. Caught by checking real output: the Chicago API took about 7 s, so a 6 s timeout always fell back to sample data; with 2000 real incidents every route was labelled "Higher", so labels were changed to compare with the area average; a transit point placed in the expressway median produced a 115-minute detour. Public OSRM returned only one route, so via-point alternatives were added. Resources were only cached after opening the tab, so going offline first showed the built-in copy. Caught by tests and tooling: one test compared an encoded URL; the report script broke on the space in the folder path. Caught by reviewing screenshots: wrong sign-in detection, the dev badge visible, an "SMS" line in the "received" shot because the manual ack came after 5 s, a local file path in the test-output image. Caught by reviewing rendered slides: a broken table, centred titles, captions overlapping the footer, an unreadable form. Process mistake: it ran `npm run build` while the dev server was running, which broke the dev server until it was restarted. |
| Recommendations | Give it a precise written spec with requirement and test case IDs. Run every change in the browser, not just the tests: most real bugs were only visible there. Review every screenshot and slide by eye. Ask it to log what it changed and why, as we did in `docs/ai-usage-log.md`. Do not let it run build commands against a running dev server. Have a team member check every safety-related wording and phone number. |

### 9.2 Claude chat (claude.ai), analysis and prompt writing

| Item | Detail |
|---|---|
| Purpose | Analyse our earlier reports and write the prompts used to drive Claude Code. |
| Tasks it did | Wrote the prototype specification prompt and the screenshot and slide deck prompts. TODO: team to confirm which other analysis tasks it did (for example reviewing the Design Report and Implementation Plan for inconsistencies) and who used it. |
| Benefits | TODO: team to confirm. |
| Challenges and mistakes | TODO: team to confirm. |
| Recommendations | TODO: team to confirm. |

### 9.3 Other AI tools used by teammates

TODO: team to confirm. List any other tool (for example ChatGPT, GitHub Copilot, Grammarly, image
tools) used for the Analysis Report, Design Report (UI sketches, diagrams), Implementation Plan,
code, or this final report, with the same five items: purpose, tasks, benefits, challenges, recommendations.

### 9.4 Review statement

All AI output was reviewed and tested by the team. Generated code was run in the browser (student
window and officer window side by side) and checked with `npx tsc --noEmit`, `npm run build` and
the 44 automated tests. Every screenshot and every slide was opened and checked by eye, and bad
ones were retaken or fixed. Mistakes found during review are recorded in `docs/ai-usage-log.md`.
The emergency phone numbers, the safe-zone polygon and the wording on every safety screen still
need a final team review.

---

## 10. Suggested Section Assignments

Feature owners come from the Implementation Plan (Section 4.1). Names are left for the team to fill
in. TODO: team to confirm which member owns which feature.

| Feature owner | Report sections to write | Info in this file |
|---|---|---|
| Heat map and routing (Req 3.1.1; TC 2.1, 2.2, 2.14, 2.16) | Feature detail for heat map and routing; design changes 22 and 23; test rows TC 2.1, 2.2, 2.14; Figures 3 to 6; remaining work item 11 (real-time hazard data) | 3.1, 4.1, 5.2, 6, 8 |
| Panic button and SMS (Req 3.1.2, 3.2.1; TC 2.3 to 2.6, 2.15) | Feature detail for panic; design changes 2, 6, 12, 13, 20, 21; test rows TC 2.3 to 2.6 and 2.15; latency (5.4); Figures 8, 9, 12, 13, 24; remaining work items 1 and 2 | 3.1, 4.2, 5.2 to 5.4, 6, 8 |
| Check-in (Req 3.1.5; TC 2.7 to 2.13) | Feature detail for check-in; design changes 1, 3, 4, 8 to 11, 14, 15; test rows TC 2.7 to 2.13; Figures 14 to 17; remaining work item 3 (background location) | 3.1, 4.3, 5.2, 6, 8 |
| Login, roles and officer dashboard (Req 3.1.4, 3.2.2; TC 2.18, 2.19) | Feature details for role-based access and officer dashboard; design changes 5, 7, 16, 17, 25; final data model (3.2); test rows TC 2.18, 2.19; Figures 1, 2, 10, 11, 19, 21; remaining work items 4, 5, 6 | 3.1, 3.2, 4.6, 4.7, 5.2, 6, 8 |
| Resources, UI and accessibility (Req 3.1.3, 3.2.3, 3.2.4; TC 2.17, 2.20, 2.21) | Feature details for resources and alerts; design changes 18, 24, 26, 27, 28; test rows TC 2.17 and 5.3 (2.20, 2.21); Figures 7, 18, 20; remaining work items 7, 8, 10, 12, 13 | 3.1, 4.4, 4.5, 5.2, 5.3, 6, 8 |

Shared sections, one per member, following the Implementation Plan responsibilities (Section 4.2):

| Shared section | Suggested owner (Implementation Plan responsibility) | Name |
|---|---|---|
| Cover page, prototype overview (Section 2), conclusion and final edit | Final report editing | TODO: team to confirm |
| Test results summary (5.1) and test totals | Test coordination | TODO: team to confirm |
| Documentation and code artifacts (Section 7), repo link | Repository and integration | TODO: team to confirm |
| Data sources (crime data, test data, demo accounts) | Data sourcing | TODO: team to confirm |
| AI tools usage (Section 9) | Presentation lead (owns the deck, which used the same tools), with input from everyone | TODO: team to confirm |
