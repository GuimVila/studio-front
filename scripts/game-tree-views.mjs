// Against the local Nuxt server: node scripts/game-tree-views.mjs 3183
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.text().includes("Shader Error")) errors.push(msg.text());
  });
  await page.addInitScript(() => localStorage.setItem("game-graphics", "high"));
  await page.clock.setFixedTime(new Date("2026-12-30T13:00:00Z"));
  await page.goto("http://127.0.0.1:" + (process.argv[2] || 3100) + "/resources/joc", {
    waitUntil: "domcontentloaded",
  });
  await page.waitForFunction(() => window.__game?.pp() && !window.__game.loading.value, null, { timeout: 150000 });
  await page.locator(".game__editor .game__btn--primary").click();
  await page.waitForFunction(() => window.__game.forest()?.group.visible);
  await page.waitForTimeout(2000);
  const result = await page.evaluate(() => {
    const g = window.__game,
      r = g.gl(),
      f = g.forest(),
      T = g.previews.THREE;
    const w = 384,
      h = 448,
      stage = new T.Scene(),
      eye = new T.PerspectiveCamera(36, w / h, 0.3, 180);
    const target = new T.WebGLRenderTarget(w, h, { samples: 4 });
    stage.add(new T.HemisphereLight(0xdfe9f2, 0x7a7460, 1.5));
    const previous = r.getRenderTarget(),
      bg = r.getClearColor(new T.Color()),
      alpha = r.getClearAlpha();
    const black = new Uint8Array(w * h * 4),
      white = black.slice(),
      rows = [];
    const render = (colour, buffer) => {
      r.setClearColor(colour, 1);
      r.setRenderTarget(target);
      r.clear();
      r.render(stage, eye);
      r.setRenderTarget(null);
      r.readRenderTargetPixels(target, 0, 0, w, h, buffer);
    };
    // Two backgrounds recover sample coverage. The resolved alpha alone
    // also includes the opacity of each leaf and biases thin branches.
    function mask() {
      render(0, black);
      render(0xffffff, white);
      const data = new Uint8Array(w * h);
      for (let i = 0; i < data.length; i++) data[i] = 255 - (white[4 * i] - black[4 * i]);
      return data;
    }
    function overlap(a, b) {
      let common = 0,
        union = 0;
      for (let i = 0; i < a.length; i++) {
        common += Math.min(a[i], b[i]);
        union += Math.max(a[i], b[i]);
      }
      if (union < 255 * 50) throw Error("Empty silhouette");
      return common / union;
    }
    try {
      f.reach(70);
      f.update(0, 70, 33, 950);
      for (const s of f.systems) {
        const models = [s.branches, s.middle, s.far].map((source) => {
          const mesh = new T.InstancedMesh(source.geometry, source.material, 1);
          if (source.instanceColor) mesh.setColorAt(0, new T.Color());
          mesh.frustumCulled = false;
          stage.add(mesh);
          return mesh;
        });
        const [stem, crown, card] = models;
        const y = { fir: 11, holmOak: 6, beech: 9 }[s.speciesKey] * 1.3 * 0.48;
        eye.position.set(0, 3.8, 58);
        eye.lookAt(0, y, 0);
        const draw = (d) => {
          s.blend.set(0, d, 66 ** 2, 74 ** 2);
          stem.visible = crown.visible = d < 74;
          card.visible = d > 66;
          return mask();
        };
        const scores = [];
        for (let i = 0; i < 32; i++) {
          const m = new T.Matrix4().makeRotationY((i * Math.PI) / 16).scale(new T.Vector3(1.3, 1.3, 1.3));
          card.setMatrixAt(0, m);
          m.multiply(s.base);
          stem.setMatrixAt(0, m);
          crown.setMatrixAt(0, m);
          for (const mesh of models) mesh.instanceMatrix.needsUpdate = true;
          scores.push(overlap(draw(66), draw(75)));
        }
        rows.push({
          tree: s.speciesKey + s.variant,
          mean: scores.reduce((a, b) => a + b) / scores.length,
          min: Math.min(...scores),
        });
        for (const mesh of models) {
          mesh.removeFromParent();
          mesh.dispose();
        }
      }
    } finally {
      r.setRenderTarget(previous);
      r.setClearColor(bg, alpha);
      target.dispose();
    }
    return { rows, error: r.getContext().getError() };
  });
  assert.equal(result.error, 0);
  assert.deepEqual(errors, []);
  assert.equal(result.rows.length, 6);
  console.table(result.rows);
  for (const row of result.rows) {
    assert.ok(row.mean > 0.54 && row.min > 0.38, row.tree);
  }
} finally {
  await browser.close();
}
