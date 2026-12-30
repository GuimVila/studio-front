// Dev only. Test a steep, wooded stretch and a gentler bank. Walking is
// the ordinary keyboard controller; the initial fixtures bypass the shop.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await browser.newPage({ viewport: { width: 860, height: 540 } });
  p.setDefaultTimeout(155000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(() => localStorage.setItem("game-graphics", "lite"));
  await p.goto(
    "http://127.0.0.1:" + Number(process.argv[2] || 3100) + "/resources/joc",
    { waitUntil: "domcontentloaded" },
  );
  await p.waitForFunction(
    () => window.__game?.pp() && !window.__game.loading.value,
  );
  await p.locator(".game__editor .game__btn--primary").click();
  await p.evaluate(() => {
    window.__game.sky(14);
    window.__game.hour(14);
  });
  const shot = async (label) => {
    if (process.argv[3])
      await p.screenshot({
        path: process.argv[3] + "-" + label + ".jpg",
        quality: 95,
      });
  };
  for (const [kind, idx, rise] of [
    ["bridgeWood", 2, 0.75],
    ["bridgeStone", 6, 1.4],
  ]) {
    const site = await p.evaluate(
      ([kind, idx, rise]) => {
        const g = window.__game,
          { x, z, dir } = g.courses().find((c) => c.id === "river").gates[idx];
        g.devPut(kind, x, z, dir);
        const st = g.sites.at(-1),
          fit = st.s.group.userData.banks;
        return {
          x,
          z,
          dir,
          y: fit.y + rise,
          half: fit.l / 2,
          slope: fit.slope,
          ok: fit.ok,
        };
      },
      [kind, idx, rise],
    );
    assert.ok(site.ok);
    for (const across of [true, false])
      for (const sign of [1, -1]) {
        await p.evaluate(
          ([s, d, across]) => {
            const g = window.__game,
              u = across ? -(s.half + 0.6) * d : 0;
            const x = s.x + u * Math.cos(s.dir),
              z = s.z - u * Math.sin(s.dir);
            const y = across ? s.y + s.slope * u + 0.6 : s.y;
            Object.assign(g.player, { x, z, y, vy: 0, grounded: true });
            g.cam(
              s.dir + (across ? (-d * Math.PI) / 2 : d === 1 ? Math.PI : 0),
              0.29,
              5,
            );
          },
          [site, sign, across],
        );
        await p.waitForTimeout(1400);
        if (across && sign === 1) await shot(kind + "-before");
        await p.keyboard.down("w");
        const result = await p.evaluate(
          ([s, d, across]) =>
            new Promise((resolve) => {
              const start = performance.now();
              function step() {
                const g = window.__game,
                  { x, y, z } = g.player;
                const u =
                    (x - s.x) * Math.cos(s.dir) - (z - s.z) * Math.sin(s.dir),
                  v = (x - s.x) * Math.sin(s.dir) + (z - s.z) * Math.cos(s.dir);
                if (
                  (across && u * d > s.half + 0.25) ||
                  performance.now() - start > (across ? 6500 : 1000)
                ) {
                  resolve({
                    u,
                    v,
                    dy: y - s.y,
                    gl: g.gl().getContext().getError(),
                  });
                } else requestAnimationFrame(step);
              }
              step();
            }),
          [site, sign, across],
        );
        await p.keyboard.up("w");
        console.log(kind, across ? "crossing" : "rail", sign, result);
        if (sign === 1) await shot(kind + (across ? "-after" : "-stop"));
        assert.equal(result.gl, 0);
        if (across) assert.ok(sign * result.u > site.half);
        else {
          assert.ok(sign * result.v > 0 && Math.abs(result.v) < 0.5);
          assert.ok(Math.abs(result.dy) < 0.18);
        }
      }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
