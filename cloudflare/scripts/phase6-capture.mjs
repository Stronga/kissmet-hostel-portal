/**
 * Phase 6 screenshot capture. Uses a local fixture API and Vite.
 * Synthetic labels only. Requires puppeteer-core on NODE_PATH and Chrome.
 */
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const out = "/opt/cursor/artifacts/phase6";
fs.mkdirSync(out, { recursive: true });
const chrome = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";

const adminRoutes = ["/dashboard", "/applications", "/residents", "/enquiries", "/bookings", "/rooms", "/allocations", "/payments", "/receipts", "/refunds", "/maintenance", "/internet-access", "/announcements", "/messages", "/reports", "/staff", "/setup", "/audit-logs", "/settings"];
const residentRoutes = ["/home", "/application", "/booking", "/payments", "/room", "/maintenance", "/messages", "/announcements", "/profile", "/documents"];

async function shot(page, name) {
  await page.screenshot({ path: path.join(out, `${name}.png`), fullPage: false });
}

async function prepare(page, origin, tokenKey, token) {
  await page.goto(origin, { waitUntil: "domcontentloaded" });
  await page.evaluate((key, value) => localStorage.setItem(key, value), tokenKey, token);
}

async function visit(page, origin, route, name) {
  await page.goto(`${origin}${route}`, { waitUntil: "networkidle0", timeout: 20000 }).catch(() => page.goto(`${origin}${route}`, { waitUntil: "domcontentloaded" }));
  await new Promise((resolve) => setTimeout(resolve, 400));
  await shot(page, name);
}

async function main() {
  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  });
  const page = await browser.newPage();

  await page.setViewport({ width: 1440, height: 900 });
  await page.goto("http://127.0.0.1:4173/login", { waitUntil: "networkidle0" });
  await shot(page, "admin-login-1440");
  await prepare(page, "http://127.0.0.1:4173/login", "kissmet_admin_token", "staff-token");
  for (const route of adminRoutes) {
    await visit(page, "http://127.0.0.1:4173", route, `admin${route.replaceAll("/", "-")}-1440`);
  }
  await page.goto("http://127.0.0.1:4173/applications", { waitUntil: "networkidle0" });
  const view = await page.$("button::-p-text(View)");
  if (view) {
    await view.click();
    await new Promise((resolve) => setTimeout(resolve, 400));
    await shot(page, "admin-applications-modal-1440");
  }
  await page.goto("http://127.0.0.1:4173/rooms", { waitUntil: "networkidle0" });
  const expand = await page.$("button[aria-expanded='false']");
  if (expand) {
    await expand.click();
    await new Promise((resolve) => setTimeout(resolve, 300));
    await shot(page, "admin-rooms-expanded-1440");
  }
  await page.goto("http://127.0.0.1:4173/payments", { waitUntil: "networkidle0" });
  const refund = await page.$("button::-p-text(Request refund)");
  if (refund) {
    await refund.click();
    await new Promise((resolve) => setTimeout(resolve, 400));
    await shot(page, "admin-refund-modal-1440");
  }

  await page.setViewport({ width: 390, height: 844 });
  await page.goto("http://127.0.0.1:4173/login", { waitUntil: "networkidle0" });
  await shot(page, "admin-login-390");
  await prepare(page, "http://127.0.0.1:4173/login", "kissmet_admin_token", "staff-token");
  for (const route of ["/dashboard", "/applications", "/bookings", "/payments", "/maintenance", "/enquiries"]) {
    await visit(page, "http://127.0.0.1:4173", route, `admin${route.replaceAll("/", "-")}-390`);
  }
  const menu = await page.$("button[aria-label='Open sidebar menu']");
  if (menu) {
    await menu.click();
    await new Promise((resolve) => setTimeout(resolve, 300));
    await shot(page, "admin-nav-drawer-390");
  }

  await page.setViewport({ width: 1440, height: 900 });
  await page.goto("http://127.0.0.1:4174/login", { waitUntil: "networkidle0" });
  await shot(page, "resident-login-1440");
  await page.goto("http://127.0.0.1:4174/register", { waitUntil: "networkidle0" });
  await shot(page, "resident-register-1440");
  await page.goto("http://127.0.0.1:4174/enquire", { waitUntil: "networkidle0" });
  await shot(page, "resident-enquire-1440");
  await prepare(page, "http://127.0.0.1:4174/login", "kissmet_resident_token", "resident-token");
  for (const route of residentRoutes) {
    await visit(page, "http://127.0.0.1:4174", route, `resident${route.replaceAll("/", "-")}-1440`);
  }

  await page.setViewport({ width: 390, height: 844 });
  await page.goto("http://127.0.0.1:4174/login", { waitUntil: "networkidle0" });
  await shot(page, "resident-login-390");
  await prepare(page, "http://127.0.0.1:4174/login", "kissmet_resident_token", "resident-token");
  for (const route of ["/home", "/application", "/booking", "/payments", "/room", "/maintenance", "/announcements"]) {
    await visit(page, "http://127.0.0.1:4174", route, `resident${route.replaceAll("/", "-")}-390`);
  }
  const more = await page.$("button[aria-label='More'], button[aria-label='Open menu']");
  if (more) {
    await more.click();
    await new Promise((resolve) => setTimeout(resolve, 300));
    await shot(page, "resident-nav-drawer-390");
  }

  await browser.close();
  process.stdout.write(`wrote ${fs.readdirSync(out).length} files\n`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exit(1);
});
