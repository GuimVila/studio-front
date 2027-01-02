// Local Nuxt dev server. Run node scripts/game-kite.mjs PORT [captures].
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
const aim = async (x, z, az = 0, dist = 6, pitch = 0.24) => {
  await page.evaluate(
    ([x, z, az, d, pitch]) => {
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
      g.cam(az, pitch, d);
    },
    [x, z, az, dist, pitch],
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
const banner = button(/Tria la bandera/);
const pole = async () => (await saved()).builds.find((s) => s.bp === "standard");
const kiteCount = () =>
  page.evaluate(() => {
    let count = 0;
    window.__game.build.sites
      .find((s) => s.bp === "standard")
      ?.s?.group.traverse((o) => {
        if (o.name === "Estel de la vall") count++;
      });
    return count;
  });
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
        logs: 1,
        branches: 3,
        stones: 0,
        bodyEnergy: 85,
        health: 90,
        excursions: ["fonaments", "mescla"],
      }),
    );
  });
  await open(true);
  await page.waitForFunction(() => window.__game.forest()?.group.visible);
  await aim(-102.54, 249.6, 0.48, 6);
  await page.keyboard.press("b");
  await page.locator(".game__plan-card").filter({ hasText: "Pal de festa" }).tap();
  await button(/Tria el lloc/).tap();
  await button(/Col·loca-ho aquí/).waitFor();
  const loc = await page.evaluate(() => window.__game.place.at());
  console.log("placement", loc);
  assert.equal(loc.why, "");
  await button(/Col·loca-ho aquí/).tap();
  const near = () => aim(loc.x - 1.42, loc.z + 1.24, 0.105, 4.2, -0.12);
  await near();
  await page.keyboard.down("e");
  try {
    await page.waitForFunction(
      () => window.__game.build.sites.some((s) => s.bp === "standard" && s.built === 2),
      null,
      { timeout: 75000 },
    );
  } finally {
    await page.keyboard.up("e");
  }
  await banner.tap();
  assert.equal(await button(/Fes volar l’estel/).count(), 0);
  assert.equal(await button(/^Rosa dels vents$/).count(), 0);
  await button(/Fulles de faig/).tap();
  assert.equal((await pole()).pattern, "mescla");
  await button(/^Fet$/).tap();
  console.log("flag made and dyed");
  await aim(-526, 254, 0.21, 8, -0.34);
  await page.waitForTimeout(3000);
  await take("mirador");
  await aim(-531, 240, 0.3, 7, -0.12);
  await page.waitForFunction(() =>
    JSON.parse(localStorage.getItem("game-survival-v1")).excursions.includes("disseny-de-so"),
  );
  assert.equal((await saved()).stones, 6);
  console.log("excursion and single reward");
  await near();
  await banner.tap();
  await button(/^Rosa dels vents$/).tap();
  assert.equal((await pole()).pattern, "disseny-de-so");
  await button(/Fes volar l’estel/).tap();
  await button(/Recull l’estel/).waitFor();
  assert.equal(await kiteCount(), 1);
  assert.equal((await pole()).kite, true);
  await button(/Fulles de faig/).tap();
  assert.equal(await kiteCount(), 1);
  assert.equal((await pole()).pattern, "mescla");
  await button(/^Rosa dels vents$/).tap();
  await page.waitForTimeout(1700);
  await take("teixits");
  await button(/^Fet$/).tap();
  await aim(loc.x - 1.7, loc.z + 12, 0.05, 6, -0.18);
  await take("poblat");
  await open(false);
  await near();
  assert.equal(await kiteCount(), 1);
  await banner.tap();
  assert.equal(await button(/^Rosa dels vents$/).getAttribute("aria-pressed"), "true");
  await button(/Recull l’estel/).tap();
  assert.equal(await kiteCount(), 0);
  assert.equal((await pole()).kite, false);
  assert.equal((await saved()).stones, 6);
  console.log("reload, fabric and retrieval checked");
  assert.deepEqual(errors, []);
} catch (e) {
  await take("error");
  console.log(errors.map((e) => e.slice(-350)));
  throw e;
} finally {
  await browser.close();
}
