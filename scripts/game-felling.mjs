// Dev-only. Follow one real beech from standing to split logs in a fresh profile.
// Run with node scripts/game-felling.mjs [port].
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (/Shader Error|VALIDATE_STATUS/.test(m.text())) errors.push(m.text()); });
  page.setDefaultTimeout(150000);
  await page.addInitScript(() => localStorage.setItem("game-graphics","high"));
  await page.goto("http://127.0.0.1:" + Number(process.argv[2] || 3100) + "/resources/joc", {waitUntil:"domcontentloaded"});
  await page.waitForFunction(() => window.__game?.pp() && !window.__game.loading.value);
  await page.locator(".game__editor .game__btn--primary").click();
  await page.evaluate(() => {
    const g = window.__game;
    g.sky(14);
    g.hour(14);
    const distance = t => Math.hypot(t.x + 164, t.z - 17);
    const tree = g.axe.trees()
      .filter(t => t.speciesKey === "beech" && !g.hit(t.x, t.z + 1.6)
        && !g.hit(t.x + 1, t.z + 1.6) && !g.hit(t.x - 1, t.z + 1.6))
      .sort((a,b) => distance(a) - distance(b))[0];
    const x = tree.x, z = tree.z + 1.6;
    Object.assign(g.player, { x, z, y: g.heightAt(x,z), vy: 0, grounded: true });
    g.cam(0,.205,7);
  });
  await page.waitForFunction(() => window.__game.axe.near()?.speciesKey === "beech");
  const result = await page.evaluate(async () => {
    const g = window.__game, pp = g.pp(), draw = pp.render, light = g.gl().shadowMap;
    const target = g.axe.near();
    const before = new Set(g.axe.pickups);
    const standing = [];
    g.scene().traverse(o => {
      if (!o.isInstancedMesh || !o.userData.treeBounds) return;
      const a = o.instanceMatrix.array;
      for (let i = 0; i < o.count * 16; i += 16) {
        if (Math.hypot(a[i+12]-target.x,a[i+14]-target.z) < .1) {
          standing.push(o);
          break;
        }
      }
    });
    let started = false, ended = false, stale = 0, moving = 0, doubled = 0;
    pp.render = function (...args) {
      const fall = g.axe.fallings.find(f => f.a === target);
      if (fall && !fall.hit) {
        started = true;
        moving++;
        if (!light.needsUpdate) stale++;
        for (const o of standing) {
          const a = o.instanceMatrix.array;
          for (let i = 0; i < o.count * 16; i += 16) {
            if (Math.hypot(a[i+12]-target.x,a[i+14]-target.z) < .1) doubled++;
          }
        }
      }
      if (started && !fall) ended = true;
      return draw.apply(this, args);
    };
    try {
      g.axe.hold(true);
      const deadline = performance.now() + 18000;
      while (!ended && performance.now() < deadline) await new Promise(requestAnimationFrame);
      const gl = g.gl().getContext();
      const timber = g.axe.pickups.filter(c => !before.has(c) && (c.kind === "trunk" || c.kind === "branch") &&
        Math.hypot(c.x-target.x,c.z-target.z)<12).map(({kind,m})=>{
          // Use the rendered triangles rather than the continuous terrain formula.
          m.updateMatrixWorld(true);
          const vertex = new g.previews.THREE.Vector3();
          let gap=Infinity;
          m.traverse(o=>{
            if(!o.isMesh) return;
            const a=o.geometry.getAttribute("position");
            for(let i=0;i<a.count;i++) {
              vertex.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld);
              gap=Math.min(gap, vertex.y-g.axe.surfaceHeight(vertex.x,vertex.z));
            }
          });
          return {kind,gap};
        });
      return { timber, standing: standing.length, moving, stale, doubled, ended,
        removed: g.missingTrees.has(target.key), error: gl.getError(), lost: gl.isContextLost() };
    } finally {
      pp.render = draw;
      g.axe.hold(false);
    }
  });
  console.log(result);
  assert.deepEqual(errors, []);
  assert.ok(result.standing >= 2 && result.ended && result.moving > 1 && result.removed);
  assert.equal(result.error, 0);
  assert.equal(result.lost, false);
  assert.equal(result.doubled, 0);
  assert.equal(result.stale, 0);
  assert.deepEqual(result.timber.map(t=>t.kind).sort(), ["branch","branch","trunk","trunk","trunk"]);
  for(const {gap} of result.timber) assert.ok(Math.abs(gap)<.01, "wood above or below ground by "+gap);
} finally {
  await browser.close();
}
