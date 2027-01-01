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
  page.setDefaultTimeout(42000);
}
const plan = page
  .locator(".game__plan-card")
  .filter({ hasText: "Foc de guaita" });
const key = (k) => page.keyboard.press(k);

const takeTorch = button(/Agafa una torxa/);
const ignite = button(/Encén el foc de guaita/);
const planButton = button(/Veure el plànol del foc de guaita/);
const walkYaw = Math.atan2(-0.8, -0.6);
async function walkTo(x) {
  await page.keyboard.down("w");
  try {
    await page.waitForFunction((x) => window.__game.player.x >= x, x, {
      timeout: 21000,
    });
  } finally {
    await page.keyboard.up("w");
  }
  await page.waitForTimeout(540);
  const pos = await page.evaluate(() => {
    const { x, y, z } = window.__game.player;
    return { x, y, z };
  });
  console.log("walk", pos);
  assert.ok(Math.abs((pos.x - 162.52) * 0.6 - (pos.z + 621.63) * 0.8) < 1.02);
}
try {
  await page.addInitScript(() => {
    localStorage.setItem("game-graphics", "high");
    if (localStorage.getItem("game-survival-v1")) return;
    localStorage.setItem(
      "game-survival-v1",
      JSON.stringify({
        pos: [166.52, -618.63],
        pets: [],
        following: -1,
        builds: [],
        logs: 2,
        stones: 4,
        health: 60,
        bodyEnergy: 53,
        branches: 0,
      }),
    );
  });
  await open(true);
  await key("b");
  await plan.tap();
  assert.ok(await button(/Tria el lloc/).isDisabled());
  await key("Escape");

  await aim(166.52, -618.63, walkYaw, 6.6);
  await takeTorch.waitFor();
  await takeTorch.tap();
  await walkTo(174.39);
  await ignite.waitFor();
  await take("braser");
  await key("e");
  await page.waitForFunction(
    () => JSON.parse(localStorage.getItem("game-survival-v1")).signals === 1,
  );
  assert.equal((await saved()).branches, 0);
  await take("primer");
  await open(false);
  await aim(174.92, -612.33, walkYaw, 6.6);
  await button(/Torna a encendre la torxa/).tap();
  console.log("saved first, relit");
  await walkTo(186.37);
  await ignite.tap();
  await planButton.waitFor();
  assert.equal((await saved()).signals, 3);
  await hour(22);
  await aim(191.32, -600.03, Math.atan2(0.8, 0.6), 6.6);
  await take("dos");
  await hour(13);
  await aim(186.92, -603.33, walkYaw, 6.6);
  await planButton.tap();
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
  const near = () => aim(loc.x - 1.52, loc.z + 1.27, 0.28, 5.95);
  await near();
  const inventory = await saved();
  await page.keyboard.down("e");
  await page.waitForFunction(() =>
    window.__game.build.sites.some(
      (s) => s.bp === "watchFire" && s.built === 2,
    ),
  );
  await page.keyboard.up("e");
  await page.waitForTimeout(1150);
  assert.equal(inventory.logs - (await saved()).logs, 2);
  assert.equal(inventory.stones - (await saved()).stones, 4);

  const plume = () =>
    page.evaluate(
      () =>
        window.__game.build.sites
          .find((s) => s.bp === "watchFire")
          .s.group.getObjectByName("Signal plume").visible,
    );
  await button(/Apaga el foc de guaita/).waitFor();
  assert.equal(await plume(), true);
  await hour(22);
  await page.waitForTimeout(3800);
  assert.equal(await button(/Encén els tres fanals/).count(),0);
  await take("poblat");
  await aim(loc.x - 0.25, loc.z + 65, 0, 8);
  await take("lluny-nit");
  await hour(13);
  await take("lluny");
  await near();
  await key("e");
  await ignite.waitFor();
  assert.equal(await plume(), false);
  assert.equal(
    (await saved()).builds.find((s) => s.bp === "watchFire").extinguished,
    true,
  );
  await take("apagat");
  await open(false);
  await near();
  await ignite.waitFor();
  assert.equal(await plume(), false);
  await ignite.tap();
  await button(/Apaga el foc de guaita/).waitFor();
  assert.equal(await plume(), true);
  assert.equal((await saved()).signals, 3);
  assert.ok(
    !(await saved()).builds.find((s) => s.bp === "watchFire").extinguished,
  );
  assert.deepEqual(errors, []);
  console.log("unlocked, built, toggled, persisted and reignited");
} catch (e) {
  console.error(e, errors.slice(0, 2));
  await take("diagnosi");
  throw e;
} finally {
  await browser.close();
}
