// Run with node --experimental-strip-types --test test/valley.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { editorialDay, publishedPaths, recentRelease } from "../shared/utils/valley.ts";
import { readValley, lightLantern, villageLife, signal, bellMix } from "../app/lib/game/valley.ts";

test("the bell cancels, delay only changes the sum, polarity restores the original", () => {
  for (const t of [.001, .002, .003]) {
    assert.equal(bellMix(t, false, false), 0);
    assert.notEqual(bellMix(t, false, true), signal(t));
    assert.equal(bellMix(t, true, false), signal(t));
  }
});
test("the two starter kits are mutually exclusive across saves", () => {
  for (const spot of ["door", "trail"]) {
    const state = readValley();
    assert.equal(lightLantern(state, spot), null);
    state.repaired = true;
    assert.equal(lightLantern(state, spot), spot === "trail" ? "shelter" : "campfire");
    const saved = readValley(JSON.parse(JSON.stringify(state)));
    assert.equal(saved.lantern, spot);
    assert.equal(lightLantern(saved, spot === "trail" ? "door" : "trail"), null);
  }
});
test("older saves need no article or prologue to have a festival", () => {
  assert.equal(readValley(null).lantern, null);
  assert.equal(readValley({ lantern: "invalid" }).lantern, null);
  assert.equal(villageLife(["wall"], true).celebrate, false);
  assert.equal(villageLife(["campfire"], false).celebrate, false);
  assert.equal(villageLife(["cabin"], true).celebrate, true);
});
test("calendar uses Madrid time, including midnight in summer and winter", () => {
  assert.equal(editorialDay(new Date("2026-07-07T22:15Z")), "2026-07-08");
  assert.equal(editorialDay(new Date("2026-12-07T22:15Z")), "2026-12-07");
  assert.equal(recentRelease("2026-12-01", "2026-12-07"), true);
  assert.equal(recentRelease("2026-12-01", "2026-12-08"), false);
  assert.equal(recentRelease("2026-12-09", "2026-12-08"), false);
});
test("index skips templates, invalid dates and future releases, with one item per canonical path", () => {
  const entry = { body: { value: ["text"] }, path: "/ft-01", publishedAt: "2026-12-03" };
  assert.deepEqual(publishedPaths([
    { ...entry, path: "/en/ft-01", canonicalPath: entry.path, publishedAt: "2026-12-07" },
    entry, { ...entry, path: "/future", publishedAt: "2026-12-09" },
    { ...entry, path: "/bad", publishedAt: "2026-11-31" },
    { ...entry, path: "/draft", body: { value: [] } },
    { ...entry, path: "/empty", publishedAt: undefined },
    { ...entry, path: "/ft-02", publishedAt: "2026-12-08" },
  ], "2026-12-08"), [{ path: "/ft-02", date: "2026-12-08" }, { path: "/ft-01", date: "2026-12-03" }]);
});
