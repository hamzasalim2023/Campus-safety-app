// Generates data/incidents-sample.json: ~300 SIMULATED incident points around IIT, Bronzeville
// and the South Loop. Used when the City of Chicago crime API is unreachable.
// Deterministic (seeded) so the demo and the tests always see the same data.
// Usage: npm run gen:incidents
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Small seeded PRNG (mulberry32).
let seed = 487;
function rand() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function gauss() {
  const u = Math.max(rand(), 1e-9);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
}

// Hotspots: [lat, lng, spread in meters, count]. Simulated, not real statistics.
const HOTSPOTS = [
  [41.8311, -87.6305, 140, 55], // 35th St Red Line / Dan Ryan
  [41.8312, -87.6268, 120, 30], // 35th & State
  [41.8384, -87.6268, 140, 28], // 31st & State
  [41.8241, -87.6168, 180, 40], // 39th & King (Bronzeville)
  [41.8457, -87.6262, 160, 22], // Cermak / South Loop edge
  [41.8180, -87.6260, 200, 25], // 43rd & State
  [41.8360, -87.6175, 160, 18], // 33rd & King
];
const BACKGROUND = 82; // spread across a 3 km box
const TYPES = ["THEFT", "BATTERY", "CRIMINAL DAMAGE", "ASSAULT", "ROBBERY", "MOTOR VEHICLE THEFT", "DECEPTIVE PRACTICE", "BURGLARY"];
const WEIGHTS = [30, 20, 12, 10, 8, 8, 7, 5];

function pickType() {
  const total = WEIGHTS.reduce((a, b) => a + b, 0);
  let r = rand() * total;
  for (let i = 0; i < TYPES.length; i++) {
    r -= WEIGHTS[i];
    if (r <= 0) return TYPES[i];
  }
  return TYPES[0];
}

const M_PER_DEG_LAT = 111_000;
const M_PER_DEG_LNG = 111_000 * Math.cos((41.835 * Math.PI) / 180);
const now = new Date("2026-11-30T12:00:00Z").getTime();

const out = [];
function add(lat, lng) {
  const daysAgo = Math.floor(rand() * 90);
  const hour = rand() < 0.55 ? 18 + Math.floor(rand() * 9) : Math.floor(rand() * 24); // skew to evening/night
  const d = new Date(now - daysAgo * 86400_000);
  d.setUTCHours((hour + 6) % 24, Math.floor(rand() * 60), 0, 0); // Chicago is UTC-6
  out.push({
    id: `sim-${String(out.length + 1).padStart(4, "0")}`,
    type: pickType(),
    datetime: d.toISOString(),
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    source: "simulated",
  });
}

for (const [lat, lng, spread, count] of HOTSPOTS) {
  for (let i = 0; i < count; i++) {
    add(lat + (gauss() * spread) / M_PER_DEG_LAT, lng + (gauss() * spread) / M_PER_DEG_LNG);
  }
}
for (let i = 0; i < BACKGROUND; i++) {
  add(41.8349 + ((rand() - 0.5) * 6000) / M_PER_DEG_LAT, -87.627 + ((rand() - 0.5) * 6000) / M_PER_DEG_LNG);
}

const file = join(root, "data", "incidents-sample.json");
mkdirSync(dirname(file), { recursive: true });
writeFileSync(file, JSON.stringify(out, null, 0).replace(/},{/g, "},\n{") + "\n");
console.log(`Wrote ${out.length} simulated incidents to ${file}`);
