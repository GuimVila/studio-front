// After changing river courses or elevation, run node scripts/game-iris-banks.mjs.
// Bank checks require many terrain samples, so keep them out of the loading screen.
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import { writeFile } from "node:fs/promises";
const load = createJiti(import.meta.url, { alias: { "~": fileURLToPath(new URL("../app", import.meta.url)) } });
const { nearestRiver } = await load.import("../app/lib/game/surf.ts");
const { riverCourses, surfaceHeight, waterSurfaceAt } = await load.import("../app/lib/game/world3d.ts");
const { bucketReach } = await load.import("../app/lib/game/shore.ts");

// Walk across the actual stream strip. Keep the centre of the access
// clear, with flowers beside it, never on a high or overhanging bank.
function irisBanks() {
  const sites = [];
  for (const course of riverCourses()) {
    let distance = 0;
    for (let i = 1; i < course.points.length - 1; i++) {
      const b = course.points[i],
        a = course.points[i - 1],
        c = course.points[i + 1];
      distance += b.distanceTo(a);
      if (distance < 37 || course.halfWidth(i) < 1.55) continue;
      distance = 0;
      const len = a.distanceTo(c);
      if (len < 0.1) continue;
      const dx = (c.y - a.y) / len,
        dz = (a.x - c.x) / len;
      for (const sign of [-1, 1]) {
        for (let r = course.halfWidth(i) - 0.5; r < course.halfWidth(i) + 2; r += 0.24) {
          const x = b.x + sign * r * dx,
            z = b.y + sign * r * dz;
          if (waterSurfaceAt(x, z) !== null) continue;
          const p = { x, y: surfaceHeight(x, z), z };
          const bank = nearestRiver(x, z, 9);
          if (!bank || p.y < bank.y - 0.04 || !bucketReach(p, bank, waterSurfaceAt, surfaceHeight)) break;
          if (Math.abs(surfaceHeight(x + sign * 0.75 * dx, z + sign * 0.75 * dz) - p.y) > 0.45) break;
          sites.push([p.x, p.y, p.z].map((v) => +v.toFixed(5)));
          break;
        }
      }
    }
  }
  return sites;
}

const sites = irisBanks();
await writeFile(
  new URL("../app/lib/game/irisBanks.json", import.meta.url),
  "[\n" + sites.map((site) => "  " + JSON.stringify(site)).join(",\n") + "\n]\n",
);
