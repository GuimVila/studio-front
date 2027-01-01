// Local Chrome with a fixed scene. Only toggle the drawing of the hive,
// jar and instanced bees. Both variants run the same game simulation.
// node scripts/game-apiary-cost.mjs PORT [existing output directory]
import { createRequire } from "node:module";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const dest = process.argv[3];
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  p.on("console", (m) => {
    if (m.text().startsWith("model ")) console.log(m.text());
  });
  p.on("pageerror", (e) => console.log("error", e.message.slice(0, 230)));
  p.setDefaultTimeout(130000);

  await p.addInitScript(() => {
    localStorage.setItem("game-graphics", "high");
    localStorage.setItem(
      "game-survival-v1",
      JSON.stringify({
        pets: [],
        beeLore: true,
        builds: [
          {
            id: "hive",
            bp: "hive",
            x: -102.54,
            z: 247.2,
            rot: 0.3,
            built: 3,
            ripeAt: Date.now() - 4000,
          },
          {
            id: "bed",
            bp: "gardenBed",
            x: -98.52,
            z: 247.2,
            rot: -0.3,
            built: 3,
            ripeAt: Date.now() - 4000,
          },
        ],
        following: -1,
        health: 100,
        bodyEnergy: 100,
      }),
    );
  });
  await p.goto(
    "http://127.0.0.1:" + (process.argv[2] || 3100) + "/resources/joc",
    { waitUntil: "domcontentloaded", timeout: 120000 },
  );
  await p.waitForFunction(
    () => window.__game?.build && !window.__game.loading.value,
    null,
    { timeout: 300000 },
  );
  console.log("loaded");
  await p.locator(".game__editor .game__btn--primary").click();
  await p.waitForFunction(() => window.__game.pp());
  await p.waitForTimeout(1400);
  const result = await p.evaluate(async () => {
    const g = window.__game,
      x = -102.54,
      z = 247.2;

    g.sky(13.66);
    g.hour(13.66);
    g.weather(null);
    g.snow(0);
    Object.assign(g.player, {
      x: x + 2,
      z: z + 2.25,
      y: g.heightAt(x + 2, z + 2.25),
      vy: 0,
      grounded: true,
      dir: Math.PI,
    });

    g.cam(-0.33, 0.36, 5.25);
    const after = g.build.sites.find((s) => s.id === "hive").s.group;
    for (let i = 0; i < 60; i++)
      await new Promise((r) => requestAnimationFrame(r));
    let calls = 0,
      triangles = 0;
    after.traverseVisible((o) => {
      if (o.isMesh) {
        calls++;
        triangles +=
          ((o.count ?? 1) *
            (o.geometry.index?.count ?? o.geometry.attributes.position.count)) /
          3;
      }
    });
    console.log("model", calls, triangles);
    if (!calls) throw Error("unexpected model");
    const bees = g.scene().getObjectByName("Foragers");
    const samples = { before: [], after: [] },
      windowFrames = [];
    const wait = () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => resolve(performance.now())),
      );
    const gl = g.gl().getContext(),
      ext = gl.getExtension("WEBGL_debug_renderer_info");
    if (!bees.visible || !after.getObjectByName("Honey ready")?.visible)
      throw Error("Missing bees or honey");
    for (const [i, mode] of [
      "after",
      "before",
      "after",
      "before",
      "before",
      "after",
      "before",
      "after",
      "after",
      "before",
      "after",
      "before",
      "before",
      "after",
    ].entries()) {
      after.visible = mode === "after";
      bees.layers.mask = after.visible ? 1 : 0;
      for (let n = 0; n < (i === 0 ? 90 : 15); n++) await wait();
      let prev = await wait(),
        t0 = prev;
      for (let n = 0; n < 128; n++) {
        const now = await wait();
        if (i >= 2) samples[mode].push(now - prev);
        prev = now;
      }
      if (after.visible !== (mode === "after"))
        throw Error("Visibility changed");
      windowFrames.push([
        mode,
        +(128000 / (prev - t0)).toFixed(2),
        g.level(),
        g.gl().domElement.width,
        bees.count,
      ]);
    }
    function stats(arr) {
      arr.sort((a, b) => a - b);
      return {
        n: arr.length,
        meanFPS: +(
          (1000 * arr.length) /
          arr.reduce((a, b) => a + b, 0)
        ).toFixed(2),
        medianMs: arr[arr.length >> 1].toFixed(2),
        p95: arr[Math.floor(arr.length * 0.95)].toFixed(2),
      };
    }
    return {
      foragers: bees.count,
      calls,
      triangles,
      gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "unknown",
      visibility: document.visibilityState,
      windows: windowFrames,
      before: stats(samples.before),
      after: stats(samples.after),
      size: [g.gl().domElement.width, g.gl().domElement.height],
      level: g.level(),
      raw: samples,
      contextLost: g.gl().getContext().isContextLost(),
    };
  });
  console.log(JSON.stringify(result));
  if (dest) {
    await p.evaluate(
      () =>
        (window.__game.build.sites.find(
          (s) => s.id === "hive",
        ).s.group.visible = false),
    );
    await p.evaluate(
      () => (window.__game.scene().getObjectByName("Foragers").layers.mask = 0),
    );
    await p.waitForTimeout(600);
    await p.screenshot({ path: join(dest, "abans.jpg"), quality: 94 });
    await p.evaluate(() => {
      window.__game.build.sites.find((s) => s.id === "hive").s.group.visible =
        true;
      window.__game.scene().getObjectByName("Foragers").layers.mask = 1;
    });
    await p.waitForTimeout(600);
    await p.screenshot({ path: join(dest, "perf.jpg"), quality: 94 });
  }
} finally {
  await browser.close();
}
