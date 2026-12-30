// Dev-only. Exercise the saved chop timer using a new isolated browser profile.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: {width:860,height:540} });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.setDefaultTimeout(155000);
  const url = "http://127.0.0.1:" + Number(process.argv[2] || 3100) + "/resources/joc";
  await page.addInitScript(() => {
    localStorage.setItem("game-survival-v1", sessionStorage.getItem("test-save") || "{}");
  });
  async function visit(keys = [], daysAgo = 0) {
    if (keys.length) await page.evaluate(({keys,daysAgo}) => {
      const t = Date.now() - daysAgo * 86400000;
      sessionStorage.setItem("test-save", JSON.stringify({chopped: keys.map(k=>[k,t])}));
    }, {keys,daysAgo});
    await page.goto(url, {waitUntil:"domcontentloaded"});
    await page.waitForFunction(()=>window.__game?.pp() && !window.__game.loading.value);
  }
  await visit();
  const trees = await page.evaluate(()=>{
    const g=window.__game;
    return ["beech","holmOak","fir"].map(kind=>{
      const tree = g.axe.trees().find(t=>t.speciesKey===kind
        && (kind!=="fir" || g.heightAt(t.x,t.z)<77.5)
        && g.hit(t.x+.05,t.z)
        && !g.hit(t.x,t.z)
        && !g.hit(t.x+1,t.z) && !g.hit(t.x-1,t.z)
        && !g.hit(t.x,t.z+1) && !g.hit(t.x,t.z-1));
      if (!tree) throw new Error("Missing isolated tree for "+kind);
      return tree.key;
    });
  });
  for (const days of [1,4]) {
    await visit(trees,days);
    const status = await page.evaluate(keys=>{
      const g=window.__game;
      return keys.map(key=>{
        const t=g.axe.trees().find(t=>t.key===key);
        return {key, missing:g.missingTrees.has(key), collision:g.hit(t.x+.05,t.z)};
      });
    },trees);
    console.log("Elapsed days",days,status);
    for(const t of status) {
      assert.equal(t.missing,days<3);
      assert.equal(t.collision,days>=3);
    }
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
