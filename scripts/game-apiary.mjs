// Run with the local Nuxt server and Playwright installed. Only advance
// calendar time; animation, interaction and rendering run on the game clock.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({
  viewport: { width: 1366, height: 768 },
  hasTouch: true,
});
const errors = [];
const shot = async (name) => {
  if (process.argv[3])
    await page.screenshot({
      path: process.argv[3] + "/" + name + ".jpg",
      quality: 94,
    });
};
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message.slice(0, 200));
});
page.on("console", (m) => {
  if (m.type() === "error") console.error(m.text().slice(0, 180));
});
const base = Date.parse("2026-12-30T13:00:00Z");
const clock = (ms) => page.clock.setFixedTime(new Date(base + ms));
const save = () =>
  page.evaluate(() => JSON.parse(localStorage.getItem("game-survival-v1")));
const press = (name) => page.getByRole("button", { name });
const stand = async (x, z, az = 0.48, d = 6) => {
  await page.evaluate(
    ([x, z, az, d]) => {
      const g = window.__game;
      Object.assign(g.player, {
        x,
        z,
        y: g.heightAt(x, z),
        vy: 0,
        grounded: true,
        dir: Math.PI,
      });
      g.cam(az, 0.44, d);
    },
    [x, z, az, d],
  );
  await page.waitForTimeout(1400);
};
async function enter(first) {
  page.setDefaultTimeout(300000);
  const r = await page.goto(
    "http://127.0.0.1:" + (process.argv[2] || 3100) + "/resources/joc",
    { waitUntil: "domcontentloaded" },
  );
  assert.ok(r.ok());
  console.log("loaded page");
  await page.waitForFunction(
    () => window.__game?.build && !window.__game.loading.value,
  );
  console.log("loaded world");
  if (first) await page.locator(".game__editor .game__btn--primary").click();
  await page.waitForFunction(() => window.__game.pp());
  await page.evaluate(() => {
    const g = window.__game;
    g.sky(13.66);
    g.hour(13.66);
    g.weather(null);
    g.snow(0);
  });
  page.setDefaultTimeout(45000);
  await page.waitForTimeout(1600);
}
try {
  await clock(0);
  await page.addInitScript(() => {
    if (
      location.hostname !== "127.0.0.1" ||
      localStorage.getItem("game-survival-v1")
    )
      return;
    localStorage.setItem("game-graphics", "high");
    localStorage.setItem(
      "game-survival-v1",
      JSON.stringify({
        builds: [
          {
            id: "bed",
            bp: "gardenBed",
            x: -98.52,
            z: 247.28,
            rot: 0,
            built: 3,
            ripeAt: 1,
          },
          ...Array.from({ length: 10 }, (_, i) => ({
            id: "far" + i,
            bp: "stool",
            x: -160 + i * 2,
            z: 207,
            rot: 0,
            built: 1,
          })),
        ],
        pos: [-102.54, 249.6],
        health: 78,
        bodyEnergy: 70,
        branches: 6,
        stones: 4,
        logs: 2,
      }),
    );
  });
  const hive = async () => (await save()).builds.find((s) => s.bp === "hive");
  await enter(true);
  await stand(-102.54, 249.6);
  await page.keyboard.press("b");
  await page.locator(".game__plan-card").filter({ hasText: "Rusc" }).tap();
  await press(/Tria el lloc/).tap();
  await press(/Col·loca-ho aquí/).waitFor();
  const loc = await page.evaluate(() => window.__game.place.at());
  console.log("proposal", loc);
  assert.equal(loc.why, "");
  await press(/Col·loca-ho aquí/).tap();
  await stand(loc.x, loc.z + 1.95);
  await page.keyboard.down("e");
  await page.waitForFunction(() =>
    window.__game.build.sites.some((s) => s.bp === "hive" && s.built === 3),
  );
  await page.keyboard.up("e");
  await page.waitForTimeout(800);
  const state = await save();
  assert.equal(state.logs, 1);
  assert.equal(state.stones, 2);
  assert.equal(state.branches, 3);
  assert.equal(state.beeLore, false);
  assert.equal((await hive()).ripeAt, base + 180000);
  await stand(-98.52, 249.59);
  await press(/Cull les maduixes/).tap();
  assert.equal((await save()).pantry.strawberry, 2);
  console.log("built, two berries");
  const dir = Math.atan2(66, 22);
  await stand(-63 + Math.sin(dir) * 5.3, 269 + Math.cos(dir) * 5.3, dir, 6.6);
  await page.waitForFunction(
    () => JSON.parse(localStorage.getItem("game-survival-v1")).beeLore,
  );
  await page.waitForFunction(
    () => window.__game.scene().getObjectByName("Foragers").visible,
  );
  await shot("castanyer");
  console.log("discovery");
  await stand(loc.x - 1.6, loc.z + 1.54, -0.58, 5.4);
  await clock(179999);
  assert.equal(await press(/Recull la mel/).count(), 0);
  await clock(180000);
  await press(/Recull la mel/).waitFor();
  await page.waitForFunction(
    () => window.__game.scene().getObjectByName("Honey ready").visible,
  );
  await page.waitForTimeout(2400);
  await shot("rusc");
  await page.keyboard.press("e");
  await press(/Recull la mel/).waitFor({ state: "hidden" });
  assert.equal((await save()).pantry.honey, 1);
  assert.equal((await hive()).ripeAt, base + 360000);
  await stand(-98.52, 249.59, 0.51, 6.6);
  await shot("bancal");
  await press(/Cull les maduixes/).tap();
  assert.equal((await save()).pantry.strawberry, 5);
  console.log("honey and pollination");
  await enter(false);
  await stand(loc.x - 1.4, loc.z + 1.54);
  assert.equal((await save()).beeLore, true);
  assert.equal((await save()).pantry.honey, 1);
  assert.equal((await hive()).ripeAt, base + 360000);
  await page.evaluate(() => window.__game.place.move());
  await page.waitForFunction(() => !!window.__game.place.at());
  await page.evaluate(() => window.__game.place.cancel());
  assert.equal((await hive()).ripeAt, base + 360000);
  await clock(720001);
  await press(/Recull la mel/).tap();
  assert.equal((await save()).pantry.honey, 2);
  assert.equal((await hive()).ripeAt, base + 900001);
  await page.evaluate(() => window.__game.sky(0));
  await page.waitForFunction(
    () => !window.__game.scene().getObjectByName("Foragers").visible,
  );
  assert.deepEqual(errors, []);
  console.log("reload, cancel move, second jar, night");
} catch (e) {
  console.log(
    await page
      .evaluate(() => document.body.innerText.slice(-680))
      .catch(() => ""),
  );
  await shot("diagnosi");
  throw e;
} finally {
  await browser.close();
}
