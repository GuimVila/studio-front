// Dev only. Every distant meadow root in the transition must have a real
// plant even on the last frame before the two independent caches refresh.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 860, height: 540 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(155000);
  await page.goto(
    "http://127.0.0.1:" + Number(process.argv[2] || 3100) + "/resources/joc",
    { waitUntil: "domcontentloaded" },
  );
  await page.waitForFunction(
    () => window.__game?.pp() && !window.__game.loading.value,
  );
  await page.locator(".game__editor .game__btn--primary").click();
  const result = await page.evaluate(async () => {
    const g = window.__game,
      scene = g.scene();
    const geometry = scene.getObjectByName("Valley meadow stands").geometry;
    const kinds = {
      2: "heather",
      3: "broom",
      5: "grass",
      6: "oats",
      7: "thicket",
    };
    const types = {},
      batches = [];
    scene.traverse((o) => {
      if (o.isInstancedMesh && o.name.startsWith("Valley stand "))
        batches.push(o);
    });
    let checked = 0;
    async function sample(x, z) {
      Object.assign(g.player, {
        x,
        z,
        y: g.heightAt(x, z),
        grounded: true,
        vy: 0,
      });
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      const near = new Map(),
        current = [];
      for (const mesh of batches) {
        const a = mesh.instanceMatrix.array;
        for (let i = 0; i < mesh.count * 16; i += 16)
          near.set(a[i + 12] + "," + a[i + 14], [
            mesh.name,
            Math.abs(a[i + 5]),
          ]);
      }
      const root = geometry.attributes.aRoot.array,
        style = geometry.attributes.aStyle.array;
      for (let i = 0; i < geometry.instanceCount * 4; i += 4) {
        if (
          style[i + 3] >= 0 ||
          Math.hypot(root[i] - g.player.x, root[i + 2] - g.player.z) > 24
        )
          continue;
        const id = root[i] + "," + root[i + 2],
          kind = kinds[style[i + 2]];
        const plant = near.get(id);
        if (!plant || plant[0] !== "Valley stand " + kind)
          throw Error("Missing " + kind + " at " + id);
        const unit = kind === "heather" ? 0.54 : kind === "broom" ? 0.72 : 1;
        if (Math.abs(plant[1] * unit - style[i + 1]) > 0.001)
          throw Error("Changed height at " + id);
        types[kind] = (types[kind] || 0) + 1;
        checked++;
        current.push(id + ":" + plant.join(","));
      }
      return current.sort().join(";");
    }
    for (const [x, z] of [
      [-106, 246],
      [-112, 222],
      [-71, -78],
      [-58, -91],
    ]) {
      const first = await sample(x, z);
      for (let i = 1; i <= 28; i++) await sample(x + i * 0.49, z);
      for (let i = 27; i >= 1; i--) await sample(x + i * 0.49, z);
      if (first !== (await sample(x, z)))
        throw Error("Vegetation moved after returning to " + x + "," + z);
    }
    // Build on top of a known root in an isolated save. Clearing must
    // remove the detailed plant and the distant version on the same frame.
    await sample(-106, 246);
    const roots = geometry.attributes.aRoot.array;
    const style = geometry.attributes.aStyle.array;
    let x, z;
    for (let i = 0; i < geometry.instanceCount * 4; i += 4) {
      const d = Math.hypot(roots[i] + 106, roots[i + 2] - 246);
      if (style[i + 3] < 0 && d > 8 && d < 21) {
        x = roots[i];
        z = roots[i + 2];
        break;
      }
    }
    if (x === undefined) throw Error("No suitable plot");
    g.devPut("cabin", x, z, Math.PI * 0.23);
    await sample(-106, 246);
    for (let i = 0; i < geometry.instanceCount * 4; i += 4)
      if (Math.hypot(roots[i] - x, roots[i + 2] - z) < 2.9)
        throw Error("Distant vegetation inside the cabin");
    for (const mesh of batches) {
      const a = mesh.instanceMatrix.array;
      for (let i = 0; i < mesh.count * 16; i += 16)
        if (Math.hypot(a[i + 12] - x, a[i + 14] - z) < 2.9)
          throw Error("Nearby vegetation inside the cabin");
    }
    return {
      checked,
      types,
      cabin: [x, z],
      error: g.gl().getContext().getError(),
    };
  });
  assert.deepEqual(errors, []);
  assert.equal(result.error, 0);
  assert.ok(result.checked > 1000);
  for (const k of ["grass", "oats", "thicket", "broom", "heather"])
    assert.ok(result.types[k] > 0, k);
  console.log(result);
} finally {
  await browser.close();
}
