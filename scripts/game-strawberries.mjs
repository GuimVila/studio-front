// Run against a local Nuxt dev server. The game clock is independent from
// Date.now(), which is advanced here without changing animation frames.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, hasTouch: true });
  page.on("pageerror", (error) => {
    errors.push(error.message);
    console.error(error.message.slice(0, 200));
  });
  const start = Date.parse("2026-12-30T13:00:00Z");
  const advance = (ms) => page.clock.setFixedTime(new Date(start + ms));
  await advance(0);
  await page.addInitScript(() => {
    localStorage.setItem("game-graphics", "high");
    if (localStorage.getItem("game-survival-v1")) return;
    const x = -102.54,
      z = 247.2,
      rot = 0.36;
    localStorage.setItem(
      "game-survival-v1",
      JSON.stringify({
        builds: [{ id: "bed", bp: "gardenBed", x, z, rot, built: 2 }],
        pos: [x, z + 2.25],
        health: 100,
        bodyEnergy: 100,
        branches: 5,
        logs: 2,
      }),
    );
  });
  const save = () => page.evaluate(() => JSON.parse(localStorage.getItem("game-survival-v1")));
  const shot = async (name) => {
    if (process.argv[3]) await page.screenshot({ path: process.argv[3] + "/" + name + ".jpg", quality: 93 });
  };
  async function enter(first = false) {
    page.setDefaultTimeout(180000);
    await page.goto("http://127.0.0.1:" + (process.argv[2] || 3100) + "/resources/joc", {
      waitUntil: "domcontentloaded",
    });
    await page.waitForFunction(() => window.__game?.build && !window.__game.loading.value);
    if (first) await page.locator(".game__editor .game__btn--primary").click();
    await page.waitForFunction(() => window.__game.pp());
    await page.evaluate(() => {
      const g = window.__game;
      g.sky(13.66);
      g.hour(13.66);
      g.weather(null);
      g.snow(0);
      g.cam(0.84, 0.55, 5.1);
    });
    page.setDefaultTimeout(20000);
    await page.waitForTimeout(1400);
  }
  const harvest = page.getByRole("button", { name: /Cull les maduixes/ });
  await enter(true);
  console.log("entered");
  await page.keyboard.down("e");
  await page.waitForFunction(() => window.__game.build.sites.find((s) => s.id === "bed")?.built === 3);
  await page.keyboard.up("e");
  await page.waitForTimeout(900);
  const ripeAt = async () => (await save()).builds.find((s) => s.id === "bed").ripeAt;
  assert.equal(await ripeAt(), start + 180000);
  assert.equal(await harvest.count(), 0);
  console.log("flower");
  await advance(61000);
  await page.waitForFunction(
    () => window.__game.build.sites.find((s) => s.id === "bed").s.group.getObjectByName("strawberries").visible,
  );
  assert.equal(await harvest.count(), 0);
  await page.evaluate(() => window.__game.place.move());
  await page.waitForTimeout(320);
  await page.evaluate(() => window.__game.place.cancel());
  assert.equal(await ripeAt(), start + 180000);
  console.log("green, move cancelled");
  await advance(180000);
  await harvest.waitFor();
  await page.waitForTimeout(700);
  await shot("collita");
  await page.keyboard.press("e");
  await harvest.waitFor({ state: "detached" });
  await page.keyboard.press("e");
  await page.waitForTimeout(980);
  assert.equal(await page.evaluate(() => window.__game.pantry.strawberry), 2);
  assert.equal(await ripeAt(), start + 360000);
  console.log("harvest by keyboard, no duplicate");
  await advance(365000);
  await enter();
  await harvest.waitFor();
  await harvest.tap();
  await harvest.waitFor({ state: "detached" });
  assert.equal(await page.evaluate(() => window.__game.pantry.strawberry), 4);
  assert.equal(await ripeAt(), start + 545000);
  console.log("regrowth across reload, touch harvest");
  await page.evaluate(() => {
    const g = window.__game;
    const x = -102.54,
      z = 259;
    Object.assign(g.player, { x, z, y: g.heightAt(x, z), grounded: true, dir: Math.PI });
    g.cam(1.05, 0.24, 4.3);
    g.drop("strawberryTree");
  });
  await page.waitForFunction(() => window.__game.scene().getObjectByName("berryWings").visible);
  await page.waitForTimeout(1250);
  await shot("papallones");
  await page.evaluate(() => window.__game.sky(0));
  await page.waitForFunction(() => !window.__game.scene().getObjectByName("berryWings").visible);
  assert.deepEqual(errors, []);
  console.log("day/night OK");
} finally {
  await browser.close();
}
