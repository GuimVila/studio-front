// Cartography is in world coordinates, independent of canvas size, zoom
// and heading. Save only visited cells (one bit per 8 m, about 14 kB).
const step = 8, clear = 94, fringe = 142;
export function exploration(width: number, depth: number) {
  const cols = Math.ceil(width / step), rows = Math.ceil(depth / step);
  const trail = new Uint8Array(Math.ceil(cols * rows / 8));
  const known = new Uint8Array(cols * rows);
  let layer: HTMLCanvasElement | undefined;
  let cached = "";
  const radius = Math.ceil(clear / step);
  const index = (x: number, z: number) => {
    const i = Math.floor((x + width / 2) / step), j = Math.floor((z + depth / 2) / step);
    return i >= 0 && i < cols && j >= 0 && j < rows ? j * cols + i : -1;
  };
  function stamp(k: number) {
    const i = k % cols, j = Math.floor(k / cols);
    const x = (i + .5) * step / 4, y = (j + .5) * step / 4;
    if (!layer) return;
    const c = layer.getContext("2d")!, r = fringe / 4;
    const g = c.createRadialGradient(x, y, clear / 4, x, y, r);
    g.addColorStop(0, "#000");
    g.addColorStop(.52, "rgba(0,0,0,.25)");
    g.addColorStop(1, "transparent");
    c.globalCompositeOperation = "destination-out";
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function mark(k: number) {
    if (k < 0 || (trail[k >> 3]! & (1 << (k & 7)))) return false;
    trail[k >> 3] = trail[k >> 3]! | (1 << (k & 7));
    cached = "";
    const x = k % cols, z = Math.floor(k / cols);
    for (let j = Math.max(0, z - radius); j <= Math.min(rows - 1, z + radius); j++) {
      const strip = Math.floor(Math.sqrt(Math.max(0, (clear / step) ** 2 - (j - z) ** 2)));
      known.fill(1, j * cols + Math.max(0, x - strip), j * cols + Math.min(cols, x + strip + 1));
    }
    stamp(k);
    return true;
  }
  return {
    visit: (x: number, z: number) => mark(index(x, z)),
    seen: (x: number, z: number) => known[index(x, z)] === 1,
    save: () => cached ||= btoa(String.fromCharCode(...trail)),
    restore(value: unknown) {
      if (typeof value !== "string" || value.length !== 4 * Math.ceil(trail.length / 3)) return;
      let raw: string;
      try { raw = atob(value); } catch { return; }
      if (raw.length !== trail.length) return;
      for (let k = 0; k < known.length; k++) if (raw.charCodeAt(k >> 3) & (1 << (k & 7))) mark(k);
    },
    clouds() {
      if (layer) return layer;
      layer = document.createElement("canvas");
      layer.width = Math.ceil(width / 4);
      layer.height = Math.ceil(depth / 4);
      const c = layer.getContext("2d")!;
      c.fillStyle = "rgba(144,165,165,.68)";
      c.fillRect(0, 0, layer.width, layer.height);
      // Fixed overlapping banks of mist. Never re-roll clouds on a pan.
      let seed = 794;
      const rand = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
      c.save();
      c.scale(1.65, 1);
      for (let n = 0; n < 780; n++) {
        const x = rand() * layer.width / 1.65, y = rand() * layer.height, r = 9 + 42 * rand();
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, "rgba(247,248,234,.24)");
        g.addColorStop(1, "rgba(247,248,234,0)");
        c.fillStyle = g;
        c.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
      c.restore();
      for (let k = 0; k < known.length; k++) if (trail[k >> 3]! & (1 << (k & 7))) stamp(k);
      return layer;
    },
  };
}
