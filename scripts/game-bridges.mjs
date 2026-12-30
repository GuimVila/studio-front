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
  // Same coordinates, two different supports. Simulate pagehide and
  // actually reload through the save loader without copying the player.
  const snapshot = () =>
    p.evaluate(() => {
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage.getItem("game-survival-v1"));
    });
  const locate = async (under) =>
    p.evaluate((under) => {
      const g = window.__game,
        st = g.sites.find((s) => s.bp === "bridgeStone");
      delete st.owner;
      const { x, z } = st;
      const y = under
        ? g.waterSurfaceAt(x, z) - 0.62
        : st.s.group.position.y + 1.4;
      Object.assign(g.player, { x, y, z, vy: 0, grounded: true });
      return { x, y, z, id: st.id };
    }, under);
  // Let the velocity from the final held W key settle before moving
  // the fixture. The browser will also issue pagehide during reload.
  await p.waitForTimeout(1000);
  const deck = await locate(false);
  const checkpoint = await snapshot();
  console.log("Deck before reload",deck,"saved position",checkpoint.pos);
  assert.equal(checkpoint.bridge, deck.id);
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.waitForFunction(
    () => window.__game?.pp() && !window.__game.loading.value,
  );
  await p.waitForTimeout(1000);
  const saved = await p.evaluate(() => {
    const { x, y, z } = window.__game.player;
    return { x, y, z };
  });
  console.log("After reload",saved);
  assert.ok(
    Math.hypot(saved.x - deck.x, saved.y - deck.y, saved.z - deck.z) < 0.1,
  );
  await shot("reloaded");
  await locate(true);
  assert.equal((await snapshot()).bridge, undefined);
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.waitForFunction(
    () => window.__game?.pp() && !window.__game.loading.value,
  );
  await p.waitForTimeout(800);
  const swimmer = await p.evaluate(() => window.__game.player.y);
  assert.ok(swimmer < deck.y - 1);
  console.log("Restored walker and swimmer", saved, swimmer);
  await shot("below");
  // A new blueprint on the same reach must not duplicate an existing
  // bridge, including a different type, or a plan with zero pieces paid.
  for (const [kind, idx, expected] of [
    ["bridgeStone", 6, 0],
    ["bridgeWood", 6, 0],
    ["bridgeWood", 8, 1],
    ["bridgeWood", 8, 0],
  ]) {
    const result = await p.evaluate(([kind, idx]) => {
      const g = window.__game;
      const gate = g.courses().find(c => c.id === "river").gates[idx];
      const d = kind === "bridgeStone" ? 9.2 : 8.2;
      const x = gate.x + d * Math.cos(gate.dir), z = gate.z - d * Math.sin(gate.dir);
      Object.assign(g.player, {
        x, z, y: g.heightAt(x,z), dir: gate.dir - Math.PI / 2, grounded: true, vy: 0,
      });
      const n = g.sites.length;
      g.startPlacing(kind);
      g.confirmPlace();
      return { added: g.sites.length - n, why: g.place.at().why };
    }, [kind, idx]);
    console.log("Place", kind, idx, result);
    assert.equal(result.added, expected);
    if (!expected) {
      assert.match(result.why, /ja hi ha un pont/);
      await p.keyboard.press("Escape");
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
