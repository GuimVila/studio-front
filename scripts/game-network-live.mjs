// Two independent browser contexts, two ephemeral Sanctum users, one local Reverb.
// Point the development server at the local API, never at production.
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const url = "http://127.0.0.1:3101";
const tokens = (await readFile(process.argv[2], "utf8")).trim().split("\n");
assert.equal(tokens.length, 2);
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
try {
  const pair = [];
  for (const [i, token] of tokens.entries()) {
    const ctx = await browser.newContext({
      viewport: i ? { width: 390, height: 844 } : { width: 940, height: 600 },
      hasTouch: !!i,
    });
    // A non-local server must never receive the fixture credentials.
    await ctx.route("**/*", (route) => {
      const u = new URL(route.request().url());
      return u.hostname === "127.0.0.1" ||
        u.hostname === "localhost" ||
        u.protocol === "data:" ||
        u.protocol === "blob:"
        ? route.continue()
        : route.abort();
    });
    await ctx.addCookies([
      { name: "auth_token", value: encodeURIComponent(token), url },
    ]);
    const p = await ctx.newPage();
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.error("Page error", e.message.slice(0, 200));
    });
    p.on("response", (response) => {
      if (response.status() >= 400)
        console.error(
          response.status(),
          new URL(response.url()).pathname.slice(0, 90),
        );
    });
    p.setDefaultTimeout(125000);
    await p.addInitScript(
      (health) => {
        localStorage.setItem("game-graphics", "lite");
        localStorage.setItem(
          "game-survival-v1",
          JSON.stringify({ health, bodyEnergy: 65 }),
        );
      },
      i ? 62 : 73,
    );
    await p.goto(url + "/resources/joc", { waitUntil: "domcontentloaded" });
    await p.waitForFunction(
      () => window.__game?.pp() && !window.__game.loading.value,
    );
    await p.locator(".game__editor .game__btn--primary").click();
    await p.evaluate(() => window.__game.network.loadMe());
    assert.ok(await p.evaluate(() => window.__game.network.me() > 0));
    console.log(
      "ready",
      i,
      await p.evaluate(() =>
        window.__game.courses().map((c) => [c.id, c.gates.length]),
      ),
    );
    assert.deepEqual(
      await p.evaluate(() => window.__game.courses().map((c) => c.id)),
      ["river", "roll-long", "roll-short", "mounted"],
    );
    pair.push(p);
  }
  const [a, b] = pair,
    both = (fn) => Promise.all(pair.map(fn));
  const inside = (p) =>
    p.waitForFunction(
      () => window.__game.network.state.value === "inside",
      null,
      { timeout: 15000 },
    );
  await a.evaluate(() => window.__game.network.create());
  await inside(a);
  await a.evaluate(() => {
    const g = window.__game;
    g.hour(23);
    g.sky();
    g.devPut("bed", 2, 290.8, 0);
    delete g.sites[0].owner;
  });
  const code = await a.evaluate(() => window.__game.network.code.value);
  const join = async () => {
    await b.evaluate((key) => window.__game.network.enter(key), code);
    await inside(b);
    await both((p) =>
      p.waitForFunction(
        () =>
          [...window.__game.network.friends.value.values()].some(
            (f) => !!f.state,
          ),
        null,
        { timeout: 20000 },
      ),
    );
  };
  await join();
  console.log("presence");
  await a.getByRole("button", { name: /^Xat/ }).click();
  await a.getByLabel("Missatge", { exact: true }).fill("Ens trobem al riu?");
  await a.getByLabel("Missatge", { exact: true }).press("Enter");
  await b
    .getByText("Ens trobem al riu?", { exact: false })
    .first()
    .waitFor({ timeout: 15000 });
  await a.keyboard.press("Escape");
  console.log("chat");
  await b.evaluate(() => window.__game.network.leave());
  await a.waitForFunction(() => window.__game.network.friends.value.size === 0);
  await join();
  assert.equal(
    await b.evaluate(() => window.__game.network.messages.value.length),
    0,
  );
  console.log("rejoin");
  const host = a,
    guest = b;
  await guest.waitForFunction(
    () =>
      window.__game.hour() > 22 &&
      window.__game.sites.some((s) => s.bp === "bed"),
    null,
    { timeout: 15000 },
  );
  {
    const state = (p) =>
      p.evaluate(() => {
        const g = window.__game;
        return {
          hour: g.hour(),
          health: g.state().health,
          gl: g.gl().getContext().getError(),
        };
      });
    const checkClock = async (label) => {
      const [a, b] = await Promise.all([state(host), state(guest)]);
      console.log(label, a, b);
      assert.ok(Math.abs(a.hour - b.hour) < 0.12);
      assert.equal(a.gl + b.gl, 0);
      return [a, b];
    };
    await checkClock("joined at night");
    await guest.evaluate(() => {
      const g = window.__game,
        x = 3.1,
        z = 290.8;
      Object.assign(g.player, {
        x,
        z,
        y: g.heightAt(x, z),
        vy: 0,
        grounded: true,
      });
    });
    await guest.getByRole("button", { name: /Dorm fins/ }).click();
    await guest.waitForFunction(() => window.__game.state().health === 100);
    await host.waitForFunction(() => window.__game.hour() < 14);
    await guest.waitForTimeout(2600);
    const [a, b] = await checkClock("guest advanced dawn");
    assert.equal(a.health, 73);
    assert.equal(b.health, 100);
  }
  await guest.evaluate(() => {
    window.send = window.__game.network.send;
    window.__game.network.send = () => {};
  });
  await host.waitForFunction(
    () => [...window.__game.network.friends.value.values()][0]?.away,
    null,
    { timeout: 22000 },
  );
  await guest.evaluate(() => {
    window.__game.network.send = window.send;
  });
  await host.waitForFunction(
    () => [...window.__game.network.friends.value.values()][0]?.away === false,
    null,
    { timeout: 6500 },
  );
  console.log("presence back");
  await both((p) =>
    p.evaluate(() => {
      const g = window.__game,
        x = -3.3,
        z = 311;
      Object.assign(g.player, {
        x,
        z,
        y: g.heightAt(x, z),
        vy: 0,
        grounded: true,
      });
      g.challenges.hasRod.value = true;
    }),
  );
  await both((p) =>
    p.waitForFunction(() => window.__game.challenges.canFish.value, null, {
      timeout: 8500,
    }),
  );
  await host.evaluate(() => window.__game.challenges.startCup());
  await guest.waitForFunction(
    () => window.__game.challenges.cupInvite.value,
    null,
    { timeout: 6000 },
  );
  await guest.evaluate(() => window.__game.challenges.joinCup());
  await both((p) =>
    p.waitForFunction(
      () => window.__game.challenges.competition.value?.counts.size === 2,
      null,
      { timeout: 6000 },
    ),
  );
  const rounds = await both((p) =>
    p.evaluate(() => {
      const g = window.__game.challenges;
      const r = g.competition.value;
      g.stopFishing();
      g.tickCup(r.end + 1);
      return [r.id, !!g.competition.value];
    }),
  );
  assert.deepEqual(rounds[0], rounds[1]);
  assert.equal(rounds[0][1], false);
  console.log("fishing contest joined and closed");
  const move = (p, i) =>
    p.evaluate((i) => {
      const g = window.__game,
        gate = g.courses().find((c) => c.id === "river").gates[i];
      Object.assign(g.player, {
        x: gate.x,
        z: gate.z,
        y: g.heightAt(gate.x, gate.z),
        vy: 0,
        grounded: true,
      });
    }, i);
  await both((p) => move(p, 0));
  await a.evaluate(() =>
    window.__game.callGroupRace(
      window.__game.courses().find((c) => c.id === "river"),
    ),
  );
  await both((p) =>
    p.waitForFunction(
      () => window.__game.groupState()?.racers.length === 1,
      null,
      { timeout: 5000 },
    ),
  );
  await both((p) =>
    p.waitForFunction(() => window.__game.raceNow()?.next === 1, null, {
      timeout: 13000,
    }),
  );
  const n = await a.evaluate(
    () => window.__game.courses().find((c) => c.id === "river").gates.length,
  );
  for (let i = 1; i < n; i++) {
    await both((p) => move(p, i));
    await both((p) =>
      p.waitForFunction(
        ({ i, n }) =>
          i === n - 1
            ? !window.__game.raceNow()
            : window.__game.raceNow()?.next === i + 1,
        { i, n },
        { timeout: 6500 },
      ),
    );
  }
  console.log(
    "finish",
    await both((p) => p.evaluate(() => window.__game.race.best.value.river)),
  );
  await both((p) =>
    p.evaluate(() => {
      const record = JSON.parse(localStorage.getItem("game-survival-v1"))
        .raceBest.river;
      if (!record || record !== window.__game.race.best.value.river)
        throw Error("race result missing");
      window.__game.network.leave();
    }),
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
