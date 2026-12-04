/**
 * Presentation screenshots.
 *
 *   npm run build && npm start      (or npm run dev)
 *   npx tsx scripts/screenshots.ts  [--only 07,08]  [--base http://localhost:3000]
 *
 * Writes numbered PNGs to docs/screenshots/. Phone shots are cropped to the phone frame,
 * officer shots are 1440x900. Every scene resets the demo first and drives the simulated
 * clock, location and toggles through the Demo Control Panel's API instead of waiting.
 */
import { execSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";

const args = process.argv.slice(2);
const BASE = args.includes("--base") ? args[args.indexOf("--base") + 1] : "http://localhost:3000";
const ONLY = args.includes("--only") ? args[args.indexOf("--only") + 1].split(",") : null;
const OUT = path.resolve(__dirname, "..", "docs", "screenshots");
mkdirSync(OUT, { recursive: true });

const STUDENT_VIEWPORT = { width: 1440, height: 960 };
const OFFICER_VIEWPORT = { width: 1440, height: 900 };

const LOC = {
  campus: { lat: 41.8355, lng: -87.6262, accuracy: 8, label: "Inside campus (MTCC)" },
  apartment: { lat: 41.8445, lng: -87.619, accuracy: 8, label: "Off-campus apartment" },
};

type Role =
  | "On-campus student"
  | "Off-campus student"
  | "Commuter"
  | "Faculty"
  | "Campus Security Officer";

let browser: Browser;

// ---------- helpers ----------

async function sim(patch: Record<string, unknown>) {
  const res = await fetch(`${BASE}/api/sim/state`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error(`sim patch failed: ${res.status}`);
}

async function reset() {
  await fetch(`${BASE}/api/sim/reset`, { method: "POST" });
  await sim({ speed: 1, setTime: "21:00", location: LOC.campus });
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function newContext(viewport: { width: number; height: number }): Promise<BrowserContext> {
  const ctx = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    permissions: ["geolocation"],
    geolocation: { latitude: LOC.campus.lat, longitude: LOC.campus.lng },
  });
  return ctx;
}

/** Sign in from the sign-in screen. Handles the first-time location screen. */
async function signIn(page: Page, role: Role, opts: { keepPermissionScreen?: boolean } = {}) {
  await page.goto(BASE);
  await page.getByRole("button", { name: `Sign in as ${role}` }).click();
  if (role === "Campus Security Officer") {
    await page.getByText("SECURITY DASHBOARD", { exact: true }).waitFor();
    return;
  }
  await page.waitForURL(/\/app$/);
  const allow = page.getByRole("button", { name: "Allow location" });
  const shell = page.getByText("IIT CAMPUS SAFETY", { exact: true });
  await Promise.race([allow.waitFor(), shell.waitFor()]);
  if (opts.keepPermissionScreen) return;
  if (await allow.isVisible()) await allow.click();
  await shell.waitFor();
}

function phone(page: Page): Locator {
  return page.locator('div[class*="rounded-[52px]"]').first();
}

function inPhone(page: Page): Locator {
  return phone(page);
}

/** Hide the Next.js dev-tools badge (dev server only) so it never shows up in a shot. */
async function hideDevBadge(page: Page) {
  await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((e) => ((e as HTMLElement).style.display = "none")));
}

async function snapPhone(page: Page, name: string) {
  await hideDevBadge(page);
  await page.mouse.move(0, 0);
  await phone(page).screenshot({ path: path.join(OUT, name), animations: "allow" });
  console.log("  saved", name);
}

async function snapPage(page: Page, name: string) {
  await hideDevBadge(page);
  await page.screenshot({ path: path.join(OUT, name), animations: "allow" });
  console.log("  saved", name);
}

async function snapEl(el: Locator, name: string) {
  await hideDevBadge(el.page());
  await el.screenshot({ path: path.join(OUT, name), animations: "allow" });
  console.log("  saved", name);
}

async function tab(page: Page, name: "Map" | "Check-In" | "Alerts" | "Resources") {
  await inPhone(page).getByRole("navigation", { name: "Main" }).getByRole("button", { name }).click();
}

/** Wait until the heat map data has loaded and the map has had time to draw tiles. */
async function waitForMap(page: Page) {
  await inPhone(page).getByText(/Data last updated: [A-Z]/).waitFor({ timeout: 30_000 });
  await page.waitForFunction(() => document.querySelector(".maplibregl-canvas") !== null, null, { timeout: 30_000 });
  await wait(3500);
}

async function demoPanel(page: Page): Promise<Locator> {
  return page.getByRole("complementary", { name: "Demo Control Panel" });
}

async function clickPanel(page: Page, name: string) {
  await (await demoPanel(page)).getByRole("button", { name, exact: true }).click();
}

function sosButton(page: Page): Locator {
  return inPhone(page).getByRole("button", { name: /^Panic button/ });
}

async function pressSos(page: Page) {
  const box = await sosButton(page).boundingBox();
  if (!box) throw new Error("SOS button not visible");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
}

// ---------- scenes ----------

type Scene = { ids: string[]; run: () => Promise<void> };

const scenes: Scene[] = [
  {
    ids: ["01", "02"],
    run: async () => {
      await reset();
      const ctx = await newContext(STUDENT_VIEWPORT);
      const page = await ctx.newPage();
      await page.goto(BASE);
      await page.getByRole("button", { name: "Sign in as Off-campus student" }).waitFor();
      await snapPhone(page, "01-signin.png");
      await signIn(page, "Off-campus student", { keepPermissionScreen: true });
      await snapPhone(page, "02-location-permission.png");
      await ctx.close();
    },
  },
  {
    ids: ["03", "04", "05"],
    run: async () => {
      await reset();
      const ctx = await newContext(STUDENT_VIEWPORT);
      const page = await ctx.newPage();
      await signIn(page, "Off-campus student");
      await waitForMap(page);
      await snapPhone(page, "03-map-heatmap.png");

      const chip = inPhone(page).getByRole("listitem").filter({ hasText: "Off-campus apartment" });
      await chip.click();
      await inPhone(page).getByText("RECOMMENDED").waitFor({ timeout: 30_000 });
      await wait(2500);
      await snapPhone(page, "04-map-lower-risk-route.png");
      await inPhone(page).getByRole("button", { name: "Hide routes" }).click();
      await wait(1500);
      await snapPhone(page, "04b-map-routes-drawn.png");
      await inPhone(page).getByRole("button", { name: "Show routes" }).click();

      await sim({ routingDown: true });
      await wait(1500);
      await inPhone(page).getByRole("button", { name: "Clear route" }).click();
      await chip.click();
      await inPhone(page).getByText("Routing unavailable. Showing direct line.").waitFor({ timeout: 30_000 });
      await wait(2000);
      await snapPhone(page, "05-map-routing-unavailable.png");
      await sim({ routingDown: false });
      await ctx.close();
    },
  },
  {
    ids: ["06"],
    run: async () => {
      await reset();
      const ctx = await newContext(STUDENT_VIEWPORT);
      const page = await ctx.newPage();
      await signIn(page, "Commuter");
      await tab(page, "Resources");
      const section = inPhone(page).getByRole("region", { name: "Transit and parking safety" });
      await section.waitFor();
      await section.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await wait(500);
      await snapPhone(page, "06-commuter-transit-parking.png");
      await ctx.close();
    },
  },
  {
    ids: ["07", "08", "09", "10", "11"],
    run: async () => {
      await reset();
      const sctx = await newContext(STUDENT_VIEWPORT);
      const student = await sctx.newPage();
      await signIn(student, "Off-campus student");
      await tab(student, "Check-In"); // no map behind the overlay: keeps the shots light
      await wait(1000);

      const octx = await newContext(OFFICER_VIEWPORT);
      const officer = await octx.newPage();
      await signIn(officer, "Campus Security Officer");
      await wait(4000); // officer map tiles

      // 07 mid-hold, 08 sending
      await pressSos(student);
      await wait(1350);
      await snapPhone(student, "07-panic-hold.png");
      await student.getByText("Sending to Campus Security...").first().waitFor({ timeout: 5000 });
      await student.mouse.up();
      await snapPhone(student, "08-panic-sending.png");

      // 09 new alert on the officer dashboard, 10 detail
      const item = officer.getByRole("region", { name: "Alert queue" }).getByRole("button").filter({ hasText: "PANIC" }).first();
      await item.waitFor({ timeout: 5000 });
      await snapPage(officer, "09-officer-new-panic.png");
      await item.click();
      await officer.getByRole("button", { name: "Acknowledge" }).waitFor();
      const detail = officer.locator("section").filter({ has: officer.getByRole("button", { name: "Acknowledge" }) }).last();
      await snapEl(detail, "10-officer-alert-detail.png");
      await officer.getByRole("button", { name: "Acknowledge" }).click();
      await sctx.close();
      await octx.close();
    },
  },
  {
    ids: ["11"],
    run: async () => {
      // The ack has to land inside the 5 s window to show the clean path, so the simulated
      // officer (Demo Panel "auto-ack", 2 s) acknowledges this one.
      await reset();
      await sim({ autoAck: true });
      const ctx = await newContext(STUDENT_VIEWPORT);
      const student = await ctx.newPage();
      await signIn(student, "Off-campus student");
      await tab(student, "Check-In");
      await wait(1000);
      await pressSos(student);
      await student.getByText(/Campus Security received your alert at/).waitFor({ timeout: 15_000 });
      await student.mouse.up();
      await wait(400);
      await snapPhone(student, "11-panic-acknowledged.png");
      await sim({ autoAck: false });
      await ctx.close();
    },
  },
  {
    ids: ["12"],
    run: async () => {
      await reset();
      const ctx = await newContext(STUDENT_VIEWPORT);
      const page = await ctx.newPage();
      await signIn(page, "Off-campus student");
      await tab(page, "Check-In");
      await sim({ location: LOC.apartment, networkOffline: true });
      await wait(1500);
      await pressSos(page);
      await page.getByText("Not confirmed. Call Campus Security now").first().waitFor({ timeout: 15_000 });
      await page.mouse.up();
      await wait(500);
      await snapPhone(page, "12-panic-offline-sms-fallback.png");
      await sim({ networkOffline: false });
      await ctx.close();
    },
  },
  {
    ids: ["13", "14", "15", "15b"],
    run: async () => {
      await reset();
      const sctx = await newContext(STUDENT_VIEWPORT);
      const student = await sctx.newPage();
      await signIn(student, "Off-campus student");
      await tab(student, "Check-In");
      await sim({ setTime: "23:45", location: LOC.apartment, moving: true });
      await student.getByText("OUTSIDE SAFE ZONE").waitFor();
      await wait(1500);

      await clickPanel(student, "Send check-in prompt now");
      await student.getByRole("button", { name: "I'm safe. Confirm check-in." }).waitFor();
      await wait(6000); // let the countdown visibly run
      await snapPhone(student, "13-checkin-countdown.png");

      await student.getByRole("button", { name: "I'm safe. Confirm check-in." }).click();
      await student.getByText(/^Confirmed at/).waitFor();
      await wait(500);
      await snapPhone(student, "14-checkin-confirmed.png");

      // Missed check-in: new prompt, run the 2-minute window at 60x.
      const octx = await newContext(OFFICER_VIEWPORT);
      const officer = await octx.newPage();
      await signIn(officer, "Campus Security Officer");
      await clickPanel(student, "Send check-in prompt now");
      await student.getByRole("button", { name: "I'm safe. Confirm check-in." }).waitFor();
      await sim({ speed: 60 });
      const item = officer.getByRole("region", { name: "Alert queue" }).getByRole("button").filter({ hasText: "MISSED CHECK-IN" }).first();
      await item.waitFor({ timeout: 20_000 });
      await sim({ speed: 1 });
      await item.click();
      await wait(3000);
      await snapPage(officer, "15-missed-checkin-officer.png");

      const panel = await demoPanel(student);
      await panel.getByRole("combobox", { name: "Filter event log" }).selectOption("SMS");
      await wait(1500);
      const logList = panel.locator("section").filter({ hasText: "EVENT LOG" }).locator("ol");
      await snapEl(logList, "15b-missed-checkin-sms-log.png");
      await sctx.close();
      await octx.close();
    },
  },
  {
    ids: ["16", "17"],
    run: async () => {
      await reset();
      const sctx = await newContext(STUDENT_VIEWPORT);
      const student = await sctx.newPage();
      await signIn(student, "On-campus student");
      await tab(student, "Resources");

      const octx = await newContext(OFFICER_VIEWPORT);
      const officer = await octx.newPage();
      await signIn(officer, "Campus Security Officer");
      await wait(3000);
      await officer.getByLabel("Title").fill("Police activity near 35th & State");
      await officer.getByLabel("Message").fill("Avoid the area. Stay inside campus buildings until further notice.");
      await officer.locator("label").filter({ hasText: /^CRITICAL$/ }).click();
      await wait(300);
      await snapPage(officer, "17-officer-send-alert.png");
      await officer.getByRole("button", { name: "Broadcast to all students" }).click();
      await officer.getByText("Sent CRITICAL alert").waitFor();

      await student.getByRole("button", { name: /^Critical alert:/ }).waitFor({ timeout: 10_000 });
      await tab(student, "Alerts");
      await wait(800);
      await snapPhone(student, "16-alerts-critical-banner.png");
      await sctx.close();
      await octx.close();
    },
  },
  {
    ids: ["18"],
    run: async () => {
      await reset();
      const ctx = await newContext(STUDENT_VIEWPORT);
      const page = await ctx.newPage();
      await signIn(page, "On-campus student");
      await tab(page, "Resources");
      await wait(2000); // cache the numbers while online
      await sim({ networkOffline: true });
      await page.getByText("Core contact numbers available offline").first().waitFor();
      await tab(page, "Map");
      await tab(page, "Resources");
      await wait(1500);
      await snapPhone(page, "18-resources-offline.png");
      await sim({ networkOffline: false });
      await ctx.close();
    },
  },
  {
    ids: ["19", "20"],
    run: async () => {
      await reset();
      const ctx = await newContext(STUDENT_VIEWPORT);
      const page = await ctx.newPage();
      await signIn(page, "Off-campus student");
      await tab(page, "Check-In");
      await wait(1000);
      // Tall viewport so the whole panel fits: the 403 message at the top and the log at the bottom.
      await page.setViewportSize({ width: 1440, height: 2000 });
      const panel = await demoPanel(page);
      await panel.getByRole("combobox", { name: "Filter event log" }).selectOption("SECURITY");
      await clickPanel(page, "Try officer action as student");
      await page.getByText(/Server said 403 Forbidden/).waitFor();
      await panel.getByText("403 Forbidden:").waitFor();
      await panel.evaluate((el) => el.querySelectorAll("*").forEach((n) => (n.scrollTop = 0)));
      await wait(300);
      await snapEl(panel, "19-student-403.png");
      await page.setViewportSize(STUDENT_VIEWPORT);

      await panel.getByRole("combobox", { name: "Filter event log" }).selectOption("ALL");
      await sim({ setTime: "23:45", location: LOC.apartment });
      await wait(7000); // let the 403 flash message clear
      await snapPage(page, "20-demo-control-panel.png");
      await ctx.close();
    },
  },
  {
    ids: ["22"],
    run: async () => {
      await reset();
      const ctx = await newContext(STUDENT_VIEWPORT);
      const page = await ctx.newPage();
      await signIn(page, "Off-campus student");
      await waitForMap(page);
      await sim({ gpsLost: true });
      await inPhone(page).getByText("GPS unavailable.").waitFor({ timeout: 15_000 });
      await wait(1500);
      await snapPhone(page, "22-gps-lost.png");
      await sim({ gpsLost: false });
      await ctx.close();
    },
  },
  {
    ids: ["21"],
    run: async () => {
      const root = path.resolve(__dirname, "..");
      let out: string;
      try {
        out = execSync("npx vitest run --reporter=default", { cwd: root, encoding: "utf8", env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" } });
      } catch (e) {
        out = (e as { stdout?: string }).stdout ?? String(e);
      }
      // eslint-disable-next-line no-control-regex
      out = out.replace(/\x1b\[[0-9;]*m/g, "").split(root).join(".").split(root.replace(/\\/g, "/")).join(".").trim();
      const esc = out.replace(/&/g, "&amp;").replace(/</g, "&lt;");
      const highlighted = esc
        .replace(/(✓|√)/g, '<b class="ok">$1</b>')
        .replace(/(\d+ passed)/g, '<b class="ok">$1</b>')
        .replace(/(\d+ failed|×)/g, '<b class="bad">$1</b>');
      const ctx = await browser.newContext({ viewport: { width: 1100, height: 400 }, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      await page.setContent(`<!doctype html><html><body style="margin:0;background:#0b1530">
        <div id="term" style="width:1100px;box-sizing:border-box;padding:0 0 24px;font:15px/1.5 Consolas,'Cascadia Mono',monospace;color:#dbe4f5">
          <div style="background:#1a2747;padding:10px 16px;color:#9fb0d6;font-size:13px">
            <span style="color:#ff5f57">●</span> <span style="color:#febc2e">●</span> <span style="color:#28c840">●</span>
            &nbsp; Campus-safety-app &gt; npm test
          </div>
          <pre style="margin:0;padding:16px 24px;white-space:pre-wrap">$ npx vitest run\n\n${highlighted}</pre>
        </div>
        <style>.ok{color:#4ade80}.bad{color:#f87171}</style></body></html>`);
      await snapEl(page.locator("#term"), "21-tests-passing.png");
      await ctx.close();
    },
  },
];

async function main() {
  browser = await chromium.launch();
  try {
    for (const s of scenes) {
      if (ONLY && !s.ids.some((id) => ONLY.includes(id))) continue;
      console.log(`Scene ${s.ids.join(", ")}`);
      try {
        await s.run();
      } catch (e) {
        console.error(`  FAILED scene ${s.ids.join(", ")}:`, e instanceof Error ? e.message : e);
        process.exitCode = 1;
      }
    }
  } finally {
    await reset().catch(() => {});
    await browser.close();
  }
}

void main();
