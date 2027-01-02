// Local Nuxt dev server. Run node scripts/game-oven.mjs PORT [captures] [--before].
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({
  viewport: { width: 1366, height: 768 },
  hasTouch: true,
});
const errors = [];
const take = async (name) => {
  if (process.argv[3])
    await page.screenshot({
      path: join(process.argv[3], name + ".jpg"),
      quality: 95,
    });
};
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (/Shader Error|VALIDATE_STATUS/.test(m.text())) errors.push(m.text());
});
const button = (name) => page.getByRole("button", { name });
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("game-survival-v1")));
const aim = async (x, z, az = 0, dist = 6) => {
  await page.evaluate(
    ([x, z, az, d]) => {
      const g = window.__game;
      Object.assign(g.player, {
        x,
        z,
        y: g.heightAt(x, z),
        dir: Math.PI,
        vy: 0,
        grounded: true,
        goal: null,
      });
      g.cam(az, 0.24, d);
    },
    [x, z, az, dist],
  );
  await page.waitForTimeout(1400);
};
const hour = async (h) =>
  page.evaluate((h) => {
    const g = window.__game;
    g.weather(null);
    g.snow(0);
    g.sky(h);
    g.hour(h);
  }, h);
async function open(first) {
  page.setDefaultTimeout(300000);
  await page.goto("http://127.0.0.1:" + (process.argv[2] || 3100) + "/resources/joc", {
    waitUntil: "domcontentloaded",
  });
  await page.waitForFunction(() => window.__game?.build && !window.__game.loading.value);
  if (first) await page.locator(".game__editor .game__btn--primary").click();
  await page.waitForFunction(() => window.__game.pp());
  console.log("world loaded");
  await hour(13);
  page.setDefaultTimeout(28000);
}
const before = process.argv.includes("--before");
const plan = page.locator(".game__plan-card").filter({ hasText: "Forn de pa" });
const key = (k) => page.keyboard.press(k);
try {
  await page.addInitScript(() => {
    localStorage.setItem("game-graphics", "high");
    if (localStorage.getItem("game-survival-v1")) return;
    localStorage.setItem(
      "game-survival-v1",
      JSON.stringify({
        pos: [-102.54, 249.6],
        pets: [],
        following: -1,
        builds: [],
        logs: 2,
        stones: 6,
        health: 60,
        bodyEnergy: 53,
        granary: { wheat: 4 },
      }),
    );
  });
  await open(true);
  await page.waitForFunction(() => window.__game.forest()?.group.visible);
  const [x, z] = await page.evaluate(() => window.__game.places().find((p) => p.id === "edicio/0").pos);
  await aim(x - 4.9, z + 8, -0.25, 4.6);
  await page.waitForTimeout(2100);
  console.log(
    x,
    z,
    await page.evaluate(() => {
      const g = window.__game;
      let world;
      g.scene().traverse((o) => {
        if (o.userData.placeId === "edicio/0" && o.isGroup) world = o.parent;
      });
      let indices = 0,
        bytes = 0,
        batches = 0;
      for (const o of world.children) {
        if (!o.isMesh || o.matrixAutoUpdate || !o.geometry.index) continue;
        batches++;
        indices += o.geometry.index.count;
        bytes += o.geometry.index.array.byteLength;
      }
      return { batches, indices, bytes };
    }),
  );
  await take(before ? "abans" : "ara");
  if (!before) {
    await key("b");
    await plan.tap();
    assert.ok(await button(/Tria el lloc/).isDisabled());
    await key("Escape");
    await aim(x - 5.3, z + 6.6, -0.52, 4.2);
    await page.keyboard.down("w");
    try {
      await page.waitForFunction(() => JSON.parse(localStorage.getItem("game-survival-v1")).granary?.oven);
    } finally {
      await page.keyboard.up("w");
    }
    assert.equal((await saved()).granary.wheat, 6);
    await aim(x - 4.85, z + 4.25, 0.04, 4.3);
    await button(/Veure el plànol del forn/).tap();
    assert.equal(await plan.getAttribute("aria-pressed"), "true");
    assert.ok(await button(/Tria el lloc/).isEnabled());
    await take("planol");
    console.log("discovery checked");
    await key("Escape");
    await aim(-102.54, 249.6, 0.48, 6);
    await key("b");
    await plan.tap();
    await button(/Tria el lloc/).tap();
    await button(/Col·loca-ho aquí/).waitFor();
    const loc = await page.evaluate(() => window.__game.place.at());
    console.log("placement", loc);
    assert.equal(loc.why, "");
    await button(/Col·loca-ho aquí/).tap();
    const near = () => aim(loc.x - 1.6, loc.z + 1.49, 0.045, 4.3);
    await near();
    await page.keyboard.down("e");
    try {
      await page.waitForFunction(
        () => window.__game.build.sites.some((s) => s.bp === "oven" && s.built === 3),
        null,
        { timeout: 75000 },
      );
    } finally {
      await page.keyboard.up("e");
    }
    const start = button(/Enforna el pa/);
    await start.waitFor();
    assert.equal((await saved()).logs, 0);
    assert.equal((await saved()).stones, 0);
    await take("forn");
    console.log("built");
    await key("e");
    await button(/Coent el pa/).waitFor();
    await aim(loc.x - 6, loc.z + 1.5);
    assert.equal((await saved()).granary.wheat, 6);
    assert.equal((await saved()).pantry.bread, 0);
    await near();
    await start.tap();
    await button(/Treu 3 pans/).waitFor();
    await key("e");
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("game-survival-v1")).pantry.bread === 3);
    assert.equal((await saved()).granary.wheat, 4);
    console.log("free cancellation and extra loaf");
    await start.tap();
    await button(/Coent el pa/).waitFor();
    await page.waitForFunction(
      () =>
        window.__game.build.sites.find((s) => s.bp === "oven").s.group.getObjectByName("Oven bread").scale.y >
        0.74,
    );
    await take("cocio");
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("game-survival-v1")).pantry.bread === 5);
    assert.equal((await saved()).granary.wheat, 2);
    await key("e");
    await button(/Treu 3 pans/).tap();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("game-survival-v1")).pantry.bread === 8);
    assert.ok(await start.isDisabled());
    await open(false);
    await near();
    await start.waitFor();
    assert.ok(await start.isDisabled());
    await aim(x - 4.85, z + 4.25, 0.04, 4.3);
    await button(/Veure el plànol del forn/).waitFor();
    assert.equal((await saved()).granary.wheat, 0);
    assert.equal((await saved()).pantry.bread, 8);
    await key("i");
    await button(/Pans de pagès/).tap();
    await page.locator(".game__detail").getByRole("button", { name: "Menja", exact: true }).tap();
    assert.equal((await saved()).pantry.bread, 7);
    console.log("automatic batch, timed touch, reload and meal checked");
  }
  assert.deepEqual(errors, []);
} catch (e) {
  console.error(e, errors);
  console.error(await page.locator(".game__hud--actions").allInnerTexts());
  await take("error");
  throw e;
} finally {
  await browser.close();
}
