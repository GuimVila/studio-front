import * as T from "three";

// Shallow chamfers, narrow gaps and two rows of forged nails. Both
// construction stages use the same metre grid as the other paths.
const nails = new T.MeshStandardMaterial({
  color: 0x544339,
  metalness: 0.63,
  roughness: 0.54,
});

export function boardwalkHalf(
  planks: T.Material,
  length: number,
  width: number,
  side: number,
) {
  const part = new T.Group();
  function stock() {
    const xyz: number[] = [],
      uv: number[] = [],
      indices: number[] = [];
    function mesh(material: T.Material) {
      const geometry = new T.BufferGeometry();
      geometry.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
      geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const m = new T.Mesh(geometry, material);
      m.userData.drape = true;
      m.userData.board = true;
      part.add(m);
    }
    return { xyz, uv, indices, mesh };
  }
  const deck = stock(),
    iron = stock();
  const pitch = length / 20;
  for (let i = 0; i < 10; i++) {
    const seed = side < 0 ? i : i + 10;
    const x = (seed - 9.5) * pitch,
      w = pitch / 2 - 0.004;
    const end = width / 2 - 0.014 + 0.011 * Math.sin(seed * 3.4);
    const top = 0.053 + 0.003 * Math.cos(seed * 13);
    const profile = [
      [-w, -0.055],
      [-w, top - 0.009],
      [-w + 0.01, top],
      [w - 0.01, top],
      [w, top - 0.009],
      [w, -0.055],
    ] as const;
    // Duplicate edges for crisp bevels. Subdivide across the slope as
    // well as along the path, so the planks stay seated on uneven ground.
    const u = (((seed * 7) % 9) + 0.5) / 9;
    for (let k = 0; k < 5; k++) {
      for (let j = 0; j <= 6; j++) {
        const z = end * (j / 3 - 1);
        const first = deck.xyz.length / 3;
        for (const [dx, y] of [profile[k]!, profile[k + 1]!]) {
          deck.xyz.push(x + dx, y, z);
          deck.uv.push(u + dx * 0.405, z * 0.46 + seed * 0.29);
        }
        if (j > 0)
          deck.indices.push(
            first - 2,
            first,
            first - 1,
            first,
            first + 1,
            first - 1,
          );
      }
    }
    for (const sign of [-1, 1]) {
      const a = deck.xyz.length / 3;
      for (const [dx, y] of profile) {
        deck.xyz.push(x + dx, y, sign * end);
        deck.uv.push(u + dx * 0.405, y * 0.47 + seed * 0.29);
      }
      for (let j = 1; j < 5; j++) {
        if (sign === -1) deck.indices.push(a, a + j, a + j + 1);
        else deck.indices.push(a, a + j + 1, a + j);
      }
      const center = iron.xyz.length / 3,
        z = sign * (end - 0.12);
      iron.xyz.push(x, top + 0.007, z);
      iron.uv.push(0.5, 0.5);
      for (let j = 0; j < 6; j++) {
        const angle = (j * Math.PI) / 3;
        iron.xyz.push(
          x + 0.018 * Math.cos(angle),
          top + 0.002,
          z + 0.018 * Math.sin(angle),
        );
        iron.uv.push(0.5 + 0.5 * Math.cos(angle), 0.5 + 0.5 * Math.sin(angle));
        iron.indices.push(center, center + 1 + ((j + 1) % 6), center + 1 + j);
      }
    }
  }
  deck.mesh(planks);
  iron.mesh(nails);
  return part;
}
