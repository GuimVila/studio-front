// Confirm a wall separates actions, even with adjacent furniture. Run
// against the development server from a fresh Playwright browser context.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: {width: 390, height: 844}, hasTouch:true });
  page.setDefaultTimeout(150000);
  await page.addInitScript(() => {
    const x = -102.54, z = 247.2;
    localStorage.setItem("game-survival-v1", JSON.stringify({
      health: 73, bodyEnergy: 60, logs: 22, pantry:{chestnut:2, trout:1}, pos:[x,z+1],
      builds: [
        {id:"home", bp:"cabin", x,z, rot:0, built:35},
        {id:"heat", bp:"hearth", x:x+2.1, z:z+1.9, rot:0, built:2},
        {id:"bed", bp:"bed", x:x-2.1, z:z-1.6, rot:0, built:2},
        {id:"work", bp:"table", x:x+1.7, z:z-1.8, rot:0, built:0},
      ],
    }));
  });
  await page.goto("http://127.0.0.1:" + Number(process.argv[2] || 3100) + "/resources/joc", {waitUntil:"domcontentloaded"});
  await page.waitForFunction(() => window.__game?.pp() && !window.__game.loading.value);
  await page.locator(".game__editor .game__btn--primary").tap();
  page.setDefaultTimeout(15000);
  const actions = page.locator(".game__hud--actions");
  async function stand(dx, dz) {
    await page.evaluate(([dx,dz]) => {
      const g = window.__game, x = -102.54 + dx, z = 247.2 + dz;
      Object.assign(g.player, {x, z, y:g.heightAt(x,z)+.52, vy:0, grounded:true});
    }, [dx,dz]);
    await page.waitForFunction(() => window.__game.player.grounded);
    await page.waitForTimeout(700);
  }
  for (const [x,z] of [[-4,-1.6],[4,1.9]]) {
    await stand(x,z);
    assert.doesNotMatch(await actions.innerText(), /Dorm|Cuina|torxa|Construeix/);
  }
  await stand(-.8,-1.6);
  assert.match(await actions.innerText(), /Construeix/);
  await actions.getByRole("button", {name:/Dorm /}).tap();
  await actions.waitFor({state:"hidden"});
  await page.waitForFunction(() => window.__game.state().health === 100);
  const wake = await page.evaluate(() => [window.__game.state().energy, window.__game.player.x]);
  assert.equal(wake[0],100);
  assert.ok(wake[1] > -104.64, "wake on the open side of the bed");
  await stand(.8,1.9);
  await actions.getByRole("button", {name:/Cuina al foc/}).tap();
  await actions.waitFor({state:"hidden"});
  await page.waitForFunction(() => window.__game.pantry.grilledTrout === 1);
  assert.deepEqual(await page.evaluate(() => {
    const g = window.__game;
    return [g.pantry.roastedChestnuts,g.pantry.grilledTrout,g.sites.find(s=>s.id==="work").built,g.place.mats().l];
  }),[2,1,0,22]);
  console.log("The walls block bed, fire and table actions. Slept and cooked without advancing the table.");
} finally {
  await browser.close();
}
