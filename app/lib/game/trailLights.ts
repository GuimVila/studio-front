import * as T from "three";

type Spot = { x: number; z: number; y: number };
export function lightRoute(
  x: number,
  z: number,
  clear: (x: number, z: number) => number | null,
) {
  // Three stations along one arc, with a choice of headings on the new terrain.
  const path: Spot[] = [];
  for (let turn = 0; turn < 16; turn++) {
    path.length = 0;
    for (let i = 0; i < 3; i++) {
      const a = (turn * Math.PI) / 8 + 0.47 * i,
        r = 18 + 11 * i;
      const u = x + r * Math.sin(a),
        v = z + r * Math.cos(a);
      const h = clear(u, v);
      if (h === null) break;
      path.push({ x: u, y: h, z: v });
    }
    if (path.length === 3) return path;
  }
  return [];
}

export function lights(places: Spot[], wood: T.Material) {
  const root = new T.Group();
  const post = new T.CylinderGeometry(0.062, 0.085, 1.9, 10),
    glass = new T.SphereGeometry(0.21, 16, 10);
  const cap = new T.ConeGeometry(0.31, 0.23, 8);
  const bronze = new T.MeshStandardMaterial({
    color: 0x613c22,
    roughness: 0.7,
    metalness: 0.4,
  });
  const dark = new T.MeshStandardMaterial({
    color: 0xa8bec4,
    emissive: 0x385566,
  });
  const burning = new T.MeshStandardMaterial({
    color: 0xffe6a3,
    emissive: 0xffb335,
    emissiveIntensity: 1.55,
  });
  const flame = places.map((p) => {
    const stand = new T.Group();
    stand.position.set(p.x, p.y, p.z);
    const stem = new T.Mesh(post, wood);
    stem.position.y = 0.87;
    const lens = new T.Mesh(glass, dark);
    lens.scale.y = 1.44;
    lens.position.y = 2;
    const roof = new T.Mesh(cap, bronze);
    roof.position.y = 2.35;
    const base = roof.clone();
    base.rotation.x = Math.PI;
    base.position.y = 1.68;
    stand.add(stem, lens, roof, base);
    root.add(stand);
    return lens;
  });
  return {
    root,
    light: (i: number) => {
      flame[i]!.material = burning;
    },
    dispose() {
      root.removeFromParent();
      for (const obj of [post, glass, cap, bronze, dark, burning])
        obj.dispose();
    },
  };
}

// Silk strips suspended from a hazel staff. In the landscape they mark a
// new find. At home the same colours fly from the eaves as keepsakes.
export function streamers(wood: T.Material, count: number, tall: boolean) {
  const root = new T.Group(),
    h = tall ? 5.3 : 2.55;
  const mast = new T.CylinderGeometry(0.036, 0.073, h + 0.25, 9);
  const pole = new T.Mesh(mast, wood);
  pole.position.y = h / 2 - 0.125;
  root.add(pole);
  const palette = [0xffbd59, 0x378f8d, 0xc96a52, 0xffe8b3];
  const fabric = new T.PlaneGeometry(
    tall ? 2.45 : 1.2,
    tall ? 0.47 : 0.21,
    12,
    2,
  );
  const p = fabric.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const u = fabric.attributes.uv!.getX(i);
    p.setXYZ(
      i,
      p.getX(i) + (tall ? 1.225 : 0.6),
      p.getY(i) - u * 0.17,
      0.14 * Math.sin(u * 7.5),
    );
  }
  fabric.computeVertexNormals();
  const colours = palette.map(
    (color) =>
      new T.MeshStandardMaterial({
        color,
        side: T.DoubleSide,
        roughness: 0.95,
        emissive: color,
        emissiveIntensity: 0.13,
      }),
  );
  for (let i = 0; i < Math.min(8, count); i++) {
    const silk = new T.Mesh(fabric, colours[i % 4]);
    silk.position.y = h - 0.15 - i * (tall ? 0.58 : 0.24);
    silk.rotation.y = i * 2.35;
    root.add(silk);
  }
  return {
    root,
    dispose() {
      root.removeFromParent();
      mast.dispose();
      fabric.dispose();
      colours.forEach((m) => m.dispose());
    },
  };
}
