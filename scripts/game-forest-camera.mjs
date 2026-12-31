// Dev only. From studio-front run node scripts/game-forest-camera.mjs [port].
// Both clearings used to leave the lens inside an oak after closing a plan.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const [width, height] of [[1440,900], [390,844]]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 500 });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.setDefaultTimeout(150000);
    await page.addInitScript(() => {
      localStorage.setItem("game-graphics", innerWidth < 500 ? "auto" : "high");
      localStorage.setItem("game-survival-v1", JSON.stringify({ stones:60, logs:60, branches:60 }));
    });
    await page.goto("http://127.0.0.1:" + Number(process.argv[2] || 3100) + "/resources/joc", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.__game?.pp() && !window.__game.loading.value);
    await page.locator(".game__editor .game__btn--primary").click();
    await page.waitForFunction(() => window.__game.forest()?.group.visible);
    // An overhanging crown at the first plot, open sky at the second.
    for (const [spot, arm, height] of [[[-85.771,144.994],4.85,1.79], [[-384.864,211.303],7,5.28]]) {
      await page.evaluate(([x,z]) => {
        const g = window.__game;
        g.hour(14);
        g.sky(14);
        Object.assign(g.player, { x, z, y: g.heightAt(x,z), vy: 0, grounded: true, dir: Math.PI });
        g.cam(0,.54,7);
      }, spot);
      await page.waitForFunction(([arm, height]) => {
        const g = window.__game, c = g.camera().position, p = g.player;
        return Math.abs(c.z-p.z-arm) < .02 && Math.abs(c.x-p.x) < .02 && Math.abs(c.y-p.y-height) < .03;
      }, [arm, height], {timeout: 12000});
      const result = await page.evaluate(async () => {
        const g = window.__game, c = g.camera(), frame = () => new Promise(requestAnimationFrame);
        const eye = c.position.clone(), rotation = c.quaternion.clone();
        const cut = () => {
          let count = 0;
          g.scene().traverseVisible(obj => { if (obj.name === "Plot trunk section") count += obj.count; });
          return count;
        };
        g.startPlacing("cabin");
        for (let i=0; i<10; i++) await frame();
        const plan = cut(), above = c.position.y - g.player.y;
        g.place.cancel();
        let displacement = 0, turn = 0, stumps = 0;
        for (let i=0; i<30; i++) {
          await frame();
          displacement = Math.max(displacement, c.position.distanceTo(eye));
          turn = Math.max(turn, c.quaternion.angleTo(rotation));
          stumps = Math.max(stumps, cut());
        }
        const gl = g.gl().getContext();
        return { plan, above, displacement, turn, stumps, missing: g.missingTrees.size,
          owned: g.houseTrees().length, error: gl.getError(), lost: gl.isContextLost() };
      });
      console.log(width, spot, result);
      assert.ok(result.plan > 0 && result.above > 10);
      assert.ok(result.displacement < .06 && result.turn < .02);
      assert.equal(result.stumps + result.missing + result.owned, 0);
      assert.ok(!result.lost && !result.error);
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
