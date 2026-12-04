# Screenshot index

Taken with Playwright by `scripts/screenshots.ts` (rerun with `npx tsx scripts/screenshots.ts`,
or `--only 07,12` for single scenes; the app must be running on port 3000).
Phone shots are cropped to the phone frame; officer shots are 1440x900; all at 2x scale.
States were reached with the Demo Control Panel (simulated clock, location presets, toggles),
not by waiting in real time. The Demo Control Panel is hidden everywhere except 19, 20 and 15b.

| File | What it shows | Proves | What to say |
|---|---|---|---|
| 01-signin.png | Sign-in screen with the five demo role accounts | Req 3.1.4, TC 2.18 | Each user category signs in to its own view, and the officer account opens the Security Dashboard. |
| 02-location-permission.png | Location permission explanation at first sign-in | Amendment 2.3, HCI-05 | We ask for location once, at sign-in, with a reason, so no permission pop-up can appear during an emergency. |
| 03-map-heatmap.png | Map tab: incident heat map, legend, "Data last updated" label, incidents near the saved home | Req 3.1.1, CCI-01, TC 2.14 | Darker areas have more reported incidents, and the label tells the student how fresh the crime data is. |
| 04-map-lower-risk-route.png | Up to 3 routes with ETA, distance, RECOMMENDED tag and Lower / Medium / Higher risk labels | Req 3.1.1, CCI-02, HCI-01, TC 2.1 | Routes are compared by how many reported incidents they pass, and we label risk relatively, never "safe". |
| 04b-map-routes-drawn.png | The same routes drawn on the heat map (recommended route in navy, others in grey) | Req 3.1.1, TC 2.1 | Here you can see the routes against the heat map, so the student sees why one is recommended. |
| 05-map-routing-unavailable.png | Routing service down: "Routing unavailable. Showing direct line. Not risk-checked." | CCI-03, TC 2.2 | If the routing service fails, the app still gives a direction and says clearly that it was not risk-checked. |
| 06-commuter-transit-parking.png | Commuter role: transit station and parking safety cards in Resources | Req 3.1.4 | Commuters get safety tips for the Red Line, Green Line and campus parking, which other roles do not see. |
| 07-panic-hold.png | SOS button mid-hold with the progress ring about half full and "Keep holding... 2s" | Req 3.1.2, HCI-02, TC 2.3 | The alert needs a 3-second hold, so a pocket press does not send it, and letting go early cancels it. |
| 08-panic-sending.png | Panic screen: "Sending to Campus Security..." with delivery status | Req 3.1.2, CCI-04, TC 2.4 | Once the hold completes, the alert is sent at once and the screen shows exactly what has happened so far. |
| 09-officer-new-panic.png | Officer dashboard with the new PANIC alert flashing in the live queue and on the map | Req 3.1.4, CCI-04, HCI-06, TC 2.4 | The officer sees the alert within about a second, with location, accuracy and how it was delivered. |
| 10-officer-alert-detail.png | Alert detail panel: time, location, accuracy, role, delivery time, contact, Acknowledge / Mark Resolved | Req 3.1.4, TC 2.19 | Contact details are shown only while the alert is active, and the officer acknowledges with one click. |
| 11-panic-acknowledged.png | Student screen: "Campus Security received your alert at 9:00:07 PM" | Req 3.1.2, TC 2.6 | The student only sees "received" after an officer really acknowledges it, never before. |
| 12-panic-offline-sms-fallback.png | Network offline: SMS backup text, "Not confirmed. Call Campus Security now", Call 911 for off-campus | Req 3.1.2, CCI-06, TC 2.5, TC 2.6, Amendment 2.2 | With no network the app falls back to SMS, admits it is not confirmed, and gives the student a call button right away. |
| 13-checkin-countdown.png | Check-In tab: OUTSIDE SAFE ZONE, "Are you safe?" with the 2-minute countdown and I'M SAFE | Req 3.1.5, HCI-03, TC 2.7, TC 2.8, TC 2.10 | After 11:30 PM off campus, the app asks every 45 minutes and gives two minutes to answer with one big button. |
| 14-checkin-confirmed.png | "Confirmed at 11:45 PM" after tapping I'M SAFE, with the next check-in time | Req 3.1.5, TC 2.11 | "Confirmed" appears only after the server has saved the answer, and the next check-in is scheduled. |
| 15-missed-checkin-officer.png | Officer dashboard: MISSED CHECK-IN alert with last known location and contact | Req 3.1.5, CCI-05, TC 2.12 | If the student does not answer, Campus Security gets an alert with the last known location. |
| 15b-missed-checkin-sms-log.png | Event log: the simulated SMS sent to the emergency contact | Req 3.1.5, TC 2.12 | The emergency contact gets a text at the same moment; in the prototype the SMS is written to this log. |
| 16-alerts-critical-banner.png | Alerts tab with the red CRITICAL banner from the officer broadcast | Section 4.5 severity floor, TC 2.16 | Critical alerts show as a red banner on every tab until the student opens them, even if other alerts are muted. |
| 17-officer-send-alert.png | Officer "Send Campus Alert" form filled in with severity CRITICAL | Req 3.1.4, TC 2.16 | The officer writes a short alert, picks a severity and broadcasts it to every student app. |
| 18-resources-offline.png | Resources tab offline: "Core contact numbers available offline" with tap-to-call numbers | Req 3.1.3, HCI-04, TC 2.17 | Emergency numbers are cached on the phone, so they still work with no network. |
| 19-student-403.png | Demo panel: student tries an officer endpoint, server answers 403, SECURITY log line | Req 3.1.4, CCI-07, TC 2.18 | Roles are checked on the server, so a student calling an officer API gets 403 Forbidden and sees no officer data. |
| 20-demo-control-panel.png | Demo Control Panel next to the phone: clock, location presets, condition toggles | Test evidence (all TCs) | This presenter-only panel lets us simulate night time, locations and failures live, and logs every event. |
| 21-tests-passing.png | Vitest run: 6 test files, 44 of 44 tests passed | TC 2.1 to TC 2.19 | All 44 automated tests pass, and each one is named after a test case from our Test Plan. |
| 22-gps-lost.png | GPS lost: header shows "GPS lost · last fix", map card says how to turn location back on | TC 2.15 | When GPS drops, the app keeps the last known location and tells the student exactly how to turn location back on. |

Notes:

- 08 and 11 come from two different panic runs. In 11 the Demo Panel's "Simulated officer auto-ack"
  acknowledged the alert, so it lands inside the 5-second window. In run 07 to 10 the officer
  clicks Acknowledge by hand.
- 12: the panic screen scrolls. The Close button sits just below the bottom edge of the shot.
- 10 is cropped to the officer's right-hand panel so the detail is readable on a slide.
