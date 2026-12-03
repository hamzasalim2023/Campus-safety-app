# Automated test results

Generated 12/3/2026, 12:46:01 PM by `npm run test:report` (Vitest).

**44 of 44 tests passed.**

| Test ID | Description | Area | Result |
|---|---|---|---|
| TC 2.1 | recommends the lower-risk route even when it is longer and slower | Lower-risk routing (Req 3.1.1) | PASS |
| TC 2.1 | with no incidents, the faster route wins the tie | Lower-risk routing (Req 3.1.1) | PASS |
| TC 2.1 | returns at most 3 routes and exactly one is recommended | Lower-risk routing (Req 3.1.1) | PASS |
| TC 2.1 | risk labels are Lower / Medium / Higher relative to the area average, never 'safe' | Lower-risk routing (Req 3.1.1) | PASS |
| TC 2.1 | via points sit on both sides of the direct line; duplicate routes are dropped | Lower-risk routing (Req 3.1.1) | PASS |
| TC 2.2 | routing fallback is a straight line from start to destination | Lower-risk routing (Req 3.1.1) | PASS |
| TC 2.3 | releasing before 3 s cancels and sends nothing | Panic button (Req 3.1.2) | PASS |
| TC 2.4 | holding for 3 s fires the alert | Panic button (Req 3.1.2) | PASS |
| TC 2.4 | an 8 s hold still fires, exactly once (no upper limit on hold length) | Panic button (Req 3.1.2) | PASS |
| TC 2.4 | release exactly at the threshold fires even if no TICK saw it | Panic button (Req 3.1.2) | PASS |
| TC 2.4 | pressing again while an alert is in progress does nothing | Panic button (Req 3.1.2) | PASS |
| TC 2.5 | no officer ack within 5 s switches to SMS fallback | Panic button (Req 3.1.2) | PASS |
| TC 2.5 | network offline (send fails) goes straight to SMS fallback | Panic button (Req 3.1.2) | PASS |
| TC 2.6 | after the SMS is sent with no ack, the user sees NOT_CONFIRMED | Panic button (Req 3.1.2) | PASS |
| TC 2.6 | only an officer ACK shows 'received' (never before) | Panic button (Req 3.1.2) | PASS |
| TC 2.6 | a late ack after NOT_CONFIRMED still moves to ACKNOWLEDGED | Panic button (Req 3.1.2) | PASS |
| TC 2.7 | active only from 11:30 PM until 6:00 AM | Check-in eligibility (Req 3.1.5) | PASS |
| TC 2.8 | only when outside the safe zone | Check-in eligibility (Req 3.1.5) | PASS |
| TC 2.9 | only while the user is moving | Check-in eligibility (Req 3.1.5) | PASS |
| TC 2.9 | no prompt is scheduled before 11:30 PM | Check-in eligibility (Req 3.1.5) | PASS |
| TC 2.10 | prompts every 45 min with a 120 s response window | Check-in timers (Req 3.1.5) | PASS |
| TC 2.11 | tapping I'M SAFE records the response and cancels escalation | Check-in timers (Req 3.1.5) | PASS |
| TC 2.11 | a confirmed check-in is recorded and never escalates | Check-in escalation end to end (server store) | PASS |
| TC 2.12 | no response within 120 s escalates | Check-in timers (Req 3.1.5) | PASS |
| TC 2.12 | I'M SAFE after the deadline is refused (already escalated) | Check-in timers (Req 3.1.5) | PASS |
| TC 2.12 | a missed check-in notifies the emergency contact and creates a MISSED_CHECKIN alert | Check-in escalation end to end (server store) | PASS |
| TC 2.13 | entering the safe zone stops prompts and cancels an open one | Check-in timers (Req 3.1.5) | PASS |
| TC 2.13 | GPS jitter of ±15 m does not flip status (30 m buffer) | Safe-zone boundary buffer (risk R5) | PASS |
| TC 2.13 | moving clearly past the buffer does change status, both ways | Safe-zone boundary buffer (risk R5) | PASS |
| TC 2.14 | 'Crime data down' uses fallback data and flags it as possibly outdated | Crime data for the heat map (Req 3.1.1) | PASS |
| TC 2.14 | bundled sample has about 300 simulated points around IIT | Crime data for the heat map (Req 3.1.1) | PASS |
| TC 2.14 | City of Chicago query asks for the last 90 days within 3 km of IIT | Crime data for the heat map (Req 3.1.1) | PASS |
| TC 2.14 | rows without coordinates are skipped | Crime data for the heat map (Req 3.1.1) | PASS |
| TC 2.17 | online load returns the list and saves it to the cache | Emergency resources (Req 3.1.3) | PASS |
| TC 2.17 | offline load uses the cached list | Emergency resources (Req 3.1.3) | PASS |
| TC 2.17 | offline with no cache still has core numbers built in | Emergency resources (Req 3.1.3) | PASS |
| TC 2.17 | a corrupted cache falls back to the built-in list | Emergency resources (Req 3.1.3) | PASS |
| TC 2.18 | u-oncampus gets 403 on every /api/officer/* endpoint | Role-based access (Req 3.1.4, CCI-07) | PASS |
| TC 2.18 | u-offcampus gets 403 on every /api/officer/* endpoint | Role-based access (Req 3.1.4, CCI-07) | PASS |
| TC 2.18 | u-commuter gets 403 on every /api/officer/* endpoint | Role-based access (Req 3.1.4, CCI-07) | PASS |
| TC 2.18 | u-faculty gets 403 on every /api/officer/* endpoint | Role-based access (Req 3.1.4, CCI-07) | PASS |
| TC 2.18 | no session at all gets 401 | Role-based access (Req 3.1.4, CCI-07) | PASS |
| TC 2.18 | an officer can list, acknowledge, resolve and broadcast | Role-based access (Req 3.1.4, CCI-07) | PASS |
| TC 2.19 | contact details are shown only while an alert is active (data minimization) | Role-based access (Req 3.1.4, CCI-07) | PASS |

Unit tests cover the logic behind each test case (state machines, timers, scoring, role checks, offline cache).
UI behaviour was checked by hand with the Demo Control Panel; see README demo script.
