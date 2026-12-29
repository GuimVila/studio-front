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
