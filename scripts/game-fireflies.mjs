// Dev Chrome. Travel between fixtures with the dev position hook, but
// walk the entire circuit using W and steering the camera towards each swarm.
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
const flight = () => page.evaluate(() => window.__game.challenges.flight());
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
  await hour(22);
  page.setDefaultTimeout(28000);
}
try {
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
        pos: [-470, 412],
        health: 100,
        bodyEnergy: 100,
        builds: [
          {
            id: "west",
            bp: "lanternPost",
            built: 2,
            x: -104.5,
            z: 247.2,
            rot: 0,
          },
          {
            id: "east",
            bp: "lanternPost",
            built: 2,
            x: -100.5,
            z: 247.2,
            rot: Math.PI,
          },
        ],
      }),
    );
  });
  await open(true);
  await aim(-470, 412);
  const start = button(/Segueix les cuques/);
  const tint = button(/Posa-hi vidre turquesa/);
  await page.waitForFunction(
    () => window.__game.scene().getObjectByName("Firefly trail")?.visible,
  );
  const { circuit } = await flight();
  console.log("route", JSON.stringify(circuit));
  assert.equal(circuit.length, 5);
  assert.equal(await start.count(), 0);
  await take("clariana");
  const origin = circuit[0];
  await aim(origin.x, origin.z);
  await start.tap();
  await button(/^Plega$/).click();
  assert.equal((await flight()).ms, 0);
  await start.waitFor();
  await page.keyboard.press("e");
  await page.waitForFunction(
    () => window.__game.challenges.flight().target === 1,
  );
  await take("rastre");
  for (let i = 1; i < circuit.length; i++) {
    const goal = circuit[i];
    await page.keyboard.down("w");
    await page.waitForFunction(
      ({ n, p }) => {
        const g = window.__game;
        if (g.challenges.flight().target !== n) return true;
        g.cam(Math.atan2(g.player.x - p.x, g.player.z - p.z), 0.36, 6.6);
        return false;
      },
      { n: i, p: goal },
    );
    await page.keyboard.up("w");
    console.log("passed", i, (await flight()).target);
  }
  await page.waitForTimeout(420);
  const ms = (await saved()).flightBest;
  assert.ok(ms >= 4000 && ms < 45000);
  await take("volta");
  console.log("finished", ms);
  await aim(-104, 248.78, -0.31, 5.15);
  await tint.tap();
  await button(/Posa-hi vidre ambre/).waitFor();
  const colors = () =>
    page.evaluate(() =>
      window.__game.build.sites.map((s) => [
        s.lamp.source.color.getHex(),
        s.lamp.source.intensity,
      ]),
    );
  assert.deepEqual(await colors(), [
    [0x75ffdb, 30],
    [0xffb04a, 30],
  ]);
  await take("turquesa");
  await hour(13);
  assert.deepEqual(
    (await colors()).map((pair) => pair[1]),
    [0, 0],
  );
  await page.evaluate(() => window.__game.place.move());
  await page.evaluate(() => window.__game.place.cancel());
  assert.equal((await saved()).builds.find((s) => s.id === "west").aqua, true);
  await open(false);
  assert.equal((await flight()).ms, ms);
  await aim(-104, 248.78);
  await button(/Posa-hi vidre ambre/).tap();
  await tint.waitFor();
  assert.equal(
    (await saved()).builds.some((s) => s.aqua),
    false,
  );
  await hour(13);
  await aim(origin.x, origin.z);
  assert.equal(await start.count(), 0);
  assert.deepEqual(errors, []);
  console.log("tint, day, move, reload and reset OK");
} catch (e) {
  console.log("errors", errors.join(" ").slice(0, 320));
  console.log(
    await page
      .evaluate(() => [
        document.body.innerText.slice(-450),
        window.__game?.player.x,
        window.__game?.player.z,
        window.__game?.challenges.flight(),
      ])
      .catch(() => null),
  );
  await take("diagnosi");
  throw e;
} finally {
  await browser.close();
}
