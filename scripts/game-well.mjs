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
          { id: "well", bp: "well", x, z, rot, built: 4 },
          { id: "a", bp: "gardenBed", x, z: z + 5.65, rot: 0, built: 3 },
          { id: "b", bp: "gardenBed", x: x + 3.32, z: z + 5.65, rot: 0, built: 3 },
        ],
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
    const response = await page.goto("http://127.0.0.1:" + (process.argv[2] || 3100) + "/resources/joc", {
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
    page.setDefaultTimeout(20000);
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
  const well = action(/Treu aigua/),
    pour = action(/Rega l’hort/),
    river = action(/Omple la galleda/);
  const x = -102.54,
    z = 247.2;
  await enter(true);
  try {
    await page.keyboard.down("e");
    await page.waitForFunction(() => window.__game.build.sites.find((s) => s.id === "well").built === 5);
    await page.keyboard.up("e");
    await well.waitFor();
    await page.getByText("Aigua per a l’hort", { exact: true }).waitFor();
    await page.waitForTimeout(2300);
    await shot("pou");
    console.log("built");
    await page.keyboard.press("e");
    await well.waitFor({ state: "detached" });
    assert.equal((await save()).bucketFull, true);
    await page.waitForFunction(() => window.__game.scene().getObjectByName("wellBucket").position.y < 0.34);
    await page.waitForFunction(() => window.__game.scene().getObjectByName("wellBucket").position.y > 1.16);
    console.log("bucket down and up");
    await stand(x, z + 7.86, 0.7, 6.7);
    await pour.tap();
    await page.waitForFunction(() => window.__game.scene().getObjectByName("Watering").count > 8);
    await shot("reg");
    const saved = await save();
    assert.equal(saved.bucketFull, false);
    for (const id of ["a", "b"]) {
      const bed = saved.builds.find((s) => s.id === id);
      assert.equal(bed.ripeAt, start + 90000);
      assert.equal(bed.watered, true);
    }
    await pour.waitFor({ state: "detached" });
    console.log("both beds watered once");
    await stand(14.55, 327.5, 0.23, 5.25);
    await page.waitForFunction(() => {
      const g = window.__game;
      const mesh = g.scene().getObjectByName("River irises");
      if (!mesh?.visible) return false;
      const m = new g.previews.THREE.Matrix4();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        if (Math.hypot(m.elements[12] - 11.73331, m.elements[14] - 325.56296) < 0.15) return true;
      }
      return false;
    });
    await page.waitForTimeout(1400);
    await shot("lliris");
    await stand(11.73331, 325.56296, 0.86, 5.1);
    await river.waitFor();
    await page.getByText("Aigua per a l’hort", { exact: true }).waitFor();
    await river.tap();
    await river.waitFor({ state: "detached" });
    assert.equal((await save()).bucketFull, true);
    console.log("river refill");
    await advance(65000);
    await enter();
    await stand(x, z + 7.84);
    assert.equal(await pour.count(), 0);
    assert.equal((await save()).bucketFull, true);
    await advance(90001);
    await action(/Cull les maduixes/).waitFor();
    await page.keyboard.press("e");
    await pour.waitFor();
    await page.keyboard.press("e");
    await pour.waitFor({ state: "detached" });
    const final = await save();
    assert.equal(final.bucketFull, false);
    assert.equal(final.builds.find((s) => s.id === "a").ripeAt, start + 180001);
    assert.equal(final.builds.find((s) => s.id === "b").ripeAt, start + 90000);
    assert.deepEqual(errors, []);
    console.log("reload, no double watering, harvest and new cycle");
  } catch (error) {
    await shot("diagnosi");
    console.log(
      await page.evaluate(() => [
        window.__game.place.near(),
        window.__game.player.x,
        window.__game.player.z,
        document.body.innerText.slice(-390),
      ]),
    );
    throw error;
  }
} finally {
  await browser.close();
}
