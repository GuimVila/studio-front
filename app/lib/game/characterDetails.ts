import * as THREE from "three";

let iris: THREE.MeshPhysicalMaterial | undefined;

function eyeMaterial() {
  if (iris) return iris;
  // Angle runs across the texture. Radial fibres meet the pupillary margin
  // without a seam, irrespective of how large the eye is in the editor.
  const w = 512,
    h = 128,
    data = new Uint8Array(w * h * 4);
  const smooth = THREE.MathUtils.smoothstep;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const a = (2 * Math.PI * i) / w,
        r = 1 - j / (h - 1),
        k = (j * w + i) * 4;
      const streak =
        Math.sin(a * 41 + r * 6) * 0.12 + Math.sin(a * 103 + r * 4) * 0.16 + Math.sin(a * 66 - r * 7) * 0.11;
      const limbus = 1 - smooth(r, 0.84, 1);
      const pupil = smooth(r, 0.565, 0.59);
      const gold = (0.88 + streak + Math.sin(17 * a) * 0.12) * pupil * limbus;
      const ring = 1 - smooth(Math.abs(r - 0.64), 0, 0.072);
      data[k] = 14 + 89 * gold + ring * 19;
      data[k + 1] = 17 + 48 * gold + ring * 8;
      data[k + 2] = 20 + 20 * gold;
      data[k + 3] = 255;
    }
  const map = new THREE.DataTexture(data, w, h);
  map.wrapS = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  iris = new THREE.MeshPhysicalMaterial({
    map,
    roughness: 0.25,
    clearcoat: 1,
    clearcoatRoughness: 0.095,
    envMapIntensity: 0.35,
  });
  return iris;
}

export function addIris(eye: THREE.Mesh, r: number) {
  // A convex cap follows the eyeball when the character looks around.
  const cap = new THREE.SphereGeometry(r * 1.024, 36, 14, 0, Math.PI * 2, 0, 0.71).rotateX(Math.PI * 0.5);
  const pupil = new THREE.Mesh(cap, eyeMaterial());
  eye.add(pupil);
  const catchlight = new THREE.MeshBasicMaterial({ color: "#fff9df" });
  for (const [x, y, size] of [
    [-0.245, 0.275, 0.126],
    [0.15, -0.23, 0.056],
  ] as const) {
    const glint = new THREE.Mesh(new THREE.SphereGeometry(r * size, 9, 7), catchlight);
    glint.position.set(x * r, y * r, r * Math.sqrt(1.05 - x * x - y * y));
    glint.scale.z = 0.29;
    pupil.add(glint);
  }
}

// A knitted strip hangs from the knot. The cross-section rolls at the
// selvedge and twists along the length, with a pair of ivory rows at the hem.
export function scarfEnd(length: number) {
  const pos: number[] = [],
    uv: number[] = [],
    rgb: number[] = [],
    index: number[] = [];
  const berry = new THREE.Color("#b53021"),
    cream = new THREE.Color("#ffebc9");
  const segments = 28,
    sides = 18;
  for (let j = 0; j <= segments; j++) {
    const t = j / segments,
      angle = t * 0.47 - 0.22;
    const thread = j === 22 || j === 23 || j === 26 ? cream : berry;
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2,
        ex = Math.cos(a),
        ez = Math.sin(a);
      const x = Math.sign(ex) * Math.pow(Math.abs(ex), 0.67) * (0.137 - 0.022 * t);
      const z = ez * 0.037 + 0.014 * Math.cos(a * 2) + 0.009 * Math.sin(t * 21 + ex);
      pos.push(
        x * Math.cos(angle) + z * Math.sin(angle) - 0.046 * t * t,
        -t * length,
        z * Math.cos(angle) - x * Math.sin(angle) + 0.061 * Math.sin(t * 3),
      );
      uv.push((i / sides) * 0.057, t * 0.88);
      const shade = (0.74 + 0.26 * Math.abs(ez)) * (0.98 + 0.02 * Math.cos(j * 2.7));
      rgb.push(thread.r * shade, thread.g * shade, thread.b * shade);
      if (i && j) {
        const d = pos.length / 3 - 1,
          c = d - 1,
          b = d - sides - 1,
          a = b - 1;
        index.push(a, b, c, c, b, d);
      }
    }
  }
  for (let i = 1; i < sides - 1; i++) {
    const last = segments * (sides + 1);
    index.push(last, last + i, last + i + 1, 0, i + 1, i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
