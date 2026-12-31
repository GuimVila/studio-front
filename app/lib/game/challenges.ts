// Shared by the game and repeatable input tests. Race time, split times and
// the ghost use simulation seconds. A fishing round uses monotonic wall time.
export const catches = ["Truita", "Barb", "Bagra"] as const;
export type Catch = (typeof catches)[number];
export function catchAt(
  elevation: number,
  night: boolean,
  draw: number,
): Catch {
  const trout = elevation > 30 ? 0.82 : 0.32;
  if (draw < trout) return "Truita";
  return (draw - trout) / (1 - trout) < (night ? 0.72 : 0.38)
    ? "Barb"
    : "Bagra";
}
export const roundMs = 180000;
export function roundScore(n: number) {
  return Number.isSafeInteger(n) && n >= 0 && n <= 90;
}
export function lineBonus(air: number, turns: number, crashed: boolean) {
  return crashed || air < 0.45 || !turns ? 0 : Math.min(1.5, turns * 0.5);
}
export function trailScore() {
  let gate = -1,
    last = -100,
    combo = 0,
    points = 0;
  return {
    bump(i: number, at: number) {
      // A wall can't be farmed by rolling against it. One bumper per sector.
      if (i === gate || at - last < 0.45) return 0;
      combo = at - last < 5 ? Math.min(4, combo + 1) : 1;
      last = at;
      gate = i;
      points += 100 * combo;
      return points;
    },
    pass(clean: boolean) {
      if (!clean) combo = 0;
      else points += 50 * (combo + 1);
      return points;
    },
    points: () => points,
  };
}
export type Journal = ReturnType<typeof newJournal>;
export function newJournal() {
  return {
    flames: 0,
    squirrel: 0,
    herd: 0,
    angling: 0,
    spin: 0,
    pinball: 0,
    specimens: [] as Catch[],
    issues: [] as string[],
    restored: 0,
  };
}
export function journalFrom(data: Partial<Journal> | undefined) {
  const j = newJournal();
  if (!data) return j;
  for (const k of [
    "flames",
    "squirrel",
    "herd",
    "angling",
    "spin",
    "pinball",
    "restored",
  ] as const) {
    const n = data[k];
    if (typeof n === "number" && Number.isSafeInteger(n) && n > 0) j[k] = n;
  }
  j.specimens = catches.filter(
    (c) => Array.isArray(data.specimens) && data.specimens.includes(c),
  );
  j.issues = Array.isArray(data.issues)
    ? [...new Set(data.issues.filter((k) => typeof k === "string"))]
    : [];
  return j;
}
export function chapter(
  repaired: boolean,
  places: number,
  issues: number,
  sport: boolean,
  built: boolean,
) {
  return !repaired ? 0 : !places || !issues ? 1 : !sport ? 2 : !built ? 3 : 4;
}
export function crossing(
  previous: number | null,
  along: number,
  across: number,
  half: number,
  height: number,
) {
  if (
    previous === null ||
    previous >= 0 ||
    along < 0 ||
    Math.abs(across) > half + 0.8
  )
    return "approach";
  return height >= 0.65 ? "clear" : "miss";
}
