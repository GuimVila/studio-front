// Dev-server regression. Use a fresh Chrome context, never the player's save.
// node scripts/game-mill.mjs [port] [screenshots] [label]
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(360000);
  await page.clock.setFixedTime(new Date("2026-12-30T13:00:00Z"));
  await page.addInitScript(() => localStorage.setItem("game-graphics", "high"));
  await page.goto("http://127.0.0.1:" + Number(process.argv[2] || 3100) + "/resources/joc", {
    waitUntil: "domcontentloaded",
  });
  await page.waitForFunction(() => window.__game?.pp() && !window.__game.loading.value);
  await page.locator(".game__editor .game__btn--primary").click();
  await page.waitForFunction(() => window.__game.forest()?.group.visible);
  page.setDefaultTimeout(75000);
  const shot = async (n) => {
    await page.waitForTimeout(3300);
    if (process.argv[3])
      await page.screenshot({
        path: process.argv[3] + "/" + (process.argv[4] || "ara") + "-" + n + ".jpg",
        quality: 94,
      });
  };
  console.log(
    await page.evaluate(() => {
      const g = window.__game;
      g.sky(13.66);
      g.hour(13.66);
      g.weather(null);
      g.snow(0);
      const list = g.places().filter((s) => s.id.startsWith("edicio/"));
      const [x, z] = list[0].pos;
      Object.assign(g.player, { x: x + 16, z, dir: -Math.PI / 2, y: g.heightAt(x + 16, z), vy: 0, grounded: true });
      g.cam(Math.PI / 2, 0.055, 6);
      return list.map(({ id, pos }) => ({ id, pos }));
    }),
  );
  await shot("moli");
  await page.evaluate(() => {
    const g = window.__game;
    const [x, z] = g.places().find((p) => p.id === "edicio/0").pos;
    const a = 1.09,
      px = x + Math.sin(a) * 20,
      pz = z + Math.cos(a) * 20;
    Object.assign(g.player, { x: px, z: pz, y: g.heightAt(px, pz), dir: a + Math.PI, vy: 0, grounded: true });
    g.cam(a, 0.06, 7);
  });
  await shot("veles");
  const shore = [506.8486554, 109.0038198];
  // Begin on the bank, then intercept the last instant of an airborne
  // roll above the nearest deep channel. No changes to the swim controller.
  const enter = async (speed, vertical) =>
    page.evaluate(
      async ([x, z, speed, vy]) => {
        const g = window.__game,
          p = g.player;
        Object.assign(p, { x, z, y: g.heightAt(x, z), vy: 0, grounded: true });
        g.roll.start();
        if (!g.roll.state()) throw Error("No roll on shore");
        let best = Infinity,
          deep;
        for (let i = -16; i <= 16; i++)
          for (let j = -16; j <= 16; j++) {
            const u = x + i * 0.5,
              v = z + j * 0.5,
              water = g.water(u, v);
            if (water !== null && water - g.axe.surfaceHeight(u, v) > 1.3 && i * i + j * j < best) {
              best = i * i + j * j;
              deep = { u, v, water };
            }
          }
        if (!deep) throw Error("Missing deep channel");
        const { u, v, water } = deep;
        const d = Math.hypot(u - x, v - z);
        Object.assign(p, { x: u, z: v, y: water + 0.06, grounded: false, vy });
        Object.assign(g.roll.state(), { vx: (speed * (u - x)) / d, vz: (speed * (v - z)) / d });
        g.surf.start();
        if (g.surf.state()) throw Error("Board while rolling");
        let peak = -Infinity,
          board = false;
        for (let i = 0; i < 110; i++) {
          await new Promise(requestAnimationFrame);
          board ||= !!g.surf.state();
          peak = Math.max(peak, p.y - water);
          if (p.grounded && !g.roll.state()) break;
        }
        return { peak, board, rolling: !!g.roll.state(), grounded: p.grounded, waterline: g.water(p.x, p.z) - p.y };
      },
      [...shore, speed, vertical],
    );
  for (const [speed, vy, skip] of [
    [13, -2, true],
    [3, -2, false],
    [15, -14, false],
  ]) {
    const result = await enter(speed, vy);
    console.log("Entry", speed, vy, result);
    assert.ok(!result.rolling && !result.board && result.grounded);
    assert.ok(Math.abs(result.waterline - 0.62) < 0.05);
    assert.equal(result.peak > 0.1, skip);
  }
  await page.evaluate(([x, z]) => {
    const g = window.__game;
    Object.assign(g.player, { x, z, y: g.heightAt(x, z), vy: 0, grounded: true });
  }, shore);
  await page.waitForFunction(() => window.__game.surf.canSurf.value);
  await page.keyboard.press("v");
  await page.waitForFunction(() => window.__game.surf.state());
  assert.deepEqual(errors, []);
  console.log("Manual board OK");
} finally {
  await browser.close();
}
