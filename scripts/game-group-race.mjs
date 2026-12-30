// Dev-only BroadcastChannel. Put both players at the river and feed the
// real race controller gate positions, leaving the water physics running.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const ctx = await browser.newContext({
    viewport: { width: 860, height: 540 },
  });
  const errors = [];
  const open = async (id) => {
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(155000);
    await p.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        value: window.sessionStorage,
      });
      localStorage.setItem("game-graphics", "lite");
    });
    await p.goto(
      "http://127.0.0.1:" + Number(process.argv[2] || 3100) + "/resources/joc",
      { waitUntil: "domcontentloaded" },
    );
    await p.waitForFunction(
      () => window.__game?.pp() && !window.__game.loading.value,
    );
    await p.locator(".game__editor .game__btn--primary").click();
    await p.evaluate(
      (id) => window.__localRoom("test-start", id, "P" + id, 11),
      id,
    );
    p.setDefaultTimeout(14000);
    return p;
  };
  const host = await open(11),
    guest = await open(22);
  const pair = [host, guest];
  const both = (fn) => Promise.all(pair.map(fn));
  const move = (p, i) =>
    p.evaluate((i) => {
      const g = window.__game,
        gate = g.courses().find((c) => c.id === "river").gates[i];
      const x = gate.x,
        z = gate.z;
      Object.assign(g.player, {
        x,
        z,
        y: g.heightAt(x, z),
        vy: 0,
        grounded: true,
      });
    }, i);
  const abort = (p) =>
    p.getByRole("button", { name: "Abandona la cursa" }).click();
  const stopped = (p) =>
    p.waitForFunction(
      () => !window.__game.raceNow() && !window.__game.groupState(),
    );
  const invite = async () => {
    await both((p) => move(p, 0));
    await host.evaluate(() =>
      window.__game.callGroupRace(
        window.__game.courses().find((c) => c.id === "river"),
      ),
    );
    await both((p) =>
      p.waitForFunction(
        () => window.__game.raceView.value?.gate === "2 a la sortida",
      ),
    );
  };
  const started = (p) =>
    p.waitForFunction(() => window.__game.raceNow()?.next === 1);
  await both((p) =>
    p.waitForFunction(() => window.__game.network.friends.value.size === 1),
  );
  await both((p) => move(p, 0));
  await host.waitForTimeout(1400);
  await guest.evaluate(() => {
    const network = window.__game.network,
      send = network.emit;
    network.emit = (event, data) => {
      if (event === "raceOut") window.lastWithdrawal = data;
      send(event, data);
    };
  });
  await invite();
  await abort(guest);
  await both(stopped);
  console.log(
    "The guest cancelled during countdown. Both start screens closed.",
  );
  await invite();
  await guest.evaluate(() => {
    window.__game.network.emit("raceOut", window.lastWithdrawal);
    window.__game.surf.start();
  });
  assert.ok(await guest.evaluate(() => !!window.__game.surf.state()));
  await both(started);
  console.log("Swimmer and board both left the line after the countdown.");
  await abort(guest);
  await host.waitForFunction(
    () =>
      window.__game.groupState()?.racers.length === 0 &&
      !window.__game.raceView.value.gate.includes("vas "),
  );
  assert.equal(await host.evaluate(() => window.__game.raceNow().next), 1);
  await abort(host);
  await guest.evaluate(() => window.__game.surf.stop());
  await guest.waitForTimeout(1700);
  console.log(
    "After the start the remaining swimmer keeps the clock without a solo rank.",
  );
  await invite();
  await both(started);
  const n = await host.evaluate(
    () => window.__game.courses().find((c) => c.id === "river").gates.length,
  );
  for (const [j, p] of pair.entries()) {
    for (let i = 1; i < n; i++) {
      await move(p, i);
      if (i === n - 1) await stopped(p);
      else
        await p.waitForFunction(
          (i) => window.__game.raceNow()?.next === i + 1,
          i,
        );
    }
    const result = await p.locator(".game__notice").innerText();
    assert.match(
      result,
      new RegExp("Arribada!.*" + (j + 1) + "(?:r|n|a)? de 2"),
    );
    console.log(result);
    if (!j)
      await guest.waitForFunction(
        () => window.__game.groupState().racers[0][1].time > 0,
      );
    assert.equal(
      await p.evaluate(() => window.__game.gl().getContext().getError()),
      0,
    );
  }
  // No joiner within range. Do not silently turn it into a solo time trial.
  await move(host, 0);
  await host.evaluate(() =>
    window.__game.callGroupRace(
      window.__game.courses().find((c) => c.id === "river"),
    ),
  );
  await host.waitForFunction(() => window.__game.groupState()?.wait > 0);
  await stopped(host);
  assert.match(await host.locator(".game__notice").innerText(), /ningú més/);
  console.log("The empty race did not start.");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
