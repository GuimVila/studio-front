// Run against the local dev server with Playwright and Chrome installed.
// Opens the catalogue before entering the house, deliberately warming Vue's
// cached result. Every step after the initial fixture uses game controls.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto("http://127.0.0.1:" + Number(process.argv[2] || 3100) + "/resources/joc", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__game?.build && !window.__game.loading.value, null, { timeout: 180000 });
  await page.locator(".game__editor .game__btn--primary").click();
  await page.waitForFunction(() => window.__game.pp());
  await page.evaluate(() => {
    const g = window.__game,
      x = -102.54,
      z = 247.2;
    g.devPut("cabin", x, z);
    delete g.build.sites.at(-1).owner;
    g.build.give(24, 18, 22);
    Object.assign(g.player, { x, z: z + 6.6, y: g.heightAt(x, z + 6.6), grounded: true, vy: 0 });
    g.cam(0, 0.4, 6);
  });
  const button = page.locator(".game__plan-detail button");
  const open = async () => {
    await page.keyboard.press("b");
    await page.locator("#game-build [role=tab]").filter({ hasText: "Mobles" }).click();
    await page.locator(".game__plan-card").filter({ hasText: "Llit" }).click();
  };
  await open();
  assert.ok(await button.isDisabled());
  await page.keyboard.press("Escape");
  await page.keyboard.down("w");
  await page.waitForFunction(() => window.__game.player.z < 249);
  await page.keyboard.up("w");
  await open();
  assert.ok(await button.isEnabled());
  await button.click();
  await page.waitForFunction(() => window.__game.place.at().snapped);
  await page.mouse.click(565, 263);
  const before = await page.evaluate(() => window.__game.place.at());
  await page.keyboard.press("ArrowRight");
  const after = await page.evaluate(() => window.__game.place.at());
  assert.ok(after.x > before.x + 0.1);
  await page.keyboard.press("r");
  await page.waitForFunction(() => window.__game.place.at().turn > 1.55);
  await page.keyboard.press("e");
  await page.waitForFunction(() => window.__game.build.siteNear.value?.bp === "bed");
  await page.keyboard.down("e");
  await page.waitForFunction(() => window.__game.build.sites.at(-1)?.built === 2);
  await page.keyboard.up("e");
  const bed = () =>
    page.evaluate(() => {
      const { x, z, rot, built, s } = window.__game.build.sites.find((b) => b.bp === "bed");
      return { x, z, rot, built, y: s.group.position.y };
    });
  const saved = await bed();
  assert.ok(Math.abs(saved.rot - Math.PI / 2) < 0.01);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__game?.build.sites.some((b) => b.bp === "bed" && b.s), null, { timeout: 180000 });
  assert.deepEqual(await bed(), saved);
  console.log("Furniture unlocked on entry, adjusted, rotated, built and restored.");
} finally {
  await browser.close();
}
