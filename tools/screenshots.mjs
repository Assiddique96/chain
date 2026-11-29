// Captures the static pages of the running app for Chapter 4.
// Setup (once):   cd tools && npm init -y && npm i playwright && npx playwright install chromium
// Run (PowerShell): $env:SEED_PASSWORD="your password"; $env:EVIDENCE_NAME="Server SSH authentication log"; node screenshots.mjs
// Run (bash):       SEED_PASSWORD='your password' EVIDENCE_NAME='Server SSH authentication log' node screenshots.mjs
import { chromium } from "playwright";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const BASE = process.env.APP_URL ?? "http://localhost:5173";
const PASSWORD = process.env.SEED_PASSWORD;
const EVIDENCE_NAME = process.env.EVIDENCE_NAME ?? "Server SSH authentication log"; // evidence whose details page is captured
if (!PASSWORD) throw new Error("Set SEED_PASSWORD first");

const out = fileURLToPath(new URL("../documentation/screenshots/", import.meta.url));
fs.mkdirSync(out, { recursive: true });
const file = (name) => path.join(out, `${name}.png`);

const plan = [
  ["investigator@fcng.test", [["/", "dashboard"], ["/cases", "cases"], ["/evidence/new", "register-evidence"], ["/evidence", "evidence-list"], ["/transfers", "transfers"]]],
  ["analyst@fcng.test", [["/examinations", "examinations"], ["/verification", "verification"]]],
  ["auditor@fcng.test", [["/blockchain", "blockchain-explorer"], ["/audit", "audit-trail"], ["/reports", "reports"]]],
  ["admin@fcng.test", [["/users", "user-management"], ["/settings", "system-settings"]]],
];

const browser = await chromium.launch({ channel: process.env.BROWSER ?? "msedge" });
const newPage = async () => (await browser.newContext({ viewport: { width: 1366, height: 800 } })).newPage();

const lp = await newPage();
await lp.goto(`${BASE}/login`);
await lp.screenshot({ path: file("login") });

for (const [email, pages] of plan) {
  const page = await newPage();
  await page.goto(`${BASE}/login`);
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL(`${BASE}/`);
  for (const [route, name] of pages) {
    await page.goto(`${BASE}${route}`);
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: file(`${email.split("@")[0]}-${name}`), fullPage: true });
  }
  if (email.startsWith("auditor")) {
    await page.goto(`${BASE}/evidence`);
    await page.waitForLoadState("networkidle");
    const link = page.locator("tbody tr", { hasText: EVIDENCE_NAME }).locator("a").first();
    if (await link.count()) {
      await link.click();
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: file("evidence-details-timeline"), fullPage: true });
    } else console.warn(`Evidence named "${EVIDENCE_NAME}" not found; skipped evidence-details-timeline`);
  }
  await page.context().close();
}
await browser.close();
console.log(`Screenshots saved to ${out}`);