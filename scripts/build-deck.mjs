/**
 * Builds docs/IIT_Campus_Safety_Prototype.pptx from docs/screenshots/.
 *
 *   node scripts/build-deck.mjs
 *
 * Phone screenshots get their corners masked to the phone shape; the 403 panel shot is cut down
 * to the message and the log line. pptxgenjs cannot write theme colors, so after saving, the
 * deck's color scheme is rewritten here (writeThemeColors) and every slide uses scheme colors.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pptxgen from "pptxgenjs";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SHOTS = path.join(ROOT, "docs", "screenshots");
const OUT = path.join(ROOT, "docs", "IIT_Campus_Safety_Prototype.pptx");

// ---------- theme ----------
const THEME = {
  name: "IIT Campus Safety",
  headFontFace: "Calibri",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "0B1730", // text navy
    lt1: "FFFFFF",
    dk2: "13254A", // brand navy (dark slides)
    lt2: "EEF2F8", // pale blue-grey tint
    accent1: "13254A",
    accent2: "3B5B95", // mid blue
    accent3: "C81E1E", // panic / critical red (used only there)
    accent4: "15803D", // ok green
    accent5: "B45309", // caution amber
    accent6: "64748B", // slate
    hlink: "3B5B95",
    folHlink: "64748B",
  },
};
const HEX = THEME.colors;

// ---------- images ----------
const PHONE_RATIO = 828 / 1736; // width / height

async function phoneImage(file) {
  const src = path.join(SHOTS, file);
  const { width, height } = await sharp(src).metadata();
  const r = Math.round(width * (52 / 414)); // CSS radius 52px on a 414px-wide frame
  const mask = Buffer.from(`<svg width="${width}" height="${height}"><rect width="${width}" height="${height}" rx="${r}" ry="${r}"/></svg>`);
  const buf = await sharp(src).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  return "image/png;base64," + buf.toString("base64");
}

async function plainImage(file) {
  const buf = await sharp(path.join(SHOTS, file)).png().toBuffer();
  return "image/png;base64," + buf.toString("base64");
}

/** 403 shot: keep the panel header + 403 message and the SECURITY log line, drop the middle. */
async function forbiddenImage() {
  const src = path.join(SHOTS, "19-student-403.png");
  const { width, height } = await sharp(src).metadata();
  const top = await sharp(src).extract({ left: 0, top: 0, width, height: 260 }).png().toBuffer();
  const logTop = Math.round(height * (2135 / 2576));
  const logH = Math.round(height * (165 / 2576));
  const log = await sharp(src).extract({ left: 0, top: logTop, width, height: logH }).png().toBuffer();
  const gap = 24;
  const buf = await sharp({ create: { width, height: 260 + gap + logH, channels: 4, background: "#ffffff" } })
    .composite([
      { input: top, top: 0, left: 0 },
      { input: log, top: 260 + gap, left: 0 },
    ])
    .png()
    .toBuffer();
  return { data: "image/png;base64," + buf.toString("base64"), ratio: width / (260 + gap + logH) };
}

/** Officer shot 17 cut down to the "Send Campus Alert" form (bottom of the right-hand panel). */
async function officerFormImage() {
  const src = path.join(SHOTS, "17-officer-send-alert.png");
  const { width, height } = await sharp(src).metadata();
  const left = Math.round(width * (1776 / 2420)), top = Math.round(height * (880 / 1512));
  const w = Math.round(width * (618 / 2420)), h = Math.round(height * (606 / 1512));
  const buf = await sharp(src).extract({ left, top, width: w, height: h }).png().toBuffer();
  return { data: "image/png;base64," + buf.toString("base64"), ratio: w / h };
}

async function ratioOf(file) {
  const { width, height } = await sharp(path.join(SHOTS, file)).metadata();
  return width / height;
}

// ---------- deck ----------
const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
pres.author = "Team Ruth";
pres.title = "IIT Campus Safety App: prototype";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;

const W = 13.333;
const M = 0.6; // side margin
const FOOTER = "IIT Campus Safety · Team Ruth · CS 487";

pres.defineSlideMaster({
  title: "Dark",
  background: { color: C.text2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: M, y: 2.2, w: 7.2, h: 1.6, fontSize: 44, bold: true, color: C.background1, valign: "bottom", align: "left", margin: 0 }, text: "" } },
  ],
});

pres.defineSlideMaster({
  title: "Content",
  background: { color: C.background1 },
  margin: [0.4, M, 0.6, M],
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: M, y: 0.35, w: W - 2 * M, h: 0.85, fontSize: 32, bold: true, color: C.text1, valign: "middle", align: "left", margin: 0 }, text: "" } },
    { text: { text: FOOTER, options: { x: M, y: 7.0, w: 6, h: 0.3, fontSize: 10, color: C.accent6, margin: 0, isTextBox: true } } },
  ],
  slideNumber: { x: W - M - 0.6, y: 7.0, w: 0.6, h: 0.3, fontSize: 10, color: C.accent6, align: "right" },
});

function content(title) {
  const s = pres.addSlide({ masterName: "Content" });
  s.addText(title, { placeholder: "title" });
  return s;
}

/** Small requirement tag above the bullets. */
function tag(s, text, { x = M, y = 1.45, red = false } = {}) {
  s.addText(text, {
    x, y, w: Math.min(4.6, 0.45 + text.length * 0.095), h: 0.38, align: "center",
    shape: pres.ShapeType.roundRect, rectRadius: 0.08,
    fill: { color: red ? C.accent3 : C.background2 },
    color: red ? C.background1 : C.accent2,
    fontSize: 12, bold: true, margin: 0, valign: "middle",
    isTextBox: true, objectName: "Requirement tag",
  });
}

function bullets(s, items, { x = M, y = 2.1, w = 4.6, h = 3.6, fontSize = 18 } = {}) {
  s.addText(
    items.map((t, i) => ({ text: t, options: { bullet: { indent: 18 }, breakLine: i < items.length - 1 } })),
    { x, y, w, h, fontSize, color: C.text1, paraSpaceAfter: 14, valign: "top", margin: 0, isTextBox: true, objectName: "Key points" },
  );
}

function caption(s, text, x, y, w, opts = {}) {
  s.addText(text, { x, y, w, h: 0.35, fontSize: 12, color: C.accent6, align: "center", margin: 0, isTextBox: true, objectName: "Caption", ...opts });
}

/** Phone screenshot by height, with an optional caption under it. */
function phone(s, data, x, y, h, cap) {
  const w = h * PHONE_RATIO;
  s.addImage({ data, x, y, w, h, altText: cap ?? "App screenshot", objectName: cap ?? "Phone screenshot" });
  if (cap) caption(s, cap, x - 0.2, y + h + 0.08, w + 0.4);
  return w;
}

/** Wide screenshot with a thin frame. */
function framed(s, data, x, y, w, h, alt) {
  s.addImage({ data, x, y, w, h, altText: alt, objectName: alt });
  s.addShape(pres.ShapeType.rect, { x, y, w, h, fill: { type: "none" }, line: { color: HEX.lt2, width: 1 }, objectName: "Frame" });
}

async function main() {
  const img = {};
  for (const f of [
    "01-signin.png", "03-map-heatmap.png", "04-map-lower-risk-route.png", "04b-map-routes-drawn.png",
    "05-map-routing-unavailable.png", "06-commuter-transit-parking.png", "07-panic-hold.png",
    "11-panic-acknowledged.png", "12-panic-offline-sms-fallback.png", "13-checkin-countdown.png",
    "14-checkin-confirmed.png", "16-alerts-critical-banner.png", "18-resources-offline.png", "22-gps-lost.png",
  ]) img[f] = await phoneImage(f);
  for (const f of ["09-officer-new-panic.png", "17-officer-send-alert.png", "21-tests-passing.png"]) img[f] = await plainImage(f);
  const forbidden = await forbiddenImage();
  const officerForm = await officerFormImage();
  const testsRatio = await ratioOf("21-tests-passing.png");

  // 1. Title
  {
    const s = pres.addSlide({ masterName: "Dark" });
    s.addText("IIT Campus Safety App", { placeholder: "title" });
    s.addText("Working prototype: safer late-night travel for students", {
      x: M, y: 3.9, w: 7.2, h: 0.5, fontSize: 20, color: C.background2, margin: 0, isTextBox: true,
    });
    s.addText("Team Ruth  ·  CS 487 Software Engineering  ·  Illinois Tech", {
      x: M, y: 4.75, w: 7.2, h: 0.4, fontSize: 16, bold: true, color: C.background1, margin: 0, isTextBox: true,
    });
    s.addText("Mazin Haider, Muhammad Ahmad Hasan, Hamza Salim, William Taylor, Majid Raza", {
      x: M, y: 5.2, w: 7.2, h: 0.7, fontSize: 14, color: C.background2, margin: 0, valign: "top", isTextBox: true,
    });
    const h = 6.4;
    phone(s, img["03-map-heatmap.png"], W - M - h * PHONE_RATIO - 0.2, 0.55, h);
    s.addNotes(
      "Good afternoon. We are Team Ruth, and this is our working prototype of the IIT Campus Safety App. " +
      "The app helps students who travel around campus late at night: it shows reported incidents on a map, suggests lower-risk walking routes, " +
      "sends a panic alert to Campus Security, and checks in with students who are off campus after 11:30 PM. " +
      "Everything you will see today runs in a browser against simulated conditions, so we can show both normal use and failures. " +
      "Our members are Mazin, Muhammad Ahmad, Hamza, William and Majid.",
    );
  }

  // 2. Problem and users
  {
    const s = content("Students travel late with little safety information");
    s.addText(
      "Students walk between campus, CTA stations and nearby apartments at night. Today they have no view of route risk, no automatic check-ins, and calling for help takes too many steps.",
      { x: M, y: 1.4, w: W - 2 * M, h: 0.9, fontSize: 18, color: C.text1, margin: 0, valign: "top", isTextBox: true },
    );
    const users = [
      ["OC", "On-campus student", "Walks between buildings and dorms at night"],
      ["OF", "Off-campus student", "Walks home late; sees incidents near home"],
      ["CO", "Commuter", "Uses the Red and Green Lines and campus parking"],
      ["FA", "Faculty", "Can be a student's emergency contact"],
      ["CS", "Campus Security", "Receives alerts, responds and broadcasts"],
    ];
    const cw = 2.3, gap = 0.15, y = 2.75, ch = 3.6;
    users.forEach(([ini, name, need], i) => {
      const x = M + i * (cw + gap);
      const officer = i === 4;
      s.addShape(pres.ShapeType.roundRect, {
        x, y, w: cw, h: ch, rectRadius: 0.12,
        fill: { color: officer ? C.text2 : C.background2 }, line: { type: "none" }, objectName: `${name} card`,
      });
      s.addText(ini, {
        x: x + 0.3, y: y + 0.35, w: 0.8, h: 0.8, shape: pres.ShapeType.ellipse,
        fill: { color: officer ? C.background1 : C.text2 }, color: officer ? C.text2 : C.background1,
        fontSize: 18, bold: true, align: "center", valign: "middle", margin: 0, isTextBox: true, objectName: `${name} badge`,
      });
      s.addText(name, {
        x: x + 0.3, y: y + 1.4, w: cw - 0.5, h: 0.75, fontSize: 18, bold: true,
        color: officer ? C.background1 : C.text1, margin: 0, valign: "top", isTextBox: true,
      });
      s.addText(need, {
        x: x + 0.3, y: y + 2.2, w: cw - 0.5, h: 1.2, fontSize: 14,
        color: officer ? C.background2 : C.accent6, margin: 0, valign: "top", isTextBox: true,
      });
    });
    s.addNotes(
      "The problem we started from: many IIT students walk between campus, CTA stations and nearby apartments late at night. " +
      "They have no easy way to see which streets have more reported incidents, nobody notices if they do not get home, and calling for help means unlocking a phone and finding a number. " +
      "We designed for five user categories. On-campus students, off-campus students and commuters each have different trips. " +
      "Faculty can act as an emergency contact. And Campus Security officers are users too: they receive the alerts and send campus-wide notices.",
    );
  }

  // 3. Architecture
  {
    const s = content("System architecture: two front ends, one backend");
    const box = (x, y, w, h, title, body, dark = false) => {
      s.addShape(pres.ShapeType.roundRect, { x, y, w, h, rectRadius: 0.1, fill: { color: dark ? C.text2 : C.background2 }, line: { type: "none" }, objectName: title });
      s.addText(title, { x: x + 0.25, y: y + 0.2, w: w - 0.5, h: 0.45, fontSize: 18, bold: true, color: dark ? C.background1 : C.text1, margin: 0, isTextBox: true });
      s.addText(body, { x: x + 0.25, y: y + 0.7, w: w - 0.5, h: h - 0.85, fontSize: 14, color: dark ? C.background2 : C.accent6, margin: 0, valign: "top", isTextBox: true });
    };
    box(M, 1.6, 3.6, 1.9, "Student app", "Phone-sized web app: map, routes, SOS, check-in, alerts, resources");
    box(M, 3.95, 3.6, 1.9, "Officer dashboard", "Live alert queue, map, acknowledge / resolve, campus broadcast");
    box(4.95, 1.6, 3.6, 4.25, "Backend", "Next.js API routes\n\nRole checks (officer-only routes)\n\nPanic and check-in engines\n\nIn-memory store, event log", true);
    box(8.9, 1.6, 3.83, 1.25, "City of Chicago data", "Reported incidents, last 90 days");
    box(8.9, 3.1, 3.83, 1.25, "OSRM routing", "Street routes, scored for risk by us");
    box(8.9, 4.6, 3.83, 1.25, "SMS gateway (simulated)", "Panic backup and contact alerts");
    const arrow = (x1, y1, x2, y2) =>
      s.addShape(pres.ShapeType.line, { x: x1, y: y1, w: x2 - x1, h: y2 - y1, line: { color: HEX.accent2, width: 2, beginArrowType: "triangle", endArrowType: "triangle" }, objectName: "Connector" });
    arrow(4.2, 2.55, 4.95, 2.55);
    arrow(4.2, 4.9, 4.95, 4.9);
    arrow(8.55, 2.22, 8.9, 2.22);
    arrow(8.55, 3.72, 8.9, 3.72);
    arrow(8.55, 5.22, 8.9, 5.22);
    s.addText("Clients poll every second. The map is loaded separately behind an error boundary, so SOS and check-in keep working if it fails.", {
      x: M, y: 6.15, w: W - 2 * M, h: 0.55, fontSize: 14, color: C.accent6, margin: 0, isTextBox: true,
    });
    s.addNotes(
      "The system has three parts. On the left, the student app and the officer dashboard. Both are web front ends built with Next.js and TypeScript. " +
      "In the middle is one backend made of API routes. It checks roles on every officer request, runs the panic and check-in logic, and keeps data in memory for the prototype. " +
      "On the right are outside services: City of Chicago crime data for the heat map, the OSRM routing service, and an SMS gateway, which we simulate. " +
      "One design rule matters for safety: the map is isolated, so if it crashes, the panic button and check-in still work.",
    );
  }

  // 4-10. Feature slides
  {
    const s = content("Heat map and lower-risk routes");
    tag(s, "Req 3.1.1  ·  TC 2.1, 2.2, 2.14");
    bullets(s, [
      "Heat map of reported incidents (City of Chicago, last 90 days) with a \"last updated\" label",
      "Up to 3 walking routes, each with ETA and a Lower / Medium / Higher risk label",
      "Recommends the route that passes fewer incidents, even if a few minutes slower",
    ]);
    const h = 5.1;
    const x2 = W - M - h * PHONE_RATIO;
    phone(s, img["04-map-lower-risk-route.png"], x2 - h * PHONE_RATIO - 0.45, 1.35, h, "Route options");
    phone(s, img["04b-map-routes-drawn.png"], x2, 1.35, h, "Routes on the heat map");
    s.addNotes(
      "The Map tab shows a heat map of incidents reported to the City of Chicago in the last 90 days. Darker means more reports, and the label shows how fresh the data is. " +
      "When a student picks a destination, we ask the routing service for up to three routes and score each one by how many reported incidents it passes. " +
      "On the left you see the options with travel time and a Lower, Medium or Higher label. On the right, the same routes drawn on the map. " +
      "We never call a route safe: the labels are relative to the area around campus.",
    );
  }
  {
    const s = content("Panic button: hold 3 seconds to alert Campus Security");
    tag(s, "Req 3.1.2  ·  TC 2.3 to 2.6", { red: true });
    bullets(s, [
      "Hold SOS for 3 seconds; letting go early cancels with nothing sent",
      "Alert reaches the officer dashboard in milliseconds, with location and accuracy",
      "The phone says \"received\" only after an officer acknowledges",
    ]);
    const h = 5.1;
    const x2 = W - M - h * PHONE_RATIO;
    phone(s, img["07-panic-hold.png"], x2 - h * PHONE_RATIO - 0.45, 1.35, h, "Holding: ring fills in 3 s");
    phone(s, img["11-panic-acknowledged.png"], x2, 1.35, h, "Officer acknowledged");
    s.addNotes(
      "The red SOS button is on every screen. To avoid accidental alerts, the student holds it for three seconds while the ring fills up. Letting go early cancels it and nothing is sent. " +
      "There is no upper limit, so a long, panicked hold still sends exactly one alert. " +
      "The alert reaches the officer dashboard with location and accuracy in a few hundred milliseconds, well under our five-second target. " +
      "Most important: the screen only turns green and says Campus Security received your alert after a real officer acknowledges it. We never show false comfort.",
    );
  }
  {
    const s = content("Late-night safety check-in");
    tag(s, "Req 3.1.5  ·  TC 2.7 to 2.13");
    bullets(s, [
      "After 11:30 PM, off campus and moving: \"Are you safe?\" every 45 minutes",
      "Two minutes to tap I'M SAFE; confirmed only once the server saves it",
      "No answer: SMS to the emergency contact and a MISSED CHECK-IN alert to security",
    ]);
    const h = 5.1;
    const x2 = W - M - h * PHONE_RATIO;
    phone(s, img["13-checkin-countdown.png"], x2 - h * PHONE_RATIO - 0.45, 1.35, h, "Prompt with countdown");
    phone(s, img["14-checkin-confirmed.png"], x2, 1.35, h, "Confirmed");
    s.addNotes(
      "Check-ins are for students who are off campus late at night. After 11:30 PM, if the student is outside the safe zone and moving, the app asks Are you safe every 45 minutes. " +
      "They have two minutes to tap the big I'M SAFE button, and Confirmed appears only after the server has saved it. " +
      "If they do not answer, their emergency contact gets a text with the last known location, and Campus Security gets a missed check-in alert. " +
      "We also added a 30 meter buffer at the campus edge so GPS jitter does not switch the status back and forth.",
    );
  }
  {
    const s = content("Campus alerts: critical notices always get through");
    tag(s, "Section 4.5  ·  TC 2.16");
    bullets(s, [
      "Officers broadcast a notice with a severity level",
      "CRITICAL shows as a red banner over every tab until opened",
      "Critical alerts can never be muted",
    ], { w: 4.2 });
    const ph = 5.1, pw = ph * PHONE_RATIO;
    const px = W - M - pw;
    const oh = 3.9, ow = oh * officerForm.ratio;
    const ox = px - 0.45 - ow, oy = 1.35 + (ph - oh) / 2;
    framed(s, officerForm.data, ox, oy, ow, oh, "Officer Send Campus Alert form");
    caption(s, "Officer sends a CRITICAL alert", ox - 0.3, oy + oh + 0.08, ow + 0.6);
    phone(s, img["16-alerts-critical-banner.png"], px, 1.35, ph, "Student sees the banner");
    s.addNotes(
      "Campus Security can send notices to every student app. The officer writes a short title and message and picks a severity: advisory, warning or critical. " +
      "On the right, the student's phone a second later. A critical alert appears as a red banner on top of every tab and stays there until the student opens it. " +
      "This is our severity floor rule: students may turn down other alerts, but critical ones always get through.",
    );
  }
  {
    const s = content("Emergency resources, even with no network");
    tag(s, "Req 3.1.3, 3.1.4  ·  TC 2.17");
    bullets(s, [
      "One tap to call IIT Public Safety, 911 or the non-emergency line",
      "Numbers are saved on the phone, so they still work offline",
      "Role content: commuters get transit and parking safety tips",
    ]);
    const h = 5.1;
    const x2 = W - M - h * PHONE_RATIO;
    phone(s, img["18-resources-offline.png"], x2 - h * PHONE_RATIO - 0.45, 1.35, h, "Offline: numbers still work");
    phone(s, img["06-commuter-transit-parking.png"], x2, 1.35, h, "Commuter view");
    s.addNotes(
      "The Resources tab lists emergency numbers as large call buttons: IIT Public Safety, 911, and the non-emergency line. " +
      "The list is saved on the phone when the app starts, so on the left, with the network switched off, every number still works. " +
      "Content also changes by role. On the right is the commuter view, with safety tips for the Red Line, the Green Line and campus parking. " +
      "Off-campus students see incidents near their saved home instead.",
    );
  }
  {
    const s = content("Officer dashboard");
    tag(s, "Req 3.1.4  ·  HCI-06  ·  TC 2.18");
    bullets(s, [
      "Live queue: new alerts flash and beep",
      "Map, last location, accuracy and delivery time for every alert",
      "Acknowledge, resolve and broadcast in one place",
    ], { w: 3.7 });
    const iw = 7.9, ih = iw / 1.6;
    const ix = W - M - iw;
    framed(s, img["09-officer-new-panic.png"], ix, 1.45, iw, ih, "Officer dashboard with a new panic alert");
    caption(s, "New PANIC alert in the live queue and on the map", ix, 1.45 + ih + 0.08, iw);
    s.addNotes(
      "This is what the Campus Security officer sees. New alerts appear in the live queue on the left within about a second, flashing and with a sound. " +
      "The map shows where the alert came from, with the campus safe zone as a dashed line. " +
      "The detail panel shows time, location, GPS accuracy, the student's role, and how the alert was delivered, by app or by SMS. " +
      "From here the officer acknowledges, which the student sees right away, marks it resolved, or sends a campus-wide alert.",
    );
  }
  {
    const s = content("Role-based access and privacy");
    tag(s, "Req 3.1.4  ·  CCI-07  ·  TC 2.18, 2.19");
    bullets(s, [
      "Five demo roles; each one sees only its own screens",
      "Officer actions are checked on the server: a student gets 403 Forbidden",
      "Student contact details are shown only while an alert is active",
    ]);
    const ph = 5.1, pw = ph * PHONE_RATIO;
    const fw = 3.9, fh = fw / forbidden.ratio;
    const fx = W - M - fw;
    const px = fx - 0.45 - pw;
    phone(s, img["01-signin.png"], px, 1.35, ph, "Sign-in by role");
    framed(s, forbidden.data, fx, 1.35 + (ph - fh) / 2, fw, fh, "Server answers 403 Forbidden to a student");
    caption(s, "Student calls an officer API: 403", fx, 1.35 + (ph + fh) / 2 + 0.08, fw);
    s.addNotes(
      "Each user signs in with a role, and the app routes them to their own screens. Students never see the officer dashboard. " +
      "We do not rely on hiding buttons: the server checks the role on every officer request. On the right, a student's app calls an officer endpoint directly, the server answers 403 Forbidden, and the attempt is logged as a security event. " +
      "We also limit personal data: an officer sees a student's phone number and emergency contact only while that student's alert is active.",
    );
  }

  // 11. Exception handling
  {
    const s = content("When something fails, the app says so and gives a next step");
    const h = 4.55, w = h * PHONE_RATIO;
    const cols = [
      ["12-panic-offline-sms-fallback.png", "Network offline", "Panic falls back to SMS and offers a call button"],
      ["22-gps-lost.png", "GPS lost", "Uses the last known fix and says how to turn location on"],
      ["05-map-routing-unavailable.png", "Routing service down", "Shows a direct line, clearly marked not risk-checked"],
    ];
    const slot = (W - 2 * M) / 3;
    cols.forEach(([f, head, body], i) => {
      const cx = M + slot * i + slot / 2;
      s.addImage({ data: img[f], x: cx - w / 2, y: 1.35, w, h, altText: head, objectName: head });
      s.addText(head, { x: cx - slot / 2 + 0.2, y: 1.35 + h + 0.12, w: slot - 0.4, h: 0.4, fontSize: 18, bold: true, color: i === 0 ? C.accent3 : C.text1, align: "center", margin: 0, isTextBox: true });
      s.addText(body, { x: cx - slot / 2 + 0.2, y: 1.35 + h + 0.52, w: slot - 0.4, h: 0.6, fontSize: 14, color: C.accent6, align: "center", margin: 0, valign: "top", isTextBox: true });
    });
    s.addNotes(
      "Safety apps get used in bad conditions, so we designed the failures, not just the happy path. Three examples. " +
      "Left: no network during a panic alert. The app sends an SMS backup, shows the exact text, admits the alert is not confirmed, and puts a Call Campus Security button on screen. Off campus it also offers 911. " +
      "Middle: GPS lost. The app keeps the last known location, shows when it was taken, and tells the student how to turn location back on. " +
      "Right: routing service down. We still draw a direct line, but say clearly that it was not risk-checked.",
    );
  }

  // 12. Test results
  {
    const s = content("Test results: 44 of 44 automated tests pass");
    s.addText("44 / 44", { x: M, y: 1.4, w: 4.6, h: 1.1, fontSize: 66, bold: true, color: C.accent4, margin: 0, isTextBox: true });
    s.addText("automated tests pass, each named after a Test Plan case", { x: M, y: 2.5, w: 4.6, h: 0.7, fontSize: 16, color: C.text1, margin: 0, valign: "top", isTextBox: true });
    const tw = 4.6, th = tw / testsRatio;
    framed(s, img["21-tests-passing.png"], M, 3.45, tw, th, "Vitest output: 44 passed");
    const head = (t) => ({ text: t, options: { bold: true, color: HEX.lt1, fill: { color: HEX.dk2 } } });
    const rows = [
      [head("Area"), head("Test cases"), head("Result")],
      ["Lower-risk routing", "TC 2.1, 2.2", "6 / 6 pass"],
      ["Panic button", "TC 2.3 to 2.6", "10 / 10 pass"],
      ["Late-night check-in", "TC 2.7 to 2.13", "13 / 13 pass"],
      ["Crime data and heat map", "TC 2.14", "4 / 4 pass"],
      ["Emergency resources", "TC 2.17", "4 / 4 pass"],
      ["Roles and privacy", "TC 2.18, 2.19", "7 / 7 pass"],
      ["GPS lost, critical alert UI", "TC 2.15, 2.16", "Checked by hand"],
    ];
    s.addTable(rows, {
      x: 5.7, y: 1.45, w: W - M - 5.7, colW: [3.0, 2.0, 2.03],
      fontSize: 15, color: HEX.dk1, rowH: 0.55, valign: "middle",
      border: { type: "solid", pt: 1, color: HEX.lt2 }, margin: 0.1,
      objectName: "Test results by area",
    });
    s.addNotes(
      "We wrote 44 automated tests with Vitest, and all 44 pass. Each test is named after a test case from our Test Plan, so the table maps directly back to it. " +
      "They cover the logic that matters most: the panic state machine, the check-in timers and escalation, route scoring, the offline cache, and the server role checks. " +
      "Two cases, GPS lost and the critical alert banner, are user-interface behavior, so we checked them by hand with the demo panel, and the screenshots in this deck are the evidence. " +
      "The test report is generated into our docs folder.",
    );
  }

  // 13. AI tools
  {
    const s = content("AI tools we used");
    const cards = [
      ["What we used", "Claude Code (Anthropic) built the prototype from our written spec: code, tests and docs. Also these screenshots and this deck.", false],
      ["Benefits", "All six flows working in two sessions. Tests named after our Test Plan. It found gaps in our own design, such as an inverted I'M SAFE check.", false],
      ["Challenges", "Some bugs only appeared in the browser. Public routing is car-only. Every output needed team review: numbers, safe zone, wording.", true],
    ];
    const cw = (W - 2 * M - 2 * 0.35) / 3;
    cards.forEach(([head, body, last], i) => {
      const x = M + i * (cw + 0.35);
      s.addShape(pres.ShapeType.roundRect, { x, y: 1.5, w: cw, h: 4.3, rectRadius: 0.12, fill: { color: last ? C.text2 : C.background2 }, line: { type: "none" }, objectName: head });
      s.addText(String(i + 1), { x: x + 0.35, y: 1.85, w: 0.7, h: 0.7, shape: pres.ShapeType.ellipse, fill: { color: last ? C.background1 : C.text2 }, color: last ? C.text2 : C.background1, fontSize: 20, bold: true, align: "center", valign: "middle", margin: 0, isTextBox: true });
      s.addText(head, { x: x + 0.35, y: 2.8, w: cw - 0.7, h: 0.5, fontSize: 22, bold: true, color: last ? C.background1 : C.text1, margin: 0, isTextBox: true });
      s.addText(body, { x: x + 0.35, y: 3.45, w: cw - 0.7, h: 2.75, fontSize: 17, color: last ? C.background2 : C.text1, margin: 0, valign: "top", isTextBox: true });
    });
    s.addNotes(
      "We used Claude Code, an AI coding assistant from Anthropic, to build the prototype from a detailed written specification that our team prepared from our design documents. " +
      "It generated the code, the tests and the documentation, and later the screenshots and this deck. Every task is recorded in our AI usage log. " +
      "The benefit was speed: all six flows worked in two sessions, and it caught gaps in our own design, like an inverted check in the I'M SAFE pseudocode. " +
      "The challenge is that AI output still needs review. Several bugs only showed up when we ran it in a browser, and we must verify the emergency numbers and the safe-zone boundary ourselves.",
    );
  }

  // 14. Limitations
  {
    const s = content("Limitations and work before user acceptance");
    const col = (x, w, head, items, dark) => {
      s.addShape(pres.ShapeType.roundRect, { x, y: 1.5, w, h: 4.3, rectRadius: 0.12, fill: { color: dark ? C.text2 : C.background2 }, line: { type: "none" }, objectName: head });
      s.addText(head, { x: x + 0.4, y: 1.8, w: w - 0.8, h: 0.5, fontSize: 22, bold: true, color: dark ? C.background1 : C.text1, margin: 0, isTextBox: true });
      s.addText(
        items.map((t, i) => ({ text: t, options: { bullet: { indent: 18 }, breakLine: i < items.length - 1 } })),
        { x: x + 0.4, y: 2.5, w: w - 0.8, h: 3.7, fontSize: 17, color: dark ? C.background1 : C.text1, paraSpaceAfter: 12, valign: "top", margin: 0, isTextBox: true },
      );
    };
    const half = (W - 2 * M - 0.35) / 2;
    col(M, half, "Prototype limits today", [
      "SMS and push are simulated; no real 911 or radio link",
      "Crime data is historical; public routing is car-only",
      "Web app in a phone frame; data in memory only",
      "No load, battery or field testing yet",
    ], false);
    col(M + half + 0.35, half, "Before user acceptance", [
      "Verify every phone number with IIT Public Safety",
      "Pilot with students from each user category, including night walks",
      "Real SMS gateway and native app with background location",
      "Load and accessibility testing with Public Safety staff",
    ], true);
    s.addNotes(
      "We want to be clear about what this prototype is not. SMS and push notifications are simulated and there is no real 911 or campus radio link. " +
      "Crime data is historical, and the free routing service only supports car routes, so walking paths through campus are missing. It runs as a web app with data in memory, and we have not done load, battery or field testing. " +
      "Before user acceptance testing, we would verify every number with IIT Public Safety, run a pilot with students from each user category, add a real SMS gateway and a native app, and test load and accessibility together with Public Safety staff.",
    );
  }

  // 15. Q&A
  {
    const s = pres.addSlide({ masterName: "Dark" });
    s.addText("Questions?", { placeholder: "title" });
    s.addText("Thank you. Live demo available: student and officer windows side by side.", {
      x: M, y: 3.9, w: 7.2, h: 0.8, fontSize: 20, color: C.background2, margin: 0, valign: "top", isTextBox: true,
    });
    s.addText("Team Ruth  ·  CS 487  ·  Illinois Tech", { x: M, y: 4.9, w: 7.2, h: 0.4, fontSize: 16, bold: true, color: C.background1, margin: 0, isTextBox: true });
    const h = 6.4;
    phone(s, img["11-panic-acknowledged.png"], W - M - h * PHONE_RATIO - 0.2, 0.55, h);
    s.addNotes(
      "That is our prototype. To summarize: a heat map and lower-risk routes, a panic button that never claims success too early, late-night check-ins with escalation, critical alerts, offline emergency numbers, and an officer dashboard, all with server-side role checks and 44 passing tests. " +
      "We are happy to take questions, and if there is time we can run the live demo with a student window and an officer window side by side.",
    );
  }

  await pres.writeFile({ fileName: OUT });
  await writeThemeColors(OUT, THEME);
  console.log("wrote", OUT);
}

/** Replace the color scheme (and its name) in every theme part with THEME.colors. */
async function writeThemeColors(file, theme) {
  const require = createRequire(import.meta.url);
  const JSZip = require(require.resolve("jszip", { paths: [require.resolve("pptxgenjs")] }));
  const zip = await JSZip.loadAsync(readFileSync(file));
  const order = ["dk1", "lt1", "dk2", "lt2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "hlink", "folHlink"];
  const scheme =
    `<a:clrScheme name="${theme.name}">` +
    order.map((k) => `<a:${k}><a:srgbClr val="${theme.colors[k]}"/></a:${k}>`).join("") +
    `</a:clrScheme>`;
  const parts = Object.keys(zip.files).filter((n) => /^ppt\/theme\/theme\d+\.xml$/.test(n));
  for (const name of parts) {
    const xml = await zip.file(name).async("string");
    const next = xml.replace(/<a:clrScheme[\s\S]*?<\/a:clrScheme>/, scheme);
    if (next === xml) throw new Error(`no color scheme found in ${name}`);
    zip.file(name, next);
  }
  // Repack without folder entries: Office files with them can fail to open through OneDrive.
  const out = new JSZip();
  for (const [name, entry] of Object.entries(zip.files)) {
    if (!entry.dir) out.file(name, await entry.async("nodebuffer"), { createFolders: false });
  }
  writeFileSync(file, await out.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
}

mkdirSync(path.dirname(OUT), { recursive: true });
await main();
