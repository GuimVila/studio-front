// Dev only. Look straight down each course and retry in a fresh browser.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 860, height: 540 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(155000);
  await page.addInitScript(() => localStorage.setItem(
    "game-survival-v1", JSON.stringify({ pets: ["roeDeer"], following: 0 }),
  ));
  await page.goto(
    "http://127.0.0.1:" + Number(process.argv[2] || 3100) + "/resources/joc",
    { waitUntil: "domcontentloaded" },
  );
  await page.waitForFunction(
    () => window.__game?.pp() && !window.__game.loading.value,
  );
  await page.locator(".game__editor .game__btn--primary").click();
  const ids = await page.evaluate(() =>
    window.__game.courses().map((c) => c.id),
  );
  assert.ok(ids.includes("mounted") && ids.length >= 4);
  for (const id of ids) {
    await page.evaluate((id) => {
      const g = window.__game;
      const gate = g.courses().find((c) => c.id === id).gates[0];
      const x = gate.x - 6 * Math.sin(gate.dir),
        z = gate.z - 6 * Math.cos(gate.dir);
      Object.assign(g.player, {
        x,
        z,
        y: g.heightAt(x, z),
        vy: 0,
        grounded: true,
      });
      g.cam(gate.dir + Math.PI, 0.19, 7);
    }, id);
    await page.waitForTimeout(1700);
    await page.evaluate((id) => {
      const g = window.__game;
      if (!g.courses().find((c) => c.id === id).mounted) return;
      const animal = g.pets.value[0];
      animal.x = g.player.x;
      animal.z = g.player.z;
      g.canMount.value = animal;
      g.mountOrDismount();
    }, id);
    const samples = [];
    for (let i = 0; i < 5; i++) {
      const finish = await page.evaluate((id) => {
        const g = window.__game,
          c = g.courses().find((c) => c.id === id);
        g.armRace(c);
        const gate = c.gates.at(-1);
        return g
          .scene()
          .children.find(
            (o) =>
              o.isGroup && o.position.x === gate.x && o.position.z === gate.z,
          )?.uuid;
      }, id);
      assert.ok(finish);
      await page.waitForTimeout(450);
      await page
        .getByRole("button", { name: "Abandona la cursa" })
        .click({ timeout: 11000 });
      assert.ok(
        !(await page.locator(".game__notice").allTextContents()).some((text) =>
          text.includes("el rellotge es posa en marxa"),
        ),
      );
      const sample = await page.evaluate((finish) => {
        const g = window.__game,
          r = g.gl();
        if (g.raceNow() || g.scene().getObjectByProperty("uuid", finish))
          throw Error("Race still in the scene");
        return { finish, ...r.info.memory, gl: r.getContext().getError() };
      }, finish);
      assert.equal(sample.gl, 0);
      samples.push(sample);
    }
    assert.equal(new Set(samples.map((s) => s.finish)).size, 1);
    // Small changes in streamed scenery are unrelated to the gates.
    assert.ok(samples.at(-1).geometries - samples[1].geometries < 15);
    console.log(
      id,
      samples.map((s) => [s.geometries, s.textures]),
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
