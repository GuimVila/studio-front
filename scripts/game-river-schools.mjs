// Dev Chrome. Start from a furnished cabin and cast in three different
// reaches. Fast-forward only travel and the wait for the first bite.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(180000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const shot = async (label) => {
    if (process.argv[3])
      await page.screenshot({ path: process.argv[3] + "-" + label + ".jpg", quality: 94 });
  };
  await page.clock.setFixedTime(new Date("2026-12-30T13:00:00Z"));
  await page.addInitScript(() => localStorage.setItem("game-graphics", "high"));
  await page.goto("http://127.0.0.1:" + Number(process.argv[2] || 3100) + "/resources/joc", {
    waitUntil: "domcontentloaded",
  });
  const ready = async () => page.waitForFunction(() => window.__game?.pp() && !window.__game.loading.value);
  await ready();
  await page.locator(".game__editor .game__btn--primary").click();
  await page.waitForTimeout(1400);
  await page.evaluate(() => {
    const g = window.__game;
    g.sky(13.66);
    g.hour(13.66);
    g.devPut("cabin", -102.54, 247.2);
    delete g.build.sites.at(-1).owner;
    g.devPut("fishStand", -102.54, 245.5);
    delete g.build.sites.at(-1).owner;
    g.build.give(3, 0, 0);
  });
  const stand = async () =>
    page.evaluate(() => {
      const g = window.__game,
        site = g.build.sites.find((s) => s.bp === "fishStand");
      return site.s.pieces[1].obj.children.filter((f) => f.children[0].material.map).map((f) => f.name);
    });
  assert.deepEqual(await stand(), []);
  const caught = [];
  const locations = [
    ["Barb", 141.56, 266, 139, 262.8],
    ["Bagra", 581, 82.62, 584.22, 85],
    ["Truita", -192.2, 185.05, -195.55, 187.1],
  ];
  for (const [kind, x, z, fx, fz] of locations) {
    await page.evaluate(
      ([x, z, fx, fz]) => {
        const g = window.__game;
        Object.assign(g.player, { x, z, y: g.heightAt(x, z), vy: 0, grounded: true });
        g.cam(Math.atan2(x - fx, z - fz), 0.28, 5.6);
      },
      [x, z, fx, fz],
    );
    await page.waitForTimeout(2200);
    const school = await page.evaluate(() => {
      const g = window.__game,
        group = g.scene().getObjectByName("Feeding pools");
      return {
        visible: group.visible,
        kind: group.children.find((c) => c.isGroup)?.children[0]?.name,
        spot: g.fish.spot()?.float.toArray(),
      };
    });
    console.log("river", kind, school);
    assert.ok(school.visible && school.spot && school.kind === kind);
    await page.waitForFunction(
      () => {
        const group = window.__game.scene().getObjectByName("Feeding pools");
        const lead = group.children.find((c) => c.isGroup).children[0];
        return lead.rotation.x > 0.04 && lead.rotation.x < 0.68;
      },
      null,
      { timeout: 15000 },
    );
    await shot(kind);
    await page.keyboard.press("p");
    const result = await page.evaluate(async () => {
      const g = window.__game,
        f = g.fish.state();
      if (!f || f.biteAt > 5.5) throw Error("not feeding");
      f.t = f.biteAt;
      let held = false;
      for (let i = 0; i < 1800; i++) {
        await new Promise(requestAnimationFrame);
        if (!g.fish.state()) throw Error("lost the catch");
        if (f.phase === "bite") {
          g.fish.key(true);
          held = true;
        }
        if (f.phase === "fight") {
          if (held && f.tension > 0.62) {
            g.fish.key(false);
            held = false;
          }
          if (!held && f.tension < 0.23) {
            g.fish.key(true);
            held = true;
          }
        }
        if (f.phase === "landed") {
          g.fish.key(false);
          return JSON.parse(localStorage.getItem("game-survival-v1")).journal;
        }
      }
      throw Error("not landed");
    });
    console.log("landed", kind, result.longest);
    assert.ok(result.longest[kind] > 0);
    caught.push(kind);
    assert.deepEqual((await stand()).sort(), caught.slice().sort());
    await page.waitForTimeout(700);
    await shot(kind + "-caught");
    await page.waitForFunction(() => !window.__game.fish.state());
  }
  await page.reload({ waitUntil: "domcontentloaded" });
  await ready();
  await page.waitForFunction(() => window.__game.build.sites.some((s) => s.bp === "fishStand" && s.s));
  assert.deepEqual((await stand()).sort(), caught.sort());
  assert.equal(await page.evaluate(() => window.__game.gl().getContext().getError()), 0);
  assert.deepEqual(errors, []);
  console.log("reload", await stand());
} finally {
  await browser.close();
}
