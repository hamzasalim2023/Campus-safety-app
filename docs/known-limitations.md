# Known limitations

This is a class prototype that runs against simulated conditions. It is not a deployable system.

## Simulated, not real

- **SMS is simulated.** The panic SMS fallback and the missed check-in message to the emergency
  contact are written to the event log; no text message is sent. A real build would need an SMS
  gateway (and a plan for when that fails too).
- **Push notifications are simulated** (event log lines, in-app banners). No APNs/FCM.
- **No real campus radio, dispatch or 911 integration.** "Call" buttons open the phone dialer
  with a `tel:` link; nothing connects automatically. Officer acknowledgement happens in our own
  dashboard only.
- **GPS is simulated** from the Demo Control Panel. The browser's location permission is
  requested at sign-in to show the flow, but the app never reads the real position.
- **Time is simulated.** The check-in window and timers run on a demo clock that can be sped up.
- **Demo accounts only.** One-click sign-in with fake names and 555 numbers; no passwords, no
  university SSO. Sessions are random tokens held in memory.

## Data and routing

- **Crime data is historical.** The heat map uses City of Chicago reported incidents from the
  last 90 days (the city's feed itself lags by about a week). It is not real time and reported
  incidents are not the same as risk. If the API is slow (it often takes 5 to 10 s) or down, the
  app uses the last good copy or a bundled set of **300 simulated points**, labelled "May be
  outdated".
- **Routing uses the public OSRM demo server** (`router.project-osrm.org`). It has usage limits,
  no uptime guarantee, and **only serves the car profile** even when we ask for `foot`. So routes
  follow streets a car can use (one-way streets, no campus footpaths) and we recompute the ETA at
  walking speed (1.35 m/s). It often returns only one route for short trips; we ask for extra
  routes through via points beside the direct line to have options to compare.
- **Route risk is a simple score**: incidents within 100 m of points every 25 m along the route,
  compared with the area average. It does not weigh incident type, time of day, lighting or foot
  traffic. Labels are Lower / Medium / Higher; we never call a route "safe".
- **Safe zone polygon is approximate** (a rectangle around the Mies campus blocks).
- Destination search only knows the preset places (or typed "lat, lng"); there is no geocoder.

## Not implemented

- **Adaptive alert learning** (Section 4.5) is not implemented. Only the severity floor rule is:
  CRITICAL notices are always shown.
- **Single platform:** a web app in a phone-shaped frame. No native iOS/Android build, no
  background location, no lock-screen panic.
- **Battery use not measured.** "Low battery" is a demo toggle that shows a banner and slows
  polling; we have no real energy data.
- **No load or stress testing.** One Node process, polling every second, in-memory data. Not
  tested with many users.
- **No persistence.** Restarting the server clears alerts, check-ins, contacts and notices.
- **No encryption at rest, audit trail, or retention policy** beyond hiding contact details on
  resolved alerts.
- **Automated tests cover logic, not UI.** Vitest checks the state machines, timers, scoring,
  role checks and offline cache. UI behaviour was checked by hand with the Demo Control Panel.
- Emergency phone numbers in `lib/resources.ts` must be verified with IIT Public Safety before
  any real use.
