// Fixed 6-post scene, same quality, camera position and hour on both revisions.
// node scripts/game-lantern-cost.mjs PORT [output-file-prefix]
import { createRequire } from "node:module";
import { writeFile } from "node:fs/promises";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const dest = process.argv[3];
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  p.on("pageerror", (e) => console.log("error", e.message.slice(0, 200)));
  p.setDefaultTimeout(280000);
  await p.addInitScript(() => {
    localStorage.setItem("game-graphics", "high");
    const builds = Array.from({ length: 6 }, (_, i) => ({
      id: "lamp" + i,
      bp: "lanternPost",
      x: -102.5 + (i % 2 === 0 ? -2 : 2),
      z: 247.2 - 5.3 * (i >> 1),
      rot: i % 2 === 0 ? 0 : Math.PI,
      built: 2,
    }));
    localStorage.setItem(
      "game-survival-v1",
      JSON.stringify({
        pets: [],
        builds,
        pos: [-102.5, 249.6],
        following: -1,
        health: 100,
        bodyEnergy: 100,
      }),
    );
  });
  await p.goto(
    "http://127.0.0.1:" + (process.argv[2] || 3100) + "/resources/joc",
    { waitUntil: "domcontentloaded" },
  );
  console.log("page");
  await p.waitForFunction(
    () => window.__game?.build && !window.__game.loading.value,
  );
  console.log("loaded");
  await p.locator(".game__editor .game__btn--primary").click();
  await p.waitForFunction(() => window.__game.pp());
  await p.waitForTimeout(1400);
  const measures = {};
  for (const hour of [13, 22]) {
    let data = await p.evaluate(async (h) => {
      const g = window.__game,
        x = -102.5,
        z = 249.6;
      g.sky(h);
      g.hour(h);
      g.weather(null);
      g.snow(0);
      Object.assign(g.player, {
        x,
        z,
        y: g.heightAt(x, z),
        vy: 0,
        grounded: true,
        dir: Math.PI,
      });
      g.cam(0.06, 0.24, 5.3);
      const wait = () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => resolve(performance.now())),
        );
      for (let i = 0; i < 120; i++) await wait();
      const frameSamples = [],
        windows = [];
      for (let i = 0; i < 6; i++) {
        let a = await wait(),
          t0 = a;
        for (let n = 0; n < 128; n++) {
          let b = await wait();
          frameSamples.push(b - a);
          a = b;
        }
        windows.push(+(128000 / (a - t0)).toFixed(2));
      }
      let meshes = 0,
        tris = 0,
        lit = 0;
      for (const st of g.build.sites)
        st.s.group.traverseVisible((o) => {
          if (o.isMesh) {
            meshes++;
            tris +=
              (o.geometry.index?.count ??
                o.geometry.attributes.position.count) / 3;
          }
          if (o.isPointLight && o.intensity > 0.001) lit++;
        });
      const gl = g.gl().getContext(),
        ext = gl.getExtension("WEBGL_debug_renderer_info");
      frameSamples.sort((a, b) => a - b);
      return {
        windows,
        meanFPS: +(
          (1000 * frameSamples.length) /
          frameSamples.reduce((a, b) => a + b, 0)
        ).toFixed(2),
        medianMs: +frameSamples[384].toFixed(2),
        p95: +frameSamples[729].toFixed(2),
        meshes,
        lit,
        tris,
        level: g.level(),
        size: [gl.drawingBufferWidth, gl.drawingBufferHeight],
        gpu: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
        night: g.sky(h).night,
        frameSamples,
      };
    }, hour);
    const { frameSamples, ...result } = data;
    console.log(hour, result);
    if (frameSamples.length !== 768 || data.level !== 0 || !data.meshes)
      throw new Error("Unexpected sampling configuration");
    measures[hour] = data;
    if (!dest) continue;
    await writeFile(dest + ".json", JSON.stringify(measures));
    await p.screenshot({ path: dest + hour + ".jpg", quality: 95 });
  }
} finally {
  await browser.close();
}
