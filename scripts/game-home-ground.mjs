// Run against the local Nuxt dev server. The save only exists inside this
// browser context. The fixture has a paid stone floor but no walls yet.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const house = { id:"test-1", bp:"house", x:16, z:273, rot:Math.PI/2, built:5 };
  await page.addInitScript(saved => {
    localStorage.setItem("game-survival-v1", JSON.stringify({pos:[25,270], builds:[saved]}));
  }, house);
  await page.goto("http://127.0.0.1:" + Number(process.argv[2] || 3100) + "/resources/joc", { waitUntil:"domcontentloaded" });
  await page.waitForFunction(() => window.__game?.pp() && !window.__game.loading.value, null, {timeout:180000});
  await page.locator(".game__editor .game__btn--primary").click();
  await page.waitForTimeout(1000);
  const approach = async (x,z,az) => {
    await page.evaluate(([x,z,az]) => {
      const g = window.__game;
      Object.assign(g.player, { x,z,y:g.heightAt(x,z),vy:0,grounded:true });
      g.cam(az,.3,6);
    }, [x,z,az]);
    await page.waitForTimeout(950);
    await page.keyboard.down("w");
    try { await page.waitForTimeout(1650); }
    finally { await page.keyboard.up("w"); }
    return page.evaluate(() => {
      const {player,sites} = window.__game;
      return { x:player.x, z:player.z, height:player.y-sites[0].s.group.position.y };
    });
  };
  const wall = await approach(25,270,Math.PI/2);
  assert.ok(wall.x >= 22.4 && wall.x <= 22.6 && wall.height < -.5, JSON.stringify(wall));
  const stairs = await approach(22.65,268.6,Math.PI);
  assert.ok(stairs.z < 271.1 && stairs.z > 270.8 && stairs.height < -.5, JSON.stringify(stairs));
  const inside = await approach(27.8,273,Math.PI/2);
  assert.ok(inside.x < 21 && Math.abs(inside.height-.17)<.001, JSON.stringify(inside));

  // Looking squarely at the unsupported embankment used to give a valid
  // preview despite the 1.10 m opening under the downhill wall.
  const preview = await page.evaluate(() => {
    const g = window.__game, r = 3*Math.PI/8;
    const x = 21+6.9*Math.sin(r), z = 378+6.9*Math.cos(r);
    Object.assign(g.player, { x,z,y:g.heightAt(x,z),dir:r-Math.PI,vy:0,grounded:true });
    g.cam(r,.23,7);
    g.startPlacing("cabin");
    return g.place.at();
  });
  assert.match(preview.why, /pendent/);
  const actions = page.locator(".game__hud--actions");
  await actions.getByRole("button", {name:/Busca un lloc lliure/}).waitFor({timeout:5000});
  await page.keyboard.press("e");
  await actions.getByRole("button", {name:/Col·loca-ho/}).waitFor({timeout:5000});
  const suggestion = await page.evaluate(() => window.__game.place.at());
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("game-survival-v1")).builds);
  assert.deepEqual(await saved(), [house]);
  assert.equal(suggestion.why, "");
  assert.equal(await page.locator(".game__notice").filter({hasText:"pendent"}).count(), 0);
  await page.keyboard.press("e");
  await page.waitForFunction(() => window.__game.sites.length === 2, null, {timeout:5000});
  const builds = await saved();
  assert.deepEqual(builds[0], house);
  assert.equal(builds[1].bp, "cabin");
  for (const k of ["x","z","rot"]) assert.ok(Math.abs(builds[1][k]-suggestion[k]) < 1e-6);
  assert.equal(builds[1].built, 0);
  assert.equal(await page.evaluate(() => window.__game.gl().getContext().getError()), 0);
  assert.deepEqual(errors, []);
  console.log({wall,stairs,inside,suggestion,builds});
} finally {
  await browser.close();
}
