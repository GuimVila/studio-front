// Local Playwright regression. Deliberately fail one required texture using
// request interception. The fixture is isolated from the player's saves.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: {width: 1280, height: 800} });
  page.setDefaultTimeout(150000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const saved = JSON.stringify({
    branches: 11, stones: 5, logs: 4, health: 87, bodyEnergy: 75,
    builds: [{ id: "sample1", bp: "cabin", x: -102.54, z: 247.2, rot: 0, built: 35 }],
    pos: [-102.54, 247.2],
  });
  await page.addInitScript(data => {
    localStorage.setItem("game-graphics", "high");
    if (!localStorage.getItem("game-survival-v1")) localStorage.setItem("game-survival-v1", data);
  }, saved);
  let attempts = 0, outage = true;
  await page.route("**/game/textures/rock.jpg", route => {
    attempts++;
    return outage || attempts === 3 ? route.abort() : route.continue();
  });
  await page.goto("http://127.0.0.1:" + Number(process.argv[2] || 3100) + "/resources/joc", {waitUntil:"domcontentloaded"});
  const retry = page.getByRole("button", {name: "Torna-ho a provar"});
  await retry.waitFor();
  assert.equal(attempts, 2);
  assert.equal(await page.evaluate(() => window.__game.loading.value), true);
  await page.keyboard.press("b");
  assert.equal(await page.locator("#game-build").count(), 0);
  assert.equal(await page.evaluate(() => localStorage.getItem("game-survival-v1")), saved);
  // A transient failure on the next visit must recover automatically.
  outage = false;
  await retry.click();
  await page.waitForFunction(() => window.__game?.pp() && !window.__game.loading.value);
  assert.equal(attempts, 4);
  assert.equal(await page.locator(".game__loading").count(), 0);
  assert.deepEqual(await page.evaluate(() => window.__game.build.sites.map(s => [s.id, s.bp, s.built, !!s.s])), [["sample1","cabin",35,true]]);
  assert.deepEqual(await page.evaluate(() => window.__game.place.mats()), { b: 11, s: 5, l: 4 });
  assert.deepEqual(errors, []);
  console.log("Loading paused, save untouched. Retried only the failed texture and restored the cabin and inventory.");
} finally {
  await browser.close();
}
