// App instalável (site) e arquivo baixado (sem manifesto nem service worker)
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

test.describe("site", () => {
  test.use({ serviceWorkers: "allow" });
  test("registra o service worker e tem manifesto", async ({ page }) => {
    await page.goto("/index.html");
    await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
    await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())), { timeout: 20000 }).toBe(true);
  });
});

test("arquivo baixado não tem manifesto nem service worker", () => {
  const html = fs.readFileSync(path.join(RAIZ, "dist", "PhotoView.html"), "utf8");
  expect(html).not.toContain('<link rel="manifest"');
  expect(html).not.toContain("<!--__PWA__-->");
  const sw = fs.readFileSync(path.join(RAIZ, "sw.js"), "utf8");
  expect(sw).not.toContain("__VERSAO__");
  expect(sw).toMatch(/cdn\.jsdelivr\.net\/npm\/leaflet@1\.9\.4/);
});
