// Dev-only ride. Inspect the positions actually submitted to WebGL as the
// rider turns, jumps and leaves the board. The river queries run in Node.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const { chromium } = createRequire(import.meta.url)("playwright");
const jiti = createJiti(import.meta.url, { alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) } });
const { waterSurfaceAt } = await jiti.import("../app/lib/game/world3d.ts");
waterSurfaceAt(140, 262);
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(155000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript((q) => localStorage.setItem("game-graphics", q), process.argv[4] || "high");
  await page.goto("http://127.0.0.1:" + Number(process.argv[2] || 3100) + "/resources/joc", {
    waitUntil: "domcontentloaded",
  });
  await page.waitForFunction(() => window.__game?.pp() && !window.__game.loading.value);
  await page.locator(".game__editor .game__btn--primary").click();
  await page.evaluate(() => {
    const g = window.__game;
    g.sky(14);
    g.hour(14);
    Object.assign(g.player, { x: 140, z: 262, y: g.heightAt(140, 262), vy: 0, grounded: true });
    g.cam(-0.77, 0.17, 6);
  });
  await page.waitForFunction(() => window.__game.surf.canSurf.value);
  const shot = async (name) => {
    if (process.argv[3]) await page.screenshot({ path: process.argv[3] + "-" + name + ".jpg", quality: 94 });
  };
  await page.keyboard.press("v");
  await page.keyboard.down("w");
  await page.waitForFunction(() => window.__game.scene().getObjectByName("Surf wake")?.visible);
  let count = 0,
    min = Infinity,
    max = -Infinity;
  for (const phase of ["start", "right", "left", "jump", "land", "fork"]) {
    if (phase === "right") await page.keyboard.down("d");
    if (phase === "left") {
      await page.keyboard.up("d");
      await page.keyboard.down("a");
    }
    if (phase === "jump") {
      await page.keyboard.up("a");
      await page.keyboard.press("Space");
      await page.waitForFunction(() => !window.__game.player.grounded, null, { timeout: 3000 });
    }
    if (phase === "land") await page.waitForFunction(() => window.__game.player.grounded, null, { timeout: 4000 });
    if (phase === "fork") await page.waitForFunction(() => window.__game.player.x > 205, null, { timeout: 15000 });
    await page.waitForTimeout(phase === "jump" ? 150 : 350);
    const frame = await page.evaluate(() => {
      const g = window.__game,
        mesh = g.scene().getObjectByName("Surf wake");
      const geo = mesh.geometry,
        pos = geo.attributes.position;
      const coords = [];
      for (const i of new Set(geo.index.array.subarray(0, geo.drawRange.count))) {
        const pt = new g.previews.THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
        coords.push(pt.toArray());
      }
      return { coords, riding: !!g.surf.state(), error: g.gl().getContext().getError(), x: g.player.x, z: g.player.z };
    });
    assert.ok(frame.riding && frame.error === 0);
    if (phase !== "jump") assert.ok(frame.coords.length > 4, phase);
    for (const [x, y, z] of frame.coords) {
      const level = waterSurfaceAt(x, z);
      assert.notEqual(level, null);
      const h = y - level;
      min = Math.min(min, h);
      max = Math.max(max, h);
      count++;
      assert.ok(h > 0 && h < 0.02, [phase, x, z, h].join(", "));
    }
    console.log(phase, frame.x, frame.z, frame.coords.length);
    await shot(phase);
  }
  await page.keyboard.up("w");
  await page.keyboard.press("v");
  await page.waitForFunction(
    () => !window.__game.surf.state() && !window.__game.scene().getObjectByName("Surf wake").visible,
    null,
    { timeout: 4000 },
  );
  assert.deepEqual(errors, []);
  console.log("wake vertices", count, "clearance in metres", min, max);
} finally {
  await browser.close();
}
