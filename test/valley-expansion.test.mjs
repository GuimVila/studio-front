import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import { lightRoute } from "../app/lib/game/trailLights.ts";
import {
  catchAt,
  chapter,
  crossing,
  journalFrom,
  lineBonus,
  roundScore,
  trailScore,
} from "../app/lib/game/challenges.ts";
import { releaseCalendar } from "../shared/utils/valley.ts";
import {
  CABIN_HOME,
  homeGround,
  supportedHome,
} from "../app/lib/game/homestead.ts";

const loader = createJiti(import.meta.url, {
  alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) },
});
const { valleyFeed } = await loader.import("../shared/utils/valleyFeed.ts");

test("calendar combines translations and RSS keeps unreleased paths and titles private", () => {
  const data = [
    { path: "/resources/a", publishedAt: "2026-03-04", title: "A & B <test>" },
    { path: "/resources/a", publishedAt: "2026-03-11" },
    { path: "/resources/next", publishedAt: "2026-03-18", title: "secret" },
    { path: "/resources/bad", publishedAt: "2026-02-31" },
  ];
  assert.deepEqual(releaseCalendar(data, "2026-03-04"), {
    day: "2026-03-04",
    articles: [{ path: "/resources/a", date: "2026-03-04" }],
    upcoming: ["2026-03-18"],
  });
  const feed = valleyFeed(data, "2026-03-04");
  assert.doesNotMatch(feed, /secret|next|bad/);
  assert.match(feed, /A &amp; B &lt;test&gt;/);
  assert.match(valleyFeed(data, "2026-03-18"), /secret/);
});
test("one discovery suffices for the story, even with a large catalogue", () => {
  assert.equal(chapter(false, 1, 1, true, true), 0);
  assert.equal(chapter(true, 0, 244, true, true), 1);
  assert.equal(chapter(true, 2, 1, false, true), 2);
  assert.equal(chapter(true, 1, 1, true, false), 3);
  assert.equal(chapter(true, 1, 1, true, true), 4);
  const j = journalFrom({
    specimens: ["Barb", "Barb", "Fake"],
    issues: ["A", "A", 2],
    flames: NaN,
    spin: 3,
  });
  assert.deepEqual(j.specimens, ["Barb"]);
  assert.deepEqual(j.issues, ["A"]);
  assert.equal(j.spin, 3);
  assert.equal(j.flames, 0);
});
test("three species depend on altitude and time, and contest scores are bounded", () => {
  assert.equal(catchAt(40, true, 0.67), "Truita");
  assert.equal(catchAt(10, true, 0.67), "Barb");
  assert.equal(catchAt(10, false, 0.67), "Bagra");
  assert.ok(roundScore(0) && roundScore(3));
  for (const n of [-1, 1.2, 91, Infinity, "3"])
    assert.equal(roundScore(n), false);
});
test("score only one bumper per sector, break the combo on a miss, never reward a crash", () => {
  const r = trailScore();
  assert.equal(r.bump(0, 0), 100);
  assert.equal(r.bump(0, 2), 0);
  assert.equal(r.bump(1, 3), 300);
  r.pass(false);
  assert.equal(r.bump(2, 4), 400);
  assert.equal(lineBonus(0.8, 2, true), 0);
  assert.equal(lineBonus(0.3, 2, false), 0);
  assert.equal(lineBonus(0.8, 5, false), 1.5);
});
test("horse jump is measured at the fence in the right direction", () => {
  assert.equal(crossing(-1, 1, 0, 2, 0.8), "clear");
  assert.equal(crossing(-1, 1, 0, 2, 0.1), "miss");
  assert.equal(crossing(1, -1, 0, 2, 1), "approach");
  assert.equal(crossing(-1, 1, 9, 2, 1), "approach");
});
test("torch routes reorient and reject incomplete paths", () => {
  assert.deepEqual(
    lightRoute(0, 0, () => null),
    [],
  );
  const stations = lightRoute(0, 0, (x, z) => (x > 5 ? 1 : null));
  assert.equal(stations.length, 3);
  assert.ok(stations.every((s) => s.x > 5 && s.y === 1));
});
test("tile cabin rejects steep slopes at every rotation and spans a gentle grade", async () => {
  const { blueprintById } = await loader.import("../app/lib/game/building.ts");
  const home = blueprintById.tileCabin.home;
  assert.deepEqual(home, CABIN_HOME);
  for (let i = 0; i < 16; i++) {
    const survey = (steepness) =>
      homeGround(
        home,
        0,
        0,
        (i * Math.PI) / 8,
        (x, z) => steepness * (0.81 * x + 0.58 * z),
      );
    assert.equal(supportedHome(home, survey(1.7)), false);
    assert.ok(supportedHome(home, survey(0.03)));
  }
});
test("both downhill courses and mounted gates exist on the current terrain", async () => {
  const { courses } = await loader.import("../app/lib/game/race.ts");
  const all = courses();
  assert.deepEqual(
    all.map((c) => c.id),
    ["river", "roll-long", "roll-short", "mounted"],
  );
  for (const c of all) {
    assert.ok(c.gates.length >= 4, c.id);
    if (c.rolled) assert.ok(c.gates[0].y > c.gates.at(-1).y);
    if (c.mounted)
      assert.ok(c.gates.some((g) => g.rail) && !c.gates.at(-1).rail);
  }
});
