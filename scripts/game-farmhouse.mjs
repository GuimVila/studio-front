// Run against the local dev server with Playwright and Chrome installed.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto("http://127.0.0.1:" + Number(process.argv[2] || 3100) + "/resources/joc", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__game?.build && !window.__game.loading.value, null, { timeout: 180000 });
  await page.locator(".game__editor .game__btn--primary").click();
  await page.waitForFunction(() => window.__game.pp());
  // Force a loose branch into the interaction radius at the front steps.
  const before = await page.evaluate(() => {
    const g = window.__game;
    const [x, z] = g.places().find(p => p.id === "fonaments/0").pos;
    Object.assign(g.player, { x, z: z+6.8, y: g.heightAt(x,z+6.8), dir: 0, vy: 0, grounded: true });
    g.hour(0);
    g.sky();
    g.drop("branch");
    return g.place.mats();
  });
  await page.getByRole("button", { name: "Entra (E)", exact: true }).waitFor();
  await page.getByRole("button", { name: "Recull", exact: true }).waitFor();
  await page.keyboard.press("e");
  await page.waitForFunction(() => window.__game.player.x > 1900);
  assert.deepEqual(await page.evaluate(() => window.__game.place.mats()), before);
  const views = await page.evaluate(() => {
    const g = window.__game;
    let maps;
    g.scene().traverse(o => {
      if (o.userData.windowPane) maps = [o.userData.door.material.map.uuid, o.userData.windowPane.map.uuid];
    });
    Object.assign(g.player, { x: 2003.81, z: 2002, y: 0, vy: 0, grounded: true });
    return maps;
  });
  assert.equal(views.length, 2);
  assert.notEqual(views[0], views[1]);
  await page.getByRole("button", { name: /Dorm fins a l.alba/ }).waitFor();
  await page.keyboard.press("z");
  await page.waitForFunction(() => window.__game.bedState().sleeping);
  await page.waitForFunction(() => !window.__game.bedState().sleeping && window.__game.hour() > 5);
  await page.evaluate(() => {
    const g = window.__game;
    Object.assign(g.player, { x: 2000, z: 2001.5, y: 0, grounded: true });
    g.cam(Math.PI, .2, 4);
  });
  await page.keyboard.down("w");
  try {
    await page.waitForFunction(() => window.__game.player.x < 1900);
  } finally {
    await page.keyboard.up("w");
  }
  assert.equal(await page.evaluate(() => window.__game.gl().getContext().getError()), 0);
  assert.deepEqual(errors, []);
  console.log("Entered past a pickup, slept till dawn, and walked back outside");
} finally {
  await browser.close();
}
