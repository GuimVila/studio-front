export const specialties = {
  boar: { finds: ["mushroom", "chestnut"], label: "bolets i castanyes" },
  roeDeer: {
    finds: ["strawberry", "strawberryTree", "blackberry"],
    label: "fruita del bosc",
  },
  fox: { finds: ["branch", "trunk"], label: "branques i troncs" },
  badger: { finds: ["stone", "mushroom"], label: "pedres i bolets" },
  squirrel: {
    finds: ["hazelnut", "chestnut", "branch"],
    label: "avellanes, castanyes i branques",
  },
  genet: {
    finds: ["blackberry", "hazelnut", "strawberryTree"],
    label: "mores, avellanes i cireres d’arboç",
  },
};

export function specialty(species: string | undefined) {
  return species && Object.hasOwn(specialties, species) ? specialties[species as keyof typeof specialties] : undefined;
}

export function petName(value: unknown): string {
  if (typeof value !== "string") return "";
  return Array.from(value.normalize("NFC").replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069\s]+/gu, " ").trim())
    .slice(0, 24).join("").trimEnd();
}

// Older saves listed a penned friend both in pets and in penned. Match
// each once, even if a player befriended several of the same species.
export function restoreCompanions<T extends { a: { species: string }; pen?: string; pet?: boolean; nickname?: string }>(
  fauna: T[],
  saved: unknown[],
  selected: unknown,
  names: unknown[] = [],
  pens: unknown[] = [],
) {
  const members: T[] = [];
  const queue = fauna.filter((f) => f.pet && f.pen);
  let active: T | null = null;
  for (const [i, species] of saved.entries()) {
    if (typeof species !== "string" || !specialty(species)) continue;
    const match = (f: T) => f.a.species === species && !members.includes(f);
    // A selected friend is always free. Reserve the penned ones for other
    // entries of this species, even when they were befriended later.
    const pen = pens[i];
    const penned = queue.find((m) => match(m) && m.pen === pen) ?? queue.find(match);
    const free = () => fauna.find((m) => match(m) && !m.pen);
    const f = i === selected || pen === "" ? free() ?? penned : penned ?? free();
    if (!f) continue;
    f.pet = true;
    const name = petName(names[i]);
    if (name) f.nickname = name;
    members.push(f);
    if (i === selected && !f.pen) active = f;
  }
  for (const f of queue) if (!members.includes(f)) members.push(f);
  if (selected === undefined) active = members.find((f) => !f.pen) ?? null;
  return { members, active };
}

type GroundPoint = { x: number; z: number };
type Find = GroundPoint & { kind: string; picked?: boolean; flies?: number };
type Step = [number, number];
export type Trail<T extends Find> = { target: T; via: Step | null; stop: Step };

// Only run on a player's request. Follow real, unharvested finds and leave
// the approach open on the player's side. No item or reward is spawned.
export function findTrail<T extends Find>(
  species: string, muzzle: number, animal: GroundPoint, player: GroundPoint,
  items: readonly T[], ground: (x: number, z: number) => number | null,
): Trail<T> | null {
  const wants = specialty(species)?.finds;
  if (!wants || Math.hypot(animal.x-player.x, animal.z-player.z)>8) return null;
  const distance = (o: T) => Math.hypot(o.x-player.x, o.z-player.z);
  const candidates = items.filter(o => !o.picked && !o.flies && wants.includes(o.kind) &&
    distance(o) >= 4 && distance(o) <= 26).sort((a,b) => distance(a)-distance(b));

  function clear(from: Step, to: Step) {
    const dx = to[0]-from[0], dz = to[1]-from[1], length = Math.hypot(dx,dz);
    const n = Math.max(1,Math.ceil(length/.42));
    let previous = ground(...from);
    if (previous === null) return false;
    for (let i=1; i<=n; i++) {
      const x = from[0]+dx*i/n, z = from[1]+dz*i/n;
      if (Math.hypot(x-player.x,z-player.z)<1.15) return false;
      const y = ground(x,z);
      if (y === null || Math.abs(y-previous) > length/n*.88) return false;
      previous = y;
    }
    return true;
  }

  const start: Step = [animal.x,animal.z];
  for (const target of candidates) {
    const d = distance(target), dx = (target.x-player.x)/d, dz = (target.z-player.z)/d;
    const side = (animal.x-player.x)*dz - (animal.z-player.z)*dx < 0 ? -1 : 1;
    for (const sign of [side,-side]) {
      const gap = sign*(muzzle+.38);
      const stop: Step = [target.x+dz*gap,target.z-dx*gap];
      if (!clear(stop,[target.x,target.z])) continue;
      if (clear(start,stop)) return { target, via: null, stop };
      // A following animal often starts directly behind the player.
      const via: Step = [player.x+dz*sign*2.35,player.z-dx*sign*2.35];
      if (clear(start,via) && clear(via,stop)) return { target, via, stop };
    }
  }
  return null;
}
