// Dev only. From studio-front run node scripts/game-keep.mjs [port].
// Walk through both arches, turn around and revisit after reloading the save.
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
    await page.addInitScript(() => localStorage.setItem("game-graphics", innerWidth < 500 ? "auto" : "high"));
    await page.goto("http://127.0.0.1:" + Number(process.argv[2] || 3100) + "/resources/joc", { waitUntil: "domcontentloaded" });
    for (const revisit of [false,true]) {
      if (revisit) await page.reload({waitUntil:"domcontentloaded"});
      await page.waitForFunction(() => window.__game?.pp() && !window.__game.loading.value);
      if (!revisit) await page.locator(".game__editor .game__btn--primary").click();
      const opened = await page.evaluate(() => {
        const g = window.__game;
        g.sky(14);
        g.hour(14);
        Object.assign(g.player, { x:183, z:315, y:g.heightAt(183,315), vy:0, grounded:true });
        g.cam(-Math.PI/2,.12,10.1);
        return g.scene().getObjectByName("Travellers' coffer").children.find(o=>o.isGroup).rotation.x < -1.5;
      });
      assert.equal(opened, revisit);
      await page.waitForFunction(() => window.__game.camera().position.x < 174);
      await page.keyboard.down("w");
      try {
        await page.waitForFunction(() => window.__game.player.x > 213.1, null, {timeout:18000});
      } finally {
        await page.keyboard.up("w");
      }
      await page.evaluate(() => window.__game.cam(Math.PI/2,.12,10.1));
      await page.waitForFunction(() => {
        const g = window.__game, c = g.camera().position;
        return c.x > g.player.x && Math.abs(c.z-g.player.z)<.03;
      }, null, {timeout:8000});
      const result = await page.evaluate(() => {
        const g = window.__game, c = g.camera().position;
        const data = JSON.parse(localStorage.getItem("game-survival-v1"));
        const box = g.scene().getObjectByName("Travellers' coffer");
        return { radius:Math.hypot(c.x-210,c.z-315), opened:data.keepOpened,
          gift:data.pantry.roastedChestnuts, angle:box.children.find(o=>o.isGroup).rotation.x,
          error:g.gl().getContext().getError() };
      });
      console.log(width, {revisit,...result});
      assert.ok(result.radius < 3.92);
      assert.ok(result.opened && result.angle < -1.5);
      assert.equal(result.gift,3);
      assert.equal(result.error,0);
      assert.deepEqual(errors,[]);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
