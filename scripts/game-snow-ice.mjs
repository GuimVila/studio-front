// Local Nuxt dev server. Run node scripts/game-snow-ice.mjs PORT [captures].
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
const saved = () =>
  page.evaluate(() => JSON.parse(localStorage.getItem("game-survival-v1")));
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
  await page.goto(
    "http://127.0.0.1:" + (process.argv[2] || 3100) + "/resources/joc",
    { waitUntil: "domcontentloaded" },
  );
  await page.waitForFunction(
    () => window.__game?.build && !window.__game.loading.value,
  );
  if (first) await page.locator(".game__editor .game__btn--primary").click();
  await page.waitForFunction(() => window.__game.pp());
  console.log("world loaded");
  await hour(13);
  page.setDefaultTimeout(28000);
}
const plan = page.locator(".game__plan-card").filter({ hasText: "Gelera" });
const key = (k) => page.keyboard.press(k);
const winch = button(/Acciona el torn/),
  recipe = button(/Fes un sorbet/);
try {
  await page.addInitScript(() => {
    localStorage.setItem("game-graphics", "high");
    if (localStorage.getItem("game-survival-v1")) return;
    localStorage.setItem(
      "game-survival-v1",
      JSON.stringify({
        pos: [471.5, -363.9],
        pets: [],
        following: -1,
        builds: [],
        logs: 2,
        stones: 3,
        health: 60,
        bodyEnergy: 53,
        pantry: { honey: 1, strawberry: 2 },
      }),
    );
  });
  await open(true);
  await key("b");
  await plan.tap();
  assert.ok(await button(/Tria el lloc/).isDisabled());
  await key("Escape");
  await aim(471.5, -363.9, Math.atan2(-12, -5), 7);
  await take("sender");
  console.log("locked, now walking");
  await page.keyboard.down("w");
  try {
    await page.waitForFunction(() => window.__game.player.x > 481.3, null, {
      timeout: 14500,
    });
  } finally {
    await page.keyboard.up("w");
  }
  await page.waitForTimeout(410);
  const approach = await page.evaluate(() => {
    const { x, y, z } = window.__game.player;
    return { x, y, z };
  });
  console.log("arrived", approach);
  assert.ok(Math.abs(approach.y - 23.45) < 0.5);
  await take("arribada");
  await aim(488.9, -363.07, -2.61, 6.1);
  await winch.waitFor();
  await take("torn");
  await winch.tap();
  await page.waitForTimeout(370);
  await aim(482, -359.5, -1.96, 6);
  assert.ok(!(await saved()).icePlan);
  await aim(488.9, -363.07, -2.61, 6.1);
  await winch.waitFor();
  await key("e");
  await page.waitForFunction(
    () =>
      window.__game.scene().getObjectByName("Snow bucket").position.y < 2.24,
  );
  await take("neu");
  await button(/Veure el plànol de la gelera/).waitFor();
  assert.equal((await saved()).icePlan, true);
  await button(/Veure el plànol de la gelera/).tap();
  assert.equal(await plan.getAttribute("aria-pressed"), "true");
  assert.ok(await button(/Tria el lloc/).isEnabled());
  console.log("unlocked");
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
  const near = () => aim(loc.x - 1.43, loc.z + 1.37, 0.28, 4.15);
  await near();
  const inventory = await saved();
  await page.keyboard.down("e");
  await page.waitForFunction(() =>
    window.__game.build.sites.some((s) => s.bp === "icebox" && s.built === 2),
  );
  await page.keyboard.up("e");
  await page.waitForTimeout(1150);
  assert.equal(inventory.logs - (await saved()).logs, 2);
  assert.equal(inventory.stones - (await saved()).stones, 3);
  await recipe.waitFor();
  await take("gelera");
  await key("e");
  await page.waitForTimeout(340);
  await aim(loc.x - 6, loc.z + 1.9);
  assert.equal((await saved()).pantry.honey, 1);
  assert.equal((await saved()).pantry.strawberry, 2);
  assert.equal((await saved()).pantry.sorbet, 0);
  console.log("cancelled without losing ingredients");
  await near();
  await recipe.tap();
  await page.waitForFunction(
    () =>
      window.__game.build.sites
        .find((s) => s.bp === "icebox")
        .s.group.getObjectByName("Icebox lid").rotation.x < -1,
  );
  await take("oberta");
  await page.waitForFunction(
    () =>
      JSON.parse(localStorage.getItem("game-survival-v1")).pantry.sorbet === 1,
  );
  assert.equal((await saved()).pantry.honey, 0);
  assert.equal((await saved()).pantry.strawberry, 0);
  assert.ok(await recipe.isDisabled());
  await open(false);
  assert.equal((await saved()).icePlan, true);
  assert.ok(
    await page.evaluate(() =>
      window.__game.build.sites.some((s) => s.bp === "icebox" && s.built === 2),
    ),
  );
  await key("i");
  await button(/Sorbets de maduixa/).tap();
  await take("sorbet");
  const health = (await saved()).health;
  await page
    .locator(".game__detail")
    .getByRole("button", { name: "Menja", exact: true })
    .tap();
  assert.equal((await saved()).pantry.sorbet, 0);
  assert.equal((await saved()).health, health + 9);
  assert.deepEqual(errors, []);
  console.log("built, mixed, persisted and eaten");
} catch (e) {
  console.error(e, errors);
  await take("diagnosi");
  throw e;
} finally {
  await browser.close();
}
