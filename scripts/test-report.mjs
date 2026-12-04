// Runs the Vitest suite and writes docs/test-results.md: a table of
// test case ID, description, and pass/fail, ready to paste into the final report.
// Usage: npm run test:report
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const jsonFile = join(root, ".vitest-results.json");
const outFile = join(root, "docs", "test-results.md");

const run = spawnSync("npx", ["vitest", "run", "--reporter=default", "--reporter=json", "--outputFile=.vitest-results.json"], {
  cwd: root,
  stdio: "inherit",
  shell: process.platform === "win32",
});

let results;
try {
  results = JSON.parse(readFileSync(jsonFile, "utf8"));
} catch {
  console.error("Could not read Vitest JSON results.");
  process.exit(run.status ?? 1);
}

const rows = [];
for (const file of results.testResults) {
  for (const t of file.assertionResults) {
    const m = t.title.match(/^(TC [\d.]+(?:\s*\/\s*[\d.]+)?):\s*(.*)$/);
    rows.push({
      id: m ? m[1] : "-",
      desc: m ? m[2] : t.title,
      group: t.ancestorTitles.join(" > "),
      file: relative(root, file.name).replace(/\\/g, "/"),
      status: t.status === "passed" ? "PASS" : t.status === "failed" ? "FAIL" : t.status.toUpperCase(),
    });
  }
}

// Sort by test case number so the table follows the Test Plan.
const num = (id) => (id === "-" ? [999] : id.replace("TC ", "").split(/[./]/).map(Number));
rows.sort((a, b) => {
  const x = num(a.id);
  const y = num(b.id);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
});

const passed = rows.filter((r) => r.status === "PASS").length;
const esc = (s) => s.replace(/\|/g, "\\|");
const lines = [
  "# Automated test results",
  "",
  `Generated ${new Date().toLocaleString("en-US")} by \`npm run test:report\` (Vitest).`,
  "",
  `**${passed} of ${rows.length} tests passed.**`,
  "",
  "| Test ID | Description | Area | Result |",
  "|---|---|---|---|",
  ...rows.map((r) => `| ${r.id} | ${esc(r.desc)} | ${esc(r.group)} | ${r.status === "PASS" ? "PASS" : `**${r.status}**`} |`),
  "",
  "Unit tests cover the logic behind each test case (state machines, timers, scoring, role checks, offline cache).",
  "UI behaviour was checked by hand with the Demo Control Panel; see README demo script.",
  "",
];
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, lines.join("\n"));
console.log(`\nWrote ${relative(root, outFile)} (${passed}/${rows.length} passed)`);
process.exit(run.status ?? 0);
