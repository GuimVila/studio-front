// Dev-server regression. Dispatch browser touch events to the game controls
// in a fresh mobile profile, without editing any of the player's saved games.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const [, , port = 3100, dir, label = "after"] = process.argv;
const before = label === "before";
try {
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(180000);
  await page.clock.setFixedTime(new Date("2026-12-30T13:00:00Z"));
  await page.goto("http://127.0.0.1:" + Number(port) + "/resources/joc", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__game?.pp() && !window.__game.loading.value);
  await page.locator(".game__editor .game__btn--primary").tap();
  await page.waitForFunction(() => window.__game.forest()?.group.visible);
  const cdp = await page.context().newCDPSession(page);
  const send = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  const end = () => send("touchEnd");
  const frame = () =>
    page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))),
    );
  const stand = async () => {
    await page.evaluate(() => {
      const g = window.__game;
      g.sky(13.66);
      g.hour(13.66);
      g.weather(null);
      g.snow(0);
      const x = -102.54,
        z = 249.6;
      Object.assign(g.player, { x, z, y: g.heightAt(x, z), vy: 0, grounded: true, dir: Math.PI });
      g.cam(0, 0.35, 6);
    });
    await page.waitForTimeout(1000);
  };
  const read = () =>
    page.evaluate(() => {
      const g = window.__game,
        p = g.player,
        c = g.camera(),
        s = g.stick;
      const yaw = Math.atan2(c.position.x - p.x, c.position.z - p.z);
      const diff = yaw - p.dir - Math.PI;
      return {
        running: p.running,
        input: +Math.hypot(s.x, s.y).toFixed(3),
        x: p.x,
        z: p.z,
        yaw,
        dir: p.dir,
        side: Math.round((Math.abs(Math.atan2(Math.sin(diff), Math.cos(diff))) * 180) / Math.PI),
        id: s.id,
      };
    });
  const locate = async () => {
    const rect = await page.locator(".game__stick").boundingBox();
    assert.ok(rect);
    console.log("palanca", rect);
    return (x = 0, y = 0) => ({ x: rect.x + rect.width / 2 + x, y: rect.y + rect.height / 2 + y, id: 1 });
  };
  const shot = async (n) => {
    if (dir) await page.screenshot({ path: dir + "/" + label + "-" + n + ".jpg", quality: 90 });
  };
  await stand();
  const finger = await locate();
  await send("touchStart", finger(0, -39));
  await frame();
  const initial = await read();
  await send("touchMove", finger(0, -51));
  await page.waitForTimeout(730);
  const slight = await read();
  console.log("descentrat, 12 px", initial.input, slight.input, slight.running);
  await shot("walk");
  await end();
  await page.waitForTimeout(450);
  await stand();
  await send("touchStart", finger());
  await send("touchMove", finger(69, 0));
  await page.waitForTimeout(1750);
  const side = await read();
  console.log("dreta", JSON.stringify(side));
  await shot("turn");
  await end();
  await frame();
  if (!before) {
    assert.equal(initial.input, 0);
    assert.ok(slight.input > 0 && slight.input < 0.25 && !slight.running);
    assert.equal(side.running, false);
    assert.equal(side.input, 1);
    assert.ok(side.side < 10, "camera left the player side-on");
    assert.ok(Math.abs(side.z - 249.6) < 0.2 && side.x > -102, "camera steered the player in a circle");
    assert.equal((await read()).id, null);
    const run = page.locator(".game__run");
    await run.tap();
    await send("touchStart", finger());
    await send("touchMove", finger(0, -65));
    await frame();
    assert.equal((await read()).running, true);
    await end();
    await run.tap();
    await frame();
    assert.equal((await read()).running, false);
    console.log("Explicit run and walk OK");
    await page.waitForTimeout(380);
    await stand();
    await send("touchStart", finger());
    const held = finger(0, -27);
    await send("touchMove", held);
    await frame();
    // The second finger should be able to look across the path without
    // changing the bearing chosen with the first.
    await send("touchStart", held, { x: 420, y: 197, id: 2 });
    await send("touchMove", held, { x: 570, y: 197, id: 2 });
    await page.waitForTimeout(860);
    const manual = await read();
    console.log("manual", JSON.stringify(manual));
    assert.ok(manual.side > 42 && manual.side < 80);
    assert.ok(Math.abs(manual.x + 102.54) < 0.15);
    await send("touchCancel");
    await frame();
    assert.equal((await read()).input, 0);
    assert.equal((await read()).id, null);
    await page.waitForTimeout(460);
    await send("touchStart", finger());
    await send("touchMove", finger(-48, 0));
    await page.waitForTimeout(240);
    const delay = await read();
    assert.ok(Math.abs(delay.yaw - manual.yaw) < 0.12, "camera snapped back during manual grace period");
    await page.waitForTimeout(2250);
    const resumed = await read();
    console.log("manual → follow", delay.side, resumed.side);
    assert.ok(resumed.side < 12);
    await end();
    await page.waitForTimeout(350);
    for (const [width, height] of [
      [375, 812],
      [768, 1024],
    ]) {
      await page.setViewportSize({ width, height });
      await stand();
      const f = await locate();
      await send("touchStart", f(-18, 10));
      await send("touchMove", f(-16, 8));
      await frame();
      assert.equal((await read()).input, 0);
      await send("touchMove", f(25, -34));
      await page.waitForTimeout(1450);
      const turn = await read();
      console.log(width, "diagonal", JSON.stringify(turn));
      assert.ok(turn.side < 10 && !turn.running && turn.input === 1);
      await shot("turn-" + width);
      await end();
      await frame();
      assert.equal((await read()).id, null);
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
