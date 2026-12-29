type Site = { id: string; owner?: number; x: number; z: number; built: number };

// Connected clusters, so a lane between two houses can join two nuclei.
// Anchor the marker to a real structure near the centre, never open water.
export function settlements<T extends Site>(sites: T[]) {
  const rest = new Set(sites.filter(s => s.owner === undefined && s.built > 0));
  const result = [];
  for (const seed of rest) {
    const group = [seed];
    rest.delete(seed);
    for (const p of group) {
      for (const q of rest) {
        if ((q.x - p.x) ** 2 + (q.z - p.z) ** 2 > 32 ** 2) continue;
        group.push(q);
        rest.delete(q);
      }
    }
    const x = group.reduce((sum,p) => sum + p.x, 0) / group.length;
    const z = group.reduce((sum,p) => sum + p.z, 0) / group.length;
    const dist = (p: T) => (p.x - x) ** 2 + (p.z - z) ** 2;
    result.push({ anchor: group.reduce((a,b) => dist(a) <= dist(b) ? a : b), group });
  }
  return result;
}
