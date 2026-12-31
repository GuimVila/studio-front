import type { BlueprintId } from "./building";

export type Lantern = "door" | "trail";
export type Valley = {
  repaired: boolean;
  lantern: Lantern | null;
  caughtFish: boolean;
  tucked: boolean;
  festival: boolean;
  lastIssue: string;
};

// Existing players keep their builds, personal records and discoveries.
export function readValley(value?: Partial<Valley> | null): Valley {
  const lantern = value?.lantern === "door" || value?.lantern === "trail" ? value.lantern : null;
  return {
    repaired: !!lantern || value?.repaired === true,
    lantern, caughtFish: value?.caughtFish === true, tucked: value?.tucked === true,
    festival: value?.festival === true, lastIssue: typeof value?.lastIssue === "string" ? value.lastIssue : "",
  };
}

export function lightLantern(state: Valley, spot: Lantern) {
  if (!state.repaired || state.lantern) return null;
  state.lantern = spot;
  return spot === "door" ? "campfire" : "shelter";
}

export function villageLife(builds: BlueprintId[], played: boolean) {
  // Any gathering place works, in any location. No content or repeat grind is required.
  const gathering = builds.some(b => ["campfire", "hearth", "bench", "shelter", "cabin", "tileCabin", "standard", "house", "porch", "fountain"].includes(b));
  return { gathering, celebrate: gathering && played };
}

export function signal(t: number) {
  return Math.sin(t * Math.PI * 2 * 360) * 0.72 + Math.sin(t * Math.PI * 2 * 783) * 0.28;
}
export function bellMix(t: number, reversed: boolean, delayed: boolean) {
  return (signal(t) + (reversed ? 1 : -1) * signal(t - (delayed ? 0.001 : 0))) / 2;
}
