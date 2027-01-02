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
  page.on("console", (m) => {
    if (/Shader Error|VALIDATE_STATUS/.test(m.text())) errors.push(m.text());
  });
  const start = Date.parse("2026-12-30T13:00:00Z");
  const advance = (ms) => page.clock.setFixedTime(new Date(start + ms));
  await advance(0);
  await page.addInitScript(() => {
    if (location.hostname !== "127.0.0.1") return;
    localStorage.setItem("game-graphics", "high");
    if (localStorage.getItem("game-survival-v1")) return;
    const x = -102.54,
      z = 247.2,
      rot = 0.36;
    localStorage.setItem(
      "game-survival-v1",
      JSON.stringify({
        builds: [
          { id: "font", bp: "fountain", x, z, rot, built: 1 },
          { id: "a", bp: "gardenBed", x, z: z + 5.65, rot: 0, built: 3 },
          { id: "b", bp: "gardenBed", x: x + 3.32, z: z + 5.65, rot: 0, built: 3 },
        ],
        pos: [x, z + 2.25],
        health: 100,
        bodyEnergy: 100,
        stones: 6,
        logs: 2,
      }),
    );
  });
  const save = () => page.evaluate(() => JSON.parse(localStorage.getItem("game-survival-v1")));
  const shot = async (name) => {
    if (process.argv[3]) await page.screenshot({ path: process.argv[3] + "/" + name + ".jpg", quality: 93 });
  };
  async function enter(first = false) {
    page.setDefaultTimeout(360000);
    const response = await page.goto("http://127.0.0.1:" + (process.argv[2] || 4386) + "/resources/joc", {
      waitUntil: "domcontentloaded",
    });
    assert.ok(response?.ok(), `HTTP ${response?.status()} loading the game`);
    await page.waitForFunction(() => window.__game?.build && !window.__game.loading.value);
    if (first) await page.locator(".game__editor .game__btn--primary").click();
    await page.waitForFunction(() => window.__game.pp());
    await page.evaluate(() => {
      const g = window.__game;
      g.sky(13.66);
      g.hour(13.66);
      g.weather(null);
      g.snow(0);
      g.cam(0.76, 0.33, 6.35);
    });
    page.setDefaultTimeout(90000);
    await page.waitForTimeout(1400);
  }
  async function stand(x, z, az = 0.74, d = 5.8) {
    await page.evaluate(
      ([x, z, az, d]) => {
        const g = window.__game;
        Object.assign(g.player, { x, z, y: g.heightAt(x, z), vy: 0, grounded: true, dir: Math.PI });
        g.cam(az, 0.44, d);
      },
      [x, z, az, d],
    );
    await page.waitForTimeout(1150);
  }
  const action = (name) => page.getByRole("button", { name });
  const bucket = action(/Omple la galleda/),
    pour = action(/Rega l’hort/);
  const stack = () =>
    page.evaluate(() => {
      const s = window.__game.build.sites.find((o) => o.id === "font");
      const geom = s.s.group.getObjectByName("Record de saltirons").geometry;
      return (geom.drawRange.count * 7) / geom.index.count;
    });
  const x = -102.54,
    z = 247.2;
  await enter(true);
  try {
    await page.keyboard.down("e");
    try {
      await page.waitForFunction(() => window.__game.build.sites.find((o) => o.id === "font").built === 2);
    } finally {
      await page.keyboard.up("e");
    }
    await bucket.waitFor();
    assert.equal((await save()).stones, 0);
    assert.equal(await stack(), 0);
    await bucket.tap();
    await page.waitForFunction(
      () => JSON.parse(localStorage.getItem("game-survival-v1")).bucketFull === true,
    );
    await stand(x, z + 7.86, 0.7, 6.7);
    await pour.tap();
    assert.equal((await save()).bucketFull, false);
    assert.ok((await save()).builds.find((s) => s.id === "a").watered);
    console.log("Fountain complete, galleda and garden OK");
    await stand(-81.51, 298.7, -0.5788, 5.6);
    const skip = page.locator(".game__skip-button");
    await skip.waitFor();
    assert.match(await skip.innerText(), /de franc/);
    await shot("riba");
    // A cancelled gesture on a compact touch screen must leave no
    // aiming guide behind. Exercise an actual touch stream in Chrome.
    await page.setViewportSize({ width: 844, height: 390 });
    const client = await page.context().newCDPSession(page);
    const press = async () => {
      await skip.waitFor();
      const bounds = await skip.boundingBox();
      const point = {
        x: Math.round(bounds.x + bounds.width / 2),
        y: Math.round(bounds.y + bounds.height / 2),
      };
      await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
      await page.waitForFunction(() => window.__game.skip.charge.value > 0);
    };
    await press();
    const guide = await page.locator(".game__skip").boundingBox(),
      key = await skip.boundingBox();
    assert.ok(
      guide.y + guide.height < key.y && key.y + key.height <= 391 && key.x >= 0 && key.x + key.width <= 844,
    );
    await shot("mobil");
    await client.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
    await page.waitForFunction(
      () => window.__game.skip.charge.value === null && !window.__game.skip.rings().visible,
    );
    assert.equal((await save()).stones, 0);
    await page.setViewportSize({ width: 1366, height: 768 });
    console.log("Compact touch layout and cancellation OK");
    // Pointing at land must not spend a stone.
    await page.keyboard.down("t");
    await page.waitForFunction(() => window.__game.skip.rings()?.visible);
    await page.evaluate(() => window.__game.cam(Math.PI - 0.5788, 0.44, 5.6));
    await page.waitForFunction(() => window.__game.skip.room.value === 0);
    await page.keyboard.up("t");
    assert.equal((await save()).stones, 0);
    assert.equal(await stack(), 0);
    await page.evaluate(() => window.__game.cam(-0.5788, 0.44, 5.6));
    await skip.waitFor();
    await skip.hover();
    await page.mouse.down();
    await page.waitForFunction(
      () => window.__game.skip.charge.value > 0.52 && window.__game.skip.room.value >= 5,
    );
    await shot("tir");
    // Release on the next golden frame. The photo itself can take
    // longer than a full swing on a busy test machine.
    await page.waitForFunction(() => window.__game.skip.charge.value < 0.4);
    await page.waitForFunction(() => window.__game.skip.charge.value >= 0.86);
    await page.mouse.up();
    await page.waitForFunction(() => window.__game.skip.stones.length && window.__game.skip.rings()?.visible);
    const goal = await page.evaluate(() => window.__game.skip.rings().count);
    await page.waitForFunction(() => !window.__game.skip.stones.length);
    assert.equal(await page.evaluate(() => window.__game.skip.rings().visible), false);
    const saved = await save();
    assert.ok(goal >= 5 && goal <= 7);
    assert.equal(saved.skipBest, goal);
    assert.equal(saved.stones, goal);
    assert.equal(await stack(), goal);
    console.log("Contacts match rings, practice without inventory, record", goal);
    await enter();
    await stand(x - 1.82, z + 1.44, -0.14, 3.85);
    await bucket.waitFor();
    assert.equal(await stack(), goal);
    await shot("font");
    assert.deepEqual(errors, []);
    console.log("Saved record on the fountain OK");
  } catch (e) {
    await shot("error");
    console.log(
      await page.evaluate(() => {
        const g = window.__game;
        return {
          pos: [g.player.x, g.player.y, g.player.z],
          charge: g.skip.charge.value,
          room: g.skip.room.value,
          actions: document.querySelector(".game__hud--actions")?.textContent?.slice(0, 200),
        };
      }),
    );
    throw e;
  }
} finally {
  await browser.close();
}
